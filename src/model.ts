// Pure functions: what was read + what the owner adjusted -> one Snapshot. No clock, no storage,
// no process. The worker keeps one Overview and replaces it with what these return.
import type {
  Adjustments,
  BlockedSpot,
  BotRow,
  BotView,
  Change,
  Entry,
  FailureReason,
  GroupCounts,
  LinkView,
  OwnerSource,
  PrivateProjectView,
  ProjectView,
  ReadResult,
  SessionRow,
  SessionState,
  SessionView,
  Snapshot,
  StartEvent,
  StartState,
  Undo,
  WorkspaceRow
} from './types.ts'

// ---- Names ----

const NAME_LENGTH = 24
const LABEL_LENGTH = 80
/** Names can be megabytes long, and nothing past here could be shown anyway. */
const LINE_LENGTH = 500
// ASCII only, so Chinese text written straight after a link survives.
const URL = /(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[!-~]*/gi
// Control, zero-width and text-direction characters can disguise a name. Half an emoji (Cs) is no
// character at all: it cannot be put into an address, and `encodeURIComponent` throws on it.
const INVISIBLE = /[\p{Cc}\p{Cs}\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/gu
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** The first line with something on it, cut before the slower patterns see it. */
function oneLine(value: string): string {
  for (const line of value.split(/[\r\n\u2028\u2029]+/)) {
    const clean = line.trim().slice(0, LINE_LENGTH).replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim()
    if (clean) return clean
  }
  return ''
}

/** First line, no URLs, at most 24 characters, the last one "…" when cut. Empty when nothing is left. */
export function cleanSessionName(value: string): string {
  return shorten(oneLine(oneLine(value).replace(URL, ' ')), NAME_LENGTH)
}

function shorten(name: string, length: number): string {
  // No more characters than code units: most names need no counting, which is the slowest step of a read.
  if (name.length <= length) return name
  const parts: string[] = []
  for (const { segment } of letters.segment(name)) if (parts.push(segment) > length) return `${parts.slice(0, length - 1).join('').trimEnd()}…`
  return name
}

// Where a path begins: a slash, `~/`, `C:\` or `file://` that does not follow a letter, so that
// `feature/login` stays whole; or a macOS home or volume anywhere, even straight after Chinese.
const PATH = /(?:(?<![\p{L}\p{N}_.\-/\\])(?:file:\/\/|~[\\/]|[a-z]:[\\/]|[\\/](?=\S))|\/(?:Users|Volumes)\/).*$/iu

/** The name of a bot, project or workspace: one line, and of a path only the last part. */
export function cleanLabel(value: string): string {
  const name = oneLine(value).replace(PATH, (path) => path.split(/[\\/]/).filter(Boolean).pop() ?? '')
  return shorten(name.trim(), LABEL_LENGTH)
}

// ---- Private projects and rows that do not count ----

export interface Config {
  /** The main bot, by id. Not found: no bot is marked, and none is guessed from its name. */
  mainBotId: string | null
  /**
   * Projects that may show only a name and a total. `key` is the repoId, so a rename opens nothing.
   * `name` is the project's name as the snapshot had it when it was chosen, for when the repoId is
   * no longer there.
   */
  privateProjects: readonly { key: string; name: string }[]
}

interface OpenProject {
  private: false
  key: string
  name: string
  workspaces: { key: string; name: string; ownerBotId: string | null; sessions: SessionRow[] }[]
}
interface PrivateProject {
  private: true
  key: string
  name: string
  sessions: number
}
type Project = OpenProject | PrivateProject

interface Reading {
  readAt: number
  atLeast: boolean
  projects: Project[]
  privateNotFound: boolean
}

/**
 * The private projects among these rows. A repoId that matches nothing (the repository was removed
 * and added again) makes every project of that name private: better one too many than one open.
 */
function findPrivate(rows: readonly WorkspaceRow[], config: Config) {
  const present = new Set(rows.map((row) => row.projectKey))
  const lost = config.privateProjects.filter((entry) => !present.has(entry.key))
  const plain = (name: string) => name.trim().toLowerCase()
  const lostNames = new Set(lost.map((entry) => plain(entry.name)))
  const keys = new Set(config.privateProjects.map((entry) => entry.key))
  for (const row of rows) if (lostNames.has(plain(row.projectName))) keys.add(row.projectKey)
  return { keys, notFound: lost.length > 0 }
}

/**
 * First step after reading, and the only one that sees a private project's sessions. Which they
 * are comes back separately, only so that the start records can forget them.
 */
function reduceRows(rows: readonly WorkspaceRow[], config: Config) {
  const counted = rows.filter((row) => row.hostId === 'local' && row.kind === 'git' && !row.botHome)
  const { keys: privateKeys, notFound } = findPrivate(counted, config)
  // Private rows first: if Orca ever lists a session twice, the private place wins.
  counted.sort((a, b) => Number(privateKeys.has(b.projectKey)) - Number(privateKeys.has(a.projectKey)))

  const projects = new Map<string, Project>()
  const seen = new Set<string>()
  const privateSessions = new Set<string>()
  const subtasks = new Set<string>()
  const isSubtask = subtaskTest(counted.flatMap((row) => row.sessions))
  for (const row of counted) {
    const locked = privateKeys.has(row.projectKey)
    const sessions: SessionRow[] = []
    for (const session of row.sessions) {
      if (seen.has(session.key)) continue
      seen.add(session.key)
      const subtask = isSubtask(session)
      if (!subtask) sessions.push(session)
      if (locked) privateSessions.add(session.key)
      else if (subtask) subtasks.add(session.key)
    }
    let project = projects.get(row.projectKey)
    if (!project) {
      const base = { key: row.projectKey, name: row.projectName }
      project = locked ? { ...base, private: true, sessions: 0 } : { ...base, private: false, workspaces: [] }
      projects.set(row.projectKey, project)
    }
    if (project.private) project.sessions += sessions.length
    else project.workspaces.push({ key: row.key, name: row.name, ownerBotId: row.ownerBotId, sessions })
  }
  return { projects: [...projects.values()], notFound, privateKeys, privateSessions, subtasks }
}

/**
 * A session is a subtask only when another project session sent it out. Sent out by a bot's own
 * chat it is a main session, and so is one whose parent is not in the list. Sessions that name each
 * other as parent are main sessions too: otherwise both would vanish.
 */
function subtaskTest(sessions: readonly SessionRow[]): (session: SessionRow) => boolean {
  const byPane = new Map(sessions.map((session) => [session.paneKey, session]))
  const parentsOf = (session: SessionRow) => session.parentPaneKeys.flatMap((pane) => byPane.get(pane) ?? [])
  return (session) => {
    // A Set also visits what is added while it is being walked.
    const above = new Set(parentsOf(session))
    for (const parent of above) {
      if (parent.paneKey === session.paneKey) return false
      for (const next of parentsOf(parent)) above.add(next)
    }
    return above.size > 0
  }
}

/** Where a session is, and Orca's record of its bot. */
type Place = Pick<StartEvent, 'projectKey' | 'recordedBotId'>

/** Every main session outside private projects. */
const placesOf = (projects: readonly Project[]): Map<string, Place> =>
  new Map(
    projects.flatMap((project) =>
      project.private
        ? []
        : project.workspaces.flatMap((space) =>
            space.sessions.map(({ key }): [string, Place] => [
              key,
              { projectKey: project.key, recordedBotId: space.ownerBotId }
            ])
          )
    )
  )

// ---- Starts ----

export const emptyStarts = (): StartState => ({
  baseline: null,
  waiting: [],
  interrupted: false,
  lastId: 0,
  events: [],
  older: { count: 0, upTo: 0 },
  latest: [],
  discovered: 0
})

/** Orca stores at most 256 KB per value, and marks never expire: older ones are only counted. */
export const MAX_MARKS = 500
/** For the same reason: of sessions that never came back after a restart, no more than this are kept. */
const MAX_WAITING = 2_000

/** "N new", older ones included. */
export const unseenOf = (starts: StartState): number => starts.events.length + starts.older.count

/** A read failed or came back incomplete: the baseline stays, but what follows is only "found". */
export const interruptStarts = (starts: StartState): StartState => ({
  ...starts,
  interrupted: true,
  latest: [],
  discovered: 0
})

/**
 * Compares two complete reads. A session is a start when it was not in the last complete read,
 * nothing failed in between, and the gap is at most twice the wait planned at that last read.
 */
export function detectStarts(
  starts: StartState,
  read: {
    main: ReadonlyMap<string, Place>
    subtasks: Iterable<string>
    readAt: number
    intervalMs: number
    /** Some rows were left out: what is missing may be one of them, so it is not closed. */
    unready?: boolean
  }
): StartState {
  const { readAt, intervalMs, unready } = read
  // Such a session is no start when it is back. A new one that is not ready is one when it is.
  const kept = unready ? (starts.baseline?.sessionKeys ?? []) : []
  const present = new Set([...read.main.keys(), ...read.subtasks])
  const waiting = starts.waiting.filter((key) => !present.has(key))
  const next: StartState = {
    ...starts,
    baseline: { readAt, intervalMs, sessionKeys: [...new Set([...present, ...kept, ...waiting])] },
    waiting,
    interrupted: false,
    latest: [],
    discovered: 0
  }
  if (!starts.baseline) return next
  const before = new Set(starts.baseline.sessionKeys)
  const fresh = [...read.main].filter(([key]) => !before.has(key))
  const gap = readAt - starts.baseline.readAt
  if (starts.interrupted || gap < 0 || gap > 2 * starts.baseline.intervalMs) return { ...next, discovered: fresh.length }

  // Closed and open again while nobody has looked: it is one new session, not two.
  const marked = new Set(starts.events.map((event) => event.sessionKey))
  const unmarked = fresh.filter(([key]) => !marked.has(key))
  const latest = unmarked.map(([sessionKey, place], index) => ({ id: starts.lastId + 1 + index, sessionKey, ...place }))
  const events = [...starts.events, ...latest]
  const dropped = events.splice(0, Math.max(0, events.length - MAX_MARKS))
  const older = {
    count: starts.older.count + dropped.length,
    upTo: dropped.at(-1)?.id ?? starts.older.upTo
  }
  return { ...next, lastId: starts.lastId + latest.length, events, older, latest }
}

/** Privacy: every start of these projects goes, also those whose session has closed. */
function forgetPrivate(
  starts: StartState,
  projectKeys: ReadonlySet<string>,
  sessionKeys: ReadonlySet<string>
): StartState {
  const keep = (event: StartEvent) => !projectKeys.has(event.projectKey) && !sessionKeys.has(event.sessionKey)
  return {
    ...starts,
    baseline: starts.baseline && {
      ...starts.baseline,
      sessionKeys: starts.baseline.sessionKeys.filter((key) => !sessionKeys.has(key))
    },
    waiting: starts.waiting.filter((key) => !sessionKeys.has(key)),
    events: starts.events.filter(keep),
    latest: starts.latest.filter(keep)
  }
}

/**
 * The owner opened this bot's view, or the unassigned one (`null`): all its starts are seen, those
 * of closed sessions too. Nothing else clears a start: not time, not a screenshot. `upToId` is the
 * `starts.lastId` of the snapshot on screen, so a start found since then keeps its mark.
 */
export function markViewed(state: Overview, botId: string | null, upToId: number): Overview {
  const status = statusOf(state)
  // Nothing was drawn, and without the bots every start would look unassigned.
  if (status !== 'ok' && status !== 'stale') return state
  const botOf = startOwner(state)
  const events = state.starts.events.filter((event) => event.id > upToId || botOf(event) !== botId)
  return changed(state, { starts: { ...state.starts, events } })
}

/** The owner opened the all-bots page: it sees every bot's starts, and what is only counted. */
export function markAllViewed(state: Overview, upToId: number): Overview {
  const status = statusOf(state)
  if (status !== 'ok' && status !== 'stale') return state
  const { events, older } = state.starts
  return changed(state, {
    starts: {
      ...state.starts,
      events: events.filter((event) => event.id > upToId),
      older: older.upTo <= upToId ? { count: 0, upTo: 0 } : older
    }
  })
}

/**
 * What a page missed since `afterId`: starts not looked at yet, and all of the latest read. `reset` means the page knows a later id than this record
 * does (its storage was lost), so the page gets everything and should drop what it had.
 */
export function startsAfter(starts: StartState, afterId: number) {
  const reset = afterId > starts.lastId
  const known = new Map([...starts.events, ...starts.latest].map((event) => [event.id, event]))
  const events = [...known.values()].sort((a, b) => a.id - b.id)
  return { lastId: starts.lastId, reset, events: reset ? events : events.filter((event) => event.id > afterId) }
}

/** What to store: random ids (sessions, projects and bots), two times and the counter. */
export const storedStarts = (starts: StartState): StartState => ({
  ...starts,
  // The baseline has them.
  waiting: [],
  latest: [],
  discovered: 0
})

/**
 * What a restart takes from them. Not the times: after one nothing is compared by them. See `parseStarts`. And not the
 * order of the sessions: Orca lists the workspace first that wrote last.
 */
export const lastingStarts = ({ baseline, interrupted: _interrupted, ...rest }: StartState): unknown => ({ ...rest, sessions: baseline && [...baseline.sessionKeys].sort() })

/**
 * What was stored, after a restart: so the next read only finds, it never lights. A baseline that
 * is missing or broken only means the next read is a new one; the marks and ids go on without it.
 */
export function parseStarts(stored: unknown): StartState {
  const value = stored as Partial<StartState> | null | undefined
  const events = value?.events
  if (!value || !Number.isSafeInteger(value.lastId) || !Array.isArray(events) || !events.every(isStart)) {
    return emptyStarts()
  }
  const older = value.older
  const counted = Number.isSafeInteger(older?.count) && Number.isSafeInteger(older?.upTo)
  const baseline = isBaseline(value.baseline) ? value.baseline : null
  return {
    ...emptyStarts(),
    ...(older && counted ? { older } : {}),
    baseline,
    waiting: baseline?.sessionKeys.slice(0, MAX_WAITING) ?? [],
    interrupted: true,
    lastId: Math.max(value.lastId as number, ...events.map((event) => event.id)),
    // Until 0.1.1 one session could have several, one for each restart.
    events: [...new Map(events.map((event) => [event.sessionKey, event])).values()].sort((a, b) => a.id - b.id)
  }
}

function isStart(value: unknown): value is StartEvent {
  const event = value as Partial<StartEvent> | null | undefined
  return (
    Number.isSafeInteger(event?.id) &&
    typeof event?.sessionKey === 'string' &&
    typeof event.projectKey === 'string' &&
    (event.recordedBotId === null || typeof event.recordedBotId === 'string')
  )
}

function isBaseline(value: unknown): value is NonNullable<StartState['baseline']> {
  const baseline = value as Partial<NonNullable<StartState['baseline']>> | null | undefined
  return (
    Number.isFinite(baseline?.readAt) &&
    Number.isFinite(baseline?.intervalMs) &&
    Array.isArray(baseline?.sessionKeys) &&
    baseline.sessionKeys.every((key) => typeof key === 'string')
  )
}

// ---- Manual adjustments ----

export const emptyAdjustments = (): Adjustments => ({ version: 0, owners: {}, hidden: {}, pinned: {}, duty: {} })

/** One entry per project and bot. No id from Orca has a `|`: see `isId`. */
export const dutyKey = (projectKey: string, botId: string): string => `${projectKey}|${botId}`

const valueOf = <T>(entries: Record<string, Entry<T>>, key: string): Entry<T> | undefined =>
  Object.hasOwn(entries, key) ? entries[key] : undefined

const flagKey = (change: Exclude<Change, { kind: 'owner' }>): string =>
  change.kind === 'duty' ? dutyKey(change.key, change.botId) : change.key

/** Writes one entry. The later write wins; `undo` puts back what this one replaced. */
export function adjust(now: Adjustments, change: Change): { adjustments: Adjustments; undo: Undo } {
  const version = now.version + 1
  if (change.kind === 'owner') {
    const before = valueOf(now.owners, change.key)?.value ?? null
    return {
      adjustments: { ...now, version, owners: { ...now.owners, [change.key]: { value: change.botId, version } } },
      undo: { version, change: { ...change, botId: before } }
    }
  }
  const key = flagKey(change)
  const before = valueOf(now[change.kind], key)?.value ?? false
  return {
    adjustments: { ...now, version, [change.kind]: { ...now[change.kind], [key]: { value: change.on, version } } },
    undo: { version, change: { ...change, on: before } }
  }
}

/** Does nothing (`undone: false`) when that entry was changed again since. */
export function undoAdjustment(now: Adjustments, undo: Undo): { adjustments: Adjustments; undone: boolean } {
  const { change } = undo
  const entry = change.kind === 'owner' ? valueOf(now.owners, change.key) : valueOf(now[change.kind], flagKey(change))
  if (entry?.version !== undo.version) return { adjustments: now, undone: false }
  return { adjustments: adjust(now, change).adjustments, undone: true }
}

/** Nothing stored is a first install: empty. Something unreadable is null: "Your changes could not be read". */
export function parseAdjustments(stored: unknown): Adjustments | null {
  if (stored === null || stored === undefined) return emptyAdjustments()
  // Stored before a bot could be responsible for a project: nobody is responsible for anything yet.
  const value: Partial<Adjustments> = { duty: {}, ...(stored as Partial<Adjustments>) }
  const isTable = (table: unknown, good: (entry: unknown) => boolean): boolean =>
    typeof table === 'object' &&
    table !== null &&
    !Array.isArray(table) &&
    Object.values(table).every(
      (entry) => Number.isSafeInteger((entry as Entry<unknown> | null)?.version) && good(entry.value)
    )
  const isFlag = (flag: unknown) => typeof flag === 'boolean'
  const good =
    Number.isSafeInteger(value.version) &&
    isTable(value.owners, (owner) => owner === null || typeof owner === 'string') &&
    isTable(value.hidden, isFlag) &&
    isTable(value.pinned, isFlag) &&
    isTable(value.duty, isFlag)
  return good ? (value as Adjustments) : null
}

// ---- State ----

/** Everything the worker keeps in memory. Session names are in it: store only `storedStarts`. */
export interface Overview {
  version: number
  config: Config
  worktreeRound: number
  botRound: number
  reading: Reading | null
  worktreeFailure: FailureReason | null
  bots: BotRow[] | null
  /** The last read of the list was complete. */
  botsComplete: boolean
  /** Some read of it was: from then on, a bot that is not in `bots` is deleted. */
  botsProven: boolean
  /** See `applyNewBot`. */
  hasNewBot: boolean
  botFailure: FailureReason | null
  needsYou: Record<string, number | null>
  /** By bot: its chats have an answer nobody looked at. */
  unread: Readonly<Record<string, boolean>>
  adjustments: Adjustments | null
  starts: StartState
}

/**
 * At the start, and again whenever the settings change: then with a version above the old one's, so
 * that no page takes the new one for it.
 */
export const createOverview = (
  config: Config,
  stored: { starts?: unknown; adjustments?: unknown } = {},
  version = 0
): Overview => ({
  version,
  config,
  worktreeRound: 0,
  botRound: 0,
  reading: null,
  worktreeFailure: null,
  bots: null,
  botsComplete: false,
  botsProven: false,
  hasNewBot: false,
  botFailure: null,
  needsYou: {},
  unread: {},
  adjustments: parseAdjustments(stored.adjustments),
  starts: forgetPrivate(
    parseStarts(stored.starts),
    new Set(config.privateProjects.map((entry) => entry.key)),
    new Set()
  )
})

const changed = (state: Overview, part: Partial<Overview>): Overview => ({
  ...state,
  ...part,
  version: state.version + 1
})

export interface Round {
  /** Counts up. A result from an earlier round than the last one applied is dropped. */
  round: number
  /** When the command was started, not when it answered: a slow read must not look like a gap. */
  readAt: number
  /**
   * The wait planned until the next read, which must then be kept: 10 s with a page open, 30 s
   * without. When the last page closes, the next read still comes after the 10 s already planned,
   * and only that read plans 30 s. Stretching the wait at once would break the gap rule, and what
   * started meanwhile would only be "found".
   */
  intervalMs: number
}

export function applyWorktrees(state: Overview, result: ReadResult<WorkspaceRow[]>, at: Round): Overview {
  if (at.round <= state.worktreeRound) return state
  const worktreeRound = at.round
  if (result.status === 'failed') {
    return changed(state, {
      worktreeRound,
      worktreeFailure: result.reason,
      starts: interruptStarts(state.starts)
    })
  }
  const { projects, notFound, privateKeys, privateSessions, subtasks } = reduceRows(result.data, state.config)
  const partial = result.status === 'partial'
  const unready = result.status === 'complete' && result.unready === true
  const atLeast = partial || unready
  let starts = forgetPrivate(state.starts, privateKeys, privateSessions)
  // Private by name until its repoId came back: its sessions are not in the baseline, nor starts.
  const opened = state.reading?.projects.some((project) => project.private && !privateKeys.has(project.key))
  if (opened) starts = interruptStarts(starts)
  return changed(state, {
    worktreeRound,
    worktreeFailure: null,
    // Only a complete read can tell that a repoId is gone.
    reading: { readAt: at.readAt, atLeast, projects, privateNotFound: notFound && !atLeast },
    starts: partial
      ? interruptStarts(starts)
      : detectStarts(starts, { ...at, main: placesOf(projects), subtasks, unready })
  })
}

/**
 * A failed count reads "?". A bot is gone only when a complete list lacks it: a failed list
 * keeps the old one, an incomplete list only adds to it.
 */
export function applyBots(
  state: Overview,
  result: ReadResult<BotRow[]>,
  needsYou: Record<string, ReadResult<number>>,
  round: number
): Overview {
  if (round <= state.botRound) return state
  const counts: Record<string, number | null> = {}
  for (const [botId, count] of Object.entries(needsYou)) {
    counts[botId] = count.status === 'complete' ? count.data : null
  }
  let { bots } = state
  if (result.status === 'complete') bots = result.data
  else if (result.status === 'partial') {
    const listed = new Set(result.data.map((bot) => bot.id))
    bots = [...result.data, ...(bots ?? []).filter((bot) => !listed.has(bot.id))]
  }
  return changed(state, {
    botRound: round,
    needsYou: counts,
    bots,
    botsComplete: result.status === 'complete',
    botsProven: state.botsProven || result.status === 'complete',
    botFailure: result.status === 'failed' ? result.reason : null
  })
}

/** `hasNewBot`: there is a bot's home that was not there when the bots were listed. */
export const applyNewBot = (state: Overview, hasNewBot: boolean): Overview => (hasNewBot === state.hasNewBot ? state : changed(state, { hasNewBot }))

/** The same state when nothing changed, so that no page is told. */
export const applyUnread = (state: Overview, unread: Readonly<Record<string, boolean>>): Overview =>
  JSON.stringify(unread) === JSON.stringify(state.unread) ? state : changed(state, { unread })

export const applyAdjustments = (state: Overview, adjustments: Adjustments): Overview =>
  changed(state, { adjustments })

// ---- Snapshot ----

/** The main agent's state only: a subagent still running does not make a session "working". */
export function stateOf(session: Pick<SessionRow, 'mainState' | 'monitoring' | 'failed'>): SessionState {
  switch (session.mainState) {
    case 'working':
      return 'working'
    case 'blocked':
    case 'waiting':
      return 'stopped'
    case 'done':
      return session.monitoring ? 'watching' : session.failed ? 'failed' : 'done'
    default:
      return session.failed ? 'failed' : 'unknown'
  }
}

/** The owner's word, then Orca's record, then nobody. Either one naming a deleted bot is ignored. */
function ownerOf(
  sessionKey: string,
  recordedBotId: string | null,
  adjustments: Adjustments,
  botIds: ReadonlySet<string>
): SessionView['owner'] {
  const manual = valueOf(adjustments.owners, sessionKey)?.value ?? null
  if (manual !== null && botIds.has(manual)) return { botId: manual, source: 'manual' }
  if (recordedBotId !== null && botIds.has(recordedBotId)) return { botId: recordedBotId, source: 'orca' }
  return null
}

/**
 * The bots to draw. Until a complete list has been read, a bot that owns something but is not
 * listed is not proven deleted, so it stays, without a name.
 */
function knownBots(state: Overview): BotRow[] {
  const bots = state.bots ?? []
  if (state.botsProven) return bots
  const owned: [string, Pick<StartEvent, 'recordedBotId'>][] = [
    ...placesOf(state.reading?.projects ?? []),
    ...state.starts.events.map((event): [string, StartEvent] => [event.sessionKey, event])
  ]
  const known = new Map(bots.map((bot) => [bot.id, bot]))
  const add = (id: string | null) => {
    if (id !== null && !known.has(id)) known.set(id, { id, name: '' })
  }
  for (const [sessionKey, { recordedBotId }] of owned) {
    add(valueOf(state.adjustments?.owners ?? {}, sessionKey)?.value ?? recordedBotId)
  }
  const drawn = new Set(state.reading?.projects.map((project) => project.key))
  for (const [key, { value }] of Object.entries(state.adjustments?.duty ?? {})) {
    const [projectKey, botId] = key.split('|')
    if (value && botId && drawn.has(projectKey!)) add(botId)
  }
  return [...known.values()]
}

/** Whose view a start belongs to, by the same rules, also after its session has closed. */
function startOwner(state: Overview): (event: StartEvent) => string | null {
  const adjustments = state.adjustments ?? emptyAdjustments()
  const botIds = new Set(knownBots(state).map((bot) => bot.id))
  return (event) => ownerOf(event.sessionKey, event.recordedBotId, adjustments, botIds)?.botId ?? null
}

const rank = (session: SessionView): number => {
  if (session.state === 'stopped') return 0
  if (session.justStarted) return 1
  if (session.state === 'failed') return 2
  return session.state === 'working' ? 3 : 4
}
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
/** By when the state began, not the last update, so a busy session does not keep moving. */
const newestFirst = (a: SessionView, b: SessionView): number =>
  b.stateStartedAt - a.stateStartedAt || byText(a.key, b.key)

function statusOf(state: Overview): Snapshot['status'] {
  const { worktreeFailure, botFailure } = state
  if (worktreeFailure === 'missing-field' || botFailure === 'missing-field') return 'unreadable'
  if (state.reading && state.bots) return worktreeFailure ? 'stale' : 'ok'
  return worktreeFailure || botFailure ? 'failed' : 'loading'
}

export function buildSnapshot(state: Overview): Snapshot {
  const status = statusOf(state)
  const drawn = status === 'ok' || status === 'stale'
  const reading = drawn ? state.reading : null
  const bots = drawn ? knownBots(state) : []
  const adjustments = state.adjustments ?? emptyAdjustments()
  const botIds = new Set(bots.map((bot) => bot.id))
  const { events } = state.starts
  const startedNow = new Set(state.starts.latest.map((event) => event.sessionKey))

  const all: SessionView[] = []
  const blocked: BlockedSpot[] = []

  function viewProject(project: Project): ProjectView | PrivateProjectView {
    const base = {
      key: project.key,
      name: project.name,
      pinned: valueOf(adjustments.pinned, project.key)?.value ?? false,
      hidden: valueOf(adjustments.hidden, project.key)?.value ?? false
    }
    // From the owner's entries alone, never from whose its sessions are.
    const responsible = bots
      .filter((bot) => valueOf(adjustments.duty, dutyKey(project.key, bot.id))?.value)
      .map((bot) => bot.id)
    if (project.private) return { ...base, private: true, sessions: project.sessions, responsible }

    const sessions = project.workspaces.flatMap((space) =>
      space.sessions.map((session): SessionView => ({
        key: session.key,
        workspaceKey: space.key,
        name: session.name,
        agent: session.agent,
        state: stateOf(session),
        justStarted: startedNow.has(session.key),
        stateStartedAt: session.stateStartedAt,
        owner: ownerOf(session.key, space.ownerBotId, adjustments, botIds)
      }))
    )
    sessions.sort(newestFirst)
    all.push(...sessions)
    for (const session of sessions) {
      if (session.state !== 'stopped') continue
      blocked.push({
        sessionKey: session.key,
        workspaceKey: session.workspaceKey,
        projectKey: project.key,
        botId: session.owner?.botId ?? null
      })
    }
    const folds = (session: SessionView, state: SessionState) => session.state === state && !session.justStarted
    const surfacedBy: ProjectView['surfacedBy'] = []
    if (base.hidden && sessions.some((session) => session.state === 'stopped')) surfacedBy.push('stopped')
    if (base.hidden && sessions.some((session) => session.justStarted)) surfacedBy.push('started')
    return {
      ...base,
      private: false,
      surfacedBy,
      sessions: sessions.length,
      unassigned: sessions.filter((session) => !session.owner).length,
      workspaces: project.workspaces.map((space) => ({ key: space.key, name: space.name, sessions: space.sessions.length })),
      links: linksOf(sessions, bots, responsible),
      active: sessions
        .filter((session) => !folds(session, 'done') && !folds(session, 'unknown'))
        .sort((a, b) => rank(a) - rank(b)),
      done: sessions.filter((session) => folds(session, 'done')),
      unknown: sessions.filter((session) => folds(session, 'unknown'))
    }
  }

  const projects = (reading?.projects ?? [])
    .map(viewProject)
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.sessions - a.sessions ||
        byText(a.name, b.name) ||
        byText(a.key, b.key)
    )

  const botOf = startOwner(state)
  const countGroup = (botId: string | null): GroupCounts => {
    const mine = all.filter((session) => (session.owner?.botId ?? null) === botId)
    const count = (wanted: SessionState) =>
      status === 'ok' ? mine.filter((session) => session.state === wanted).length : null
    return {
      sessions: mine.length,
      working: count('working'),
      stopped: count('stopped'),
      unseenStarts: drawn ? events.filter((event) => botOf(event) === botId).map((event) => event.id) : []
    }
  }
  const locked = new Set([...state.config.privateProjects.map(({ key }) => key), ...projects.filter((project) => project.private).map(({ key }) => key)])
  const secret = privateBots(adjustments, locked)
  const there = new Set(projects.map(({ key }) => key))
  // Not when rows were left out: then a project may only be missing in this reading.
  const isComplete = reading !== null && !reading.atLeast
  const goneFor = (botId: string): BotView['gone'] =>
    isComplete
      ? Object.entries(adjustments.duty).flatMap(([entry, { value }]) => {
          const [key, bot] = entry.split('|') as [string, string]
          return value && bot === botId && !there.has(key) ? [{ key, private: locked.has(key) }] : []
        })
      : []
  const botViews = bots.map((bot): BotView => ({
    id: bot.id,
    name: bot.name,
    main: bot.id === state.config.mainBotId,
    needsYou: valueOfCount(state.needsYou, bot.id),
    private: secret.has(bot.id),
    unread: status === 'ok' && !secret.has(bot.id) && Object.hasOwn(state.unread, bot.id) ? state.unread[bot.id]! : null,
    gone: goneFor(bot.id),
    ...countGroup(bot.id)
  }))

  return {
    version: state.version,
    status,
    failure: state.worktreeFailure ?? state.botFailure,
    readAt: reading?.readAt ?? null,
    atLeast: reading?.atLeast ?? false,
    botsStale: state.bots !== null && (!state.botsComplete || state.hasNewBot),
    adjustmentsMissing: state.adjustments === null,
    privateNotFound: reading?.privateNotFound ?? false,
    // Orca's own order, so nothing moves while the list stays the same.
    bots: [...botViews.filter((bot) => bot.main), ...botViews.filter((bot) => !bot.main)],
    unassigned: countGroup(null),
    projects,
    blocked,
    starts: {
      lastId: state.starts.lastId,
      unseen: unseenOf(state.starts),
      discovered: state.starts.discovered
    }
  }
}

/** Two values of plain data that say the same. */
export function isSame(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && isSame((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

/** All that `buildSnapshot` looks at, except when it was read. What is new in `Overview` counts by itself. */
function drawnOf({ version: _version, worktreeRound: _rows, botRound: _bots, reading, starts, ...rest }: Overview) {
  const { baseline: _baseline, waiting: _waiting, interrupted: _interrupted, ...marks } = starts
  return { ...rest, marks, reading: reading && { ...reading, readAt: 0 } }
}

/** `buildSnapshot`, but when a round brought nothing new, the picture before it with its version and time. */
export function nextSnapshot(state: Overview, before: { state: Overview; snapshot: Snapshot } | null): Snapshot {
  if (!before || !isSame(drawnOf(state), drawnOf(before.state))) return buildSnapshot(state)
  const { snapshot } = before
  return { ...snapshot, version: state.version, readAt: snapshot.readAt === null ? null : state.reading!.readAt }
}

/** Whether a list of the bots brought anything: the bots, their counts, or that it failed or is whole again. */
export const isBotNews = (before: Overview, after: Overview): boolean =>
  !isSame({ ...before, version: 0, botRound: 0 }, { ...after, version: 0, botRound: 0 })

/**
 * The bots that are responsible for private projects and for no other: private as a whole. By the owner's
 * choice only: what a bot happens to work on comes and goes, and so does a project that Orca leaves out once.
 */
export function privateBots(adjustments: Pick<Adjustments, 'duty'>, locked: ReadonlySet<string>): Set<string> {
  const chosen = new Map<string, boolean>()
  for (const [key, { value }] of Object.entries(adjustments.duty)) {
    const [project, bot] = key.split('|') as [string, string]
    if (value) chosen.set(bot, (chosen.get(bot) ?? true) && locked.has(project))
  }
  return new Set([...chosen].flatMap(([bot, isPrivate]) => (isPrivate ? [bot] : [])))
}

const valueOfCount = (counts: Record<string, number | null>, botId: string): number | null =>
  Object.hasOwn(counts, botId) ? (counts[botId] ?? null) : null

function linksOf(sessions: readonly SessionView[], bots: readonly BotRow[], duty: readonly string[]): LinkView[] {
  return bots.flatMap((bot) => {
    const mine = sessions.filter((session) => session.owner?.botId === bot.id)
    const responsible = duty.includes(bot.id)
    if (mine.length === 0 && !responsible) return []
    const sources = (['orca', 'manual'] as const).filter((source: OwnerSource) =>
      mine.some((session) => session.owner?.source === source)
    )
    return [{ botId: bot.id, sessions: mine.length, sources, responsible }]
  })
}

// ---- Questions a surface asks ----

/** A hidden project shows while something in it needs the owner, or the owner is in it. */
export const isShown = (project: ProjectView | PrivateProjectView, viewingProjectKey?: string | null): boolean =>
  !project.hidden || (!project.private && (project.surfacedBy.length > 0 || project.key === viewingProjectKey))
