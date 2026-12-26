// Reads times out of Orca's own databases. None of them is a documented interface, so every field is
// checked, and a source whose shape changed is off until it is right again; the others go on.
//
// The conversations are in the same tables. `SQL` is every statement there is, and none of them gives any of
// that back: test/timeline/statements.test.ts reads them. One looks for a session's name in it, inside
// SQLite, and says only yes or no. A connection only reads, and is closed after every look. A database that
// Orca has open must be in WAL mode, where a reader never holds up a writer. One that Orca closed is read
// without any lock and without the two files SQLite would make beside it.
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { OpenSpan, SourceName, Span, TurnBy, WaitEnd } from '../protocol.ts'
import { cleanSessionName } from '../model.ts'
import { AGENT } from '../read.ts'
import { merge } from './day.ts'
import { isTime } from './lines.ts'
import type { Database, Sqlite } from './sqlite.ts'

const FILES = {
  chats: 'agent-session-domain.db',
  search: 'ai-vault/session-search.sqlite',
  links: 'agent-hooks/agent-identities.db',
  mail: 'orchestration.db',
  items: 'bot-items.sqlite'
} as const

/**
 * The tables without which a source says nothing. Orca makes most of these files only when there is something to put
 * in: no file, or one without any table, is a new Orca. One that has others but not these was changed.
 */
const TABLES: Record<keyof typeof FILES, readonly string[]> = {
  chats: ['journal_chat_state', 'journal_items', 'agent_session_records'],
  search: ['sessions', 'messages'],
  links: ['provider_links'],
  mail: ['dispatch_contexts', 'worker_dispatches', 'question_threads'],
  items: ['items', 'item_events', 'item_links']
}

// ---- Whether a name stands in a message ----

/** Quick, for the whole of a long message: without the usual marks. */
const MARKS = ' \n\r\t\u00a0#*`>_-"\'.…[](){}<:;,!?/\\|&+=~$@%「」『』“”‘’，。：；、（）【】《》！？·—–'
const quick = (value: string): string =>
  `lower(${[...MARKS].reduce((inner, mark) => `replace(${inner}, char(${mark.codePointAt(0)}), '')`, value)})`
/**
 * Sure, for the first letters of it, where names come from: what is no letter and no digit goes, by its code.
 * SQLite knows small and capital letters only of ASCII, so that accented Latin ones go as well.
 */
const NO_LETTERS = [
  [0x00, 0x2f], [0x3a, 0x40], [0x5b, 0x60], [0x7b, 0x36f], [0x61c, 0x61c], [0x180e, 0x180e], [0x1e00, 0x1eff], [0x2000, 0x2bff], [0x2e00, 0x2e7f], [0x3000, 0x3004],
  [0x3006, 0x3030], [0x303d, 0x303f], [0x30fb, 0x30fb], [0xd800, 0xf8ff], [0xfe00, 0xfe6f], [0xfeff, 0xff0f], [0xff1a, 0xff20], [0xff3b, 0xff40], [0xff5b, 0xff65], [0xffe0, 0xffff],
  [0x1f000, 0x1faff], [0xe0000, 0x10ffff]
] as const
const letter = `CASE WHEN ${NO_LETTERS.map(([a, b]) => `c BETWEEN ${a} AND ${b}`).join(' OR ')} THEN ''
      WHEN c BETWEEN 1040 AND 1071 OR c BETWEEN 913 AND 939 THEN char(c + 32) WHEN c BETWEEN 1024 AND 1039 THEN char(c + 80) ELSE lower(char(c)) END`

