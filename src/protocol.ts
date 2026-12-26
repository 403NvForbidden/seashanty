// What the pages and the worker say to each other. Types only, so both sides can import it.
// Nothing here carries a path, conversation text, or anything of a private project beyond its name,
// its total and the bots the owner made responsible for it.
import type { Snapshot, StartEvent } from './types.ts'

export type Surface = 'page' | 'panel'

export type Theme = 'console' | 'sea' | 'folder' | 'grid' | 'workshop' | 'footprint'
export type Mode = 'follow' | 'light' | 'dark'
/** 'follow': the language of Orca, or of the place that shows the page. */
export type Language = 'follow' | 'zh' | 'en'
/** Left to right, hub, top down, metro, islands. */
export type Layout = 'wires' | 'hub' | 'topdown' | 'metro' | 'islands'
/** Plain tree, icon tree, one line, and the timeline of one bot. */
export type Side = 'tree' | 'icons' | 'line' | 'timeline'

export interface Settings {
  theme: Theme
  mode: Mode
  language: Language
  /** `null`: never chosen, so the page follows the system's reduced motion setting. */
  motion: 'on' | 'off' | null
  layout: Layout
  side: Side
  /** What the full page shows: who works where, or when. */
  view: 'map' | 'timeline'
  /** Whether the plugin keeps the times of the sessions: see `timeline`. */
  times: 'on' | 'off'
  /** What the press on "Deep sea" replaced and the next theme brings back: see ui/deep-sea.ts. */
  beforeDeepSea: { layout?: Layout; mode?: Mode } | null
  /** The main bot's id. `null`: none, and the first row has only the owner. */
  mainBot: string | null
  /** By `ProjectView.key`. The name is kept for when that key is gone from Orca. */
  privateProjects: { key: string; name: string }[]
}

/**
 * What was stored cannot be read. Nothing is drawn then, because the private projects are not known
 * either: the page says so and offers `reset`. The worker goes on trying, and pushes `changed` once
 * it can read. Every request but `hello`, `snapshot`, `reset` and `open` with `page` then rejects
 * with `unavailable`.
 */
export interface Unreadable {
  unreadable: true
}

/**
 * `run` is a random id per start of the worker. `version` only grows within one run: a page
 * compares `run` first, and takes any version of a new run.
 */
export interface Hello {
  pageId: string
  run: string
  version: number
  settings: Settings
  /** The view opened last; `bot: null` is "No bot". `null`: none yet. */
  lastViewed: { bot: string | null } | null
  /** The full page only, and only once: go to this bot's view, because `open` with `page` asked. */
  show?: { bot: string | null }
}

export interface SnapshotAnswer {
  run: string
  version: number
  snapshot: Snapshot
  starts: { lastId: number }
}

export interface StartsAnswer {
  /** Oldest first. Each stays lit for 8 s from the first frame the page drew it in. */
  events: StartEvent[]
  /** Lower than the `after` asked with: the worker lost its record, so `events` is everything. */
  lastId: number
}

/**
 * `svg` has only checked shapes. `upload` is the code of a picture the owner gave the bot, another one for
 * another picture: the request `upload` brings it. `missing` is a code for hints, not words for the screen.
 */
export type AvatarAnswer = { svg: string } | { upload: string } | { missing: string }
/** One of `parts` pieces of a PNG in base64. All of them in a row are the whole. */
export type UploadAnswer = { png: string; parts: number } | { missing: string }

/** `page` opens or reveals the full page on that bot's view (`null`: "No bot"). */
export type OpenInput =
  | { kind: 'session' | 'workspace' | 'bot'; key: string }
  | { kind: 'page'; bot: string | null }
/**
 * gone: it is not in Orca any more, and a fresh snapshot follows. only-workspace: its workspace is
 * open, but Orca could not go to the session itself. failed: nothing was opened, or Orca could not
 * be asked. `page` only ever fails with `failed`. `ok` also when a newer press took over.
 */
export type OpenAnswer = { ok: true } | { ok: false; why: 'gone' | 'only-workspace' | 'failed' }

