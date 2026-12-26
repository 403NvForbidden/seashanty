import { assert, test } from 'orca/testing'
import {
  createReader,
  parseBots,
  parseItemPage,
  parseWorktrees,
  workspaceKeyOf,
  type Command,
  type Run,
  type RunOutcome
} from '../src/read.ts'
import { answer, botId, HERE, one, ORCA_BIN, pane, projectId, rows, sample, sessionId, worktreeAnswer } from './orca.ts'

const ok = (value: unknown): RunOutcome => ({ kind: 'ok', stdout: JSON.stringify(value) })

/** A clock the test moves, so a 9 second read takes no real time. */
async function withClock(body: (advance: (ms: number) => Promise<void>) => Promise<void>) {
  const { setTimeout: realSet, clearTimeout: realClear } = globalThis
  const waiting = new Map<number, { at: number; fire: () => void }>()
  let now = 0
  let last = 0
  const settle = () => new Promise<void>((resolve) => realSet(resolve, 0))
  Object.assign(globalThis, {
    setTimeout: (fire: () => void, ms = 0) => (waiting.set(++last, { at: now + ms, fire }), last),
    clearTimeout: (id: number) => waiting.delete(id)
  })
  try {
    await body(async (ms) => {
      await settle()
      now += ms
      const due = [...waiting].filter(([, timer]) => timer.at <= now).sort(([, a], [, b]) => a.at - b.at)
      for (const [id, timer] of due) {
        if (!waiting.delete(id)) continue
        timer.fire()
        await settle()
      }
    })
    assert.equal(waiting.size, 0, 'a timer was left running')
  } finally {
    Object.assign(globalThis, { setTimeout: realSet, clearTimeout: realClear })
  }
}

test('the three commands: fixed binary, fixed arguments, only allowed variables, 16 MB', async () => {
  const ran: Command[] = []
  const run: Run = async (command) => {
    ran.push(command)
    if (command.args[0] === 'worktree') return ok(worktreeAnswer([]))
    if (command.args[1] === 'list') return ok(answer({ bots: [] }))
    return ok(answer({ botId: botId(1), items: [], nextCursor: null }))
  }
  const reader = createReader(run, {
    PATH: '/bin',
    HOME: '/home',
    LANG: undefined,
    ORCA_ENVIRONMENT: 'other',
    ORCA_PAIRING_CODE: 'code',
    ORCA_REMOTE_PAIRING: 'code',
    ORCA_CLI_COMMAND: '/other/orca',
    ORCA_USER_DATA_PATH: '/its data',
    SOMETHING_NEW: 'x'
  }, HERE)
  await reader.worktrees()
  await reader.bots()
  await reader.needsYou([botId(1)])
  assert.deepEqual(
    ran.map((command) => command.args.join(' ')),
    [
      'worktree ps --limit 300 --json',
      'bot list --json',
      `bot item list --bot ${botId(1)} --status needs_you --json`
    ]
  )
  for (const command of ran) {
    assert.equal(command.file, ORCA_BIN)
    assert.deepEqual(command.env, { HOME: '/home', PATH: '/bin', ORCA_USER_DATA_PATH: '/its data' })
    assert.equal(command.maxBuffer, 16 * 1024 * 1024)
  }
})

test('the samples parse', () => {
  const read = parseWorktrees(sample('worktree-ps'))
  assert.ok(read.status === 'complete')
  assert.equal(read.data.length, 9)
  assert.equal(parseBots(sample('bot-list')).status, 'complete')
  const page = parseItemPage(sample('bot-item-list'))
  assert.ok(page.status === 'complete')
  assert.equal(page.data.needsYou, 2)
  assert.equal(page.data.nextCursor, 'fake-nextCursor-1')
})

