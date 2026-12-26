// The plugin's background half: reads Orca on a fixed rhythm, keeps the one Overview, tells the
// pages when it changed and answers them. Orca is only read; the owner's presses are in click.ts.
// Logs hold codes, never output, names or paths.
import { randomUUID } from 'node:crypto'
import type { PluginRequests } from 'orca'
import type { OrcaWorkerApi, PanelCaller } from 'orca/worker'
import { readBotFile, readPicture, readUpload, uploadCode } from './avatar.ts'
import {
  isPageFolder,
  listFolders,
  noPlaces,
  openPage,
  openPlace,
  openSession,
  placesIn,
  storageFile,
  userDataOf,
  type Place,
  type Places
} from './click.ts'
import {
  adjust,
  applyAdjustments,
  applyBots,
  applyNewBot,
  applyUnread,
  applyWorktrees,
  cleanLabel,
  createOverview,
  dutyKey,
  emptyAdjustments,
  isBotNews,
  lastingStarts,
  markAllViewed,
  markViewed,
  nextSnapshot,
  parseAdjustments,
  privateBots,
  startsAfter,
  storedStarts,
  undoAdjustment,
  unseenOf,
  type Overview
} from './model.ts'
import type {
  AdjustInput,
  AvatarAnswer,
  ChangedWhat,
  FocusAnswer,
  Hello,
  OpenAnswer,
  OpenInput,
  Settings,
  Surface,
  Unreadable,
  UploadAnswer
} from './protocol.ts'
import { LABELS_ZH } from './earlier.ts'
import { createReader, hashOf, isId, type Reader, type Run } from './read.ts'
import { run } from './run.ts'
import { loadSqlite } from './timeline/sqlite.ts'
import { timelineFolder, type Append } from './timeline/store.ts'
import { parseDay } from './timeline/lines.ts'
import { parseOptions, Timeline, type Known, type Place as WorkPlace } from './timeline/timeline.ts'
import { PLUGIN_LABEL, PLUGIN_NAME } from './self.ts'
import { causeOf } from './ui/cause.ts'
import { setAtLeast, wordsIn, type Spoken } from './ui/words.ts'
import { findOrca, placesFor, type Where } from './where.ts'
import type { BotRow, Change, ProjectView, ReadResult, SessionView, Snapshot, Undo, WorkspaceRow } from './types.ts'

const OPEN_MS = 10_000
const CLOSED_MS = 30_000
const SLOW_MS = 60_000
/** From the end of a read to one that an event brings forward. */
const EARLY_GAP_MS = 5_000
/** From the end of a round by hand to the next one: a press before that has its answer already. */
const REFRESH_GAP_MS = 2_000
/** A page says hello every 10 s; one that misses two is gone without a goodbye. */
const PAGE_GONE_MS = 25_000
/** Of the 1 MiB an answer may have. */
const AVATARS_BYTES = 900_000
/** Of an uploaded picture in one answer: a third more as base64. Divisible by 3, so that the parts join. */
const UPLOAD_PART = 600_000

const STATUS_ITEM = 'overview'
const COMMAND = 'open'
const UNREADABLE: Unreadable = { unreadable: true }

// ---- Settings ----

const CHOICES = {
  theme: ['console', 'sea', 'folder', 'grid', 'workshop', 'footprint'],
  mode: ['follow', 'light', 'dark'],
  language: ['follow', 'zh', 'en'],
  motion: ['on', 'off', null],
  layout: ['wires', 'hub', 'topdown', 'metro', 'islands'],
  side: ['tree', 'icons', 'line', 'timeline'],
  view: ['map', 'timeline'],
  times: ['on', 'off']
} as const satisfies { [K in keyof Settings]?: readonly Settings[K][] }
/** For a new installation. Sea, because it looks like the name. */
export const DEFAULTS: Settings = {
  theme: 'sea',
  mode: 'follow',
  language: 'follow',
  motion: null,
  layout: 'wires',
  side: 'tree',
  view: 'map',
  times: 'on',
  beforeDeepSea: null,
  mainBot: null,
  privateProjects: []
}
const MAX_PRIVATE = 200
/** Of the items the owner took out of the timeline, the ones ignored last. */
const MAX_IGNORED = 500
/**
 * For stored settings that name no theme, or one that does not exist any more. Not the theme a new
 * installation begins with: whoever has settings already keeps the look he had.
 */
const FIRST_THEME: Settings['theme'] = 'console'

const isPrivateList = (value: unknown): value is Settings['privateProjects'] =>
  Array.isArray(value) &&
  value.length <= MAX_PRIVATE &&
  value.every((entry) => isId(entry?.key) && typeof entry.name === 'string')

/** Checks one setting. Unknown names are refused too. */
function isSetting(name: string, value: unknown): boolean {
  if (name === 'mainBot') return value === null || isId(value)
  if (name === 'privateProjects') return isPrivateList(value)
  if (name === 'beforeDeepSea') return value === null || (typeof value === 'object' && !Array.isArray(value) && Object.entries(value).every(([key, each]) => (key === 'layout' || key === 'mode') && isSetting(key, each)))
  return Object.hasOwn(CHOICES, name) && (CHOICES[name as keyof typeof CHOICES] as readonly unknown[]).includes(value)
}

/**
 * A display choice nobody knows any more falls back to its default, the theme to `FIRST_THEME`. The private list never does:
 * `null` then, and the worker reads nothing rather than show what should be locked.
 */
export function parseSettings(stored: unknown): Settings | null {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return null
  const value = stored as Record<string, unknown>
  if (!isPrivateList(value.privateProjects)) return null
  const known = Object.entries(value).filter(([name, each]) => Object.hasOwn(DEFAULTS, name) && isSetting(name, each))
  return { ...DEFAULTS, theme: FIRST_THEME, ...Object.fromEntries(known) }
}

/**
 * Page folders of a plugin whose settings were taken over: whoever moved them wrote these down, nothing
 * here does. See `isPageFolder`.
 */
export const parseEarlierPages = (stored: unknown): string[] =>
  Array.isArray(stored) ? stored.filter((one): one is string => typeof one === 'string' && /^[^/]+\.[^/]+\/[^/]+$/.test(one)).slice(0, 10) : []

/** By item: the start of the wait that is ignored. Damaged ones are asked for again, which does no harm. */
export const parseIgnored = (stored: unknown): Map<number, number> =>
  new Map(Array.isArray(stored) ? stored.filter((one): one is [number, number] => Array.isArray(one) && isCount(one[0]) && isCount(one[1])).slice(-MAX_IGNORED) : [])

export const configOf = (settings: Settings) => ({
  mainBotId: settings.mainBot,
  privateProjects: settings.privateProjects
})

// ---- Inputs ----

const refuse = (code: 'invalid_params' | 'unavailable', message: string): Error =>
  Object.assign(new Error(message), { code })
const badInput = (what: string) => refuse('invalid_params', `invalid ${what}`)

const isBotOrNone = (value: unknown): value is string | null => value === null || isId(value)
const isSpoken = (value: unknown): value is Spoken => value === 'zh' || value === 'en'
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0

