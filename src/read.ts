// Runs the three read-only Orca commands, checks every field used, and keeps only those fields.
// The output holds conversation text and paths: they stop here. Nothing is logged, and a failure
// names a field, never a value.
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { cleanLabel, cleanSessionName } from './model.ts'
import type { BotRow, FailureReason, ReadResult, SessionRow, WorkspaceRow } from './types.ts'
import { COMMAND, type Where } from './where.ts'

export const TIMEOUT_MS = 10_000
export const MAX_BUFFER = 16 * 1024 * 1024
/**
 * Everything else stays behind. Orca's client also obeys ORCA_REMOTE_PAIRING, and its launcher
 * runs whatever ORCA_CLI_COMMAND names: either would send the commands elsewhere. ORCA_USER_DATA_PATH says
 * which Orca on this Mac started the plugin: without it an Orca with its data in another folder is not asked,
 * but the usual one.
 */
const ALLOWED_ENV = ['HOME', 'PATH', 'USER', 'TMPDIR', 'LANG', 'ORCA_USER_DATA_PATH']
export const envFor = (env: Record<string, string | undefined>): Record<string, string> =>
  Object.fromEntries(ALLOWED_ENV.flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]!]])))
const MAX_PAGES = 50
const ITEM_READS_AT_ONCE = 4

export interface Command {
  file: string
  args: readonly string[]
  env: Record<string, string | undefined>
  maxBuffer: number
  /** Aborts at the timeout; the runner then kills the process. */
  signal: AbortSignal
}
export type RunOutcome =
  | { kind: 'ok'; stdout: string }
  | { kind: 'exit' }
  | { kind: 'too-large' }
  | { kind: 'not-started' }
export type Run = (command: Command) => Promise<RunOutcome>

type Failed = Extract<ReadResult<never>, { status: 'failed' }>
type Json = Record<string, unknown>

const failed = (reason: FailureReason, field?: string): Failed => ({
  status: 'failed',
  reason,
  ...(field === undefined ? {} : { field })
})

// ---- Checking fields ----

class BadField extends Error {
  readonly field: string
  constructor(field: string) {
    super('bad field')
    this.field = field
  }
}

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function object(value: unknown, field: string): Json {
  if (!isObject(value)) throw new BadField(field)
  return value
}
function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new BadField(field)
  return value
}
function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new BadField(field)
  return value
}
/** The key must be there, so a renamed field is caught, but Orca may leave it null. */
function textOrNull(value: unknown, field: string): string | null {
  if (value === null) return null
  if (typeof value !== 'string') throw new BadField(field)
  return value
}
function number(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new BadField(field)
  return value
}
function bool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new BadField(field)
  return value
}

/** Random ids only. Refusing a slash also keeps a path from ever becoming a key. */
const ID = /^[A-Za-z0-9][A-Za-z0-9:_-]{7,127}$/
export const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value)
function id(value: unknown, field: string): string {
  if (!isId(value)) throw new BadField(field)
  return value
}

/** Runs `parse` on the command's `result`; turns every bad shape into a named failure. */
function parsed<T>(stdout: string, parse: (result: Json) => ReadResult<T>): ReadResult<T> {
  let answer: unknown
  try {
    answer = JSON.parse(stdout)
  } catch {
    // The parser's message quotes the text it choked on, so it is dropped.
    return failed('not-json')
  }
  try {
    const envelope = object(answer, '(answer)')
    if (envelope.ok === false) return failed('orca-error')
    return parse(object(envelope.result, 'result'))
  } catch (error) {
    if (error instanceof BadField) return failed('missing-field', error.field)
    throw error
  }
}

// ---- worktree ps ----

/**
 * Orca's workspace id is `<repoId>::<path>`, so only its hash goes on. Whoever holds an id from
 * the plugin API can hash it and compare.
 */
export const workspaceKeyOf = (worktreeId: string): string => `w-${hashOf(worktreeId)}`
export const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 24)

export const AGENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/

/**
 * Orca lists a session or workspace a moment before it is complete: a new terminal session has no
 * `conversationName` for its first two seconds (seen in 1.4.318, not in the docs). So a row that
 * lacks a field is left out and counted, and the read goes on. `good` collects the fields that were
 * right on any row: one that is right on none has changed, and then the read fails with its name.
 */
class Rows {
  readonly good = new Set<string>()
  readonly bad = new Set<string>()

