// Keeps the times: looks into Orca once a minute, writes what has ended, and puts one day together when a
// page asks. Orca deletes a session's times with its workspace; what stands in the files stays.
//
// Private projects: which they are is asked anew with every step. Of their sessions only a count leaves
// `sort`, and what was written before a project became private is taken out of the files.
import { readFile } from 'node:fs/promises'
import { cleanLabel } from '../model.ts'
import { hashOf } from '../read.ts'
import type { SourceName, Span, TimelineDay } from '../protocol.ts'
import { buildDay, oneEach, type DayInput, type Giver, type GiversOf, type LinkedWork, type OpenDispatch, type OpenWait, type OwnerOf, type RunningTurn } from './day.ts'
import { boundsOf, dayOf, daysOf, isTime, moveDay, VERSION, type DispatchLine, type Line, type SpanLine, type TurnLine, type WaitLine } from './lines.ts'
import { isWhole, OrcaTimes, type Dispatch, type Turn, type Wait, type Work } from './orca.ts'
import type { Sqlite } from './sqlite.ts'
import { Worked } from './worked.ts'
import { Damaged, nearTo, Store, usedOn, type About, type Append } from './store.ts'

/** The regular look. Nobody has to be there for it. */
export const LOOK_MS = 60_000
/** With somebody looking at today, a look may be this old. */
const FRESH_MS = 10_000
export const KEPT_IN_DETAIL = 90
const IMPORT_BYTES = 50_000_000
/** A command that counts takes so long at most: what ended meanwhile may be in its number. */
const COUNT_MS = 5_000
/** So long an item that is over is remembered, for a count from before. */
const LATELY_MS = 5 * 60_000
/** Today, the day before, and one that somebody looks at. */
const KEPT_BUILT = 3
const DAY_MS = 86_400_000
const SOURCES: readonly SourceName[] = ['turns', 'terminals', 'dispatches', 'items']

/** What the map knows, by Orca's own ids. */
export interface Known {
  /** The settings, the map and the homes were all read: what is private is all in here. */
  isSure: boolean
  /**
   * What a workspace is, from Orca's id for it, also of one that is gone. `null`: not known, or neither a
   * project's nor a bot's.
   */
  placeOf(workspace: string): Place | null
  /** Where the map has this session, or had it when it is in a private project. */
  workspaceOf(session: string): string | null
  /** Hashes (`hashOf`) of the sessions the map has, or had, in a private project or a private bot's home. */
  secretSessions: Iterable<string>
  /** The innermost workspace this folder is in, and whether it is that very folder. */
  folderOf(folder: string): { workspace: string; exact: boolean } | null
  bots: ReadonlyMap<string, string>
  /** Not the private ones. */
  projects: ReadonlyMap<string, string>
  /** Private ones by key, with their names. */
  locked: ReadonlyMap<string, string>
  /** Bots that are responsible for private projects only, by id: private as a whole. */
  lockedBots: ReadonlyMap<string, string>
  /** Bots that are responsible for a private project among others: the titles of their items stay hidden. */
  discreet: ReadonlySet<string>
  /** By bot: how many items Orca's own command counts as waiting for the owner, and when it was asked. */
  counted?: { at: number; by: ReadonlyMap<string, number> }
  /** By private project: the bots that have a session or a workspace in it now. */
  near: ReadonlyMap<string, ReadonlySet<string>>
  /** By session, of those in Orca now, without the private ones. */
  sessions: ReadonlyMap<string, { name: string; agent: string; bot: string | null }>
  /** The owner's word on whose a session is. */
  chosen(session: string): string | null
  /** Another one with every change of these. */
  choices?: string
}
export interface Place {
  /** `null`: a bot's own home. */
  project: string | null
  /** `undefined`: gone from Orca, so that only its record of who made it can say. */
  bot: string | null | undefined
}
export interface Seen {
  session: string
  workspace: string
  working: boolean
}

export interface TimelineOptions {
  /** A file of earlier turns to take in at the start: see `imported`. */
  import: string | null
  /** Days in detail. */
  days: number
}
export interface TimelineDeps {
  /** Where the files are. */
  folder: string
  /** Orca's data folder. */
  orca: string
  now: () => number
  elapsed: () => number
  /** Codes and field names only. */
  log: (code: string) => void
  sqlite: () => Promise<Sqlite | null>
  write?: Append
}

/** Of the plugin's storage. Not shown anywhere: whoever needs it writes it there. */
export function parseOptions(stored: unknown): TimelineOptions {
  const found = (typeof stored === 'object' && stored !== null ? stored : {}) as { import?: unknown; days?: unknown }
  return {
    import: typeof found.import === 'string' && found.import.startsWith('/') ? found.import : null,
    days: Number.isSafeInteger(found.days) && (found.days as number) >= 1 ? (found.days as number) : KEPT_IN_DETAIL
  }
}

export class Timeline {
  private readonly deps: TimelineDeps
  private readonly store: Store
  private options: TimelineOptions = { import: null, days: KEPT_IN_DETAIL }
  private known: Known | null = null
  /** The switch in the gear. Off: nothing is read or added, only what has to go still goes. */
  private isOn = true
  private sqlite: Sqlite | null | undefined
  private orca: OrcaTimes | null = null

  private turn: Promise<unknown> = Promise.resolve()
  private lastLook = -Infinity
  private lastLookNow = 0
  private latestNow = 0
  /** The last look that really read Orca: the regular one does not while another plugin writes. */
  private lastRead = -Infinity
  /** Found, and not in a file yet: another copy of the plugin writes, or the disk is full. */
  private waiting = new Map<string, Line[]>()
  /** Work handed out to a session of which nobody knows yet what it is. */
  private unplaced: Dispatch[] = []
  /** What an item waited, while nobody knows whether its work was in a private project. */
  private unplacedWaits: Wait[] = []
  /** The lines of an item, for when its work turns out to be private, or is handed out only later. */
  private readonly waitLines = new Map<number, WaitLine[]>()
  /** Lines to take out of a day, by item. */
  private readonly toDrop = new Map<string, Set<number>>()
  /**
   * Of items that were shown, `null` for none: a day that is over asks Orca for them only once, though a page
   * asks for it with every reading of the map. Only here, never in a file.
   */
  private readonly titles = new Map<number, string | null>()
  private running: { turns: RunningTurn[]; dispatches: OpenDispatch[]; waits: OpenWait[] } = { turns: [], dispatches: [], waits: [] }
  /** The last turn of each session in a project, for when its name changes. */
  private readonly latest = new Map<string, TurnLine>()
  private readonly owners = new Map<string, string | null>()
  /** Every item that waits, whatever it is about: only to count those that are not shown. And those that did a moment ago. */
  private waits: { open: readonly Wait[]; over: readonly Wait[]; at: number } = { open: [], over: [], at: 0 }
  /** By bot: how many more Orca counts than its records say. */
  private uncounted: ReadonlyMap<string, number> = new Map()
  /** Goes up with everything that can change a day. See `built`. */
  private news = 0
  /** Days as they were built, while nothing new was found and the minute is the same. */
  private readonly built = new Map<string, { key: string; day: TimelineDay }>()
  /** When each session worked, also days ago: for the items its work belongs to. */
  private readonly worked = new Worked()
  /** Hashes of sessions by day and private project or bot, only to count them. */
  private readonly hidden = new Map<string, Map<string, Set<string>>>()
  /** What the map saw at work, for sessions no source has times of. */
  private readonly watched = new Map<string, { workspace: string; start: number; last: number }>()
  private lastWatch = { at: 0, wait: 0 }
  private foldedOn = ''
  private isImported = false
  private keptSince: number | null = null
  private readonly said = new Map<string, string>()
  private stopped = false