/** The undo token is the `Undo` itself, so it still works after a restart of the worker. */
function parseUndo(token: unknown): Undo {
  let undo: Partial<Undo> | null = null
  try {
    undo = JSON.parse(String(token)) as Partial<Undo> | null
  } catch {
    // Refused below.
  }
  const change = undo?.change
  const good =
    isCount(undo?.version) &&
    isId(change?.key) &&
    (change.kind === 'owner'
      ? isBotOrNone(change.botId)
      : (change.kind === 'hidden' || change.kind === 'pinned' || (change.kind === 'duty' && isId(change.botId))) &&
        typeof change.on === 'boolean')
  if (!good) throw badInput('token')
  return undo as Undo
}

// ---- What the worker keeps besides the Overview ----

/** Per workspace of the last read, for `focus`. */
interface Spot {
  projectKey: string
  ownerBotId: string | null
  /** Subtasks too: next to one, nobody can tell which session the owner is in. */
  sessions: number
}
interface Home {
  workspaceId: string
  path: string
  avatar: string | null
}

export interface Deps {
  run: Run
  env: Record<string, string | undefined>
  now: () => number
  /** Milliseconds that only go forward, whatever happens to the clock. */
  elapsed: () => number
  /** The Orca app, for its command and its avatar pictures. Asked each time: it may be moved. */
  where: () => Promise<Where>
  /** Off in tests, which call `tick` themselves. */
  timer: boolean
  /** Where the timeline's files are. `null`: no timeline. */
  timeline?: { folder: string; write?: Append } | null
}

export class Backend {
  private readonly orca: OrcaWorkerApi
  private readonly deps: Deps
  private readonly reader: Reader

  private readonly runId = randomUUID()
  private state: Overview = createOverview(configOf(DEFAULTS))
  private settings: Settings = DEFAULTS
  private lastViewed: Hello['lastViewed'] = null
  /**
   * Orca's language, as the last page said: the worker API has none. Until a page was open once it is
   * English, as in the manifest.
   */
  private locale: Spoken = 'en'
  /** Settings and starts were read from storage. Until then nothing of Orca is read or shown. */
  private loaded = false
  private lastLoad: 'ok' | 'bad' | 'not-read' | null = null
  private hiddenProject: string | null = null
  private earlierPages: string[] = []
  private snapshotOf: { state: Overview; snapshot: Snapshot } | null = null

  private readonly pages = new Map<string, { surface: Surface; at: number }>()
  private show: { bot: string | null } | null = null
  private statusShown: string | null = null
  private presses = 0

  private round = 0
  private reading: Promise<boolean> | null = null
  private lastRead = -Infinity
  /** The last read of the workspaces went well. */
  private isAnswered = false
  /** It listed all there are, and there is none. */
  private isEmpty = false
  private readEnded = -Infinity
  private eventWaits = false
  private nextRead = 0
  private slowRound = 0
  private slowReading: Promise<void> | null = null
  private lastSlow = -Infinity
  private refreshing: Promise<boolean> | null = null
  private refreshed = { at: -Infinity, isOk: false }
  /** The bots' homes there were when the bots were last listed. `null`: nobody knew then. */
  private listedHomes: ReadonlySet<string> | null = null
  /** How many items of each bot Orca counts, and when it was asked. */
  private counted: Known['counted'] | null = null
  /** The version the pages heard of last. */
  private told = -1
  /** When a page last asked for a day. */
  private dayAsked = -Infinity
  private bots: { result: ReadResult<BotRow[]>; needsYou: Record<string, ReadResult<number>> } | null = null

  private places: Places = noPlaces()
  private spots = new Map<string, Spot>()
  private homes = new Map<string, Home>()
  /** By workspace of the last read: whether a bot's chats have an answer nobody looked at. */
  private unread = new Map<string, boolean>()
  private ignored: ReadonlyMap<number, number> = new Map()
  /** Which home is whose was read at least once. */
  private homesRead = false
  private homesAsked = ''
  /** By session of the last read, for the timeline. Nothing of a private project. */
  private here = new Map<string, { name: string; agent: string; bot: string | null; workspace: string }>()
  /**
   * By hash of a session in a private project or in a bot's home, those that are gone too: its project
   * (`<key>::`) or its home. Only so that the timeline does not take one for another project's.
   */
  private readonly secretHere = new Map<string, string>()
  /** By private project of the last read: the bots that have a session or a workspace in it. Only for the timeline. */
  private near = new Map<string, Set<string>>()
  private readonly timeline: Timeline | null
  private readonly pictures = new Map<string, { svg: string }>()

  private queue: Promise<unknown> = Promise.resolve()
  /** What storage has of `lastingStarts`, as far as this worker wrote it. */
  private startsSaved: string | null = null
  /** The last code logged, by what failed. */
  private readonly said = new Map<string, string>()
  private stopped = false

  constructor(orca: OrcaWorkerApi, deps: Deps) {
    this.orca = orca
    this.deps = deps
    this.reader = createReader(deps.run, deps.env, deps.where)
    this.timeline = deps.timeline
      ? new Timeline({
          ...deps.timeline, orca: userDataOf(deps.env), now: deps.now, elapsed: deps.elapsed, log: (code) => orca.log(code), sqlite: loadSqlite
        })
      : null
  }

  /** Puts the handlers in before anything is awaited: a page may ask at once. */
  start(): Promise<void> {
    const { orca } = this
    const first = this.inTurn(() => this.load())
    const { panels } = orca
    /** For what needs the stored settings. */
    const ready = async () => {
      await first
      this.needLoaded()
    }
    panels.handle('hello', async (input, { panel }) => {
      await first
      return this.hello(input, panel)
    })
    panels.handle('snapshot', async () => {
      await first
      if (!this.loaded) return UNREADABLE
      const { version, starts } = this.state
      return { run: this.runId, version, snapshot: this.snapshot(), starts: { lastId: starts.lastId } }
    })
    panels.handle('starts', async (input) => {
      await ready()
      if (!isCount(input?.after)) throw badInput('after')
      const { events, lastId } = startsAfter(this.state.starts, input.after)
      return { events, lastId }
    })
    panels.handle('avatars', async (input) => {
      await ready()
      return this.avatars(input?.botIds)
    })
    panels.handle('upload', async (input) => {
      await ready()
      return this.upload(input)
    })
    panels.handle('viewed', async (input) => {
      await ready()
      return this.viewed(input)
    })
    panels.handle('open', async (input) => {
      const press = ++this.presses
      // The page itself opens also to say that nothing can be read.
      await (input?.kind === 'page' ? first : ready())
      return this.open(input, () => press !== this.presses)
    })
    panels.handle('adjust', async (input) => {
      await ready()
      return { undo: await this.adjust(input) }
    })
    panels.handle('undo', async (input) => {
      await ready()
      return { ok: await this.undo(parseUndo(input?.token)) }
    })
    panels.handle('settings', async () => {
      await ready()
      return this.settings
    })
    panels.handle('reset', async () => {
      await first
      await this.reset()
      return { ok: true as const }
    })
    panels.handle('setSettings', async (input) => {
      await ready()
      return this.setSettings(input?.patch)
    })
    panels.handle('refresh', async () => {
      await ready()
      return { ok: await this.refresh() }
    })
    panels.handle('focus', async (input) => {
      await ready()
      return this.focus(input?.workspaceId)
    })
    panels.handle('timeline', async (input) => {
      await ready()
      const day = parseDay(input?.day)
      if (day === null) throw badInput('day')
      if (!this.timeline) throw refuse('unavailable', 'no timeline is kept here')
      this.dayAsked = this.deps.elapsed()
      if (!this.isPlaced()) await this.findPlaces()
      return this.timeline.day(day, this.known(), this.ignored).catch(() => {
        // Its message may name a path.
        throw refuse('unavailable', 'the times could not be read')
      })
    })
    panels.handle('ignore', async (input) => {
      await ready()
      return this.ignore(input)
    })
    panels.handle('forgetTimes', async () => {
      await ready()
      if (this.settings.times !== 'off') throw badInput('forgetTimes while the times are kept')
      if (!this.timeline || !(await this.timeline.forget().catch(() => false))) throw refuse('unavailable', 'the times could not be deleted')
      await this.inTurn(() => this.keepIgnored(new Set()))
      return { ok: true as const }
    })
    orca.commands.register(COMMAND, async () => {
      const press = ++this.presses
      await first
      this.show = null
      // Orca shows a returned text to the owner, so only a failure returns one.
      if (await this.showPage(() => press !== this.presses)) return undefined
      const { cannot, colon, pageFailed } = this.words()
      const found = await this.deps.where()
      return 'missing' in found ? `${this.label()}${colon}${cannot[found.missing].short}` : pageFailed(this.label())
    })
    orca.events.on('agent.status.changed', () => this.onStatusEvent())
    return first.then(() => undefined)
  }