test('item pages follow nextCursor, and one bot failing leaves the others', async () => {
  const cursors: (string | undefined)[] = []
  const reader = createReader(async ({ args }) => {
    const bot = args[args.indexOf('--bot') + 1]
    if (bot === botId(2)) return { kind: 'exit' }
    const cursor = args.includes('--cursor') ? args[args.indexOf('--cursor') + 1] : undefined
    cursors.push(cursor)
    const items = [{ status: 'needs_you' }, { status: 'needs_you' }, { status: 'done' }]
    const nextCursor = cursor === undefined ? 'p2' : cursor === 'p2' ? 'p3' : null
    return ok(answer({ botId: bot, items, nextCursor }))
  }, {}, HERE)
  const counts = await reader.needsYou([botId(1), botId(2)])
  assert.deepEqual(cursors, [undefined, 'p2', 'p3'])
  assert.deepEqual(counts, {
    [botId(1)]: { status: 'complete', data: 6 },
    [botId(2)]: { status: 'failed', reason: 'exit-code' }
  })
})

test('item pages: a repeated cursor, one that looks like a flag, or another bot is refused', async () => {
  const count = async (page: object) => {
    let runs = 0
    const reader = createReader(async () => (runs++, ok(answer({ botId: botId(1), items: [], ...page }))), {}, HERE)
    const result = (await reader.needsYou([botId(1)]))[botId(1)]
    assert.ok(runs < 5)
    return result
  }
  const badCursor = { status: 'failed', reason: 'missing-field', field: 'nextCursor' }
  assert.deepEqual(await count({ nextCursor: 'same' }), badCursor)
  assert.deepEqual(await count({ nextCursor: '--all' }), badCursor)
  assert.deepEqual(await count({ botId: botId(9) }), { ...badCursor, field: 'botId' })
})

test('a malformed bot id never reaches a command', async () => {
  let runs = 0
  const reader = createReader(async () => (runs++, ok({})), {}, HERE)
  const result = await reader.needsYou(['--help'])
  assert.equal(result['--help']?.status, 'failed')
  assert.equal(runs, 0)
})

test('a read taking 9 s is fine', () =>
  withClock(async (advance) => {
    const slow = createReader(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 9_000))
      return ok(worktreeAnswer(one({ n: 1 })))
    }, {}, HERE)
    const read = slow.worktrees()
    await advance(9_000)
    assert.equal((await read).status, 'complete')
  }))

test('at 10 s a read is a timeout, its process is told to stop, and a late answer is dropped', () =>
  withClock(async (advance) => {
    let stopped = false
    const hung = createReader(async ({ signal }) => {
      signal.addEventListener('abort', () => (stopped = true))
      await new Promise<void>((resolve) => setTimeout(resolve, 12_000))
      return ok(worktreeAnswer(one({ n: 1 })))
    }, {}, HERE)
    const read = hung.worktrees()
    await advance(9_999)
    assert.equal(stopped, false)
    await advance(1)
    assert.deepEqual(await read, { status: 'failed', reason: 'timeout' })
    assert.ok(stopped)
    await advance(5_000)
  }))

test('every failure has its name', async () => {
  const read = (outcome: RunOutcome) => createReader(async () => outcome, {}, HERE).worktrees()
  assert.deepEqual(await read({ kind: 'exit' }), { status: 'failed', reason: 'exit-code' })
  assert.deepEqual(await read({ kind: 'too-large' }), { status: 'failed', reason: 'too-large' })
  assert.deepEqual(await read({ kind: 'not-started' }), { status: 'failed', reason: 'not-started' })
  assert.deepEqual(await read({ kind: 'ok', stdout: 'Error: nope' }), { status: 'failed', reason: 'not-json' })
  assert.deepEqual(await read(ok({ ok: false, error: {} })), { status: 'failed', reason: 'orca-error' })
  const throwing = createReader(async () => Promise.reject(new Error('x')), {}, HERE)
  assert.deepEqual(await throwing.bots(), { status: 'failed', reason: 'not-started' })
})

test('this Mac must be covered', () => {
  const scope = (hostIds: string[], omittedHostIds: string[]) => rows([], { hostScope: { hostIds, omittedHostIds } })
  assert.deepEqual(scope(['ssh:a'], []), { status: 'failed', reason: 'host-not-covered' })
  assert.deepEqual(scope(['local'], ['local']), { status: 'failed', reason: 'host-not-covered' })
  assert.equal(scope(['local'], ['ssh:a']).status, 'complete')
})