export const SQL = {
  tables: `SELECT name FROM sqlite_master WHERE type = 'table'`,
  chats: `SELECT session_id, workspace_id, epoch, last_sequence FROM journal_chat_state WHERE epoch IS NOT NULL`,
  name: `SELECT json_extract(record_json, '$.conversationName') AS name, json_extract(record_json, '$.provider') AS agent
    FROM agent_session_records WHERE session_id = ?`,
  typed: `WITH RECURSIVE
    name(id, text) AS (SELECT key, value FROM json_each(?)),
    message(id, text) AS (SELECT i.ordinal * 100 + b.key, json_extract(b.value, '$.text') FROM journal_items i, json_each(i.payload_json, '$.body.blocks') b
      WHERE i.session_id = ? AND i.epoch = ? AND i.ordinal > ? AND i.kind = 'message' AND i.message_role = 'user'),
    walk(part, id, rest, c, plain) AS (
      SELECT 'name', id, substr(text, 2), unicode(text), '' FROM name
      UNION ALL SELECT 'message', id, substr(text, 2, 400), unicode(text), '' FROM message WHERE text <> ''
      UNION ALL SELECT part, id, substr(rest, 2), unicode(rest), plain || ${letter} FROM walk WHERE c IS NOT NULL),
    done(part, id, plain) AS (SELECT part, id, plain FROM walk WHERE c IS NULL)
    SELECT EXISTS (SELECT 1 FROM name n, message m WHERE instr(${quick('substr(m.text, 1, 20000)')}, ${quick('n.text')}) > 0)
      OR EXISTS (SELECT 1 FROM done n WHERE n.part = 'name' AND (n.plain = '' OR EXISTS (SELECT 1 FROM done m WHERE m.part = 'message' AND instr(m.plain, n.plain) > 0))) AS found`,
  opening: `SELECT (SELECT min(ordinal) FROM journal_items WHERE session_id = ? AND epoch = ? AND kind = 'message' AND message_role = 'user' AND hidden = 0) AS message,
    (SELECT min(ordinal) FROM journal_items WHERE session_id = ? AND epoch = ? AND turn_marker = 1 AND hidden = 0) AS turn`,
  adopted: `SELECT 1 AS found FROM agent_session_records WHERE adopted_native_id = ? LIMIT 1`,
  turns: `SELECT sequence, item_id, lifecycle_state, turn_completed_at,
      json_extract(payload_json, '$.body.startedAt') AS started,
      json_extract(payload_json, '$.body.durationMs') AS lasted
    FROM journal_items
    WHERE session_id = ? AND epoch = ? AND turn_marker = 1 AND hidden = 0 AND subagent_row = 0 AND sequence >= ?
    ORDER BY sequence`,
  messages: `SELECT ordinal, json_extract(payload_json, '$.observedAt') AS at,
      json_type(payload_json, '$.body.typedBy.by') AS typed,
      json_extract(payload_json, '$.body.from.kind') AS sender,
      json_extract(payload_json, '$.body.origin') AS origin,
      json_type(payload_json, '$.body.command') AS command
    FROM journal_items
    WHERE session_id = ? AND epoch = ? AND kind = 'message' AND message_role = 'user' AND hidden = 0 AND subagent_row = 0 AND ordinal > ?
    ORDER BY ordinal`,
  asks: `SELECT json_extract(payload_json, '$.observedAt') AS at,
      json_extract(payload_json, '$.body.resolution.resolvedAt') AS resolved
    FROM journal_items
    WHERE session_id = ? AND epoch = ? AND kind IN ('approval', 'question') AND hidden = 0`,
  signs: `SELECT json_extract(payload_json, '$.observedAt') AS at
    FROM journal_items
    WHERE session_id = ? AND epoch = ? AND turn_item_id = ? AND hidden = 0 AND kind IS NOT 'status'
    ORDER BY at`,
  links: `SELECT provider_session_id, orca_session_id, agent FROM provider_links WHERE execution_host = 'local'`,
  transcripts: `SELECT id, session_id, cwd FROM sessions WHERE id > ? ORDER BY id`,
  newest: `SELECT max(id) AS id FROM messages`,
  extent: `SELECT count(*) AS count, max(id) AS id FROM messages WHERE session_row_id = ?`,
  times: `SELECT role, ts FROM messages WHERE session_row_id = ? AND ts IS NOT NULL ORDER BY ts`,
  dispatches: `SELECT d.id, d.assignee_orca_session_id AS session, d.creator_orca_session_id AS creator, d.dispatched_at, d.completed_at,
      d.status, d.follow_up_of_dispatch_id AS follows, w.worktree_id AS workspace,
      EXISTS (SELECT 1 FROM json_each(w.effects) e
        WHERE json_extract(e.value, '$.kind') = 'worktree' AND json_extract(e.value, '$.action') LIKE 'created%') AS made
    FROM dispatch_contexts d LEFT JOIN worker_dispatches w ON w.dispatch_id = d.id
    WHERE d.dispatched_at IS NOT NULL`,
  threads: `SELECT dispatch_id, created_at, answered_at, closed_at FROM question_threads`,
  closings: `SELECT owner_dispatch_id AS id, release_completed_at AS at FROM worker_terminal_resources WHERE release_completed_at IS NOT NULL`,
  statuses: `SELECT id, item_uid, created_at, json_extract(data, '$.to') AS status FROM item_events WHERE kind = 'status' AND id > ? ORDER BY id`,
  enders: `SELECT id, json_extract(actor, '$.kind') AS sender FROM item_events WHERE kind = 'status' AND id > ?`,
  items: `SELECT uid, number, owner_bot_id FROM items`,
  title: `SELECT title FROM items WHERE number = ?`,
  linked: `SELECT i.number, l.ref FROM item_links l JOIN items i ON i.uid = l.item_uid WHERE l.kind = 'dispatch'`
} as const

// ---- What comes out ----

export interface Turn {
  session: string
  /** Orca's id of the workspace. It holds a path: only to find the project with. */
  workspace: string
  start: number
  /** `null`: goes on. */
  end: number | null
  exact: boolean
  by: TurnBy
  waits: OpenSpan[]
  messages: Partial<Record<TurnBy, number>>
}
/** What was handed out, and where to. */
export interface Work {
  session: string | null
  /** The session's workspace, also when the session itself is gone. */
  workspace: string | null
  start: number
}
export interface Dispatch extends Work {
  id: string
  creator: string | null
  end: number | null
  ok: boolean
  again: boolean
  asks: OpenSpan[]
}
export interface Wait {
  item: number
  bot: string
  start: number
  end: number | null
  /** Who ended it, when Orca says so. */
  by?: WaitEnd
}
/**
 * `ok`. `empty`: Orca has not begun with it yet, so there is nothing to miss. `changed`: a table or field is gone,
 * which `field` names. `not-read`: closed, busy, or not there any more; it may pass.
 */
export type SourceState = { state: 'ok' } | { state: 'empty' } | { state: 'changed'; field: string } | { state: 'not-read' }

export interface Look {
  /** Found since the last look, each once. */
  turns: Turn[]
  dispatches: Dispatch[]
  waits: Wait[]
  /** All that goes on now. */
  running: { turns: Turn[]; dispatches: Dispatch[]; waits: Wait[] }
}

// ---- Checking ----