  /** Checks one field, and notes that this field still exists. */
  check<T>(test: (value: unknown, field: string) => T, value: unknown, field: string): T {
    const checked = test(value, field)
    this.good.add(field)
    return checked
  }
  /** The rows that parse, and how many did not. */
  parse<T>(values: readonly unknown[], parse: (value: unknown) => T): { rows: T[]; left: number } {
    const rows: T[] = []
    for (const value of values) {
      try {
        rows.push(parse(value))
      } catch (error) {
        if (!(error instanceof BadField)) throw error
        this.bad.add(error.field)
      }
    }
    return { rows, left: values.length - rows.length }
  }
  refuseChanged(): void {
    for (const field of this.bad) if (!this.good.has(field)) throw new BadField(field)
  }
}

/** Orca may not have named it yet. The page then shows its agent. */
const nameOf = (agent: Json): string => {
  const name = agent.conversationName || agent.displayName
  return typeof name === 'string' ? cleanSessionName(name) : ''
}

function parseSession(value: unknown, all: Rows): SessionRow {
  const at = 'worktrees[].agents[]'
  const agent = all.check(object, value, at)
  const activity = isObject(agent.activity) ? agent.activity : {}
  const main = isObject(agent.mainAgent) ? agent.mainAgent.state : null
  const failed = (isObject(agent.mainAgent) && agent.mainAgent.outcome === 'failure') || activity.status === 'failed'
  const parent = all.check(textOrNull, agent.parentPaneKey, `${at}.parentPaneKey`)
  all.check(number, agent.updatedAt, `${at}.updatedAt`)
  return {
    key: all.check(id, agent.orcaSessionId, `${at}.orcaSessionId`),
    paneKey: all.check(id, agent.paneKey, `${at}.paneKey`),
    parentPaneKeys: [parent, activity.childOf].filter(isId),
    name: nameOf(agent),
    agent: AGENT.test(all.check(text, agent.agentType, `${at}.agentType`)) ? String(agent.agentType) : 'unknown',
    mainState: typeof main === 'string' ? main : null,
    monitoring: agent.workingMode === 'monitoring',
    ...(failed ? { failed } : {}),
    stateStartedAt: all.check(number, agent.stateStartedAt, `${at}.stateStartedAt`)
  }
}

/** Orca's workspace ids by key, for opening one on a click. They hold paths and stay in here. */
type Places = Map<string, string>

function parseWorkspace(value: unknown, places: Places, all: Rows): WorkspaceRow {
  const at = 'worktrees[]'
  const row = all.check(object, value, at)
  const hostId = all.check(textOrNull, row.hostId, `${at}.hostId`) ?? ''
  // Rows that are not drawn: their names stay here.
  const skipped = { key: '', name: '', hostId, projectKey: '', projectName: '', ownerBotId: null, sessions: [] }
  // Another host may run an older Orca, so nothing more of its rows is checked.
  if (hostId !== 'local') return { ...skipped, kind: '', botHome: false }
  const kind = all.check(text, row.workspaceKind, `${at}.workspaceKind`)
  const botHome = row.botHome === true
  const worktreeId = all.check(text, row.worktreeId, `${at}.worktreeId`)
  // Without `unread` the picture still stands: only that mark is missing then.
  if (botHome) return { ...skipped, kind, botHome, home: { key: workspaceKeyOf(worktreeId), unread: typeof row.unread === 'boolean' ? row.unread : null } }
  if (kind !== 'git') return { ...skipped, kind, botHome }
  const key = workspaceKeyOf(worktreeId)
  const owner = row.botOwner ?? null
  if (owner !== null) all.check(text, object(owner, `${at}.botOwner`).how, `${at}.botOwner.how`)
  const parsed = {
    key,
    name: cleanLabel(all.check(text, row.displayName, `${at}.displayName`)),
    hostId,
    kind,
    botHome,
    projectKey: all.check(id, row.repoId, `${at}.repoId`),
    projectName: cleanLabel(all.check(text, row.repo, `${at}.repo`)),
    ownerBotId: owner === null ? null : all.check(id, (owner as Json).botId, `${at}.botOwner.botId`)
  }
  const { rows: sessions, left } = all.parse(all.check(array, row.agents, `${at}.agents`), (each) => parseSession(each, all))
  places.set(key, worktreeId)
  return { ...parsed, sessions, ...(left ? { unready: left } : {}) }
}