export type AdjustOp = 'assign' | 'auto' | 'hide' | 'show' | 'pin' | 'unpin' | 'duty' | 'offDuty'
/**
 * `key`: a session's for assign and auto, a project's for the others. `bot`: for assign, duty and
 * offDuty. `duty` makes that bot responsible for the project, `offDuty` ends it.
 */
export interface AdjustInput {
  op: AdjustOp
  key: string
  bot?: string
}

/** What the sidebar follows. `session` only when it is certain which one the owner is in. */
export type FocusAnswer =
  | { kind: 'bot'; bot: string }
  | { kind: 'project'; project: string; bot: string | null; session: string | null }
  | { kind: 'private'; project: string }
  | { kind: 'none' }

// ---- The timeline ----

/** From and to, in ms. */
export type Span = [number, number]
/** `null`: not over yet. */
export type OpenSpan = [number, number | null]
/**
 * Who a turn answers: the owner's own hand, mail from another agent (work handed out is mail too), a
 * schedule, a command such as clearing the chat. `other`: Orca does not say, as for every terminal agent.
 */
export type TurnBy = 'owner' | 'mail' | 'schedule' | 'command' | 'other'
/**
 * What the times come from: the chats' turns, the message times of terminal agents, work handed out
 * between sessions, and the items of the bots.
 */
export type SourceName = 'turns' | 'terminals' | 'dispatches' | 'items'

/** One stretch of work, without the time it stood still for a question to the owner. */
export interface TimelinePiece {
  a: number
  b: number
  by: TurnBy
  /** `false`: an estimate, from message times or from what the map saw. */
  exact: boolean
  /** Goes on right now: `b` is `now`. */
  running?: true
}

/** All stretches are cut to the day; only `null` is open. */
export interface TimelineSession {
  /** Twice on a day when the session moved to another project meanwhile, once for each. */
  key: string
  /** As on the map: what the owner chose, then Orca's record. `null`: no bot. */
  bot: string | null
  /** `null`: a bot's own chat. */
  project: string | null
  /**
   * The one on the map, as long as the session is there. Later the one that was kept: empty when it was
   * the first words of a message. Then `agent` and the start stand for it. A bot's own chat has none.
   */
  name: string
  /** Such as claude. Empty: not known. */
  agent: string
  /**
   * Oldest first; estimates may overlap. None: it was handed work or asked something, but its times are
   * not known.
   */
  pieces: TimelinePiece[]
  /** In ms, overlaps once. */
  work: number
  /**
   * More than one bot handed it work, one after the other: then it is there once for each, with the work that came
   * after. All but the last one say so.
   */
  earlier?: true
  /** Questions to the owner. */
  asks: OpenSpan[]
  /** Work it was handed. `again`: after it had handed in before. */
  dispatches: TimelineDispatch[]
}
export interface TimelineDispatch {
  /** The bot whose chat handed it out. `null`: another session, or somebody unknown. */
  bot: string | null
  /** The true times, which may be on another day. */
  out: number
  back: number | null
  ok: boolean
  again: boolean
  /** Questions to whoever handed it out. */
  asks: OpenSpan[]
  /** When its terminal was closed, if Orca wrote that down. It may have been opened again later. */
  closed?: number
}

/** Pieces of work with less than 15 minutes between them. Under 5 minutes of `work` it gets no words. */
export interface TimelineBurst {
  a: number
  b: number
  /** In ms, overlaps once. */
  work: number
  /** Keys, the one with most work first. */
  sessions: string[]
  projects: string[]
  /** `null` is "No bot". */
  bots: (string | null)[]
  /** Pieces of work handed out, handed in and failed meanwhile. */
  out: number
  back: number
  failed: number
}
/** More than 45 minutes without a burst of 5 minutes or more. `work`: what little there was, in ms. */
export interface TimelinePause {
  a: number
  b: number
  work: number
}
export interface TimelineScope {
  /** In projects, in ms, overlaps once. */
  work: number
  /** In the bots' own chats. */
  chat: number
  /** Of the work in projects; when there is none, of the chats. */
  bursts: TimelineBurst[]
  pauses: TimelinePause[]
}
export interface TimelineBot extends TimelineScope {
  /** `null`: the sessions of no bot. */
  id: string | null
  /** `null`: this bot is not in Orca any more. */
  name: string | null
  /** The part of `chat` that answers the owner. */
  mine: number
  /** Messages in its own chats, by who sent them. */
  messages: Record<TurnBy, number>
}