class Changed extends Error {
  readonly field: string
  constructor(field: string) {
    super('changed')
    this.field = field
  }
}
/** Orca has not made this database, or nothing in it yet. */
class Empty extends Error {}
/** Orca opened a database that was read without a lock: what came out may be half of two states. */
class Disturbed extends Error {}
/** The same, when SQLite notices it first. */
const isTorn = (error: unknown): boolean => error instanceof Disturbed || /malformed(?! JSON)|not a database/i.test(messageOf(error))
/**
 * A field that is wrong on some rows is Orca's business; one that is right on none has changed. `good` is
 * kept from look to look: Orca does not change while it runs.
 */
class Fields {
  private readonly good: Set<string>
  private readonly bad = new Set<string>()
  constructor(good: Set<string>) {
    this.good = good
  }
  note(field: string, isGood: boolean): boolean {
    ;(isGood ? this.good : this.bad).add(field)
    return isGood
  }
  refuse(): void {
    for (const field of this.bad) if (!this.good.has(field)) throw new Changed(field)
  }
}

const textOf = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)
const numberOf = (value: unknown): number => (typeof value === 'number' ? value : 0)
const UTC = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(\.\d+)?Z?$/
/** These are UTC, some with a space and no zone. */
function utc(value: unknown): number | null {
  if (typeof value !== 'string' || !UTC.test(value)) return null
  const time = Date.parse(`${value.replace(' ', 'T').replace(/Z$/, '')}Z`)
  return isTime(time) ? time : null
}

// ---- Rules ----

/** After this long without a sign, an interrupted turn or a terminal agent was not at work. */
const SILENCE = 15 * 60_000
/** A message opens a turn from a minute before to a moment after its start. */
const OPENS_BEFORE = 60_000
const OPENS_AFTER = 5_000
/** A turn's end may be a moment ahead of the clock it is read with. */
const AHEAD = 60_000
const OVER: readonly unknown[] = ['completed', 'interrupted', 'failed', 'cancelled', 'unverifiable']
const GOING: readonly unknown[] = ['running', 'pending']

interface Message {
  ordinal: number
  at: number
  by: TurnBy
}
function openerOf(messages: readonly Message[], start: number, end: number): TurnBy {
  if (messages.some(({ at, by }) => by === 'owner' && at > start + OPENS_AFTER && at <= end)) return 'owner'
  return messages.filter(({ at }) => at >= start - OPENS_BEFORE && at <= start + OPENS_AFTER).at(-1)?.by ?? 'other'
}

/** Orca ends an interrupted turn when it starts again: it ended at the last sign before a silence. */
function lastSign(start: number, end: number, signs: readonly number[]): number {
  let last = start
  for (const at of signs) {
    if (at > end || at - last > SILENCE) break
    last = Math.max(last, at)
  }
  return end - last > SILENCE ? last : end
}

/** From each message to the agent's next one, when that is near: this is all a terminal agent leaves. */
function stretches(messages: readonly { at: number; isAgent: boolean }[]): Span[] {
  const sorted = [...messages].sort((x, y) => x.at - y.at)
  return merge(sorted.slice(1).flatMap(({ at, isAgent }, index): Span[] => {
    const before = sorted[index]!.at
    return isAgent && at - before <= SILENCE && at > before ? [[before, at]] : []
  }))
}

// ---- The reader ----

interface Chat {
  workspace: string
  epoch: string
  /** Orca's counter when it was last read: while it stands, nothing in this chat is new. */
  seen: number
  /** The first turn to ask for next time: the oldest that goes on, or what comes next. */
  from: number
  messages: Message[]
  lastOrdinal: number
  /** The messages up to here are counted. */
  countedTo: number
  running: Turn[]
  /** What Orca calls it, and what the map did when that was read. */
  named: string
  onMap: string
  /** It stands in a message, or nobody can say because the first one is not there. Asked up to this message. */
  isTyped: boolean
  hasFirst: boolean
  askedTo: number
  agent: string
}
interface Transcript {
  provider: string
  folder: string | null
  count: number
  newest: number
  messages: { at: number; isAgent: boolean }[]
}
/** What a session's transcripts come to. There can be two, when an agent began a new file. */
interface Heard {
  folder: string | null
  stretches: Span[]
  last: number
}

export interface OrcaDeps {
  sqlite: Sqlite
  /** Orca's data folder. */
  folder: string
  now: () => number
  /** Where an agent in a terminal belongs, from what is known of it and the folder it ran in. `null`: nobody can say for sure. */
  workspaceOf: (session: string, folder: string | null) => string | null
  /** Whether this workspace is an open project's: of all others not even the names of the sessions are read. */
  isNamed: (workspace: string) => boolean
  /** What the map calls a session: another name there is a reason to ask again. */
  mapName: (session: string) => string
  /** Whether it is known what this workspace is. A chat in another one is asked for again later. */
  isKnown: (workspace: string) => boolean
}

/** Whether there is nothing about this source that is not known. */
export const isWhole = ({ state }: SourceState): boolean => state === 'ok' || state === 'empty'

export class OrcaTimes {
  readonly states: Record<SourceName, SourceState> = { turns: { state: 'not-read' }, terminals: { state: 'not-read' }, dispatches: { state: 'not-read' }, items: { state: 'not-read' } }
  private readonly deps: OrcaDeps