  /** Everything under way has ended. For the tests. */
  async settled(): Promise<void> {
    while (this.reading || this.slowReading) {
      await this.reading
      await this.slowReading
    }
    await this.queue
    await this.timeline?.settled()
  }

  async stop(): Promise<void> {
    this.stopped = true
    await this.queue
    await this.timeline?.stop()
  }

  // ---- Storage ----

  /** One write at a time, each on what the one before left. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work)
    this.queue = result.catch(() => undefined)
    return result
  }

  /**
   * Only inside `inTurn`. `bad`: what is stored makes no sense, and only `reset` can help.
   * `not-read`: Orca or the disk refused, which may pass. Either way nothing is read or shown: a
   * private project would come out. Tried again with every round.
   */
  private async load(): Promise<NonNullable<Backend['lastLoad']>> {
    if (this.loaded) return 'ok'
    const { storage } = this.orca
    let found: NonNullable<Backend['lastLoad']> = 'not-read'
    try {
      const [settings, starts, viewed, page, locale, earlier] = await Promise.all(
        ['settings', 'starts', 'lastViewed', 'pageFolder', 'locale', 'earlierPages'].map((key) => storage.get(key))
      )
      const adjustments = await storage.get('adjustments').catch(() => 'not read')
      const options = parseOptions(await storage.get('timeline').catch(() => null))
      this.ignored = parseIgnored(await storage.get('ignored').catch(() => null))
      let known = parseSettings(settings)
      const nothing = [settings, starts, viewed, page, adjustments].every((value) => (value ?? null) === null)
      if (nothing && (await storageFile(this.deps.env)) === 'none') {
        // Written before anything else, so that settings that are missing later mean damage.
        await storage.set('settings', plain(DEFAULTS))
        known = DEFAULTS
      }
      found = known ? 'ok' : 'bad'
      // Also when the settings are bad: the status bar and a message still have a language.
      if (isSpoken(locale)) this.locale = locale
      if (known) {
        this.settings = known
        this.timeline?.configure(options, known.times === 'on')
        this.state = createOverview(configOf(known), { starts, adjustments }, this.state.version + 1)
        const bot = (viewed as { bot?: unknown } | null | undefined)?.bot
        this.lastViewed = isBotOrNone(bot) ? { bot } : null
        const hidden = (page as { hiddenProject?: unknown } | null | undefined)?.hiddenProject
        this.hiddenProject = typeof hidden === 'string' ? hidden : null
        this.earlierPages = parseEarlierPages(earlier)
        this.loaded = true
      }
    } catch {
      // `not-read`.
    }
    if (found !== 'ok') this.log(found === 'bad' ? 'storage-unreadable' : 'storage-not-read')
    if (found !== this.lastLoad) this.post(['snapshot', 'starts', 'settings', 'adjustments'])
    this.lastLoad = found
    return found
  }

  /** Starts over with what cannot be read, and only with that. */
  private reset(): Promise<void> {
    return this.inTurn(async () => {
      const { storage } = this.orca
      const wasLoaded = this.loaded
      // It may be readable by now: then nothing is lost.
      let found = await this.load()
      if (found === 'bad') {
        await this.store('settings', DEFAULTS)
        found = await this.load()
      }
      if (found !== 'ok') throw refuse('unavailable', 'storage could not be read')
      if (!wasLoaded) {
        this.nextRead = this.deps.now()
        this.tick()
      }
      if (this.state.adjustments) return
      const stored = await storage.get('adjustments').catch(() => {
        throw refuse('unavailable', 'storage could not be read')
      })
      await this.storeAdjustments(parseAdjustments(stored) ?? emptyAdjustments())
    })
  }

  /** "Your changes could not be read": asks storage again with every read, until it answers. */
  private loadAdjustments(): Promise<void> {
    return this.inTurn(async () => {
      if (this.state.adjustments) return
      const adjustments = parseAdjustments(await this.orca.storage.get('adjustments'))
      this.fine('adjustments')
      if (!adjustments) return
      this.state = applyAdjustments(this.state, adjustments)
      this.post(['snapshot', 'adjustments'])
    }).catch(() => this.log('storage-not-read', 'adjustments'))
  }

  /** Only what a restart would miss: most reads bring nothing but another time. */
  private saveStarts(): void {
    void this.inTurn(async () => {
      const starts = storedStarts(this.state.starts)
      const lasting = JSON.stringify(lastingStarts(starts))
      if (lasting === this.startsSaved) return
      // When it fails nobody knows what is there: the next read writes again.
      this.startsSaved = null
      await this.orca.storage.set('starts', plain(starts))
      this.startsSaved = lasting
      this.fine('starts')
    }).catch(() => this.log('storage-not-written', 'starts'))
  }

  private needLoaded(): void {
    if (!this.loaded) throw refuse('unavailable', 'the stored settings could not be read')
  }

  /** Once per change, not once per round. `about` is what failed: it is said again only after it went well once. */
  private log(code: string, about = 'other'): void {
    if (code !== this.said.get(about)) this.orca.log(code)
    this.said.set(about, code)
  }
  private fine(about: string): void {
    this.said.delete(about)
  }

  // ---- Telling the pages ----

  private post(what: ChangedWhat[]): void {
    this.told = this.state.version
    this.orca.panels.post('changed', { run: this.runId, version: this.state.version, what })
    void this.updateStatusBar()
  }

  private words() {
    const { language } = this.settings
    return wordsIn(language === 'follow' ? this.locale : language)
  }

  private label(): string {
    return (this.words().lang === 'en' ? undefined : LABELS_ZH[PLUGIN_LABEL]) ?? PLUGIN_LABEL
  }