  constructor(deps: TimelineDeps) {
    this.deps = deps
    this.store = new Store(deps.folder, deps.write)
  }

  /** One thing at a time. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.turn.then(work)
    this.turn = result.catch(() => undefined)
    return result
  }
  /** Everything under way has ended. For the tests. */
  settled = async (): Promise<void> => void (await this.turn)
  async stop(): Promise<void> {
    this.stopped = true
    await this.turn
    this.store.release()
  }

  /** Before the first `tick`. */
  configure(options: TimelineOptions, isOn = true): void {
    this.options = options
    this.isOn = isOn
  }
  /** What waited to be written goes too when it is switched off. Switched on again it begins with what Orca has. */
  switch(isOn: boolean): void {
    if (isOn === this.isOn) return
    this.isOn = isOn
    this.startOver()
    if (!isOn) void this.inTurn(async () => this.store.release())
  }
  /** Deletes the files. `false`: another copy of the plugin writes them. */
  forget(): Promise<boolean> {
    return this.inTurn(async () => {
      this.sqlite ??= await this.deps.sqlite()
      if (!(await this.store.exists())) return true
      if (this.sqlite && !(await this.store.hold(this.sqlite))) return false
      await this.store.clear()
      this.keptSince = null
      this.recorded = new Set()
      return true
    })
  }
  /** Reads everything again with the next look. What the files have already stays as it is there. */
  private startOver(): void {
    this.news++
    this.waits = { open: [], over: [], at: 0 }
    this.uncounted = new Map()
    this.waiting.clear()
    this.unplaced = []
    this.unplacedWaits = []
    this.secretWaits = []
    this.waitLines.clear()
    this.titles.clear()
    this.running = { turns: [], dispatches: [], waits: [] }
    this.hidden.clear()
    this.latest.clear()
    this.worked.clear()
    this.nearNow.clear()
    this.watched.clear()
    this.unwatched = []
    this.orca = null
    this.isImported = false
    this.foldedOn = ''
    this.lastLook = -Infinity
    this.lastRead = -Infinity
  }

  /** Once a second. `read`: what the last reading of the map says, `null` before there is one. */
  tick(read: () => Known | null): void {
    if (this.stopped) return
    const { now, elapsed } = this.deps
    // The clock may be set, and it alone goes on while the Mac sleeps.
    const passed = Math.max(elapsed() - this.lastLook, Math.abs(now() - this.lastLookNow))
    if (passed < LOOK_MS) return
    // Switched off and tidied today: there is nothing to do before tomorrow.
    if (!this.isOn && this.foldedOn === dayOf(now())) return this.stamp()
    const known = read()
    if (!known) return
    this.known = known
    this.stamp()
    if (!this.isOn) return void this.tidyOnly(known)
    void this.inTurn(() => this.look(known, false)).catch(() => this.say('look', 'timeline-broke'))
  }
  /** Now, for a press. A look that is under way, or waits for its turn, is this one. */
  refresh(known: Known): Promise<void> {
    const asked = this.deps.elapsed()
    this.known = known
    return this.inTurn(async () => {
      if (this.lastRead >= asked) return
      this.stamp()
      await this.look(known, true)
    }).catch(() => this.say('look', 'timeline-broke'))
  }
  private stamp(): void {
    this.lastLook = this.deps.elapsed()
    this.lastLookNow = this.deps.now()
  }

  /** Each reading of the map, `wait` ms before the next: it stands in where Orca's own records say nothing. */
  watch(sessions: readonly Seen[], at: number, wait: number): void {
    if (!this.isOn) return
    const working = new Map(sessions.filter((each) => each.working).map((each) => [each.session, each.workspace]))
    const gap = at - this.lastWatch.at
    const isNext = gap >= 0 && gap <= 2 * this.lastWatch.wait
    for (const [session, seen] of this.watched) {
      if (isNext && working.has(session)) continue
      this.watched.delete(session)
      if (seen.last > seen.start && !this.orca?.covers(session)) this.unwatched.push(watchedTurn(session, seen, seen.last))
    }
    for (const [session, workspace] of working) {
      const seen = this.watched.get(session)
      if (seen) seen.last = at
      else this.watched.set(session, { workspace, start: at, last: at })
    }
    this.lastWatch = { at, wait }
  }
  private unwatched: Turn[] = []

  /** One line per change, not one per look. */
  private say(about: string, code: string | null): void {
    if (this.said.get(about) === (code ?? undefined)) return
    if (code) this.said.set(about, code)
    else this.said.delete(about)
    if (code) this.deps.log(code)
  }

  // ---- A look into Orca ----