/** The owner by an answer, so that the bot goes on; the owner by closing it or putting it back; the bot by itself. */
export type WaitEnd = 'owner' | 'closed' | 'bot'
/** A session that an item's work was handed to. */
export interface TimelineLink {
  /** `null`: Orca does not say which. */
  session: string | null
  /** `null`: a bot's own chat. */
  project: string | null
  /** The one on the map, or the one that was kept. Missing: a bot's own chat, or it has none that may be shown. */
  name?: string
  /** The end of its last work up to the end of the day, which may be days ago. `null`: its times are not known. */
  last: number | null
  /** How long it worked since the item began to wait, in ms. */
  since: number
}
export interface TimelineWaiting {
  items: {
    /** Orca's number of the item. */
    item: number
    bot: string
    /** `null`: gone, or its bot is also responsible for a private project. */
    title: string | null
    /** Cut to the day. */
    spans: OpenSpan[]
    /** When the last of `spans` really began, which may be days ago. */
    since: number
    /** The same for each of `spans`. */
    began?: number[]
    /** Who ended each of `spans`. `null`: still open, or Orca did not say. */
    by?: (WaitEnd | null)[]
    /**
     * Only of one that is open at the end of the day: the sessions its work was handed to. Without it nobody can say
     * whether anything stands still.
     */
    links?: TimelineLink[]
    /** What all of them worked since it began to wait, in ms, overlaps once. */
    worked?: number
    /**
     * The owner does not want to see it waiting: every wait that began up to then. One that begins later is
     * there again. `steps` still counts it.
     */
    ignored?: number
  }[]
  /**
   * Only of now, by bot: open items that are not in `items`, and not ignored either. `private`: about a private project.
   * `unknown`: nobody can say what they are about. Only numbers, so that nothing that waits is overlooked. Missing when
   * the items could not be read.
   */
  withheld?: { bot: string; private: number; unknown: number }[]
  /**
   * Other items may have waited than `items` has: there is a private project, or one cannot be shown now or could not on
   * this day. One word for all bots: whose it would be says who works in a private project. Without it the items are all
   * there was.
   */
  unsure?: true
  /** How many wait, from `a` to `b`. Without the items the page leaves out it has to count again. */
  steps: { a: number; b: number; count: number }[]
}

/** One day, ready to draw. `buildDay` (src/timeline/day.ts) makes it, also without the plugin, from the lines of the files. */
export interface TimelineDay {
  /** `YYYY-MM-DD` on this Mac's clock. */
  day: string
  /** From midnight to midnight: 23 or 25 hours when the clocks change. */
  from: number
  to: number
  now: number
  /** `sums`: the day is older than what is kept in detail. Then only `sums` and `private` have something. */
  detail: 'full' | 'sums'
  /**
   * Since when the plugin keeps the times itself. What is older came from Orca afterwards: without the
   * sessions deleted before. `null`: it has not kept any yet.
   */
  keptSince: number | null
  /** Nobody read Orca: closed, asleep or not readable. Only from `keptSince` to `now`. */
  unknown: Span[]
  /** The first day there is anything of. `null`: there is none. */
  first: string | null
  /** `false`: switched off in the gear. What was kept before is still here. */
  keeping: boolean
  /** Sources that were missing on this day, or are now: their numbers are too low. */
  off: SourceName[]
  all: TimelineScope
  /** Those with something on this day, most work first. */
  bots: TimelineBot[]
  /** Of the sessions, and of `sums`. */
  projects: { key: string; name: string }[]
  /** Oldest first. */
  sessions: TimelineSession[]
  waiting: TimelineWaiting
  /** Work handed out to a session nobody knows: those of the others stand with them. */
  handed: { bot: string | null; project: string | null; out: number; back: number | null; ok: boolean }[]
  /** A private project has a number and nothing else, and so has a bot that is only for private ones. */
  private: { of: 'project' | 'bot'; key: string; name: string; sessions: number }[]
  sums: { bot: string | null; project: string | null; work: number; sessions: number }[]
  /** Of today: when the last turn of each session that is in Orca now ended. Orca's own state may be older. */
  ended?: Record<string, number>
}