  private async updateStatusBar(): Promise<void> {
    const words = this.words()
    const label = this.label()
    const { status, failure, atLeast, blocked } = this.snapshot()
    const isOk = status === 'ok'
    // Pages set this for themselves; here nobody else counts.
    setAtLeast(atLeast)
    // While Orca cannot be read nobody knows how many still need the owner.
    const text = words.statusBar(label, isOk ? blocked.length : 0, unseenOf(this.state.starts))
    setAtLeast(false)
    const tooltip = words.statusBarTip(PLUGIN_NAME, label, isOk || status === 'loading' ? undefined : words.cannot[causeOf(failure)].short)
    // Both: a name of its own reads the same in every language.
    if (text + tooltip === this.statusShown) return
    this.statusShown = text + tooltip
    try {
      await this.orca.host.call('statusBar.update', { id: STATUS_ITEM, text, tooltip })
      this.fine('status-bar')
    } catch {
      // Tried again with the next change.
      this.statusShown = null
      this.log('status-bar-not-updated', 'status-bar')
    }
  }

  private snapshot(): Snapshot {
    if (this.snapshotOf?.state !== this.state) {
      this.snapshotOf = { state: this.state, snapshot: nextSnapshot(this.state, this.snapshotOf) }
    }
    return this.snapshotOf.snapshot
  }

  private project(key: string) {
    return this.snapshot().projects.find((project) => project.key === key)
  }

  private openProjects(): ProjectView[] {
    return this.snapshot().projects.filter((project) => !project.private)
  }

  /** A private project's sessions are not among them. */
  private sessions(): SessionView[] {
    return this.openProjects().flatMap((project) => [...project.active, ...project.done, ...project.unknown])
  }

  // ---- The rhythm ----

  /** Due every second, so that a Mac waking up reads at once. */
  tick(): void {
    if (this.stopped) return
    const now = this.deps.now()
    const elapsed = this.deps.elapsed()
    for (const [id, page] of this.pages) if (elapsed - page.at > PAGE_GONE_MS) this.pages.delete(id)
    // The clock was set back: what was planned may be hours away.
    if (now < this.lastRead) this.nextRead = now
    if (now < this.lastSlow) this.lastSlow = -Infinity
    if (now >= this.nextRead && !this.reading) void this.read()
    this.askSlow(now)
    this.timeline?.tick(() => (this.isPlaced() ? this.known() : null))
  }

  /** With everything closed only what is not known yet is asked for, and only when Orca answers at all. */
  private askSlow(now: number): void {
    const isMissing = this.isAnswered && (!this.state.bots || !this.homesRead)
    if (this.loaded && !this.stopped && !this.slowReading && now - this.lastSlow >= SLOW_MS && (this.pages.size > 0 || isMissing)) void this.readSlow()
  }

  /** Resolves to whether Orca answered. A read under way is joined, never doubled. */
  read(): Promise<boolean> {
    this.reading ??= this.readOnce()
      .catch(() => {
        this.log('read-broke')
        return false
      })
      .finally(() => {
        this.reading = null
        this.readEnded = this.deps.now()
        this.askSlow(this.readEnded)
        if (this.eventWaits) this.bringForward()
      })
    return this.reading
  }

  private async readOnce(): Promise<boolean> {
    const readAt = this.deps.now()
    // The wait after this read, which the model's gap rule relies on: when the last page has just
    // closed, the 10 s planned before still stand, and only the read after them plans 30 s.
    const intervalMs = this.pages.size > 0 ? OPEN_MS : CLOSED_MS
    this.lastRead = readAt
    this.nextRead = readAt + intervalMs
    if (!this.loaded && (await this.inTurn(() => this.load())) !== 'ok') return false
    if (!this.state.adjustments) await this.loadAdjustments()

    const round = ++this.round
    let places = noPlaces()
    const result = withoutPageFolder(await this.reader.worktrees((rows) => (places = placesIn(rows))), this.reader, this.earlierPages)
    if (this.stopped) return false
    const before = this.state.starts
    this.state = applyWorktrees(this.state, result, { round, readAt, intervalMs })
    this.isAnswered = result.status !== 'failed'
    if (result.status === 'failed') this.log(`read-failed ${result.reason} ${result.field ?? ''}`.trim())
    else {
      this.fine('other')
      this.keepPlaces(result.data, places)
      this.isEmpty = result.status === 'complete' && this.places.byKey.size === 0
      this.timeline?.watch([...result.data.flatMap((row) => row.sessions.map((session) => ({
        session: session.key, workspace: this.reader.workspaceIdOf(row.key) ?? '', working: session.mainState === 'working'
      })))], readAt, intervalMs)
      // A new bot has a home nobody has looked into. Once for each: it may have no bot.json.
      const unknown = this.homelessKeys()
      if (this.timeline && this.homesRead && unknown && unknown !== this.homesAsked) {
        this.homesAsked = unknown
        void this.readHomes().catch(() => this.log('homes-not-read', 'homes'))
      }
    }
    this.saveStarts()
    const { starts } = this.state
    const startsMoved = starts.latest.length > 0 || starts.events.length !== before.events.length
    this.post(startsMoved ? ['snapshot', 'starts'] : ['snapshot'])
    return result.status !== 'failed'
  }

  /** Of a private project only which workspaces it has is kept, so that `focus` can say so. */
  private keepPlaces(rows: readonly WorkspaceRow[], places: Places): void {
    this.spots.clear()
    this.here.clear()
    this.near.clear()
    const locked = this.lockedNames()
    const owners = this.state.adjustments?.owners ?? {}
    for (const row of rows) {
      if (!row.key) continue
      const isPrivate = locked.has(row.projectKey)
      if (isPrivate) {
        const chosen = row.sessions.map(({ key }) => (Object.hasOwn(owners, key) ? owners[key]!.value : null))
        for (const bot of [row.ownerBotId, ...chosen]) if (bot !== null) this.near.set(row.projectKey, (this.near.get(row.projectKey) ?? new Set()).add(bot))
      }
      if (isPrivate) places.byKey.get(row.key)?.addresses.clear()
      this.spots.set(row.key, {
        projectKey: row.projectKey,
        ownerBotId: isPrivate ? null : row.ownerBotId,
        sessions: isPrivate ? 0 : row.sessions.length + (row.unready ?? 0)
      })
      const workspace = this.reader.workspaceIdOf(row.key)
      if (workspace === undefined) continue
      for (const { key, name, agent } of row.sessions) {
        if (isPrivate) this.secretHere.set(hashOf(key), `${row.projectKey}::`)
        else {
          if (this.secretHere.size > 0) this.secretHere.delete(hashOf(key))
          this.here.set(key, { name, agent, bot: row.ownerBotId, workspace })
        }
      }
    }
    this.unread = new Map(rows.flatMap(({ home }) => (home && home.unread !== null ? [[home.key, home.unread]] : [])))
    // Bots' homes are not among the rows. Which of them are private is asked later.
    for (const place of places.byKey.values()) if (place.botHome) for (const key of place.addresses.keys()) this.secretHere.set(hashOf(key), place.id)
    this.places = places
    // Orca shows the home of a new bot at once: then the list is asked for now, not in a minute.
    const homes = rows.flatMap(({ home }) => (home ? [home.key] : []))
    this.listedHomes ??= new Set(homes)
    const hasNewBot = homes.some((key) => !this.listedHomes!.has(key))
    if (hasNewBot) this.lastSlow = -Infinity
    this.state = applyNewBot(this.state, hasNewBot)
    this.state = applyUnread(this.state, this.unreadBots())
  }
  private unreadBots(): Record<string, boolean> {
    return Object.fromEntries([...this.homes].flatMap(([bot, home]) => {
      const unread = this.unread.get(this.places.keys.get(home.workspaceId) ?? '')
      return unread === undefined ? [] : [[bot, unread]]
    }))
  }