  private async look(known: Known, isAsked: boolean): Promise<void> {
    if (this.stopped || !this.isOn) return
    this.sqlite ??= await this.deps.sqlite()
    const { sqlite } = this
    if (!sqlite) return this.say('sqlite', 'timeline-off no node:sqlite')
    const isWriter = await this.store.hold(sqlite).catch(() => null)
    this.say('writer', isWriter === null ? 'timeline-folder-not-usable' : isWriter ? null : 'timeline-written-by-another-plugin')
    // The other one looks already.
    if (!isWriter && !isAsked) return
    // The files are gone, or the clock was far ahead and what is of now was too old to keep.
    const isBack = this.deps.now() < this.latestNow - DAY_MS
    this.latestNow = this.deps.now()
    if (this.store.wasLost() || isBack) {
      this.startOver()
      this.stamp()
    }
    // Nobody can say what is private: nothing is even read then.
    const about = await this.about(known, isWriter === true).catch(() => null)
    if (!about) return this.say('prepare', 'timeline-about-not-read')
    const isReady = await this.tidy(known, isWriter === true, about).then(() => true, () => false)
    if (!isReady) this.say('prepare', 'timeline-not-tidied')

    const orca = (this.orca ??= new OrcaTimes({
      sqlite,
      folder: this.deps.orca,
      now: this.deps.now,
      isKnown: (workspace) => this.known?.placeOf(workspace) != null,
      isNamed: (workspace) => this.known?.placeOf(workspace)?.project != null && !this.isSecretPlace(workspace),
      workspaceOf: this.terminalPlace,
      mapName: (session) => this.known?.sessions.get(session)?.name ?? ''
    }))
    for (const hash of known.secretSessions) if (!this.sessions.has(hash)) this.setSession(hash, null)
    const found = await orca.look()
    // Switched off, or another project is private now: all of it is read again, if at all.
    if (this.orca !== orca) return
    this.lastRead = this.deps.elapsed()
    for (const name of SOURCES) {
      const state = orca.states[name]
      this.say(name, state.state === 'changed' ? `timeline-off ${name}: ${state.field}` : state.state === 'not-read' ? `timeline-not-read ${name}` : null)
    }

    this.followChats(orca)
    // Not read this time, it may be the next: the sums can wait.
    const isKnown = orca.states.turns.state !== 'not-read' && orca.states.dispatches.state !== 'not-read'
    if (isReady) this.say('prepare', isWriter !== true || !isKnown || (await this.sumUp().then(() => true, () => false)) ? null : 'timeline-not-tidied')
    const turns = [...found.turns, ...this.unwatched.splice(0), ...(this.isImported ? [] : await this.imported())]
    this.isImported = true
    const lines = [...this.sort(turns, found.dispatches, found.waits)]
    const before = JSON.stringify([this.running, this.waits.open])
    this.running = this.sortRunning(found.running)
    const readAt = this.deps.now()
    this.waits = { open: found.running.waits, over: [...this.waits.over, ...found.waits].filter(({ end }) => end !== null && end > readAt - LATELY_MS), at: readAt }
    if (orca.isOther || JSON.stringify([this.running, this.waits.open]) !== before) this.news++
    this.countWaits(known)
    // A session gets its name when its first turn is over, or another one later. Not when it is in another
    // project by now, which may be a private one.
    for (const line of this.latest.values()) {
      const name = this.nameOf(line.session)
      const workspace = orca.workspaceOfChat(line.session)
      const project = workspace === undefined ? undefined : this.known?.placeOf(workspace)?.project
      if (name && name !== line.name && project === line.project && !this.isLocked(line.project!)) lines.push({ ...line, name })
    }
    if (lines.length > 0) this.news++
    for (const line of lines) {
      const days = this.keptDays(line)
      for (const day of days) this.queue(day, line)
      if (line.kind === 'wait') this.waitLines.set(line.item, [...(this.waitLines.get(line.item) ?? []), line])
      if (line.kind === 'turn') this.worked.add(line)
      if (line.kind === 'dispatch') this.worked.give(line)
      if (line.kind === 'turn' && line.project !== null) this.latest.set(line.session, line)
    }
    // Its work was handed out only after it had waited: to a private project, or to one the line has to name.
    for (const [item, all] of this.waitLines) {
      const from = this.workPlaces(item)
      if (from === 'private') this.dropWaits(item, all)
      else if (from !== 'unknown' && from.some((key) => !all[0]?.from?.includes(key))) {
        const named = all.map((line) => ({ ...line, from }))
        this.waitLines.set(item, named)
        for (const line of named) for (const day of this.keptDays(line)) this.queue(day, line)
      }
    }
    this.count()

    const at = this.deps.now()
    const off = this.off()
    // Without the turns, the map stands in. When it does not read either, nobody looked.
    const isRead = isWhole(orca.states.turns) || (orca.states.turns.state === 'changed' && at - this.lastWatch.at <= 2 * this.lastWatch.wait)
    if (isWriter && isRead) this.queue(dayOf(at), { v: VERSION, kind: 'read', at, ...(off.length > 0 ? { off } : {}) })
    if (isWriter) await this.write(at)
  }
  private off = (): SourceName[] => (this.orca ? SOURCES.filter((name) => !isWhole(this.orca!.states[name])) : [...SOURCES])

  /**
   * about.json, or a new one when it is damaged. What it said is lost, so everything that is private by the settings
   * goes out of the files as if it had just become so, with what this one still knows of the old file.
   */
  private async about(known: Known, isWriter: boolean): Promise<About> {
    try {
      return await this.store.about()
    } catch (error) {
      if (!(error instanceof Damaged) || !isWriter || !known.isSure) throw error
      const secret = [...new Set([...this.recorded, ...known.locked.keys(), ...known.lockedBots.keys()])].filter((key) => !this.opened.has(key))
      const about = await this.store.mend(this.sqlite!, {
        private: secret, toHide: secret, sessions: Object.fromEntries(this.sessions), near: this.near, ...(this.keptSince === null ? {} : { since: this.keptSince })
      })
      this.deps.log('timeline-about-damaged')
      // The day it runs on has to be noted again.
      this.foldedOn = ''
      return about
    }
  }