test('truncated keeps the rows and says so', () => {
  const read = rows(one({ n: 1 }), { truncated: true })
  assert.ok(read.status === 'partial')
  assert.equal(read.reason, 'truncated')
  assert.equal(read.data.length, 1)
})

test('totalCount above the rows read is incomplete, even when Orca does not say truncated', () => {
  assert.equal(rows(one({ n: 1 }), { totalCount: 2 }).status, 'partial')
  assert.equal(rows(one({ n: 1 }), { totalCount: 1 }).status, 'complete')
})

test('a row from another host is never checked further', () => {
  const text = JSON.stringify(worktreeAnswer(one({ n: 1 }), { worktrees: [{ hostId: 'ssh:old' }, { hostId: null }] }))
  const read = parseWorktrees(text.replace('"totalCount":1', '"totalCount":2'))
  assert.ok(read.status === 'complete')
  assert.equal(read.data.length, 2)
})

test('renaming any required field fails by its name; optional ones may be missing', () => {
  const base = JSON.stringify(worktreeAnswer(one({ n: 1, parent: pane(9), childOf: pane(9) })))
  const rename = (field: string) => parseWorktrees(base.replaceAll(`"${field}":`, `"${field}New":`))
  const required = {
    worktrees: 'worktrees',
    truncated: 'truncated',
    totalCount: 'totalCount',
    hostScope: 'hostScope',
    hostIds: 'hostScope.hostIds',
    omittedHostIds: 'hostScope.omittedHostIds',
    hostId: 'worktrees[].hostId',
    workspaceKind: 'worktrees[].workspaceKind',
    worktreeId: 'worktrees[].worktreeId',
    repoId: 'worktrees[].repoId',
    repo: 'worktrees[].repo',
    displayName: 'worktrees[].displayName',
    botId: 'worktrees[].botOwner.botId',
    how: 'worktrees[].botOwner.how',
    agents: 'worktrees[].agents',
    orcaSessionId: 'worktrees[].agents[].orcaSessionId',
    paneKey: 'worktrees[].agents[].paneKey',
    conversationName: 'worktrees[].agents[].conversationName',
    agentType: 'worktrees[].agents[].agentType',
    parentPaneKey: 'worktrees[].agents[].parentPaneKey',
    updatedAt: 'worktrees[].agents[].updatedAt'
  }
  for (const [field, name] of Object.entries(required)) {
    assert.deepEqual(rename(field), { status: 'failed', reason: 'missing-field', field: name }, field)
  }
  // The main agent has a stateStartedAt of its own, so only the session's is taken away here.
  assert.deepEqual(parseWorktrees(base.replace(/"stateStartedAt":1,"updatedAt"/, '"updatedAt"')), {
    status: 'failed',
    reason: 'missing-field',
    field: 'worktrees[].agents[].stateStartedAt'
  })
  for (const field of ['childOf', 'botOwner', 'workingMode', 'mainAgent', 'activity', 'prompt']) {
    assert.equal(rename(field).status, 'complete', field)
  }
  assert.equal(parseBots(JSON.stringify(answer({ bots: [{ id: botId(1), label: 'x' }] }))).status, 'failed')
})

/** A bot's chat, and the workspace it opened with a session it sent out. */
const chat = (...sessions: { n: number; state?: string | null }[]) => ({
  n: 90,
  project: 90,
  kind: 'folder-workspace',
  botHome: true,
  sessions
})
const formatChange = (field: string) => ({ status: 'failed', reason: 'missing-field', field })