  /** The private projects by key. Before the bots are read the snapshot has none, so the settings count as well. */
  private lockedNames(): Map<string, string> {
    const locked = new Map(this.settings.privateProjects.map(({ key, name }) => [key, name]))
    for (const project of this.snapshot().projects) if (project.private) locked.set(project.key, project.name)
    return locked
  }

  // ---- What the timeline has to know ----

  /** Without the projects and the homes nobody can say what a session belongs to, or that it is private. */
  private isPlaced(): boolean {
    const { status } = this.snapshot()
    // The adjustments say which bots are only for private projects.
    return this.loaded && this.homesRead && this.state.adjustments !== null && this.places.byKey.size > 0 && (status === 'ok' || status === 'stale')
  }
  /**
   * For a page that asks for a day before that. Every read is news, and with news a page asks for its day again: so
   * this waits for what is being read and asks for what nobody asked for yet, but never sooner than the rhythm would. What
   * needs no command is tried each time.
   */
  private async findPlaces(): Promise<void> {
    const now = this.deps.now()
    if (now - this.lastRead >= OPEN_MS) void this.read()
    await this.reading
    if (now - this.lastSlow >= SLOW_MS) void this.readSlow()
    await this.slowReading
    if (this.loaded && !this.state.adjustments) await this.loadAdjustments()
    if (!this.homesRead) await this.readHomes().catch(() => this.log('homes-not-read', 'homes'))
  }
  private homelessKeys(): string {
    const known = new Set([...this.homes.values()].map((home) => this.places.keys.get(home.workspaceId)))
    return [...this.places.byKey].flatMap(([key, place]) => (place.botHome && !known.has(key) ? [key] : [])).join()
  }
  /** By the rule of the snapshot. */
  private lockedBots(locked: ReadonlyMap<string, string>): Map<string, string> {
    const names = new Map(this.snapshot().bots.map(({ id, name }) => [id, name]))
    return new Map([...privateBots(this.state.adjustments ?? emptyAdjustments(), new Set(locked.keys()))].map((bot) => [bot, names.get(bot) ?? '']))
  }
  private known(locked = this.lockedNames()): Known {
    const projects = new Map(this.openProjects().map((project) => [project.key, project.name]))
    const homes = new Map([...this.homes].map(([bot, home]) => [this.places.keys.get(home.workspaceId), bot]))
    const folders = [...this.homes.values()].map((home) => ({ path: home.path, workspace: home.workspaceId }))
    for (const key of this.spots.keys()) {
      const workspace = this.reader.workspaceIdOf(key)
      if (workspace) folders.push({ path: workspace.slice(workspace.indexOf('::') + 2), workspace })
    }
    // The innermost one: a workspace can be inside another.
    folders.sort((a, b) => b.path.length - a.path.length)
    const owners = this.state.adjustments?.owners ?? {}
    const bots = new Map(this.snapshot().bots.map(({ id, name }) => [id, name]))
    const lockedBots = this.lockedBots(locked)
    const placeOf = (workspace: string): WorkPlace | null => {
      const key = this.places.keys.get(workspace)
      if (homes.has(key) && key !== undefined) return { project: null, bot: homes.get(key)! }
      const end = workspace.indexOf('::')
      const project = workspace.slice(0, Math.max(0, end))
      if (!projects.has(project) && !locked.has(project)) return null
      return { project, bot: key === undefined ? undefined : this.spots.get(key)?.ownerBotId }
    }
    return {
      isSure: this.isPlaced(),
      placeOf,
      workspaceOf: (session) => this.here.get(session)?.workspace ?? this.secretHere.get(hashOf(session)) ?? null,
      secretSessions: [...this.secretHere].flatMap(([hash, workspace]) => {
        const place = placeOf(workspace)
        return place && (place.project === null ? lockedBots.has(place.bot ?? '') : locked.has(place.project)) ? [hash] : []
      }),
      folderOf: (folder) => {
        const found = folders.find(({ path }) => folder === path || folder.startsWith(`${path}/`))
        return found ? { workspace: found.workspace, exact: folder === found.path } : null
      },
      bots,
      projects,
      locked,
      lockedBots,
      near: this.near,
      ...(this.counted ? { counted: this.counted } : {}),
      choices: JSON.stringify([owners, [...this.spots].map(([key, { ownerBotId }]) => [key, ownerBotId]), [...this.homes.keys()]]),
      discreet: new Set(this.snapshot().projects.flatMap((project) => (project.private ? project.responsible : []))),
      sessions: this.here,
      chosen: (session) => {
        const bot = Object.hasOwn(owners, session) ? owners[session]!.value : null
        return bot !== null && bots.has(bot) ? bot : null
      }
    }
  }

  private readSlow(): Promise<void> {
    this.slowReading ??= this.readSlowOnce()
      .catch(() => this.log('bots-read-broke', 'bots'))
      .finally(() => {
        this.slowReading = null
      })
    return this.slowReading
  }

  private async readSlowOnce(): Promise<void> {
    this.lastSlow = this.deps.now()
    const before = this.state.bots
    const homes = this.isAnswered ? new Set([...this.places.byKey].flatMap(([key, place]) => (place.botHome ? [key] : []))) : null
    const result = await this.reader.bots()
    this.listedHomes = homes
    this.state = applyNewBot(this.state, false)
    // The first picture does not wait for the counts: they read "?" for a moment.
    if (!before && result.status !== 'failed') this.applyBots(result, {})
    const listed = result.status === 'failed' ? (before ?? []) : result.data
    const at = this.deps.now()
    const needs = await this.reader.needsYou(listed.map((bot) => bot.id))
    this.counted = { at, by: new Map(Object.entries(needs).flatMap(([bot, count]) => (count.status === 'complete' ? [[bot, count.data] as const] : []))) }
    this.applyBots(result, needs)
    if (result.status === 'failed') this.log(`bots-failed ${result.reason} ${result.field ?? ''}`.trim(), 'bots')
    else this.fine('bots')
    const idsOf = (bots: readonly BotRow[] | null) => (bots ?? []).map((bot) => bot.id).join()
    if (idsOf(before) !== idsOf(this.state.bots)) this.post(['avatars'])
    // Which folders are bot homes comes with the workspaces.
    await this.reading
    await this.readHomes().catch(() => this.log('homes-not-read', 'homes'))
  }