  /** What the files must be before anything is added. `read`: about.json, when it was read just now. */
  private async tidy(known: Known, isWriter: boolean, read?: About): Promise<void> {
    const sqlite = this.sqlite!
    let about = read ?? (await this.about(known, isWriter))
    // Also when the rest fails: what another copy keeps private is private here at once.
    this.keep(about)
    const isStill = (key: string) => known.locked.has(key) || known.lockedBots.has(key)
    const near = Object.fromEntries([...known.near].map(([key, bots]) => [key, [...bots]]))
    const addedTo = (to: About) => [...known.locked.keys(), ...known.lockedBots.keys()].filter((key) => !to.private.includes(key))
    // First what is private now, and only then the files: whoever is interrupted before the end begins again.
    if (this.opened.size > 0 || addedTo(about).length > 0 || isNearNew(about, near)) {
      about = await this.store.changeAbout(sqlite, (now) => {
        const goes = (key: string) => this.opened.has(key) && !isStill(key)
        const added = addedTo(now)
        const [kept, toHide] = [now.private, now.toHide].map((list) => list.filter((key) => !goes(key))) as [string[], string[]]
        return {
          ...now, private: [...kept, ...added], toHide: [...new Set([...toHide, ...added])],
          opened: [...new Set([...now.opened, ...this.opened])].filter((key) => !isStill(key)),
          near: nearTo(Object.fromEntries(Object.entries(now.near).filter(([key]) => !goes(key))), near)
        }
      })
      this.opened.clear()
    }
    this.keep(about)
    this.openedNow = new Set(about.opened)
    for (const [hash, since] of Object.entries(about.sessions)) if (!this.sessions.has(hash) && !this.openSessions.has(hash)) this.sessions.set(hash, since)
    if (!isWriter) return
    await this.store.finishFold()
    if (about.toHide.length > 0) {
      const hidden = new Set(about.toHide)
      const found = await this.store.hide(hidden)
      // Another copy may have added something meanwhile: that stays.
      this.keep(await this.store.changeAbout(sqlite, (now) => ({ ...now, toHide: now.toHide.filter((key) => !hidden.has(key)), near: nearTo(now.near, found) })))
    }
  }
  /**
   * Once a day the old days become sums. Those are for good: so only after a look into Orca, which may say more of who
   * handed work out than the files do. Switched off there is none, and the files have to do.
   */
  private async sumUp(): Promise<void> {
    const sqlite = this.sqlite!
    const today = dayOf(this.deps.now())
    if (this.foldedOn === today) return
    await this.store.sweep(this.deps.now())
    // Switched off, no file says that Orca was used on this day.
    const { used } = await this.store.changeAbout(sqlite, (now) => {
      const used = usedOn(now.used, today)
      return used.join() === now.used.join() ? null : { ...now, used }
    })
    await this.store.fold(moveDay(today, -this.options.days), today, used, this.ownerOf, this.giversWith)
    this.foldedOn = today
  }
  private keep({ since, private: all, near }: About): void {
    this.keptSince = since
    this.recorded = new Set(all)
    this.near = near
  }
  /** See `About.near`. With what Orca says of work that was handed out: `null` when its project is not known any more. */
  private near: About['near'] = {}
  private readonly nearNow = new Map<string | null, Set<string>>()
  private noteNear(key: string | null, bot: string | null): void {
    if (bot !== null) this.nearNow.set(key, (this.nearNow.get(key) ?? new Set()).add(bot))
  }
  /** Whether what this bot asks on its own may be about a private project. */
  private isNear = (bot: string): boolean =>
    this.nearNow.get(null)?.has(bot) === true ||
    [...Object.entries(this.near), ...[...this.nearNow].map(([key, bots]) => [key ?? '', [...bots]] as const), ...[...(this.known?.near ?? [])].map(([key, bots]) => [key, [...bots]] as const)]
      .some(([key, bots]) => bots.includes(bot) && this.isLocked(key))
  /** Switched off, and still: private projects go out of the files, and old days are summed up. */
  private tidyOnly(known: Known): Promise<void> {
    return this.inTurn(async () => {
      if (this.stopped || this.foldedOn === dayOf(this.deps.now()) || !(await this.store.exists())) return
      this.sqlite ??= await this.deps.sqlite()
      if (!this.sqlite) return
      const isWriter = await this.store.hold(this.sqlite)
      try {
        await this.tidy(known, isWriter)
        if (isWriter) await this.sumUp()
      } finally {
        if (!this.isOn) this.store.release()
      }
    }).catch(() => this.say('prepare', 'timeline-not-tidied'))
  }
  /** The private projects and bots in about.json: another copy of the plugin may know of more than this one. */
  private recorded: ReadonlySet<string> = new Set()
  /** By key of a project or id of a bot. */
  private isLocked = (key: string): boolean => {
    const { known } = this
    return known === null || known.locked.has(key) || known.lockedBots.has(key) || this.recorded.has(key)
  }

  private async write(at: number): Promise<void> {
    try {
      // First: what is written below has to be right after a restart too.
      const near = Object.fromEntries([...this.nearNow].flatMap(([key, bots]) => (key !== null && this.isLocked(key) ? [[key, [...bots]]] : [])))
      if (this.keptSince === null || this.isSessionNew || this.isOpenedDone || isNearNew(await this.store.about(), near)) {
        this.keep(await this.store.changeAbout(this.sqlite!, (now) => {
          const sessions = { ...now.sessions, ...Object.fromEntries(this.sessions) }
          for (const hash of this.openSessions) delete sessions[hash]
          return { ...now, since: now.since ?? at, opened: this.isOpenedDone ? now.opened.filter((key) => !this.openedDone.has(key)) : now.opened, sessions, near: nearTo(now.near, near) }
        }))
        this.isSessionNew = this.isOpenedDone = false
        this.openSessions.clear()
      }
      for (const [day, items] of this.toDrop) {
        await this.store.dropWaits(day, items)
        this.toDrop.delete(day)
      }
      for (const [day, lines] of this.waiting) {
        await this.store.add(day, lines)
        this.waiting.delete(day)
      }
      this.say('store', null)
    } catch {
      // Kept, and tried again with the next look.
      this.say('store', 'timeline-not-written')
    }
  }

  private queue(day: string, line: Line): void {
    const lines = this.waiting.get(day)
    if (lines) lines.push(line)
    else this.waiting.set(day, [line])
  }
  /** The days whose files get this line: none in the future, and none whose detail is over. */
  private keptDays({ start, end }: { start: number; end: number }): string[] {
    const today = dayOf(this.deps.now())
    const first = moveDay(today, -this.options.days)
    if (dayOf(end) < first || dayOf(start) > today) return []
    return daysOf(Math.max(start, boundsOf(first)[0]), Math.min(end, this.deps.now() + 1)).filter((day) => day >= first && day <= today)
  }

  // ---- From Orca's ids to lines ----