  private chats = new Map<string, Chat>()
  /** The workspace of every chat, those not read yet included. */
  private places = new Map<string, string>()
  private links = new Map<string, string>()
  private readonly agents = new Map<string, string>()
  private transcripts = new Map<number, Transcript>()
  private readonly heard = new Map<string, Heard>()
  /** By session: finished stretches up to here have come out. */
  private readonly doneTo = new Map<string, number>()
  private terminals = new Map<string, Turn | null>()
  private newestMessage = -1
  private readonly settled = new Set<string>()
  private going: Dispatch[] = []
  /** By dispatch: when the terminal of the one that got it was closed. Not in the files: Orca keeps it. */
  closings: ReadonlyMap<string, number> = new Map()
  private readonly dispatched = new Map<string, Work>()
  /** By session, and by the id of the hand-out. */
  private readonly handed = new Map<string, Map<string, Dispatch>>()
  /** By session: the workspace it was sent to work in. */
  private readonly sentTo = new Map<string, string>()
  /** By item: the dispatches it is about. */
  private itemLinks = new Map<number, string[]>()
  /** By workspace: the chat that had it made. */
  private makers = new Map<string, string>()
  private lastEvent = 0
  private readonly waiting = new Map<string, number>()
  private open: Wait[] = []
  private readonly stamps = new Map<string, string>()
  private readonly good = new Set<string>()
  /** Sources that were there in this run: what is gone afterwards is no new Orca. */
  private readonly met = new Set<SourceName>()
  private lastLook = 0
  private breath = 0

  constructor(deps: OrcaDeps) {
    this.deps = deps
  }

  /** The chat in which this workspace was asked for, by the record of the dispatch that made it. */
  makerOf = (workspace: string): string | undefined => {
    const maker = this.makers.get(workspace)
    return maker === undefined ? undefined : this.places.get(maker)
  }
  chatPlaces = (): ReadonlyMap<string, string> => this.places
  workspaceOfChat = (session: string): string | undefined => this.places.get(session)
  /**
   * Only a name that may be written down: not one that stands in a message, and none of an agent in a
   * terminal, because its messages are not read, and so nobody can say.
   */
  nameOf = (session: string): string => {
    const chat = this.chats.get(session)
    return chat?.hasFirst && !chat.isTyped ? cleanSessionName(chat.named) : ''
  }
  agentOf = (session: string): string => this.chats.get(session)?.agent ?? this.agents.get(session) ?? ''
  workspaceSentTo = (session: string): string | undefined => this.sentTo.get(session)
  /** Who got it, as Orca has it now. `null`: nobody yet, or it has no record of it. */
  receiverOf = (id: string): string | null => this.dispatched.get(id)?.session ?? null
  /** Everything that was ever handed to this session, as far as Orca has it. */
  handedTo = (session: string): readonly Dispatch[] => [...(this.handed.get(session)?.values() ?? [])]
  /** The work of an item: every dispatch it is about, `null` for one Orca forgot. */
  workOfItem = (item: number): (Work | null)[] =>
    (this.itemLinks.get(item) ?? []).map((ref) => this.dispatched.get(ref) ?? null)
  /** Whether this session's times come from one of the sources, so that nobody needs to watch it. */
  covers = (session: string): boolean =>
    (this.states.turns.state === 'ok' && this.places.has(session)) || (this.states.terminals.state === 'ok' && this.terminals.has(session))

  /** Items or work handed out changed with the last look: also what comes out of no line, such as a title or a link. */
  isOther = false
  async look(): Promise<Look> {
    const look: Look = { turns: [], dispatches: [], waits: [], running: { turns: [], dispatches: [], waits: [] } }
    this.breath = performance.now()
    this.isOther = false
    // Work handed out first: it says who made the workspaces that are gone.
    await this.source('dispatches', async () => look.dispatches.push(...(await this.readDispatches())))
    await this.source('turns', async () => look.turns.push(...(await this.readChats())))
    await this.source('terminals', async () => look.turns.push(...(await this.readTerminals())))
    await this.source('items', async () => look.waits.push(...(await this.readItems())))
    const running = [...[...this.chats.values()].flatMap((chat) => chat.running), ...[...this.terminals.values()].filter((turn) => turn !== null)]
    look.running = { turns: running, dispatches: this.going, waits: this.open }
    return look
  }

  /** `null`: they could not be read now. */
  async titles(items: readonly number[]): Promise<Map<number, string> | null> {
    const found = new Map<number, string>()
    if (items.length === 0) return found
    if (this.states.items.state === 'empty') return found
    if (this.states.items.state !== 'ok') return null
    return this.with(['items'], async ([db]) => {
      const title = db!.prepare(SQL.title)
      for (const item of items) {
        const text = textOf(title.all(item)[0]?.title)
        if (text) found.set(item, text)
      }
    }).then(() => found, () => null)
  }

  // ---- Opening ----

  /** `read` hands over what it found only at its end, so that nothing of a disturbed reading gets out. */
  private async source(name: SourceName, read: () => Promise<unknown>, isAgain = false): Promise<void> {
    try {
      await read()
      this.states[name] = { state: 'ok' }
      this.met.add(name)
    } catch (error) {
      this.states[name] = error instanceof Empty && !this.met.has(name) ? { state: 'empty' } : stateOf(error)
      if (!isTorn(error)) return
      this.forget(name)
      // Once more at once: when Orca has opened it meanwhile, it is read in the usual way now.
      if (!isAgain) await this.source(name, read, true)
    }
  }
  /** Reads all of it again with the next look. What came out already is known by its lines. */
  private forget(name: SourceName): void {
    // What was at work stays: when its session is gone by now, that is all there is of it.
    if (name === 'turns') for (const chat of this.chats.values()) chat.epoch = ''
    else if (name === 'dispatches') this.settled.clear()
    else if (name === 'items') {
      this.lastEvent = 0
      this.waiting.clear()
    } else {
      this.transcripts.clear()
      this.newestMessage = -1
    }
  }