  private applyBots(result: ReadResult<BotRow[]>, needsYou: Record<string, ReadResult<number>>): void {
    if (this.stopped) return
    this.bots = { result, needsYou }
    const next = applyBots(this.state, result, needsYou, ++this.slowRound)
    // The same as a minute ago says nothing about the time of the picture either. Only the timeline has a use for it: it
    // looks for its day with every version.
    const isTold = this.state.version === this.told && !isBotNews(this.state, next)
    if (isTold && this.deps.elapsed() - this.dayAsked > PAGE_GONE_MS) return
    this.state = next
    this.post(['snapshot'])
  }

  /**
   * Which bot home is whose: `bot list` does not say, its bot.json does. Only folders that Orca
   * calls a bot's home are looked into, never another folder of the owner's.
   */
  private async readHomes(): Promise<void> {
    const homes = new Map<string, Home>()
    for (const folder of await listFolders(this.orca.host)) {
      if (!this.places.byKey.get(this.places.keys.get(folder.id) ?? '')?.botHome) continue
      const file = await readBotFile(folder.path)
      if (file && isId(file.id)) homes.set(file.id, { workspaceId: folder.id, path: folder.path, avatar: file.avatar })
    }
    this.fine('homes')
    this.homesRead = this.places.byKey.size > 0 || this.isEmpty
    const changed =
      homes.size !== this.homes.size || [...homes].some(([id, home]) => home.avatar !== this.homes.get(id)?.avatar)
    this.homes = homes
    const before = this.state
    this.state = applyUnread(before, this.unreadBots())
    if (changed || this.state !== before) this.post([...(changed ? ['avatars' as const] : []), ...(this.state === before ? [] : ['snapshot' as const])])
  }

  // ---- By hand ----

  /** Everything at once: sessions, bots, items, the bots' folders and faces, and the times. Whoever presses meanwhile joins it. */
  private refresh(): Promise<boolean> {
    if (this.deps.elapsed() - this.refreshed.at < REFRESH_GAP_MS) return Promise.resolve(this.refreshed.isOk)
    this.refreshing ??= this.refreshOnce()
      .catch(() => false)
      .then((isOk) => {
        this.refreshed = { at: this.deps.elapsed(), isOk }
        this.refreshing = null
        return isOk
      })
    return this.refreshing
  }
  private async refreshOnce(): Promise<boolean> {
    // Each joins the reading that is under way, and the normal rhythm goes on from it.
    const [isOk] = await Promise.all([this.read(), this.readSlow()])
    if (this.stopped) return false
    if (this.isPlaced()) await this.timeline?.refresh(this.known())
    this.pictures.clear()
    // Another version, also when nothing changed: then the time of the data still does.
    this.state = { ...this.state, version: this.state.version + 1 }
    this.post(['snapshot', 'avatars'])
    return isOk
  }

  /** Only while a page is open: with all closed, 30 s are enough for the status bar. */
  private onStatusEvent(): void {
    if (this.pages.size === 0) return
    if (this.reading) this.eventWaits = true
    else {
      this.bringForward()
      this.tick()
    }
  }

  private bringForward(): void {
    this.eventWaits = false
    this.nextRead = Math.min(this.nextRead, this.readEnded + EARLY_GAP_MS)
  }

  // ---- Answers ----

  private hello(input: PluginRequests['hello']['input'], panel: PanelCaller): Hello | Unreadable {
    if ((input?.surface !== 'page' && input?.surface !== 'panel') || typeof input.visible !== 'boolean') {
      throw badInput('hello')
    }
    if (input.locale !== undefined && !isSpoken(input.locale)) throw badInput('locale')
    const pageId = `${panel.contributionId}/${panel.id}`
    let show: Hello['show']
    if (!input.visible) this.pages.delete(pageId)
    else {
      this.pages.set(pageId, { surface: input.surface, at: this.deps.elapsed() })
      // The first page to open does not wait out the 30 s.
      this.nextRead = Math.min(this.nextRead, this.lastRead + OPEN_MS)
      this.tick()
      if (input.surface === 'page' && this.show && this.loaded) {
        show = this.show
        this.show = null
      }
    }
    if (!this.loaded) return UNREADABLE
    if (input.locale) this.hearLocale(input.locale)
    const { version } = this.state
    return { pageId, run: this.runId, version, settings: this.settings, lastViewed: this.lastViewed, ...(show ? { show } : {}) }
  }

  private hearLocale(locale: Spoken): void {
    if (locale === this.locale) return
    this.locale = locale
    void this.updateStatusBar()
    void this.inTurn(() => this.orca.storage.set('locale', locale)).catch(() => this.log('storage-not-written'))
  }

  private async avatars(botIds: unknown): Promise<Record<string, AvatarAnswer>> {
    if (!Array.isArray(botIds) || botIds.length > 200 || !botIds.every(isId)) throw badInput('botIds')
    if (botIds.some((id) => !this.homes.has(id))) await this.readHomes().catch(() => this.log('homes-not-read', 'homes'))
    const answer: Record<string, AvatarAnswer> = {}
    let bytes = 0
    for (const id of new Set<string>(botIds)) {
      const home = this.homes.get(id)
      const picture: AvatarAnswer = home ? await this.picture(home.avatar) : { missing: 'no-home' }
      bytes += JSON.stringify(picture).length
      answer[id] = bytes > AVATARS_BYTES ? { missing: 'too-big' } : picture
    }
    return answer
  }

  /** Read anew for each part: the worker keeps no upload, and never has more than one answer of it in memory. */
  private async upload(input: PluginRequests['upload']['input']): Promise<UploadAnswer> {
    const { bot, code, part } = input ?? {}
    if (!isId(bot) || uploadCode(`upload:${code}`) === null || !isCount(part)) throw badInput('upload')
    if (!this.homes.has(bot)) await this.readHomes().catch(() => this.log('homes-not-read', 'homes'))
    const home = this.homes.get(bot)
    if (!home) return { missing: 'no-home' }
    const found = uploadCode(home.avatar) === code ? await readUpload(home.path, code) : { missing: 'changed' }
    if ('missing' in found) {
      // Perhaps it was replaced a moment ago: then the pages hear of the new one now.
      if (found.missing === 'changed') void this.readHomes().catch(() => this.log('homes-not-read', 'homes'))
      return { missing: found.missing }
    }
    const from = part * UPLOAD_PART
    if (from >= found.png.length) throw badInput('part')
    return { png: Buffer.from(found.png.subarray(from, from + UPLOAD_PART)).toString('base64'), parts: Math.ceil(found.png.length / UPLOAD_PART) }
  }

  private async picture(code: string | null): Promise<AvatarAnswer> {
    const upload = uploadCode(code)
    if (upload) return { upload }
    const kept = this.pictures.get(code ?? '')
    if (kept) return kept
    const found = await this.deps.where()
    const picture = await readPicture(code, 'app' in found ? found.app : null)
    if ('svg' in picture) this.pictures.set(code ?? '', picture)
    return picture
  }

  private async viewed(input: { bot: string | null; upTo: number } | { all: true; upTo: number }): Promise<{ ok: true }> {
    const all = input && 'all' in input
    if (!isCount(input?.upTo) || (all ? input.all !== true : !isBotOrNone(input.bot))) throw badInput('viewed')
    const before = this.state
    const next = all ? markAllViewed(before, input.upTo) : markViewed(before, input.bot, input.upTo)
    // Nothing is drawn yet, so nothing was looked at.
    if (next === before) return { ok: true }
    if (unseenOf(next.starts) !== unseenOf(before.starts)) {
      this.state = next
      this.saveStarts()
      this.post(['snapshot', 'starts'])
    }
    if (!all && this.lastViewed?.bot !== input.bot) {
      const viewed = { bot: input.bot }
      this.lastViewed = viewed
      await this.inTurn(() => this.orca.storage.set('lastViewed', viewed)).catch(() => this.log('storage-not-written'))
    }
    return { ok: true }
  }