export type ChangedWhat = 'snapshot' | 'starts' | 'settings' | 'adjustments' | 'avatars' | 'show'

/**
 * A request rejects with an Error that has a `code`: `invalid_params` for a wrong input,
 * `unavailable` when the worker could not read or store what it needs (nothing was changed then).
 */
declare module 'orca' {
  interface PluginRequests {
    /**
     * Every 10 s while visible, and once with `visible: false` when hidden. `locale`: what 'follow'
     * comes to there. The worker has no locale of its own, and writes the status bar with the last one.
     */
    hello: { input: { surface: Surface; visible: boolean; locale?: Exclude<Language, 'follow'> }; output: Hello | Unreadable }
    snapshot: { output: SnapshotAnswer | Unreadable }
    starts: { input: { after: number }; output: StartsAnswer }
    avatars: { input: { botIds: string[] }; output: Record<string, AvatarAnswer> }
    /** `part` counts from 0. In parts, because one answer may have 1 MiB and one picture 2. */
    upload: { input: { bot: string; code: string; part: number }; output: UploadAnswer }
    /**
     * The owner opened this bot's view, or the all-bots page (`all`), which sees every start and
     * also the older ones that are only counted. `upTo`: the `starts.lastId` of the snapshot on
     * screen.
     */
    viewed: { input: { bot: string | null; upTo: number } | { all: true; upTo: number }; output: { ok: true } }
    /** Only after a press. */
    open: { input: OpenInput; output: OpenAnswer }
    adjust: { input: AdjustInput; output: { undo: string } }
    /** `ok: false`: that entry was changed again since, so nothing was put back. */
    undo: { input: { token: string }; output: { ok: boolean } }
    settings: { output: Settings }
    setSettings: { input: { patch: Partial<Settings> }; output: Settings }
    /**
     * Only after the person confirmed on the page. Starts over with whatever stored part cannot be
     * read: everything while `unreadable`, or only the adjustments while the snapshot says
     * `adjustmentsMissing`. What can be read stays, so a second press does nothing.
     */
    reset: { output: { ok: true } }
    /**
     * Only after a press: reads at once all that otherwise comes in turns. A press during such a round joins it, and there is
     * at most one in 2 s. `ok: false`: Orca did not answer, and the snapshot says why. Every open page hears what is new.
     */
    refresh: { output: { ok: boolean } }
    /** The sidebar only. `workspaceId` as `workspace.readContext` gives it. */
    focus: { input: { workspaceId: string | null }; output: FocusAnswer }
    /**
     * One day of the timeline, `YYYY-MM-DD`. For today Orca is read first when the last look is more than
     * 10 s old. No push says that a day changed: ask again with a new snapshot.
     */
    timeline: { input: { day: string }; output: TimelineDay }
    /**
     * Takes an item that waits for the owner out of the timeline, or puts it back. Nothing in Orca changes.
     * `since`: as the item had it. A new snapshot follows.
     */
    ignore: { input: { item: number; since: number; on: boolean }; output: { ok: true } }
    /**
     * Deletes all times that were kept. Only after the person confirmed, and only while `times` is off:
     * otherwise it rejects with `invalid_params`.
     */
    forgetTimes: { output: { ok: true } }
  }
  interface PluginPanelEvents {
    /** The page asks for what it needs of `what`; for `show` it says hello. */
    changed: { run: string; version: number; what: ChangedWhat[] }
  }
}