  /** Lets the plugin answer its pages in between: this library cannot wait. */
  private async rest(): Promise<void> {
    if (performance.now() - this.breath < 15) return
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    this.breath = performance.now()
  }

  private async with<T>(names: readonly (keyof typeof FILES)[], read: (dbs: Database[]) => Promise<T>): Promise<T> {
    const dbs: Database[] = []
    /** Those read without a lock, and what they were before. */
    const closed: (keyof typeof FILES)[] = []
    const before: string[] = []
    try {
      for (const name of names) {
        const path = join(this.deps.folder, FILES[name])
        await this.statOf(FILES[name])
        const isOpen = await stat(`${path}-wal`).then(() => true, () => false)
        const address = pathToFileURL(path)
        if (!isOpen) {
          address.search = '?immutable=1'
          closed.push(name)
          before.push(await this.stampOf([name]))
        }
        const db = new this.deps.sqlite.DatabaseSync(isOpen ? path : address, { readOnly: true })
        dbs.push(db)
        // In every other mode a reader can hold up Orca.
        if (isOpen && db.prepare('PRAGMA journal_mode').all()[0]?.journal_mode !== 'wal') throw new Changed(`${FILES[name]} journal_mode`)
        const tables = db.prepare(SQL.tables).all().map((row) => String(row.name)).filter((each) => !each.startsWith('sqlite_'))
        if (tables.length === 0) throw new Empty()
        for (const table of TABLES[name]) if (!tables.includes(table)) throw new Changed(table)
      }
      const found = await read(dbs)
      // Without a lock only this says that nobody wrote meanwhile.
      if ((await this.stampOf(closed)) !== before.join()) throw new Disturbed()
      return found
    } finally {
      for (const db of dbs) db.close()
    }
  }

  private statOf = (file: string) =>
    stat(join(this.deps.folder, file)).catch((error: unknown) => {
      throw (error as { code?: string } | null)?.code === 'ENOENT' ? new Empty() : error
    })
  private async stampOf(names: readonly (keyof typeof FILES)[]): Promise<string> {
    const stamp = (file: string) => this.statOf(file).then((info) => `${info.ino} ${info.size} ${info.mtimeMs}`)
    return (await Promise.all(names.flatMap((name) => [stamp(FILES[name]), stamp(`${FILES[name]}-wal`).catch(() => 'closed')]))).join()
  }
  /** Whether this file changed since `done` was called the last time. */
  private async changed(names: readonly (keyof typeof FILES)[]): Promise<{ isNew: boolean; done: () => void }> {
    const stamp = await this.stampOf(names)
    const key = names.join()
    const isNew = this.stamps.get(key) !== stamp
    if (isNew && names.some((name) => name === 'items' || name === 'mail')) this.isOther = true
    return { isNew, done: () => void this.stamps.set(key, stamp) }
  }

  // ---- Chats ----

  private async readChats(): Promise<Turn[]> {
    const { isNew, done } = await this.changed(['chats'])
    if (!isNew) return []
    const places = new Map<string, string>()
    const next: [string, Chat, Turn[]][] = []
    let isAll = true
    await this.with(['chats'], async ([db]) => {
      const fields = new Fields(this.good)
      const rows = db!.prepare(SQL.chats).all()
      for (const row of rows) {
        const [session, workspace] = [textOf(row.session_id), textOf(row.workspace_id)]
        if (fields.note('journal_chat_state.workspace_id', session !== null && workspace !== null)) places.set(session!, workspace!)
      }
      fields.refuse()
      const ask = { name: db!.prepare(SQL.name), typed: db!.prepare(SQL.typed), opening: db!.prepare(SQL.opening), turns: db!.prepare(SQL.turns), messages: db!.prepare(SQL.messages), asks: db!.prepare(SQL.asks), signs: db!.prepare(SQL.signs) }

      for (const row of rows) {
        const session = textOf(row.session_id)
        const workspace = textOf(row.workspace_id)
        if (session === null || workspace === null) continue
        if (!this.deps.isKnown(workspace)) {
          isAll = false
          continue
        }
        const epoch = String(row.epoch)
        const counter = numberOf(row.last_sequence)
        const before = this.chats.get(session)
        const onMap = this.deps.mapName(session)
        const isMoved = before !== undefined && before.workspace !== workspace
        // Also when nothing else is new: it may have been moved. Its name may be read now, or not any more.
        const known = isMoved ? { ...before, workspace, seen: -1, running: before.running.map((turn) => ({ ...turn, workspace })) } : before
        if (known?.epoch === epoch && known.seen === counter && (onMap === '' || onMap === known.onMap || onMap === cleanSessionName(known.named))) continue
        const chat: Chat = known?.epoch === epoch ? { ...known, messages: [...known.messages] }
          : { workspace, epoch, seen: 0, from: 0, messages: [], lastOrdinal: -1, countedTo: 0, running: [], named: '', onMap: '', isTyped: false, hasFirst: false, askedTo: -1, agent: '' }
        chat.onMap = onMap
        try {
          const finished = this.readChat(session, chat, ask, fields)
          chat.seen = counter
          next.push([session, chat, finished])
        } catch (error) {
          // One broken record is not a changed format.
          if (!isBrokenRow(error)) throw error
          if (known && isMoved) next.push([session, known, []])
        }
        await this.rest()
      }
      fields.refuse()
    })

    // Only now: when a field is gone, or Orca wrote while this was read without a lock, all of it is asked for again.
    const found: Turn[] = []
    this.places = places
    // Its workspace was deleted while it worked: this is all there will ever be of that turn.
    for (const [session, chat] of this.chats) {
      if (places.has(session)) continue
      for (const turn of chat.running) found.push(closeAt(turn, this.lastLook))
      this.chats.delete(session)
    }
    for (const [session, chat, finished] of next) {
      this.chats.set(session, chat)
      found.push(...finished)
    }
    this.lastLook = this.deps.now()
    // The others are asked for again, also when Orca writes nothing meanwhile.
    if (isAll) done()
    return found
  }