  private botOf(workspace: string, place: Place): string | null {
    if (place.bot !== undefined) {
      this.owners.set(workspace, place.bot)
      return place.bot
    }
    // Deleted while the plugin ran: what the map said before.
    const before = this.owners.get(workspace)
    if (before !== undefined) return before
    const maker = this.orca?.makerOf(workspace)
    return (maker === undefined ? null : this.homeOf(maker)) ?? null
  }
  /** The bot whose home this is. */
  private homeOf(workspace: string): string | null {
    const place = this.known?.placeOf(workspace)
    return place?.project === null ? (place.bot ?? null) : null
  }
  /** Not one that is private: its sessions in open projects are nobody's. */
  private ownerOf: OwnerOf = (session, recorded) => {
    const owner = this.known?.chosen(session) ?? this.known?.sessions.get(session)?.bot ?? recorded
    return owner !== null && this.isLocked(owner) ? undefined : owner
  }
  /**
   * Who handed a session its work, on any day that Orca still has a record of. Orca first, then what the files say: a bot
   * whose chat is gone. `lines`: of files that are only read now.
   */
  private giversWith = (lines: readonly DispatchLine[] = []): GiversOf => {
    const bySession = new Map<string, Giver[]>()
    for (const { id, session, bot, start } of lines) if (session !== null) bySession.set(session, [...(bySession.get(session) ?? []), { id, bot, out: start }])
    return (session) => {
      // What a file says of one that Orca gave to another session meanwhile is over.
      const written = [...this.worked.giversOf(session), ...(bySession.get(session) ?? [])].filter(({ id }) => [null, undefined, session].includes(this.orca?.receiverOf(id)))
      const list = [...this.orcaGivers(session), ...written]
      return oneEach(list.map((one) => (one.bot != null && this.isLocked(one.bot) ? { ...one, bot: undefined } : one)))
    }
  }
  private orcaGivers = (session: string): Giver[] =>
    (this.orca?.handedTo(session) ?? []).map(({ id, creator, start }) => {
      const from = creator === null ? undefined : this.orca?.workspaceOfChat(creator)
      return { id, bot: from === undefined ? null : this.homeOf(from), out: start }
    })
  /** The files of the days on which somebody handed work to one of these whom Orca does not know any more. */
  private async reachGivers(sessions: Iterable<string>): Promise<void> {
    const lost = [...sessions].flatMap((session) => {
      const known = new Set(this.worked.giversOf(session).map(({ id }) => id))
      return this.orcaGivers(session).flatMap(({ id, bot, out }) => (bot === null && !known.has(id) ? [out] : []))
    })
    if (lost.length > 0) await this.worked.reach(Math.min(...lost), this.store)
  }
  private openBot = (bot: string | null): string | null => (bot !== null && this.isLocked(bot) ? null : bot)

  // ---- What is private: when in doubt, it is ----

  /** The key of its project, or the id of the bot whose home it is. */
  private keyOf = (workspace: string | null | undefined): string | null => {
    const place = workspace == null ? null : this.known?.placeOf(workspace)
    return place?.project ?? place?.bot ?? null
  }
  private isSecretPlace = (workspace: string | null | undefined): boolean => {
    const place = workspace == null ? null : this.known?.placeOf(workspace)
    // Whose an open project's workspace is does not matter here.
    const key = place?.project ?? (place?.project === null ? place.bot : null)
    return key != null && this.isLocked(key)
  }

  /** See `About.sessions`. */
  private readonly sessions = new Map<string, number | null>()
  private isSessionNew = false
  /** Those to take out of about.json. */
  private readonly openSessions = new Set<string>()
  private setSession(hash: string, since: number | null | undefined): void {
    if (this.sessions.get(hash) === since && this.sessions.has(hash)) return
    if (since === undefined) {
      this.sessions.delete(hash)
      this.openSessions.add(hash)
    } else {
      this.sessions.set(hash, since)
      this.openSessions.delete(hash)
    }
    this.isSessionNew = true
  }
  /** Open again by the owner's choice: then its sessions did not move, and all their times count. */
  private openedNow: ReadonlySet<string> = new Set()
  private isOpenedDone = false
  private openedDone: ReadonlySet<string> = new Set()
  /** Notes which chats are private, and which are not any more. */
  private followChats(orca: OrcaTimes): void {
    if (!isWhole(orca.states.turns)) return
    for (const [session, workspace] of orca.chatPlaces()) {
      const key = this.keyOf(workspace)
      if (key === null) continue
      const hash = hashOf(session)
      if (this.isSecretPlace(workspace)) {
        this.setSession(hash, null)
        const maker = orca.makerOf(workspace)
        if (maker !== undefined) this.noteNear(key, this.homeOf(maker))
      }
      else if (this.openedNow.has(key)) this.setSession(hash, undefined)
      // It moved, some time after the last look.
      else if (this.sessions.get(hash) === null) this.setSession(hash, this.deps.now())
    }
    if (this.openedNow.size > 0 && isWhole(orca.states.terminals)) {
      this.isOpenedDone = true
      this.openedDone = this.openedNow
      this.openedNow = new Set()
    }
  }
  /** Whether what a session began then was private, or may have been. */
  private wasSecret(session: string, start: number): boolean {
    const since = this.sessions.get(hashOf(session))
    return since !== undefined && (since === null || start < since)
  }
  /** None of one that was private: it may have got its name there. */
  private nameOf = (session: string): string => (this.sessions.has(hashOf(session)) ? '' : (this.orca?.nameOf(session) ?? ''))

  /**
   * Orca keeps no workspace for an agent in a terminal. The map knows it while it is there, and the record of
   * the work it was handed; else there is only the folder it ran in. If any of them is private, it is.
   */
  private terminalPlace = (session: string, folder: string | null): string | null => {
    const { known } = this
    if (!known) return null
    const onMap = known.workspaceOf(session)
    const sentTo = this.orca?.workspaceSentTo(session) ?? null
    const at = folder === null ? null : known.folderOf(folder)
    const hash = hashOf(session)
    const secret = [onMap, sentTo, at?.workspace].find(this.isSecretPlace)
    if (secret) {
      this.setSession(hash, null)
      return secret
    }
    // Deeper inside a folder there may have been a private workspace that is gone by now.
    const place = onMap ?? (sentTo !== null && known.placeOf(sentTo) ? sentTo : null) ?? (at?.exact ? at.workspace : null)
    const key = this.keyOf(place)
    if (key !== null && this.openedNow.has(key)) this.setSession(hash, undefined)
    if (this.sessions.get(hash) !== null || !this.sessions.has(hash)) return place
    // It was private. Only the map can say that it is not any more.
    if (onMap === null) return null
    this.setSession(hash, this.deps.now())
    return onMap
  }