  /** Stored first, and only then shown, like every change. */
  private ignore(input: PluginRequests['ignore']['input']): Promise<{ ok: true }> {
    const { item, since, on } = input ?? {}
    if (!isCount(item) || !isCount(since) || typeof on !== 'boolean') throw badInput('ignore')
    return this.inTurn(async () => {
      const ignored = new Map(this.ignored)
      ignored.delete(item)
      if (on) ignored.set(item, since)
      const kept = [...ignored].slice(-MAX_IGNORED)
      await this.store('ignored', kept)
      this.ignored = new Map(kept)
      this.state = { ...this.state, version: this.state.version + 1 }
      this.post(['snapshot'])
      return { ok: true as const }
    })
  }

  /** Only inside `inTurn`. An entry says when an item began to wait: it goes like the times themselves. */
  private async keepIgnored(items: ReadonlySet<number>): Promise<void> {
    const kept = [...this.ignored].filter(([item]) => items.has(item))
    if (kept.length === this.ignored.size) return
    // Stored first: when that fails they are still here, and the next try does not think they are gone.
    await this.store('ignored', kept)
    this.ignored = new Map(kept)
    this.state = { ...this.state, version: this.state.version + 1 }
    this.post(['snapshot'])
  }

  private focus(workspaceId: unknown): FocusAnswer {
    if (workspaceId !== null && typeof workspaceId !== 'string') throw badInput('workspaceId')
    if (workspaceId === null) return { kind: 'none' }
    for (const [bot, home] of this.homes) if (home.workspaceId === workspaceId) return { kind: 'bot', bot }
    const key = this.places.keys.get(workspaceId)
    const spot = key === undefined ? undefined : this.spots.get(key)
    const project = spot && this.project(spot.projectKey)
    if (!spot || !project) return { kind: 'none' }
    if (project.private) return { kind: 'private', project: project.key }

    const here = this.sessions().filter((session) => session.workspaceKey === key)
    const owners = new Set(here.map((session) => session.owner?.botId ?? null))
    if (here.length === 0 && this.snapshot().bots.some((bot) => bot.id === spot.ownerBotId)) owners.add(spot.ownerBotId)
    const [bot = null] = owners.size === 1 ? owners : []
    const [only] = here.length === 1 && spot.sessions === 1 ? here : []
    return { kind: 'project', project: project.key, bot, session: only?.key ?? null }
  }

  // ---- After a press ----

  /** `isOld`: a newer press came, so this one must not pull the owner away from it. */
  private async open(input: OpenInput, isOld: () => boolean): Promise<OpenAnswer> {
    if (input?.kind === 'page') {
      if (!isBotOrNone(input.bot)) throw badInput('open')
      const show = { bot: input.bot }
      this.show = show
      if (!(await this.showPage(isOld))) {
        if (this.show === show) this.show = null
        return { ok: false, why: 'failed' }
      }
      // An open page is only revealed and would not say hello by itself. A new one does.
      if (this.show === show) this.post(['show'])
      return { ok: true }
    }
    const { kind, key } = input ?? {}
    if (!isId(key) || (kind !== 'bot' && kind !== 'session' && kind !== 'workspace')) throw badInput('open')

    // Orca may have closed it since the last read, so it is looked up again first.
    const place = kind === 'bot' ? await this.findHome(key) : await this.findPlace(kind, key)
    if (isOld()) return { ok: true }
    if (typeof place === 'string') return { ok: false, why: place }
    const { host } = this.orca
    return kind === 'session' ? openSession(host, place, key, isOld) : openPlace(host, place.id)
  }

  /** `gone` only when everything was read and it is not there; before that nobody can say. */
  private async findPlace(kind: 'session' | 'workspace', key: string): Promise<Place | 'gone' | 'failed'> {
    if (!(await this.read())) return 'failed'
    if (!this.state.bots) await this.readSlow()
    const snapshot = this.snapshot()
    const spaceKey =
      kind === 'session'
        ? this.sessions().find((session) => session.key === key)?.workspaceKey
        : this.openProjects().flatMap((project) => project.workspaces).find((space) => space.key === key)?.key
    const place = spaceKey === undefined ? undefined : this.places.byKey.get(spaceKey)
    return place ?? (snapshot.status === 'ok' && !snapshot.atLeast ? 'gone' : 'failed')
  }

  private async findHome(bot: string): Promise<Place | 'gone' | 'failed'> {
    // Which folders are bot homes comes with the workspaces.
    if (this.places.byKey.size === 0 && !(await this.read())) return 'failed'
    if (!(await this.readHomes().then(() => true, () => false))) return 'failed'
    const home = this.homes.get(bot)
    if (home) return { id: home.workspaceId, botHome: true, addresses: new Map() }
    await this.readSlow()
    const { bots, botsComplete } = this.state
    return botsComplete && !bots?.some((each) => each.id === bot) ? 'gone' : 'failed'
  }

  private async showPage(isOld: () => boolean): Promise<boolean> {
    const { run, env, where } = this.deps
    const { host, storage } = this.orca
    try {
      // Orca makes the plugin's folder with the first write, and the newest one is taken as ours.
      // Never over storage that could not be read.
      if (this.loaded) await this.inTurn(() => storage.set('settings', plain(this.settings))).catch(() => undefined)
      const { opened, hiddenProject } = await openPage({ host, run, where, env, isOld, hiddenProject: this.hiddenProject })
      if (this.loaded && hiddenProject !== this.hiddenProject) {
        this.hiddenProject = hiddenProject
        await this.inTurn(() => storage.set('pageFolder', { hiddenProject })).catch(() => this.log('storage-not-written'))
      }
      if (opened) return true
    } catch {
      // Its message may name a path.
    }
    this.log('page-not-opened')
    return false
  }

  // ---- The owner's adjustments and settings ----

  private changeOf({ op, key, bot }: AdjustInput): Change {
    if (!isId(key)) throw badInput('key')
    const entries = this.state.adjustments
    if (op === 'assign' || op === 'auto') {
      const listed = this.sessions().some((session) => session.key === key)
      if (op === 'auto') {
        if (!listed && !Object.hasOwn(entries?.owners ?? {}, key)) throw badInput('key')
        return { kind: 'owner', key, botId: null }
      }
      if (!listed) throw badInput('key')
      if (!isId(bot) || !this.snapshot().bots.some((each) => each.id === bot)) throw badInput('bot')
      return { kind: 'owner', key, botId: bot }
    }
    if (op === 'duty' || op === 'offDuty') {
      if (!isId(bot)) throw badInput('bot')
      // What was once chosen can be ended when the bot or the project is gone.
      const stored = op === 'offDuty' && Object.hasOwn(entries?.duty ?? {}, dutyKey(key, bot))
      if (!stored && !this.project(key)) throw badInput('key')
      if (!stored && !this.snapshot().bots.some((each) => each.id === bot)) throw badInput('bot')
      return { kind: 'duty', key, botId: bot, on: op === 'duty' }
    }
    const kind = op === 'hide' || op === 'show' ? 'hidden' : op === 'pin' || op === 'unpin' ? 'pinned' : null
    if (!kind) throw badInput('op')
    if (!this.project(key) && !Object.hasOwn(entries?.[kind] ?? {}, key)) throw badInput('key')
    return { kind, key, on: op === 'hide' || op === 'pin' }
  }

