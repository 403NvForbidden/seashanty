// Made-up answers in the shape Orca gives. Every field the plugin must not keep holds a marker,
// so a test can look for any of them in what comes out.
import { readFileSync } from 'node:fs'
import { parseWorktrees } from '../src/read.ts'
import { applyBots, applyWorktrees, createOverview, type Config, type Overview } from '../src/model.ts'
import type { ReadResult, WorkspaceRow } from '../src/types.ts'

export const sample = (name: string): string =>
  readFileSync(new URL(`./samples/${name}.json`, import.meta.url), 'utf8')

export const LEAK = 'LEAK-MARKER'
let leaks = 0
const leak = (what: string) => `${LEAK}-${what}-${++leaks}`

const hex = (kind: number, n: number) =>
  `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`
export const botId = (n: number) => hex(1, n)
export const projectId = (n: number) => hex(2, n)
export const sessionId = (n: number) => hex(3, n)
export const pane = (n: number) => `structured-agent-session-${sessionId(n)}:${hex(4, n)}`

export interface FakeSession {
  n: number
  name?: string | null
  /** As Orca says it: in both places, or in an older one of them. */
  failed?: 'both' | 'outcome' | 'activity'
  state?: string | null
  monitoring?: boolean
  parent?: string
  childOf?: string
  at?: number
  /** Fields Orca has not filled in yet: the keys are not there. */
  lacks?: readonly string[]
}
export interface FakeWorkspace {
  n: number
  project: number
  projectName?: string
  owner?: number
  /** Orca lists it under a bot. Follows `owner` unless given. */
  underBot?: boolean
  hostId?: string
  kind?: string
  botHome?: boolean
  /** An answer nobody looked at. Anything but a boolean: as if Orca had changed it. */
  unread?: unknown
  sessions?: FakeSession[]
  lacks?: readonly string[]
}

const without = (row: object, lacks: readonly string[] = []) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !lacks.includes(key)))

function agent({ n, name = `session ${n}`, state = 'done', monitoring, parent, childOf, at = n, lacks, failed }: FakeSession) {
  return without({
    paneKey: pane(n),
    orcaSessionId: sessionId(n),
    parentPaneKey: parent ?? null,
    state: state ?? 'done',
    ...(monitoring ? { workingMode: 'monitoring' } : {}),
    agentType: 'claude',
    prompt: leak('prompt'),
    taskTitle: leak('taskTitle'),
    displayName: null,
    conversationName: name,
    lastAssistantMessage: leak('lastAssistantMessage'),
    toolName: leak('toolName'),
    toolInput: leak('toolInput'),
    botLatestRequest: { from: leak('from'), text: leak('text') },
    ...(state === null ? {} : { mainAgent: { state, ...(failed === 'both' || failed === 'outcome' ? { outcome: 'failure' } : {}), stateStartedAt: at } }),
    stateStartedAt: at,
    updatedAt: at + 1,
    children: [{ prompt: leak('child') }],
    activity: { listed: true, title: leak('title'), ...(failed === 'both' || failed === 'activity' ? { status: 'failed' } : {}), ...(childOf ? { childOf } : {}) }
  }, lacks)
}

function workspace(space: FakeWorkspace) {
  const path = `/Users/${leak('path')}/w${space.n}`
  return without({
    workspaceKind: space.kind ?? 'git',
    worktreeId: `${projectId(space.project)}::${path}`,
    repoId: projectId(space.project),
    hostId: space.hostId ?? 'local',
    repo: space.projectName ?? `project ${space.project}`,
    displayName: `workspace ${space.n}`,
    path,
    branch: leak('branch'),
    comment: leak('comment'),
    preview: leak('preview'),
    ...(space.botHome ? { botHome: true } : {}),
    ...(space.unread === undefined ? {} : { unread: space.unread }),
    ...((space.underBot ?? (space.botHome || space.owner !== undefined)) ? { bot: 'a bot' } : {}),
    ...(space.owner === undefined ? {} : { botOwner: { botId: botId(space.owner), how: 'created' } }),
    agents: (space.sessions ?? []).map(agent)
  }, space.lacks)
}

export const answer = (result: object) => ({ id: 'x', ok: true, result })

export const worktreeAnswer = (spaces: FakeWorkspace[], more: object = {}) =>
  answer({
    worktrees: spaces.map(workspace),
    hostScope: { hostIds: ['local'], omittedHostIds: [] },
    totalCount: spaces.length,
    truncated: false,
    ...more
  })

/** The fake answer after the real parser. */
export const rows = (spaces: FakeWorkspace[], more: object = {}): ReadResult<WorkspaceRow[]> =>
  parseWorktrees(JSON.stringify(worktreeAnswer(spaces, more)))

export const bots = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: botId(index + 1), name: `bot ${index + 1}` }))

export const CONFIG: Config = { mainBotId: botId(1), privateProjects: [{ key: projectId(5), name: 'locked' }] }

/** One workspace of one project, opened by bot 1, holding these sessions. */
export const one = (...sessions: FakeSession[]): FakeWorkspace[] => [{ n: 1, project: 1, owner: 1, sessions }]

/** An Overview that knows its bots, fed one read per 10 seconds unless told otherwise. */
export function timeline(config: Config = CONFIG, botCount = 3) {
  let round = 0
  let readAt = 1_000_000
  return {
    state: applyBots(
      createOverview(config),
      { status: 'complete', data: bots(botCount) },
      Object.fromEntries(bots(botCount).map((bot) => [bot.id, { status: 'complete' as const, data: 0 }])),
      1
    ) as Overview,
    read(input: FakeWorkspace[] | ReadResult<WorkspaceRow[]>, { after = 10_000, every = 10_000 } = {}) {
      readAt += after
      const result = Array.isArray(input) ? rows(input) : input
      this.state = applyWorktrees(this.state, result, { round: ++round, readAt, intervalMs: every })
      return this.state
    }
  }
}

/** Orca is where it should be. */
export const APP = '/fake/Applications/Orca.app'
export const HERE = async () => ({ app: APP })
export const ORCA_BIN = `${APP}/Contents/Resources/bin/orca`