  /** Where work was handed to. `unknown`: Orca does not have the record any more that would say it, or it cannot be read. */
  private placeOfWork({ session, workspace, start }: Work): Place | 'private' | 'unknown' {
    const chat = session === null ? undefined : this.orca?.workspaceOfChat(session)
    const onMap = session === null || chat !== undefined ? null : (this.known?.workspaceOf(session) ?? null)
    if ([chat, onMap, workspace].some(this.isSecretPlace) || (session !== null && this.wasSecret(session, start))) return 'private'
    if (session !== null && chat === undefined && !(this.orca && isWhole(this.orca.states.turns))) return 'unknown'
    const at = chat ?? onMap ?? workspace
    return (at === null ? null : this.known?.placeOf(at)) ?? 'unknown'
  }
  /** The projects and bots an item's work was handed to. One private one is enough. */
  private workPlaces(item: number): string[] | 'private' | 'unknown' {
    const places = (this.orca?.workOfItem(item) ?? []).map((work) => (work ? this.placeOfWork(work) : 'unknown'))
    if (places.includes('private')) return 'private'
    if (places.includes('unknown')) return 'unknown'
    return [...new Set((places as Place[]).flatMap(({ project, bot }) => project ?? bot ?? []))]
  }
  private dropWaits(item: number, lines: readonly WaitLine[]): void {
    this.secretWaits.push(...lines.map(({ start, end }): Span => [start, end]))
    for (const day of new Set(lines.flatMap((line) => this.keptDays(line)))) {
      this.toDrop.set(day, (this.toDrop.get(day) ?? new Set()).add(item))
      this.waiting.set(day, (this.waiting.get(day) ?? []).filter((line) => line.kind !== 'wait' || line.item !== item))
    }
    this.waitLines.delete(item)
  }

  /** The only place that sees the sessions of a private project or bot. They are counted and dropped. */
  private sortTurn(turn: Turn): RunningTurn | null {
    const place = this.known?.placeOf(turn.workspace)
    if (!place) return null
    const bot = this.botOf(turn.workspace, place)
    const secret = place.project ?? bot
    if (secret !== null && this.isLocked(secret)) {
      for (const day of this.keptDays({ start: turn.start, end: turn.end ?? this.deps.now() })) {
        const counts = this.hidden.get(day) ?? new Map<string, Set<string>>()
        this.hidden.set(day, counts.set(secret, (counts.get(secret) ?? new Set()).add(hashOf(turn.session))))
        if (place.project === null) this.secretBots.add(secret)
      }
      return null
    }
    const { session, start, exact, by, waits, messages } = turn
    if (this.wasSecret(session, start)) return null
    const name = place.project === null ? '' : this.nameOf(session)
    const agent = this.orca?.agentOf(session) || this.known?.sessions.get(session)?.agent
    const projectName = place.project === null ? undefined : this.known?.projects.get(place.project)
    return {
      v: VERSION, kind: 'turn', session, bot: this.openBot(bot), project: place.project,
      ...(projectName ? { projectName } : {}), ...(name ? { name } : {}), ...(agent ? { agent } : {}), start, exact, by,
      ...(waits.length > 0 ? { waits } : {}), ...(place.project === null && Object.keys(messages).length > 0 ? { messages } : {})
    }
  }
  /** Which of the keys in `hidden` are bots. */
  private readonly secretBots = new Set<string>()
  /** `undefined`: nobody can say yet whether it may be shown. */
  private sortDispatch(dispatch: Dispatch): OpenDispatch | null | undefined {
    const { id, session, creator, start, ok, again, asks } = dispatch
    const place = this.placeOfWork(dispatch)
    if (place === 'unknown') return undefined
    const from = creator === null ? undefined : this.orca?.workspaceOfChat(creator)
    if (place === 'private') {
      const at = [session === null ? null : this.orca?.workspaceOfChat(session), session === null ? null : this.known?.workspaceOf(session), dispatch.workspace].find(this.isSecretPlace)
      this.noteNear(this.keyOf(at), from === undefined ? null : this.homeOf(from))
      return null
    }
    return {
      v: VERSION, kind: 'dispatch', id, session, project: place.project, ...(place.project === null && place.bot ? { home: place.bot } : {}),
      bot: this.openBot(from === undefined ? null : this.homeOf(from)), start, ok, again, ...(asks.length > 0 ? { asks } : {})
    }
  }
  private *sort(turns: readonly Turn[], dispatches: readonly Dispatch[], waits: readonly Wait[]): Iterable<SpanLine> {
    for (const turn of turns) {
      const line = this.sortTurn(turn)
      const end = turn.end ?? this.deps.now()
      if (line) yield { ...line, end, ...(line.waits ? { waits: line.waits.map(([a, b]) => [a, b ?? end]) } : {}) } as SpanLine
    }
    const open = this.unplaced
    this.unplaced = []
    for (const dispatch of [...open, ...dispatches]) {
      const line = this.sortDispatch(dispatch)
      const end = dispatch.end ?? this.deps.now()
      if (line) yield { ...line, end, ...(line.asks ? { asks: line.asks.map(([a, b]) => [a, b ?? end]) } : {}) } as SpanLine
      else if (line === undefined) this.unplaced.push(dispatch)
    }
    const before = this.unplacedWaits
    this.unplacedWaits = []
    for (const wait of [...before, ...waits]) {
      const { item, bot, start } = wait
      if (this.isLocked(bot)) continue
      const from = this.workPlaces(item)
      const line: WaitLine = { v: VERSION, kind: 'wait', item, bot, start, end: wait.end ?? this.deps.now(), ...(wait.by ? { by: wait.by } : {}) }
      // It may be in a file from before.
      if (from === 'private') this.dropWaits(item, [line])
      else if (from === 'unknown') this.unplacedWaits.push(wait)
      else yield from.length > 0 ? { ...line, from } : line
    }
  }
  private sortRunning(running: { turns: Turn[]; dispatches: Dispatch[]; waits: Wait[] }): Timeline['running'] {
    return {
      turns: running.turns.flatMap((turn) => this.sortTurn(turn) ?? []),
      dispatches: running.dispatches.flatMap((dispatch) => this.sortDispatch(dispatch) ?? []),
      waits: running.waits.flatMap(({ item, bot, start }) =>
        this.isLocked(bot) || typeof this.workPlaces(item) === 'string' ? [] : [{ v: VERSION, kind: 'wait', item, bot, start }]
      )
    }
  }