test('mainAgent gone everywhere is a format change only when a finished bot chat lacks it too', () => {
  // Orca runs a bot's chat itself, so after a finished turn it always knows the main agent. Other
  // sessions prove nothing: an agent kind that never reports one is honestly "unknown".
  const field = 'worktrees[].agents[].mainAgent'
  assert.deepEqual(rows([chat({ n: 9, state: null }), ...one({ n: 1, state: null })]), formatChange(field))

  // Quiet days: no bot chat open; a chat still in its first turn; nothing open at all.
  assert.equal(rows(one({ n: 1, state: null }, { n: 2, state: null })).status, 'complete')
  const firstTurn = JSON.stringify(worktreeAnswer([chat({ n: 9, state: null })]))
  assert.equal(parseWorktrees(firstTurn.replace('"state":"done"', '"state":"working"')).status, 'complete')
  assert.equal(rows([chat()]).status, 'complete')
  // One session anywhere that still has it: the field was not renamed.
  assert.equal(rows([chat({ n: 9, state: null }), ...one({ n: 1 })]).status, 'complete')
})

test('botOwner gone everywhere is a format change only when a bot has visibly opened a workspace', () => {
  // Visible means both: Orca lists the workspace under a bot, and a session in it was sent out by
  // a bot chat in the same answer. Either alone also happens without a record.
  const sent = [{ n: 1, parent: pane(9) }]
  const opened = { n: 1, project: 1, underBot: true, sessions: sent }
  assert.deepEqual(rows([chat({ n: 9 }), opened]), formatChange('worktrees[].botOwner'))

  // Quiet days: no bot has anything open; work sent into the owner's own workspace; a workspace
  // moved under a bot with nothing sent out; a sender that has closed.
  assert.equal(rows([chat({ n: 9 }), { n: 1, project: 1, sessions: [{ n: 1 }] }]).status, 'complete')
  assert.equal(rows([chat({ n: 9 }), { ...opened, underBot: false }]).status, 'complete')
  assert.equal(rows([chat({ n: 9 }), { ...opened, sessions: [{ n: 1 }] }]).status, 'complete')
  assert.equal(rows([opened]).status, 'complete')
  // One row that still has it: the field was not renamed.
  assert.equal(rows([chat({ n: 9 }), opened, { n: 2, project: 2, owner: 1 }]).status, 'complete')
})

test('workingMode gone everywhere is a normal day: nothing is being watched', () => {
  const text = sample('worktree-ps')
  assert.equal(parseWorktrees(text.replaceAll('"workingMode"', '"renamed"')).status, 'complete')
  assert.equal(parseWorktrees(text.replaceAll('"mainAgent"', '"renamed"')).status, 'failed')
  // The sample has sessions that an open bot chat sent out into the bot's own workspace.
  assert.equal(parseWorktrees(text.replaceAll('"botOwner"', '"renamed"')).status, 'failed')
})

test('another host cannot cause a format change', () => {
  const far = { ...chat({ n: 9, state: null }), hostId: 'ssh:x' }
  assert.equal(rows([far, ...one({ n: 1, state: null })]).status, 'complete')
})

test('a session id that is really a path is refused, and the failure does not repeat it', () => {
  const text = JSON.stringify(worktreeAnswer(one({ n: 1 }))).replaceAll(`"${sessionId(1)}"`, '"/Users/me/secret"')
  assert.deepEqual(parseWorktrees(text), {
    status: 'failed',
    reason: 'missing-field',
    field: 'worktrees[].agents[].orcaSessionId'
  })
})

test('a session with no name yet does not fail the read; displayName stands in', () => {
  const nameIn = (text: string) => {
    const read = parseWorktrees(text)
    assert.ok(read.status === 'complete')
    return read.data[0]?.sessions[0]?.name
  }
  const text = JSON.stringify(worktreeAnswer(one({ n: 1, name: null })))
  assert.equal(nameIn(text), '')
  assert.equal(nameIn(text.replace('"displayName":null', '"displayName":"shown"')), 'shown')
})

/** As Orca 1.4.318 lists a terminal session in its first two seconds: no name key, displayName null. */
const NEW = { state: 'working', lacks: ['conversationName'] } as const