/**
 * `mainAgent` and `botOwner` may be missing on a row, so a rename would only make everything
 * "unknown" or "unassigned". Each is a format change when no row has it although something else in
 * the same answer says one must. Without that evidence, as on a quiet day, nothing is concluded.
 * `workingMode` is not checked: it is truly absent whenever nothing is being watched.
 * `parentPaneKey` needs none of this: every session has the key, so parseSession asks for it.
 * `conversationName` is missing on a new session, which may even have finished a turn already. It is
 * gone when no session at all has the key, or something of Orca's in its place, and one has finished.
 */
function goneEverywhere(values: readonly unknown[]): string | null {
  const local = values.filter(isObject).filter((row) => row.hostId === 'local')
  const agentsOf = (row: Json) => (Array.isArray(row.agents) ? row.agents.filter(isObject) : [])
  const agents = local.flatMap(agentsOf)
  const chats = local.filter((row) => row.botHome === true).flatMap(agentsOf)

  const finished = agents.filter((agent) => agent.state === 'done')
  const hasName = (agent: Json) => agent.conversationName !== undefined || Boolean(agent.displayName)
  if (finished.length > 0 && !agents.some(hasName)) return 'worktrees[].agents[].conversationName'

  // A bot's own chat that has finished a turn: Orca runs these itself and knows their main agent.
  const hasMainState = (agent: Json) => isObject(agent.mainAgent) && typeof agent.mainAgent.state === 'string'
  if (chats.some((chat) => chat.state === 'done') && !agents.some(hasMainState)) {
    return 'worktrees[].agents[].mainAgent'
  }

  // A project workspace that Orca lists under a bot, with a session one of the bots' chats sent out.
  const chatPanes = new Set(chats.map((chat) => chat.paneKey).filter(isId))
  const sentByBot = (agent: Json) => isId(agent.parentPaneKey) && chatPanes.has(agent.parentPaneKey)
  const openedByBot = (row: Json) =>
    row.workspaceKind === 'git' && row.botHome !== true && Boolean(row.bot) && agentsOf(row).some(sentByBot)
  if (local.some(openedByBot) && !local.some((row) => isObject(row.botOwner))) return 'worktrees[].botOwner'
  return null
}

/** `look` sees the rows as Orca gave them, once they are accepted: they hold conversation text, so it must not keep them. */
export function parseWorktrees(stdout: string, places: Places = new Map(), look?: (rows: readonly unknown[]) => void): ReadResult<WorkspaceRow[]> {
  return parsed(stdout, (result) => {
    const scope = object(result.hostScope, 'hostScope')
    const covered = array(scope.hostIds, 'hostScope.hostIds')
    const omitted = array(scope.omittedHostIds, 'hostScope.omittedHostIds')
    if (!covered.includes('local') || omitted.includes('local')) return failed('host-not-covered')
    const truncated = bool(result.truncated, 'truncated')
    const totalCount = number(result.totalCount, 'totalCount')
    const values = array(result.worktrees, 'worktrees')
    const all = new Rows()
    const { rows: data, left } = all.parse(values, (row) => parseWorkspace(row, places, all))
    all.refuseChanged()
    const gone = goneEverywhere(values)
    if (gone) throw new BadField(gone)
    look?.(values)
    // totalCount is the number of rows before the limit.
    const incomplete = truncated || totalCount > values.length
    if (incomplete) return { status: 'partial', reason: 'truncated', data }
    const unready = left > 0 || data.some((row) => row.unready)
    return { status: 'complete', data, ...(unready ? { unready } : {}) }
  })
}

// ---- bot list, bot item list ----

export function parseBots(stdout: string): ReadResult<BotRow[]> {
  return parsed(stdout, (result) => {
    const all = new Rows()
    const { rows: data, left } = all.parse(array(result.bots, 'bots'), (value) => {
      const bot = all.check(object, value, 'bots[]')
      return { id: all.check(id, bot.id, 'bots[].id'), name: cleanLabel(all.check(text, bot.name, 'bots[].name')) }
    })
    all.refuseChanged()
    // Somewhere Orca could not ask, or a bot is not ready: one missing here is not proven deleted.
    const incomplete = left > 0 || (Array.isArray(result.unreachable) && result.unreachable.length > 0)
    return incomplete ? { status: 'partial', reason: 'truncated', data } : { status: 'complete', data }
  })
}