  /**
   * How many more Orca's own command counts than its records say: with a form of them that nobody here knows, an item
   * would else be missing without a word. Only by records that are newer than the count.
   */
  private countWaits(known: Known): void {
    const { counted } = known
    if (!counted || counted.at > this.waits.at) return
    const { open, over } = this.waits
    this.uncounted = new Map([...counted.by].flatMap(([bot, count]) => {
      const seen = open.filter((wait) => wait.bot === bot && wait.start <= counted.at).length + over.filter((wait) => wait.bot === bot && wait.start <= counted.at && wait.end! >= counted.at - COUNT_MS).length
      return count > seen ? [[bot, count - seen] as const] : []
    }))
  }
  /** See `TimelineWaiting.withheld`. Nothing at all of a bot that is only for private projects. */
  private withheld(ignored: ReadonlyMap<number, number>): TimelineDay['waiting']['withheld'] {
    if (!this.orca || !isWhole(this.orca.states.items)) return undefined
    const found = new Map<string, { bot: string; private: number; unknown: number }>()
    const add = (bot: string, kind: 'private' | 'unknown', count: number) => {
      if (this.isLocked(bot)) return
      const one = found.get(bot) ?? { bot, private: 0, unknown: 0 }
      one[kind] += count
      found.set(bot, one)
    }
    for (const { item, bot, start } of this.waits.open) {
      const places = this.workPlaces(item)
      if (typeof places === 'string' && !(start <= (ignored.get(item) ?? -1))) add(bot, places, 1)
    }
    for (const [bot, count] of this.uncounted) add(bot, 'unknown', count)
    return [...found.values()]
  }

  /** Waits of items that turned out to be about something private: only when, and only in memory. */
  private secretWaits: Span[] = []
  /** See `TimelineWaiting.unsure`, but for the items of the day itself. */
  private isUnsure(known: Known, day: string): boolean {
    if (known.locked.size + known.lockedBots.size + this.recorded.size > 0 || this.uncounted.size > 0) return true
    if (this.waits.open.some(({ item }) => typeof this.workPlaces(item) === 'string')) return true
    const [from, to] = boundsOf(day)
    return [...this.secretWaits, ...this.unplacedWaits.map(({ start, end }): Span => [start, end ?? Infinity])].some(([a, b]) => a < to && b > from)
  }

  private count(): void {
    for (const [day, counts] of this.hidden) {
      for (const [key, { size: sessions }] of counts) {
        // Only a higher number gets into the file.
        this.queue(day, { v: VERSION, kind: 'private', sessions, ...(this.secretBots.has(key) ? { bot: key } : { project: key }) })
      }
      if (day < moveDay(dayOf(this.deps.now()), -1)) this.hidden.delete(day)
    }
  }

  /** Turns from before, by whoever still has them. One JSON object a line: `{v, session, workspace, start, end, state}`. */
  private async imported(): Promise<Turn[]> {
    const path = this.options.import
    if (path === null) return []
    const text = await readFile(path, 'utf8').catch(() => null)
    if (text === null || text.length > IMPORT_BYTES) {
      this.say('import', 'timeline-import-not-read')
      return []
    }
    let left = 0
    const turns = text.split('\n').filter(Boolean).flatMap((each): Turn[] => {
      let row: Record<string, unknown> | null = null
      try {
        row = JSON.parse(each) as Record<string, unknown> | null
      } catch {
        // Counted below.
      }
      const { session, workspace, start, end, state } = row ?? {}
      const good = row?.v === 1 && typeof session === 'string' && typeof workspace === 'string' && isTime(start) && isTime(end) && end >= start
      if (!good || !this.known?.placeOf(workspace)) {
        left += 1
        return []
      }
      // Nobody can say any more when an interrupted one really ended.
      const last = state === 'interrupted' ? Math.min(end, start + 15 * 60_000) : end
      return [{ session, workspace, start, end: Math.floor(last), exact: last === end, by: 'other', waits: [], messages: {} }]
    })
    this.deps.log(`timeline-import ${turns.length} turns, ${left} lines left out`)
    return turns
  }

  // ---- Private projects ----

  /** Of these items the ones that surely have nothing to do with what is private in `known`. */
  openItems(known: Known, items: Iterable<number>): Set<number> {
    this.known = known
    const bots = new Map([...this.waitLines.values()].flat().concat(this.running.waits as WaitLine[]).map(({ item, bot }) => [item, bot]))
    return new Set([...items].filter((item) => {
      const bot = bots.get(item)
      return bot !== undefined && !this.isLocked(bot) && typeof this.workPlaces(item) !== 'string'
    }))
  }

  /**
   * The owner's choices make other projects or bots private: of the new ones nothing stays, here or in the
   * files. `opened`: keys and ids that are not private any more. Orca still has most of their times.
   */
  setLocked(known: Known, opened: readonly string[]): Promise<void> {
    this.known = known
    const isNew = [...known.locked.keys(), ...known.lockedBots.keys()].some((key) => !this.recorded.has(key))
    if (!isNew && opened.length === 0) return Promise.resolve()
    this.startOver()
    for (const key of opened) this.opened.add(key)
    return this.inTurn(async () => {
      if (!(await this.store.exists())) return
      this.sqlite ??= await this.deps.sqlite()
      // Without it nothing was ever kept here.
      if (!this.sqlite) return
      const isWriter = await this.store.hold(this.sqlite)
      try {
        await this.tidy(known, isWriter)
      } finally {
        if (!this.isOn) this.store.release()
      }
    }).catch(() => this.say('prepare', 'timeline-not-tidied'))
  }
  /** Not taken out of about.json yet. */
  private readonly opened = new Set<string>()

  // ---- One day for a page ----