  private readChat(session: string, chat: Chat, ask: Record<'name' | 'typed' | 'opening' | 'turns' | 'messages' | 'asks' | 'signs', ReturnType<Database['prepare']>>, fields: Fields): Turn[] {
    const now = this.deps.now()
    const record = ask.name.all(session)[0]
    const named = this.deps.isNamed(chat.workspace) ? (textOf(record?.name) ?? '') : ''
    const agent = textOf(record?.agent) ?? ''
    chat.agent = AGENT.test(agent) ? agent : ''
    if (named !== chat.named) Object.assign(chat, { named, isTyped: false, askedTo: -1 })
    // A few are asked for twice: Orca now and then puts one in before the last.
    const have = new Set(chat.messages.map(({ ordinal }) => ordinal))
    for (const row of ask.messages.all(session, chat.epoch, chat.lastOrdinal - 20)) {
      const ordinal = numberOf(row.ordinal)
      if (!fields.note('journal_items message observedAt', isTime(row.at)) || have.has(ordinal)) continue
      chat.lastOrdinal = Math.max(chat.lastOrdinal, ordinal)
      const at = row.at as number
      if (at <= chat.countedTo) continue
      const by: TurnBy = row.typed !== null ? 'owner' : row.sender === 'agent' ? 'mail' : row.origin === 'automation-run' ? 'schedule' : row.command !== null ? 'command' : 'other'
      chat.messages.push({ ordinal, at, by })
    }
    chat.messages.sort((x, y) => x.at - y.at)
    // As it is written down, cut and without links, and as Orca has it.
    const name = cleanSessionName(chat.named)
    if (name && !chat.hasFirst) {
      const { message, turn } = ask.opening.all(session, chat.epoch, session, chat.epoch)[0] ?? {}
      chat.hasFirst = typeof message === 'number' && (typeof turn !== 'number' || message < turn)
    }
    if (name && chat.hasFirst && !chat.isTyped) {
      const names = JSON.stringify([name, chat.named.slice(0, 400)])
      chat.isTyped = ask.typed.all(names, session, chat.epoch, chat.askedTo - 20)[0]?.found !== 0
    }
    chat.askedTo = chat.lastOrdinal

    const rows = ask.turns.all(session, chat.epoch, chat.from)
    if (rows.length === 0) return []
    const asks = ask.asks.all(session, chat.epoch).flatMap((row): OpenSpan[] =>
      fields.note('journal_items question observedAt', isTime(row.at)) ? [[row.at as number, isTime(row.resolved) ? row.resolved : null]] : []
    )
    const finished: Turn[] = []
    chat.running = []
    let from = chat.from
    let firstOpen = Infinity
    for (const row of rows) {
      from = Math.max(from, numberOf(row.sequence) + 1)
      const state = row.lifecycle_state
      const completed = row.turn_completed_at
      const good = [
        fields.note('journal_items turn startedAt', isTime(row.started)),
        fields.note('journal_items.lifecycle_state', OVER.includes(state) || GOING.includes(state)),
        // Without an end it has to go on. Orca itself loses one now and then, and then nobody knows it.
        completed === null ? GOING.includes(state) : fields.note('journal_items.turn_completed_at', isTime(completed))
      ]
      if (good.includes(false)) continue
      const start = row.started as number
      if (completed === null) {
        firstOpen = Math.min(firstOpen, numberOf(row.sequence))
        chat.running.push(turnOf(session, chat, start, null, now, asks))
        continue
      }
      let end: number | null = Math.floor(completed as number)
      // The clock was moved meanwhile: what the agent measured itself is still right.
      if (end < start || end > now + AHEAD) end = typeof row.lasted === 'number' && row.lasted >= 0 && start + row.lasted <= now + AHEAD ? start + Math.floor(row.lasted) : null
      if (end === null || start > now + AHEAD) continue
      if (state === 'interrupted') {
        const signs = ask.signs.all(session, chat.epoch, String(row.item_id)).flatMap((sign) => (isTime(sign.at) ? [sign.at] : []))
        end = lastSign(start, end, signs)
      }
      const turn = turnOf(session, chat, start, end, now, asks)
      finished.push(turn)
      for (const { at, by } of chat.messages) if (at > chat.countedTo && at <= end) turn.messages[by] = (turn.messages[by] ?? 0) + 1
      chat.countedTo = Math.max(chat.countedTo, end)
    }
    chat.from = Math.min(from, firstOpen)
    // The next turn may have been opened just before this one ended.
    chat.messages = chat.messages.filter(({ at }) => at > chat.countedTo - OPENS_BEFORE - OPENS_AFTER)
    return finished
  }

