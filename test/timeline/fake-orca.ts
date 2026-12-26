// Orca's databases, made up: the tables and columns the timeline reads, open for writing as Orca has them.
// Every column with something a person wrote holds a marker, so that a test can look for it in what comes out.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { LEAK } from '../orca.ts'
import { loadSqlite, type Database } from '../../src/timeline/sqlite.ts'

const SCHEMA = {
  chats: ['agent-session-domain.db', `
    CREATE TABLE agent_session_records (session_id TEXT PRIMARY KEY, record_json TEXT NOT NULL, adopted_native_id TEXT);
    CREATE TABLE journal_chat_state (session_id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, epoch TEXT, last_sequence INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE journal_items (session_id TEXT, epoch TEXT, item_id TEXT, ordinal INTEGER, sequence INTEGER, hidden INTEGER DEFAULT 0,
      subagent_row INTEGER DEFAULT 0, turn_marker INTEGER DEFAULT 0, turn_item_id TEXT, kind TEXT, message_role TEXT, lifecycle_state TEXT,
      turn_completed_at REAL, payload_json TEXT NOT NULL);`],
  search: ['ai-vault/session-search.sqlite', `
    CREATE TABLE sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, title TEXT, cwd TEXT);
    CREATE TABLE messages (id INTEGER PRIMARY KEY, session_row_id INTEGER, role TEXT, ts TEXT);`],
  links: ['agent-hooks/agent-identities.db', `CREATE TABLE provider_links (execution_host TEXT, provider_session_id TEXT, orca_session_id TEXT, agent TEXT);`],
  mail: ['orchestration.db', `
    CREATE TABLE dispatch_contexts (id TEXT PRIMARY KEY, assignee_orca_session_id TEXT, creator_orca_session_id TEXT, dispatched_at TEXT,
      completed_at TEXT, status TEXT, follow_up_of_dispatch_id TEXT, progress_note TEXT);
    CREATE TABLE worker_dispatches (dispatch_id TEXT PRIMARY KEY, worktree_id TEXT, effects TEXT);
    CREATE TABLE question_threads (dispatch_id TEXT, created_at TEXT, answered_at TEXT, closed_at TEXT, answer_body TEXT);
    CREATE TABLE worker_terminal_resources (id TEXT, owner_dispatch_id TEXT, release_completed_at TEXT, archive_source TEXT);`],
  items: ['bot-items.sqlite', `
    CREATE TABLE items (uid TEXT PRIMARY KEY, number INTEGER, owner_bot_id TEXT, title TEXT, description TEXT);
    CREATE TABLE item_events (id INTEGER PRIMARY KEY AUTOINCREMENT, item_uid TEXT, kind TEXT, data TEXT, created_at INTEGER, actor TEXT);
    CREATE TABLE item_links (item_uid TEXT, kind TEXT, ref TEXT);`]
} as const
export type Name = keyof typeof SCHEMA

export interface FakeTurn {
  start: number
  /** `null`: goes on. */
  end: number | null
  state?: string
  lasted?: number
}
const typed = { typedBy: { by: 'host' } }
const FROM = { owner: typed, mail: { from: { kind: 'agent' } }, schedule: { origin: 'automation-run' }, command: { command: { name: LEAK } }, other: {} } as const

export class FakeOrca {
  readonly dbs = {} as Record<Name, Database>
  readonly folder: string
  private count = 0

  constructor(folder: string) {
    this.folder = folder
  }
  async open(): Promise<this> {
    const sqlite = (await loadSqlite())!
    await mkdir(join(this.folder, 'ai-vault'), { recursive: true })
    await mkdir(join(this.folder, 'agent-hooks'), { recursive: true })
    for (const name of Object.keys(SCHEMA) as Name[]) {
      const [file, schema] = SCHEMA[name]
      const db = new sqlite.DatabaseSync(join(this.folder, file))
      db.exec(`PRAGMA journal_mode=WAL; ${schema}`)
      this.dbs[name] = db
    }
    return this
  }
  close(): void {
    for (const db of Object.values(this.dbs)) db.close()
  }
  run(name: Name, sql: string, ...values: (string | number | null)[]): void {
    this.dbs[name].prepare(sql).all(...(values as string[]))
  }