  day(day: string, known: Known, ignored: ReadonlyMap<number, number> = new Map()): Promise<TimelineDay> {
    this.known = known
    return this.inTurn(async () => {
      const today = dayOf(this.deps.now())
      if (day === today && this.deps.elapsed() - this.lastRead > FRESH_MS) {
        this.stamp()
        await this.look(known, true).catch(() => this.say('look', 'timeline-broke'))
      }
      const now = this.deps.now()
      const about = await this.store.about()
      if (day === today) this.countWaits(known)
      const [before, own, after] = await Promise.all([moveDay(day, -1), day, moveDay(day, 1)].map(async (each) => {
        const lines = await this.store.lines(each)
        const waiting = this.waiting.get(each)
        return waiting ? [...lines, ...(await this.store.missing(each, waiting))] : lines
      })) as [Line[], Line[], Line[]]
      const withheld = this.withheld(ignored)
      const isUnsure = this.isUnsure(known, day)
      // The same minute and nothing new: the same day. Everything it is made of is in here, or raises `news`.
      const key = JSON.stringify([
        Math.floor(now / 60_000), this.news, this.off(), this.isOn, [before, own, after].map((lines) => lines.length), about, withheld, isUnsure, [...ignored], [...this.watched.keys()], [...known.sessions],
        [known.bots, known.projects, known.locked, known.lockedBots].map((names) => [...names]), [...known.discreet], [...known.near].map(([project, bots]) => [project, [...bots]]), known.choices ?? ''
      ])
      const built = this.built.get(day)
      if (built?.key === key) return built.day
      const { running, dispatches, waits } = this.goingOn(now)
      const locked = new Map([...about.private.map((key): [string, string] => [key, '']), ...known.locked])
      const lockedBots = new Map([...known.lockedBots, ...[...known.bots].filter(([id]) => about.private.includes(id))])
      await this.reachGivers(new Set([...own, ...before, ...after, ...running].flatMap((line) => (line.kind === 'turn' && line.bot === null ? [line.session] : []))))
      const isShown = (line: Line) => line.kind !== 'wait' || this.workPlaces(line.item) !== 'private'
      const input = {
        day, now, keptSince: about.since, lines: own.filter(isShown), near: [...before, ...after].filter(isShown), running, open: { dispatches, waits },
        off: this.off(), bots: known.bots, projects: known.projects, locked, lockedBots, keeping: this.isOn, ownerOf: this.ownerOf, givers: this.giversWith(), ignored, ...(withheld ? { withheld } : {}), unsure: isUnsure,
        ...(this.orca ? { closed: this.orca.closings } : {}), first: await this.firstDay(),
        sessions: new Map([...known.sessions].flatMap(([key, { name }]) => (name ? [[key, name] as const] : [])))
      }
      const made = buildDay({ ...input, ...(await this.linked(known, input, day === today)) })
      const keep = (day: TimelineDay): TimelineDay => {
        this.built.delete(made.day)
        this.built.set(made.day, { key, day })
        for (const old of this.built.keys()) if (this.built.size > KEPT_BUILT) this.built.delete(old)
        return day
      }
      if (made.waiting.items.length === 0 || !this.orca) return keep(made)
      const open = made.waiting.items.filter(({ bot }) => !known.discreet.has(bot))
      // Without any work to go by, only who asks can say whether it may be about a private project.
      const isOpen = (places: ReturnType<Timeline['workPlaces']>, bot: string) => typeof places !== 'string' && (places.length > 0 || !this.isNear(bot))
      const shown = open.flatMap(({ item, bot }) => (isOpen(this.workPlaces(item), bot) ? [item] : []))
      const titles = await this.titlesOf(this.orca, shown, day !== today)
      for (const item of made.waiting.items) {
        item.title = titleFrom(titles?.get(item.item))
        // What may not say its title does not say either where its work went.
        if (!shown.includes(item.item)) delete item.links, delete item.worked, made.waiting.unsure = true
      }
      // Titles that could not be read are asked for again.
      return titles ? keep(made) : made
    })
  }
  private async titlesOf(orca: OrcaTimes, items: readonly number[], isOver: boolean): Promise<Map<number, string | undefined> | null> {
    const ask = isOver ? items.filter((item) => !this.titles.has(item)) : items
    const found = await orca.titles(ask)
    // Not read is not the same as none: then the next request asks again.
    if (found && this.orca === orca) for (const item of ask) this.titles.set(item, found.get(item) ?? null)
    if (!found && items.every((item) => !this.titles.has(item))) return null
    return new Map(items.map((item) => [item, found?.get(item) ?? this.titles.get(item) ?? undefined]))
  }
  /** What the items' sessions did since, and when each session of now ended its last turn. */
  private async linked(known: Known, { lines, near, open, running }: Pick<DayInput, 'lines' | 'near' | 'open' | 'running'>, isToday: boolean): Promise<Pick<DayInput, 'links' | 'ended'>> {
    const { orca } = this
    // Without their times nobody can say that nothing was done.
    if (!orca || !isWhole(orca.states.turns) || !isWhole(orca.states.dispatches)) return {}
    const waits = [...lines, ...(near ?? []), ...(open?.waits ?? [])].flatMap((line) => (line.kind === 'wait' ? [line.item] : []))
    const links = new Map<number, LinkedWork[]>()
    for (const item of new Set(waits)) {
      const found = new Map<string | null, LinkedWork>()
      for (const work of orca.workOfItem(item)) {
        const place = work && this.placeOfWork(work)
        // An item with one of those is shown without its title, and says nothing of its work.
        if (!work || !place || typeof place === 'string') continue
        if (work.session === null) {
          found.set(null, { session: null, project: place.project, spans: null })
          continue
        }
        // Orca forgot it with its workspace: the files have it, if it was seen there.
        if (!this.worked.has(work.session)) await this.worked.reach(work.start, this.store)
        const name = place.project === null ? '' : known.sessions.get(work.session)?.name || this.worked.nameOf(work.session)
        // Of an agent in a terminal nobody can say what it did while its messages cannot be read.
        const isSeen = orca.workspaceOfChat(work.session) !== undefined || isWhole(orca.states.terminals)
        found.set(work.session, { session: work.session, project: place.project, ...(name ? { name } : {}), spans: isSeen ? this.worked.of(work.session, running ?? [], this.deps.now()) : null })
      }
      if (found.size > 0) links.set(item, [...found.values()])
    }
    return { links, ...(isToday ? { ended: this.worked.ends(known.sessions.keys()) } : {}) }
  }
  /** A day that is only in memory so far counts as well. */
  private async firstDay(): Promise<string | null> {
    return [...(await this.store.listed()), ...this.waiting.keys()].sort()[0] ?? null
  }
  private goingOn(now: number) {
    const watched = [...this.watched].filter(([session, seen]) => seen.last > seen.start && !this.orca?.covers(session))
    const seen = watched.flatMap(([session, each]) => {
      const line = this.sortTurn(watchedTurn(session, each, null))
      return line && now - each.last <= 2 * this.lastWatch.wait ? [line] : []
    })
    return { running: [...this.running.turns, ...seen], dispatches: this.running.dispatches, waits: this.running.waits }
  }
}

const isNearNew = (about: About, near: About['near']): boolean => Object.entries(near).some(([key, bots]) => bots.some((bot) => !about.near[key]?.includes(bot)))
const watchedTurn = (session: string, { workspace, start }: { workspace: string; start: number }, end: number | null): Turn => ({
  session, workspace, start, end, exact: false, by: 'other', waits: [], messages: {}
})
/** People are named with an `@` in titles. */
const titleFrom = (title: string | undefined): string | null => (title === undefined ? null : cleanLabel(title.replace(/@[\p{L}\p{N}_.-]+/gu, '…')) || null)