  // ---- Agents in a terminal ----

  private async readTerminals(): Promise<Turn[]> {
    const out: Turn[] = []
    if (this.states.turns.state === 'empty') throw new Empty()
    if (this.states.turns.state !== 'ok') throw new Error('without the chats nobody can tell which are terminals')
    const now = this.deps.now()
    const { isNew, done } = await this.changed(['links', 'search'])
    if (isNew) {
      await this.with(['links', 'search', 'chats'], async ([ids, search, chats]) => {
        const fields = new Fields(this.good)
        const links = new Map<string, string>()
        for (const row of ids!.prepare(SQL.links).all()) {
          const [provider, session] = [textOf(row.provider_session_id), textOf(row.orca_session_id)]
          if (fields.note('provider_links.orca_session_id', provider !== null && session !== null)) links.set(provider!, session!)
          const agent = textOf(row.agent)
          if (session !== null && agent !== null && AGENT.test(agent)) this.agents.set(session, agent)
        }
        fields.refuse()
        this.links = links

        const newest = numberOf(search!.prepare(SQL.newest).all()[0]?.id)
        // Fewer than before: the index was made again, with other numbers.
        if (newest < this.newestMessage) this.transcripts = new Map()
        this.newestMessage = newest
        const lastRow = Math.max(0, ...this.transcripts.keys())
        for (const row of search!.prepare(SQL.transcripts).all(lastRow)) {
          const provider = textOf(row.session_id)
          if (!fields.note('sessions.session_id', provider !== null)) continue
          this.transcripts.set(numberOf(row.id), { provider: provider!, folder: textOf(row.cwd), count: 0, newest: 0, messages: [] })
        }
        const news = new Set<string>()
        const [adopted, extent, times] = [chats!.prepare(SQL.adopted), search!.prepare(SQL.extent), search!.prepare(SQL.times)]
        for (const [id, transcript] of this.transcripts) {
          const session = this.links.get(transcript.provider)
          // Not linked: not started in Orca, but by something an agent ran. A chat has its turns.
          if (session === undefined || this.places.has(session) || adopted.all(transcript.provider).length > 0) continue
          const size = extent.all(id)[0]
          const [count, last] = [numberOf(size?.count), numberOf(size?.id)]
          if (count === transcript.count && last === transcript.newest) continue
          transcript.messages = times.all(id).flatMap((row) => {
            const at = utc(row.ts)
            return fields.note('messages.ts', at !== null) && fields.note('messages.role', typeof row.role === 'string') ? [{ at: at!, isAgent: row.role === 'assistant' }] : []
          })
          Object.assign(transcript, { count, newest: last })
          news.add(session)
          await this.rest()
        }
        fields.refuse()
        for (const session of news) {
          const all = [...this.transcripts.values()].filter(({ provider, messages }) => messages.length > 0 && this.links.get(provider) === session)
          const messages = all.flatMap((transcript) => transcript.messages)
          const last = messages.reduce((max, { at }) => Math.max(max, at), 0)
          this.heard.set(session, { folder: all.map(({ folder }) => folder).filter((folder) => folder !== null).at(-1) ?? null, stretches: stretches(messages), last })
        }
      })
      done()
    }

    this.terminals = new Map()
    for (const [session, { folder, stretches: found, last }] of this.heard) {
      // Orca made a chat of it: its turns are there from the first one on.
      if (this.places.has(session)) continue
      this.terminals.set(session, null)
      const workspace = this.deps.workspaceOf(session, folder)
      if (workspace === null) continue
      for (const [start, end] of found) {
        if (end <= (this.doneTo.get(session) ?? 0) || start > now + AHEAD) continue
        const turn: Turn = { session, workspace, start, end, exact: false, by: 'other', waits: [], messages: {} }
        // The next message may still make it longer.
        if (end === last && now - end <= SILENCE) this.terminals.set(session, turn)
        else {
          out.push(turn)
          this.doneTo.set(session, end)
        }
      }
    }
    return out
  }

  // ---- Work handed out ----

  private async readDispatches(): Promise<Dispatch[]> {
    const { isNew, done } = await this.changed(['mail'])
    if (!isNew) return []
    const found: Dispatch[] = []
    await this.with(['mail'], async ([db]) => {
      const fields = new Fields(this.good)
      const asks = new Map<string, OpenSpan[]>()
      for (const row of db!.prepare(SQL.threads).all()) {
        const at = utc(row.created_at)
        if (!fields.note('question_threads.created_at', at !== null)) continue
        const key = String(row.dispatch_id)
        asks.set(key, [...(asks.get(key) ?? []), [at!, utc(row.answered_at) ?? utc(row.closed_at)]])
      }
      const going: Dispatch[] = []
      const makers = new Map<string, string>()
      for (const row of db!.prepare(SQL.dispatches).all()) {
        const start = utc(row.dispatched_at)
        const id = textOf(row.id)
        const isEnd = row.completed_at === null || fields.note('dispatch_contexts.completed_at', utc(row.completed_at) !== null)
        if (!fields.note('dispatch_contexts.dispatched_at', start !== null) || id === null || !isEnd) continue
        const [workspace, creator] = [textOf(row.workspace), textOf(row.creator)]
        if (row.made === 1 && workspace && creator) makers.set(workspace, creator)
        const end = utc(row.completed_at)
        const dispatch: Dispatch = {
          id, session: textOf(row.session), workspace, creator, start: start!, end: end === null ? null : Math.max(end, start!),
          ok: row.status !== 'failed' && row.status !== 'circuit_broken', again: row.follows !== null, asks: asks.get(id) ?? []
        }
        // Orca can write it down first, and who gets it only later.
        const before = this.dispatched.get(id)?.session ?? null
        if (before !== null && before !== dispatch.session) this.handed.get(before)?.delete(id)
        if (dispatch.session !== null) this.handed.set(dispatch.session, (this.handed.get(dispatch.session) ?? new Map<string, Dispatch>()).set(id, dispatch))
        this.dispatched.set(id, dispatch)
        if (dispatch.session !== null && workspace !== null) this.sentTo.set(dispatch.session, workspace)
        if (end === null) going.push(dispatch)
        else if (!this.settled.has(id)) found.push(dispatch)
      }
      fields.refuse()
      // Only a sign on the picture: without it everything else still stands.
      try {
        this.closings = new Map(db!.prepare(SQL.closings).all().flatMap((row): [string, number][] => {
          const at = utc(row.at)
          return at === null ? [] : [[String(row.id), at]]
        }))
      } catch (error) {
        if (stateOf(error).state !== 'changed') throw error
        this.closings = new Map()
      }
      this.makers = makers
      this.going = going
      for (const { id } of found) this.settled.add(id)
    })
    done()
    return found
  }