  chat(session: string, workspace: string, name = `name of ${session.slice(-2)}`): void {
    this.run('chats', 'INSERT INTO journal_chat_state VALUES (?, ?, ?, 0)', session, workspace, 'e1')
    this.rename(session, name)
  }
  rename(session: string, name: string): void {
    this.run('chats', 'INSERT OR REPLACE INTO agent_session_records VALUES (?, ?, NULL)', session, JSON.stringify({ conversationName: name, provider: 'claude', launchDirectory: `/${LEAK}` }))
  }
  private item(session: string, set: Record<string, string | number | null>, at: number, body: object): string {
    const n = ++this.count
    const id = `item-${n}`
    const row = { session_id: session, epoch: 'e1', item_id: id, ordinal: n, sequence: n, ...set, payload_json: JSON.stringify({ observedAt: at, body }) }
    this.run('chats', `INSERT INTO journal_items (${Object.keys(row).join()}) VALUES (${Object.keys(row).map(() => '?').join()})`, ...Object.values(row))
    this.run('chats', 'UPDATE journal_chat_state SET last_sequence = ? WHERE session_id = ?', n, session)
    return id
  }
  message(session: string, at: number, by: keyof typeof FROM = 'owner', text = `${LEAK}-said`): void {
    this.item(session, { kind: 'message', message_role: 'user' }, at, { ...FROM[by], blocks: [{ type: 'image-ref' }, { type: 'text', text }] })
  }
  turn(session: string, { start, end, state, lasted }: FakeTurn): string {
    const lifecycle = state ?? (end === null ? 'running' : 'completed')
    return this.item(session, { kind: 'turn', turn_marker: 1, lifecycle_state: lifecycle, turn_completed_at: end }, start, {
      startedAt: start, ...(lasted === undefined ? {} : { durationMs: lasted }), title: `${LEAK}-turn`
    })
  }
  finish(session: string, item: string, end: number, state = 'completed'): void {
    this.run('chats', 'UPDATE journal_items SET turn_completed_at = ?, lifecycle_state = ? WHERE item_id = ?', end, state, item)
    this.run('chats', 'UPDATE journal_chat_state SET last_sequence = ? WHERE session_id = ?', ++this.count, session)
  }
  /** Something the agent did in this turn. */
  sign(session: string, turn: string, at: number): void {
    this.item(session, { kind: 'tool-call', turn_item_id: turn }, at, { input: `${LEAK}-tool` })
  }
  question(session: string, at: number, answered: number | null): void {
    this.item(session, { kind: 'question' }, at, { question: `${LEAK}-question`, ...(answered === null ? {} : { resolution: { resolvedAt: answered } }) })
  }
  /** As Orca does some time after the workspace was deleted. */
  forget(session: string): void {
    for (const table of ['journal_items', 'journal_chat_state', 'agent_session_records']) this.run('chats', `DELETE FROM ${table} WHERE session_id = ?`, session)
  }

  /** An agent in a terminal: its messages, the agent's own and those to it. */
  terminal(session: string, folder: string, messages: readonly [at: number, role: 'user' | 'assistant'][]): void {
    const provider = `provider-${session}`
    if (this.dbs.links.prepare('SELECT 1 FROM provider_links WHERE provider_session_id = ?').all(provider).length === 0) {
      this.run('links', `INSERT INTO provider_links VALUES ('local', ?, ?, 'codex')`, provider, session)
      this.run('search', 'INSERT INTO sessions (session_id, title, cwd) VALUES (?, ?, ?)', provider, `${LEAK}-title`, folder)
    }
    for (const [at, role] of messages) {
      this.run('search', 'INSERT INTO messages (session_row_id, role, ts) VALUES ((SELECT id FROM sessions WHERE session_id = ?), ?, ?)', provider, role, new Date(at).toISOString())
    }
  }

  dispatch(id: string, { session, creator, workspace, out, back = null, follows = null, made = false }: {
    session: string | null; creator: string; workspace: string; out: number; back?: number | null; follows?: string | null; made?: boolean
  }): void {
    // Orca writes these two differently.
    const plain = new Date(out).toISOString().slice(0, 19).replace('T', ' ')
    this.run('mail', 'INSERT OR REPLACE INTO dispatch_contexts VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, session, creator, plain, back === null ? null : new Date(back).toISOString(), back === null ? 'dispatched' : 'completed', follows, `${LEAK}-note`)
    this.run('mail', 'INSERT OR REPLACE INTO worker_dispatches VALUES (?, ?, ?)', id, workspace, JSON.stringify([{ kind: 'worktree', action: made ? 'created_worktree' : 'reused' }]))
  }
  /** The terminal of the one that got it was closed. */
  released(dispatch: string, at: number): void {
    this.run('mail', 'INSERT INTO worker_terminal_resources VALUES (?, ?, ?, ?)', `terminal-${dispatch}`, dispatch, new Date(at).toISOString().replace('T', ' ').slice(0, 19), LEAK)
  }
  thread(dispatch: string, asked: number, answered: number | null): void {
    this.run('mail', 'INSERT INTO question_threads VALUES (?, ?, ?, NULL, ?)', dispatch, new Date(asked).toISOString(), answered === null ? null : new Date(answered).toISOString(), `${LEAK}-answer`)
  }

  botItem(number: number, bot: string, title: string, statuses: readonly [at: number, to: string, by?: string][], links: readonly string[] = []): void {
    this.run('items', 'INSERT OR REPLACE INTO items VALUES (?, ?, ?, ?, ?)', `uid-${number}`, number, bot, title, `${LEAK}-description`)
    for (const ref of links) this.run('items', `INSERT INTO item_links VALUES (?, 'dispatch', ?)`, `uid-${number}`, ref)
    for (const [at, to, by] of statuses) this.run('items', `INSERT INTO item_events (item_uid, kind, data, created_at, actor) VALUES (?, 'status', ?, ?, ?)`, `uid-${number}`, JSON.stringify({ from: 'x', to, note: `${LEAK}-note` }), at, by ? JSON.stringify({ kind: by, name: `${LEAK}-actor` }) : null)
  }
}