test('a new session without a name key is a session like any other', () => {
  for (const spaces of [one({ n: 1, ...NEW }), one({ n: 1, ...NEW }, { n: 2 }), one({ n: 1, ...NEW }, { n: 2, ...NEW })]) {
    const read = rows(spaces)
    assert.ok(read.status === 'complete' && !read.unready)
    const session = read.data[0]!.sessions[0]!
    assert.deepEqual([session.key, session.name, session.agent, session.mainState], [sessionId(1), '', 'claude', 'working'])
  }
})

test('names are gone only when no session has one and one has finished a turn', () => {
  const lacks = ['conversationName']
  const gone = formatChange('worktrees[].agents[].conversationName')
  assert.deepEqual(rows(one({ n: 1, lacks }, { n: 2, lacks }, { n: 3, ...NEW })), gone)
  assert.equal(rows(one({ n: 1, lacks }, { n: 2 })).status, 'complete')
  // The only one that finished is new and has no name yet; one that still works has its own.
  assert.equal(rows(one({ n: 1, lacks }, { n: 2, state: 'working' })).status, 'complete')
  // Null is an answer: Orca knows the field and has no name.
  assert.equal(rows(one({ n: 1, lacks }, { n: 2, name: null })).status, 'complete')
})

test('one half-ready session is left out, whatever it lacks, and the read goes on', () => {
  for (const field of ['orcaSessionId', 'paneKey', 'parentPaneKey', 'agentType', 'stateStartedAt', 'updatedAt']) {
    const read = rows([...one({ n: 1 }, { n: 2, lacks: [field] }), { n: 2, project: 2, sessions: [{ n: 3 }] }])
    assert.ok(read.status === 'complete' && read.unready, field)
    assert.deepEqual(read.data.map((row) => [row.sessions.map((session) => session.key), row.unready]), [
      [[sessionId(1)], 1],
      [[sessionId(3)], undefined]
    ])
    // Missing on all of them: that is no half-ready row.
    assert.deepEqual(rows(one({ n: 1, lacks: [field] }, { n: 2, lacks: [field] })), formatChange(`worktrees[].agents[].${field}`))
  }
})

test('one half-ready workspace is left out too, also when only bot homes are left', () => {
  for (const field of ['hostId', 'workspaceKind', 'worktreeId', 'repoId', 'repo', 'displayName', 'agents']) {
    const read = rows([...one({ n: 1 }), { n: 2, project: 2, sessions: [{ n: 2 }], lacks: [field] }])
    assert.ok(read.status === 'complete' && read.unready, field)
    assert.deepEqual(read.data.map((row) => row.sessions.length), [1])
  }
  assert.equal(rows([chat({ n: 9 }), { n: 2, project: 2, lacks: ['workspaceKind'] }]).status, 'complete')
})

test('a bot that is not ready leaves the list incomplete, so nobody takes it for deleted', () => {
  const list = (...found: object[]) => parseBots(JSON.stringify(answer({ bots: found })))
  const read = list({ id: botId(1), name: 'a' }, { id: botId(2) })
  assert.ok(read.status === 'partial')
  assert.deepEqual(read.data, [{ id: botId(1), name: 'a' }])
  assert.deepEqual(list({ id: botId(1) }, { id: botId(2) }), formatChange('bots[].name'))
})

test('only the reader can turn a workspace key back into the id that holds its path', async () => {
  const reader = createReader(async () => ok(worktreeAnswer(one({ n: 1 }))), {}, HERE)
  const read = await reader.worktrees()
  assert.ok(read.status === 'complete')
  const key = read.data[0]?.key ?? ''
  const id = reader.workspaceIdOf(key) ?? ''
  assert.ok(id.startsWith(`${projectId(1)}::/Users/`))
  assert.equal(workspaceKeyOf(id), key)
  assert.ok(!JSON.stringify(read).includes('/Users/'))
})

test('a bot list with somewhere unreachable is incomplete', () => {
  const read = parseBots(JSON.stringify(answer({ bots: [{ id: botId(1), name: 'a' }], unreachable: [{}] })))
  assert.equal(read.status, 'partial')
})