  // ---- Items that wait for the owner ----

  private async readItems(): Promise<Wait[]> {
    const { isNew, done } = await this.changed(['items'])
    if (!isNew) return []
    const found: Wait[] = []
    await this.with(['items'], async ([db]) => {
      const fields = new Fields(this.good)
      const items = new Map<string, { item: number; bot: string }>()
      for (const row of db!.prepare(SQL.items).all()) {
        const [uid, bot] = [textOf(row.uid), textOf(row.owner_bot_id)]
        if (fields.note('items.owner_bot_id', uid !== null && bot !== null)) items.set(uid!, { item: numberOf(row.number), bot: bot! })
      }
      const linked = new Map<number, string[]>()
      for (const row of db!.prepare(SQL.linked).all()) linked.set(numberOf(row.number), [...(linked.get(numberOf(row.number)) ?? []), String(row.ref)])
      const events = db!.prepare(SQL.statuses).all(this.lastEvent)
      const enders = endersIn(db!, this.lastEvent)
      for (const row of events) {
        fields.note('item_events.created_at', isTime(row.created_at))
        fields.note('item_events.data.to', typeof row.status === 'string')
      }
      fields.refuse()
      this.itemLinks = linked
      for (const row of events) {
        this.lastEvent = Math.max(this.lastEvent, numberOf(row.id))
        const uid = String(row.item_uid)
        const since = this.waiting.get(uid)
        if (!isTime(row.created_at)) continue
        if (row.status === 'needs_you') {
          // From needs-you to needs-you nothing changes.
          if (since === undefined) this.waiting.set(uid, row.created_at)
        } else if (since !== undefined) {
          this.waiting.delete(uid)
          const item = items.get(uid)
          if (item && row.created_at >= since) found.push({ ...item, start: since, end: row.created_at, ...enders(row.id, row.status) })
        }
      }
      this.open = [...this.waiting].flatMap(([uid, start]) => (items.has(uid) ? [{ ...items.get(uid)!, start, end: null }] : []))
    })
    done()
    return found
  }
}

/** Who changed the status of an item. Not every Orca notes it: without that a wait only does not say who ended it. */
function endersIn(db: Database, after: number): (event: unknown, status: unknown) => { by?: WaitEnd } {
  try {
    const found = new Map(db.prepare(SQL.enders).all(after).map((row) => [row.id, row.sender]))
    return (event, status) => {
      const sender = found.get(event)
      // An answer sets the bot to work. Cancelled, done or put back by the owner it is closed, and nobody answered.
      return sender === 'owner' ? { by: status === 'working' ? 'owner' : 'closed' } : sender === 'bot' ? { by: sender } : {}
    }
  } catch (error) {
    if (stateOf(error).state !== 'changed') throw error
    return () => ({})
  }
}

const closeAt = (turn: Turn, end: number): Turn => {
  const to = Math.max(turn.start, end)
  return { ...turn, end: to, exact: false, waits: turn.waits.map(([a, b]) => [a, b ?? to]) }
}

function turnOf(session: string, chat: Chat, start: number, end: number | null, now: number, asks: readonly OpenSpan[]): Turn {
  const to = end ?? Math.max(now, start)
  const waits = asks.flatMap(([a, b]): OpenSpan[] => {
    if (a >= to || (b ?? to) <= start) return []
    return [[Math.max(a, start), b === null ? end : Math.min(b, to)]]
  })
  return { session, workspace: chat.workspace, start, end, exact: true, by: openerOf(chat.messages, start, to), waits: waits.sort((x, y) => x[0] - y[0]), messages: {} }
}

const messageOf = (error: unknown): string => String((error as { message?: unknown } | null)?.message ?? '')
const isBrokenRow = (error: unknown): boolean => /malformed JSON/i.test(messageOf(error))
/** SQLite's message names a table or column, or repeats a value: only the first gets out. */
function stateOf(error: unknown): SourceState {
  if (error instanceof Changed) return { state: 'changed', field: error.field }
  const gone = /^no such (?:column|table): ([\w.]{1,80})/.exec(messageOf(error))
  return gone ? { state: 'changed', field: gone[1]! } : { state: 'not-read' }
}
