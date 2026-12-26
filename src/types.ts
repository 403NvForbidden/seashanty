// What read.ts hands over, what the owner adjusts, and the Snapshot the drawing reads.
// Nothing here has a field for conversation text or a path.

// ---- From the three commands (read.ts) ----

export type FailureReason =
  | 'not-mac'
  | 'no-orca'
  | 'timeout'
  | 'exit-code'
  | 'not-started'
  | 'too-large'
  | 'not-json'
  | 'orca-error'
  | 'missing-field'
  | 'host-not-covered'

/**
 * `truncated` means Orca answered but left rows out: the data is real, counts read "at least N", and it
 * never moves the start baseline. `unready`: everything was listed, but some rows lacked a field and
 * are left out; counts read "at least N" as well, and nothing is concluded from what is missing. `field` names a JSON field, never its value.
 */
export type ReadResult<T> =
  | { status: 'complete'; data: T; unready?: boolean }
  | { status: 'partial'; reason: 'truncated'; data: T }
  | { status: 'failed'; reason: FailureReason; field?: string }

export interface BotRow {
  id: string
  name: string
}

export interface SessionRow {
  key: string
  paneKey: string
  /** The session that sent this one out, as Orca names it. The model decides what that means. */
  parentPaneKeys: string[]
  /** Already first line only, no URLs, at most 24 characters. Empty: Orca has not named it yet. */
  name: string
  agent: string
  /** The main agent's own state as Orca wrote it; null when Orca gave none. */
  mainState: string | null
  monitoring: boolean
  /** Its last turn ended with an error, as Orca says it. An older Orca does not. */
  failed?: boolean
  stateStartedAt: number
}

export interface WorkspaceRow {
  /** `workspaceKeyOf(worktreeId)`: Orca's own id holds the path, so only its hash leaves read.ts. */
  key: string
  name: string
  hostId: string
  kind: string
  botHome: boolean
  projectKey: string
  projectName: string
  ownerBotId: string | null
  sessions: SessionRow[]
  /** Of a bot's home only: which workspace it is, and whether its chats have an answer nobody looked at. */
  home?: { key: string; unread: boolean | null }
  /** Sessions left out because a field was missing on them. */
  unready?: number
}

// ---- The owner's manual adjustments ----

export interface Entry<T> {
  value: T
  version: number
}

/** One entry per key. A cleared entry stays, so undo can tell whether it changed since. */
export interface Adjustments {
  version: number
  /** By session key. `null` is "Follow Orca's record again". */
  owners: Record<string, Entry<string | null>>
  /** By project key (Orca's repoId). */
  hidden: Record<string, Entry<boolean>>
  pinned: Record<string, Entry<boolean>>
  /** Responsible, by `dutyKey(project key, bot id)`. Draws a line, and changes no owner and no count. */
  duty: Record<string, Entry<boolean>>
}

export type Change =
  | { kind: 'owner'; key: string; botId: string | null }
  | { kind: 'hidden' | 'pinned'; key: string; on: boolean }
  | { kind: 'duty'; key: string; botId: string; on: boolean }

/** Puts one entry back, but only while it is still at `version`. */
export interface Undo {
  change: Change
  version: number
}

// ---- Starts ----

export interface StartEvent {
  /** Grows by one per start and never repeats, so a page can ask for what it missed. */
  id: number
  sessionKey: string
  /** So that all starts of a project can go when it becomes private. */
  projectKey: string
  /** Orca's record of who opened its workspace: names the bot after the session has closed. */
  recordedBotId: string | null
}

/** Random ids, numbers and flags only: safe to store as it is. */
export interface StartState {
  baseline: {
    readAt: number
    /** The wait planned after that read; the gap rule allows twice this. */
    intervalMs: number
    /** Subtasks too, so one whose parent closes is not taken for a start. */
    sessionKeys: string[]
  } | null
  /**
   * After a restart: the baseline's sessions that no read has had since. Orca's first answers can come
   * before it has its sessions again, one after the other, and each of them is an old one.
   */
  waiting: string[]
  /** A failed or incomplete read, or a restart, since the baseline: new sessions are only "found". */
  interrupted: boolean
  lastId: number
  /** The starts nobody has looked at yet, the newest `MAX_MARKS` of them. */
  events: StartEvent[]
  /** How many older ones nobody has looked at, and the last id among them. */
  older: { count: number; upTo: number }
  /** What the latest read found, seen or not: one page looking must not take it from another. */
  latest: StartEvent[]
  /** "N more found": new in the latest read, with no way to say when they started. */
  discovered: number
}