export interface ItemPage {
  botId: string
  needsYou: number
  nextCursor: string | null
}

/** A cursor goes back as an argument: it must not look like a flag. */
const CURSOR = /^[^\s-][^\s]{0,2047}$/

export function parseItemPage(stdout: string): ReadResult<ItemPage> {
  return parsed(stdout, (result) => {
    const next = result.nextCursor ?? null
    if (next !== null && (typeof next !== 'string' || !CURSOR.test(next))) throw new BadField('nextCursor')
    const statuses = array(result.items, 'items').map((item) =>
      text(object(item, 'items[]').status, 'items[].status')
    )
    return {
      status: 'complete',
      data: {
        botId: id(result.botId, 'botId'),
        needsYou: statuses.filter((status) => status === 'needs_you').length,
        nextCursor: next
      }
    }
  })
}

// ---- Running ----

export interface Reader {
  /** `look`: see `parseWorktrees`. Not called when the read failed or came too late. */
  worktrees(look?: (rows: readonly unknown[]) => void): Promise<ReadResult<WorkspaceRow[]>>
  /** Orca's id for a workspace of the last good read. It holds a path: only for opening it. */
  workspaceIdOf(workspaceKey: string): string | undefined
  bots(): Promise<ReadResult<BotRow[]>>
  /** One result per bot, so one failure leaves the other counts alone. */
  needsYou(botIds: readonly string[]): Promise<Record<string, ReadResult<number>>>
}

export function createReader(run: Run, baseEnv: Record<string, string | undefined>, where: () => Promise<Where>): Reader {
  const env = envFor(baseEnv)

  async function orca(args: readonly string[]): Promise<Failed | { status: 'ran'; stdout: string }> {
    const found = await where()
    if ('missing' in found) return failed(found.missing)
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => {
        resolve('late')
        stop.abort()
      }, TIMEOUT_MS)
    })
    try {
      const command = { file: join(found.app, COMMAND), args, env, maxBuffer: MAX_BUFFER, signal: stop.signal }
      const outcome = await Promise.race([
        run(command).catch((): RunOutcome => ({ kind: 'not-started' })),
        late
      ])
      if (outcome === 'late') return failed('timeout')
      if (outcome.kind === 'ok') return { status: 'ran', stdout: outcome.stdout }
      if (outcome.kind === 'exit') return failed('exit-code')
      return failed(outcome.kind)
    } finally {
      clearTimeout(timer)
    }
  }

  async function read<T>(args: readonly string[], parse: (stdout: string) => ReadResult<T>) {
    const ran = await orca(args)
    return ran.status === 'ran' ? parse(ran.stdout) : ran
  }

  async function countNeedsYou(botId: string): Promise<ReadResult<number>> {
    if (!isId(botId)) return failed('missing-field', 'bots[].id')
    const args = ['bot', 'item', 'list', '--bot', botId, '--status', 'needs_you', '--json']
    const used = new Set<string>()
    let total = 0
    let cursor: string | null = null
    for (let page = 0; page < MAX_PAGES; page++) {
      const result: ReadResult<ItemPage> = await read(
        cursor === null ? args : [...args, '--cursor', cursor],
        parseItemPage
      )
      if (result.status === 'failed') return result
      if (result.data.botId !== botId) return failed('missing-field', 'botId')
      total += result.data.needsYou
      cursor = result.data.nextCursor
      if (cursor === null) return { status: 'complete', data: total }
      if (used.has(cursor)) return failed('missing-field', 'nextCursor')
      used.add(cursor)
    }
    return failed('too-large')
  }

  let places: Places = new Map()
  return {
    async worktrees(look) {
      const found: Places = new Map()
      const result = await read(['worktree', 'ps', '--limit', '300', '--json'], (stdout) =>
        parseWorktrees(stdout, found, look)
      )
      if (result.status !== 'failed') places = found
      return result
    },
    workspaceIdOf: (workspaceKey) => places.get(workspaceKey),
    bots: () => read(['bot', 'list', '--json'], parseBots),
    async needsYou(botIds) {
      const waiting = [...new Set(botIds)]
      const counts: Record<string, ReadResult<number>> = {}
      const work = async () => {
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
          counts[next] = await countNeedsYou(next)
        }
      }
      await Promise.all(Array.from({ length: ITEM_READS_AT_ONCE }, work))
      return counts
    }
  }
}