  /** Refuses while they could not be read: a write then would replace what is stored. */
  private adjustments(): NonNullable<Overview['adjustments']> {
    if (!this.state.adjustments) throw refuse('unavailable', 'the stored adjustments could not be read')
    return this.state.adjustments
  }

  private adjust(input: AdjustInput): Promise<string> {
    return this.inTurn(async () => {
      const { adjustments, undo } = adjust(this.adjustments(), this.changeOf(input ?? {}))
      await this.storeAdjustments(adjustments)
      return JSON.stringify(undo)
    })
  }

  private undo(undo: Undo): Promise<boolean> {
    return this.inTurn(async () => {
      const { adjustments, undone } = undoAdjustment(this.adjustments(), undo)
      if (undone) await this.storeAdjustments(adjustments)
      return undone
    })
  }

  /** Only inside `inTurn`. The pages hear of it once it is stored. */
  private async storeAdjustments(adjustments: NonNullable<Overview['adjustments']>): Promise<void> {
    await this.store('adjustments', adjustments)
    const before = this.lockedBots(this.lockedNames())
    const duties = (all: Overview['adjustments']) => all?.duty ?? {}
    const touched = Object.entries(duties(adjustments)).flatMap(([key, { version }]) => (duties(this.state.adjustments)[key]?.version === version ? [] : [key.split('|')[1]!]))
    this.state = applyAdjustments(this.state, adjustments)
    const known = this.known()
    // Also one that was not private a moment ago: the files may still say so.
    const opened = [...new Set([...before.keys(), ...touched])].filter((bot) => !known.lockedBots.has(bot))
    if ([...known.lockedBots.keys()].some((bot) => !before.has(bot))) await this.keepIgnored(this.timeline?.openItems(known, this.ignored.keys()) ?? new Set()).catch(() => undefined)
    if (touched.length > 0) void this.timeline?.setLocked(known, opened)
    this.post(['snapshot', 'adjustments'])
  }

  private async store(key: string, value: unknown): Promise<void> {
    try {
      await this.orca.storage.set(key, plain(value))
    } catch {
      this.log('storage-not-written')
      throw refuse('unavailable', 'the change could not be stored')
    }
  }

  private setSettings(patch: unknown): Promise<Settings> {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) throw badInput('patch')
    for (const [name, value] of Object.entries(patch)) if (!isSetting(name, value)) throw badInput(`setting ${name.slice(0, 40)}`)
    return this.inTurn(async () => {
      const before = this.settings
      const next: Settings = { ...before, ...(patch as Partial<Settings>) }
      next.privateProjects = next.privateProjects.map(({ key, name }) => ({
        key,
        // Orca's own name, not the page's: it still finds the project when the key is gone.
        name: this.project(key)?.name ?? before.privateProjects.find((entry) => entry.key === key)?.name ?? cleanLabel(name)
      }))
      await this.store('settings', next)
      const locked = this.lockedNames()
      const botsBefore = this.lockedBots(locked)
      this.settings = next
      this.timeline?.switch(next.times === 'on')
      // If the file was damaged meanwhile, this write began a new one: they must not be missing in it.
      const { adjustments } = this.state
      if (adjustments) await this.store('adjustments', adjustments).catch(() => undefined)
      this.startsSaved = null
      this.saveStarts()
      const list = (settings: Settings) => JSON.stringify(settings.privateProjects)
      if (list(before) !== list(next)) {
        this.lockAgain()
        const opened = before.privateProjects.flatMap(({ key }) => (next.privateProjects.some((entry) => entry.key === key) ? [] : [key]))
        for (const key of opened) locked.delete(key)
        for (const { key, name } of next.privateProjects) locked.set(key, name)
        this.secretHere.clear()
        // The last reading had these as open ones. The next one knows better.
        this.near = new Map()
        const known = this.known(locked)
        const isNew = next.privateProjects.some(({ key }) => !before.privateProjects.some((entry) => entry.key === key))
        if (isNew) await this.keepIgnored(this.timeline?.openItems(known, this.ignored.keys()) ?? new Set()).catch(() => undefined)
        void this.timeline?.setLocked(known, [...opened, ...[...botsBefore.keys()].filter((bot) => !known.lockedBots.has(bot))])
      }
      else this.state = { ...this.state, config: configOf(next), version: this.state.version + 1 }
      this.post(before.mainBot === next.mainBot && list(before) === list(next) ? ['settings'] : ['settings', 'snapshot', 'starts'])
      return next
    })
  }

  /**
   * Other projects are private now. What was read is dropped and read again: the pages say "Loading"
   * for a moment, and nothing of a project that has just been locked is left in memory.
   */
  private lockAgain(): void {
    const { starts, adjustments, version } = this.state
    this.state = createOverview(
      configOf(this.settings),
      // The baseline names sessions of what is private now: the next read makes a new one.
      { starts: { ...storedStarts(starts), baseline: null }, adjustments: adjustments ?? 'not read' },
      version + 1
    )
    this.snapshotOf = null
    if (this.bots) this.state = applyBots(this.state, this.bots.result, this.bots.needsYou, ++this.slowRound)
    this.places = noPlaces()
    this.spots.clear()
    this.here.clear()
    this.saveStarts()
    this.nextRead = this.deps.now()
    this.tick()
  }
}

/** Storage and answers take JSON only; this also drops anything that is not. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value))

/** The page's own folder is a workspace to Orca, but nothing the owner works in. */
export function withoutPageFolder(result: ReadResult<WorkspaceRow[]>, reader: Reader, earlier: readonly string[] = []): ReadResult<WorkspaceRow[]> {
  if (result.status === 'failed') return result
  return { ...result, data: result.data.filter((row) => !isPageFolder(reader.workspaceIdOf(row.key) ?? '', earlier)) }
}

// ---- Orca starts and stops it ----

let stop: (() => Promise<void>) | null = null

export async function begin(orca: OrcaWorkerApi, deps: Deps): Promise<Backend> {
  const backend = new Backend(orca, deps)
  let timer: ReturnType<typeof setInterval> | undefined
  stop = async () => {
    clearInterval(timer)
    await backend.stop()
  }
  await backend.start()
  if (deps.timer) {
    timer = setInterval(() => backend.tick(), 1000)
    backend.tick()
  }
  return backend
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const { env, platform, execPath } = process
  const folder = platform === 'darwin' ? timelineFolder(env) : null
  await begin(orca, {
    run, env, now: Date.now, elapsed: () => performance.now(), where: () => findOrca(platform, execPath, placesFor(env.HOME)), timer: true, timeline: folder === null ? null : { folder }
  })
}

export async function deactivate(): Promise<void> {
  await stop?.()
}