// ---- Snapshot (what every surface draws) ----

export type SessionState = 'stopped' | 'working' | 'watching' | 'failed' | 'done' | 'unknown'
export type OwnerSource = 'orca' | 'manual'

export interface SessionView {
  key: string
  workspaceKey: string
  name: string
  agent: string
  state: SessionState
  /** Found by the latest read, which may be gone after 5 s. The page keeps the 8 s itself. */
  justStarted: boolean
  stateStartedAt: number
  owner: { botId: string; source: OwnerSource } | null
}

/** One line of the picture: this bot has `sessions` main sessions in this project, or 0 if it is only responsible. */
export interface LinkView {
  botId: string
  sessions: number
  sources: OwnerSource[]
  /** The owner made this bot responsible for the project. */
  responsible: boolean
}

export interface ProjectView {
  private: false
  key: string
  name: string
  pinned: boolean
  hidden: boolean
  /** Why a hidden project shows for now. `isShown` adds "the owner is looking at it". */
  surfacedBy: ('stopped' | 'started')[]
  /** Main sessions, finished ones included. */
  sessions: number
  unassigned: number
  workspaces: { key: string; name: string; sessions: number }[]
  /** Two or more links make it a shared project. */
  links: LinkView[]
  /** Never folded: stopped, just started, failed, working, watching. */
  active: SessionView[]
  /** "N done" and "N unknown", newest first. */
  done: SessionView[]
  unknown: SessionView[]
}

/** The only thing any surface may know about a private project. */
export interface PrivateProjectView {
  private: true
  key: string
  name: string
  pinned: boolean
  hidden: boolean
  sessions: number
  /** The bots the owner made responsible, and nothing about whose its sessions are. */
  responsible: string[]
}

/** `null` in a count means unknown and reads "?", never 0. */
export interface GroupCounts {
  sessions: number
  working: number | null
  stopped: number | null
  /** Unseen starts of this group, those of sessions that have closed included. */
  unseenStarts: number[]
}

export interface BotView extends GroupCounts {
  id: string
  name: string
  /** The main bot, chosen by id in the settings. */
  main: boolean
  needsYou: number | null
  /**
   * Responsible for private projects and for no other: nothing of it is shown but its name and a number. By
   * what the owner chose, also for a project that is not in Orca now: see `privateBots`.
   */
  private: boolean
  /** Its chats have an answer nobody looked at. `null`: Orca does not say, or the bot is private. */
  unread: boolean | null
  /** Projects the owner made it responsible for and that Orca does not have any more: listed only to be taken away. */
  gone: { key: string; private: boolean }[]
}

export interface BlockedSpot {
  sessionKey: string
  workspaceKey: string
  projectKey: string
  botId: string | null
}

export interface Snapshot {
  /** Changes whenever the state does; the worker pushes only this number. */
  version: number
  /**
   * loading: nothing read yet. ok. stale: the last read failed, the old picture stays.
   * failed: a read failed and there is no old picture. unreadable: Orca's data changed shape.
   */
  status: 'loading' | 'ok' | 'stale' | 'failed' | 'unreadable'
  failure: FailureReason | null
  /** When the drawn data was read. */
  readAt: number | null
  /** Rows were left out: counts read "at least N". */
  atLeast: boolean
  /** The last read of the bot list failed or was incomplete, so older entries are kept. */
  botsStale: boolean
  /** "Your changes could not be read". */
  adjustmentsMissing: boolean
  /** "Choose the private projects again": a private project's repoId is not in Orca any more. */
  privateNotFound: boolean
  bots: BotView[]
  unassigned: GroupCounts
  projects: (ProjectView | PrivateProjectView)[]
  /** Every stopped session, without its name. */
  blocked: BlockedSpot[]
  starts: {
    lastId: number
    /** "N new". */
    unseen: number
    discovered: number
  }
}
