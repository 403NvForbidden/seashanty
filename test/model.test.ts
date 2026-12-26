import { assert, test } from 'orca/testing'
import {
  adjust,
  applyAdjustments,
  applyBots,
  applyWorktrees,
  buildSnapshot,
  cleanLabel,
  cleanSessionName,
  createOverview,
  emptyAdjustments,
  emptyStarts,
  isShown,
  markAllViewed,
  markViewed,
  parseAdjustments,
  startsAfter,
  storedStarts,
  undoAdjustment,
  type Config,
  type Overview
} from '../src/model.ts'
import { createReader, parseBots, parseWorktrees } from '../src/read.ts'
import type { Change, PrivateProjectView, ProjectView, Snapshot, StartEvent } from '../src/types.ts'
import {
  answer,
  botId,
  bots,
  CONFIG,
  HERE,
  LEAK,
  one,
  pane,
  projectId,
  rows,
  sample,
  sessionId,
  timeline,
  worktreeAnswer,
  type FakeSession,
  type FakeWorkspace
} from './orca.ts'

/** The project's open view; fails when it is missing or private. */
function open(snapshot: Snapshot, n = 1): ProjectView {
  const project = snapshot.projects.find((entry) => entry.key === projectId(n))
  assert.ok(project && !project.private, `project ${n}`)
  return project
}
const names = (sessions: { name: string }[]) => sessions.map((session) => session.name)
const bot = (snapshot: Snapshot, n: number) => {
  const found = snapshot.bots.find((entry) => entry.id === botId(n))
  assert.ok(found, `bot ${n}`)
  return found
}
const change = (state: Overview, ...changes: Change[]): Overview =>
  changes.reduce((now, next) => applyAdjustments(now, adjust(now.adjustments ?? emptyAdjustments(), next).adjustments), state)
const range = (from: number, count: number) => Array.from({ length: count }, (_, index) => from + index)
const TIMEOUT = { status: 'failed', reason: 'timeout' } as const

// ---- What counts ----

test('only this Mac, only projects: other hosts and bot homes are left out', () => {
  const snapshot = buildSnapshot(
    timeline().read([
      ...one({ n: 1 }),
      { n: 2, project: 1, hostId: 'ssh:other', sessions: [{ n: 2 }] },
      { n: 3, project: 3, kind: 'folder-workspace', botHome: true, sessions: [{ n: 3 }] },
      { n: 4, project: 4, botHome: true, sessions: [{ n: 4 }] },
      { n: 5, project: 6, kind: 'folder-workspace', sessions: [{ n: 5 }] }
    ])
  )
  assert.equal(snapshot.projects.length, 1)
  assert.equal(open(snapshot).sessions, 1)
})

test('a session sent out by a bot chat, or with a missing parent, is a main session; by a project session, a subtask', () => {
  const snapshot = buildSnapshot(
    timeline().read([
      { n: 9, project: 9, kind: 'folder-workspace', botHome: true, sessions: [{ n: 90 }] },
      {
        n: 1,
        project: 1,
        owner: 1,
        sessions: [
          { n: 1, name: 'from bot chat', state: 'working', parent: pane(90), childOf: pane(90) },
          { n: 2, name: 'parent gone', state: 'working', parent: pane(77) },
          { n: 3, name: 'subtask by pane', state: 'blocked', parent: pane(1) },
          { n: 4, name: 'subtask by childOf', state: 'working', childOf: pane(2) }
        ]
      },
      { n: 2, project: 2, sessions: [{ n: 5, name: 'subtask elsewhere', parent: pane(1) }] }
    ])
  )
  assert.deepEqual(names(open(snapshot).active), ['parent gone', 'from bot chat'])
  assert.equal(open(snapshot).sessions, 2)
  assert.equal(open(snapshot, 2).sessions, 0)
  assert.deepEqual(snapshot.blocked, [])
})

test('sessions that name each other as parent both stay; what they sent out is still a subtask', () => {
  const snapshot = buildSnapshot(
    timeline().read(
      one(
        { n: 1, state: 'blocked', parent: pane(2) },
        { n: 2, state: 'working', childOf: pane(1) },
        { n: 3, state: 'working', parent: pane(1) },
        { n: 4, state: 'working', parent: pane(3) }
      )
    )
  )
  assert.deepEqual(names(open(snapshot).active), ['session 1', 'session 2'])
})

test('a subtask whose parent closes becomes a main session, but not a start', () => {
  const time = timeline()
  time.read(one({ n: 1 }, { n: 2, parent: pane(1) }))
  const snapshot = buildSnapshot(time.read(one({ n: 2, parent: pane(1) })))
  assert.equal(open(snapshot).sessions, 1)
  assert.equal(snapshot.starts.unseen, 0)
})

test('states come from the main agent', () => {
  const snapshot = buildSnapshot(
    timeline().read(
      one(
        { n: 1, state: 'working' },
        { n: 2, state: 'blocked' },
        { n: 3, state: 'waiting' },
        { n: 4, state: 'done', monitoring: true },
        { n: 5, state: 'done' },
        { n: 6, state: null },
        { n: 7, state: 'something new' },
        { n: 8, state: 'done', failed: 'both' },
        { n: 9, state: 'done', failed: 'outcome' },
        { n: 10, state: 'done', failed: 'activity' },
        // It goes on, waits, or something it started still runs: that counts more than how its last turn ended.
        { n: 11, state: 'working', failed: 'activity' },
        { n: 12, state: 'blocked', failed: 'activity' },
        { n: 13, state: 'done', monitoring: true, failed: 'both' }
      )
    )
  )
  const project = open(snapshot)
  const states = [...project.active, ...project.done, ...project.unknown].map(({ name, state }) => `${name} ${state}`)
  assert.deepEqual(states, [
    'session 12 stopped',
    'session 3 stopped',
    'session 2 stopped',
    'session 10 failed',
    'session 9 failed',
    'session 8 failed',
    'session 11 working',
    'session 1 working',
    'session 13 watching',
    'session 4 watching',
    'session 5 done',
    'session 7 unknown',
    'session 6 unknown'
  ])
  assert.equal(project.sessions, 13)
  assert.equal(bot(snapshot, 1).working, 2)
  assert.equal(bot(snapshot, 1).stopped, 3)
})

test('order: stopped, just started, working, watching; folds newest first; each session once', () => {
  const time = timeline()
  const old: FakeSession[] = [
    { n: 1, state: 'working', at: 9 },
    { n: 2, state: 'done', monitoring: true, at: 8 },
    { n: 3, state: 'done', at: 5 },
    { n: 4, state: 'done', at: 6 }
  ]
  time.read(one(...old))
  const spaces = one(...old, { n: 5, state: 'blocked', at: 1 }, { n: 6, state: 'done', at: 2 }, { n: 7, state: null, at: 3 })
  const now = open(buildSnapshot(time.read(spaces)))
  assert.deepEqual(names(now.active), ['session 5', 'session 7', 'session 6', 'session 1', 'session 2'])
  assert.deepEqual(names(now.done), ['session 4', 'session 3'])
  assert.deepEqual(now.unknown, [])

  // A start that had already finished shows once, then joins the fold.
  const later = open(buildSnapshot(time.read(spaces)))
  assert.deepEqual(names(later.active), ['session 5', 'session 1', 'session 2'])
  assert.deepEqual(names(later.done), ['session 4', 'session 3', 'session 6'])
  assert.deepEqual(names(later.unknown), ['session 7'])
})

test('a very long name costs no time', () => {
  const began = Date.now()
  for (const long of ['a'.repeat(1_000_000), 'a '.repeat(500_000), '\n'.repeat(1_000_000), '/a'.repeat(500_000)]) {
    assert.ok(cleanSessionName(long).length <= 24)
    assert.ok(cleanLabel(long).length <= 80)
  }
  assert.ok(Date.now() - began < 1_000)
})

test('names of bots, projects and workspaces: one line, 80 characters, no path but its last part', () => {
  const labels = {
    '/Users/me/secret/x': 'x',
    'at /Users/me/secret/x': 'at x',
    'at /Users/me/My Project/x': 'at x',
    'file:///Users/me/secret/x': 'x',
    '在/Users/me/secret/x': '在x',
    '~/secret/x': 'x',
    'see C:\\secret\\x': 'see x',
    'feature/login': 'feature/login',
    '功能/登录': '功能/登录',
    'a / b': 'a / b',
    'one\ntwo': 'one'
  }
  for (const [from, to] of Object.entries(labels)) assert.equal(cleanLabel(from), to, from)
  assert.equal(cleanLabel('字'.repeat(81)), `${'字'.repeat(79)}…`)
})

test('session names: first line, no links, 24 characters', () => {
  assert.equal(cleanSessionName('first\nsecond'), 'first')
  assert.equal(cleanSessionName('\n  \r\n second  line '), 'second line')
  assert.equal(cleanSessionName('看https://a.example/b?c=1这个 www.x.example 吧'), '看 这个 吧')
  assert.equal(cleanSessionName('https://a.example/only'), '')
  assert.equal(cleanSessionName('字'.repeat(24)), '字'.repeat(24))
  assert.equal(cleanSessionName('字'.repeat(25)), `${'字'.repeat(23)}…`)
  assert.equal(cleanSessionName('👩\u200d👩\u200d👧'.repeat(25)), `${'👩\u200d👩\u200d👧'.repeat(23)}…`)
  assert.equal(cleanSessionName('a\u202eb\u0007c'), 'a b c')
})

// ---- Ownership ----

test('owner: the manual entry, then the record, then nobody', () => {
  const time = timeline()
  const spaces: FakeWorkspace[] = [
    { n: 1, project: 1, owner: 1, sessions: [{ n: 1 }, { n: 2 }] },
    { n: 2, project: 1, sessions: [{ n: 3 }, { n: 4 }] }
  ]
  time.read(spaces)
  const state = change(
    time.state,
    { kind: 'owner', key: sessionId(2), botId: botId(2) },
    { kind: 'owner', key: sessionId(3), botId: botId(2) }
  )
  const project = open(buildSnapshot(state))
  const owners = Object.fromEntries(project.done.map((session) => [session.name, session.owner]))
  assert.deepEqual(owners, {
    'session 1': { botId: botId(1), source: 'orca' },
    'session 2': { botId: botId(2), source: 'manual' },
    'session 3': { botId: botId(2), source: 'manual' },
    'session 4': null
  })
  assert.deepEqual(project.links, [
    { botId: botId(1), sessions: 1, sources: ['orca'], responsible: false },
    { botId: botId(2), sessions: 2, sources: ['manual'], responsible: false }
  ])
  assert.equal(project.unassigned, 1)
  assert.equal(buildSnapshot(state).unassigned.sessions, 1)
})

test('manual entries that conflict: the later one wins; 恢复自动 brings the record back', () => {
  const state = timeline().read(one({ n: 1 }))
  const owner = (now: Overview) => open(buildSnapshot(now)).done[0]?.owner
  const twice = change(
    state,
    { kind: 'owner', key: sessionId(1), botId: botId(3) },
    { kind: 'owner', key: sessionId(1), botId: botId(2) }
  )
  assert.deepEqual(owner(twice), { botId: botId(2), source: 'manual' })
  assert.deepEqual(owner(change(twice, { kind: 'owner', key: sessionId(1), botId: null })), {
    botId: botId(1),
    source: 'orca'
  })
})

test('a deleted bot is ignored, by hand or by record, but only a complete list proves it deleted', () => {
  const time = timeline()
  time.read([
    { n: 1, project: 1, owner: 1, sessions: [{ n: 1 }] },
    { n: 2, project: 2, owner: 3, sessions: [{ n: 2 }] }
  ])
  const state = change(time.state, { kind: 'owner', key: sessionId(1), botId: botId(3) })
  const without3 = bots(2)
  const linked = (now: Overview) => {
    const snapshot = buildSnapshot(now)
    // Lines and the sessions' own owners must agree.
    assert.equal(snapshot.unassigned.sessions, 2 - open(snapshot, 1).links.length - open(snapshot, 2).links.length)
    return [open(snapshot, 1).links.length, open(snapshot, 2).links.length, snapshot.botsStale]
  }
  assert.deepEqual(linked(applyBots(state, TIMEOUT, {}, 2)), [1, 1, true])
  assert.deepEqual(linked(applyBots(state, { status: 'partial', reason: 'truncated', data: without3 }, {}, 2)), [1, 1, true])
  const deleted = applyBots(state, { status: 'complete', data: without3 }, {}, 2)
  assert.deepEqual(linked(deleted), [1, 0, false])
  // Session 1 was given to bot 3 by hand: it goes back to Orca's record.
  assert.deepEqual(open(buildSnapshot(deleted)).done[0]?.owner, { botId: botId(1), source: 'orca' })
})

test('after a restart, an incomplete first list does not make a missing bot deleted', () => {
  const partial = { status: 'partial', reason: 'truncated', data: bots(3).slice(1) } as const
  const read = (state: Overview) => applyWorktrees(state, rows(one({ n: 1 })), { round: 1, readAt: 1, intervalMs: 1 })
  const state = read(applyBots(createOverview(CONFIG), partial, {}, 1))
  const snapshot = buildSnapshot(state)
  assert.equal(snapshot.unassigned.sessions, 0)
  assert.deepEqual([bot(snapshot, 1).name, bot(snapshot, 1).sessions, snapshot.botsStale], ['', 1, true])

  const complete = applyBots(state, { status: 'complete', data: partial.data }, {}, 2)
  assert.equal(buildSnapshot(complete).unassigned.sessions, 1)
  // Proven once, it stays deleted when the next list is incomplete again.
  assert.equal(buildSnapshot(applyBots(complete, partial, {}, 3)).unassigned.sessions, 1)
})

test('undo restores one entry, unless it changed again since', () => {
  const first = adjust(emptyAdjustments(), { kind: 'hidden', key: projectId(1), on: true })
  const other = adjust(first.adjustments, { kind: 'pinned', key: projectId(1), on: true })
  const undone = undoAdjustment(other.adjustments, first.undo)
  assert.ok(undone.undone)
  assert.equal(undone.adjustments.hidden[projectId(1)]?.value, false)
  assert.equal(undone.adjustments.pinned[projectId(1)]?.value, true)

  const again = adjust(undone.adjustments, { kind: 'hidden', key: projectId(1), on: true })
  assert.deepEqual(undoAdjustment(again.adjustments, first.undo), { adjustments: again.adjustments, undone: false })

  const owner = adjust(again.adjustments, { kind: 'owner', key: sessionId(1), botId: botId(1) })
  const moved = adjust(owner.adjustments, { kind: 'owner', key: sessionId(1), botId: botId(2) })
  assert.equal(undoAdjustment(moved.adjustments, moved.undo).adjustments.owners[sessionId(1)]?.value, botId(1))
})

test('half an emoji is taken out of every name', () => {
  assert.equal(cleanLabel('\ud83d tides'), 'tides')
  assert.equal(cleanSessionName('tides \ude00'), 'tides')
  assert.equal(cleanLabel('🌊 tides'), '🌊 tides')
})

test('stored adjustments: nothing is a first install, something broken says so', () => {
  assert.deepEqual(parseAdjustments(null), emptyAdjustments())
  const { adjustments } = adjust(emptyAdjustments(), { kind: 'pinned', key: projectId(1), on: true })
  assert.deepEqual(parseAdjustments(JSON.parse(JSON.stringify(adjustments))), adjustments)
  for (const broken of [{}, 'x', { ...adjustments, hidden: { a: true } }, { ...adjustments, owners: [] }]) {
    assert.equal(parseAdjustments(broken), null)
  }
  assert.ok(buildSnapshot(createOverview(CONFIG, { adjustments: 'x' })).adjustmentsMissing)
})

// ---- Responsible ----

const duty = (project: number, n: number, on = true): Change => ({ kind: 'duty', key: projectId(project), botId: botId(n), on })

test('stored adjustments from before 「负责」 are read, with nobody responsible', () => {
  // Exactly what the version before wrote.
  const stored = {
    version: 3,
    owners: { [sessionId(1)]: { value: botId(2), version: 1 } },
    hidden: { [projectId(1)]: { value: false, version: 2 } },
    pinned: { [projectId(1)]: { value: true, version: 3 } }
  }
  assert.deepEqual(parseAdjustments(stored), { ...stored, duty: {} })
  const snapshot = buildSnapshot(createOverview(CONFIG, { adjustments: stored }))
  assert.equal(snapshot.adjustmentsMissing, false)
  // There, but broken: that is damage.
  for (const broken of [null, [], 'x', { a: true }, { a: { value: 'yes', version: 1 } }]) {
    assert.equal(parseAdjustments({ ...stored, duty: broken }), null)
  }
})

test('a responsible bot gets a line, also without sessions, and nothing else changes', () => {
  const before = timeline().read([{ n: 1, project: 1, owner: 1, sessions: [{ n: 1 }, { n: 2 }] }])
  const links = (state: Overview) => open(buildSnapshot(state)).links
  const state = change(before, duty(1, 2), duty(1, 1))
  assert.deepEqual(links(state), [
    { botId: botId(1), sessions: 2, sources: ['orca'], responsible: true },
    { botId: botId(2), sessions: 0, sources: [], responsible: true }
  ])
  const without = (snapshot: Snapshot) => ({
    ...snapshot,
    version: 0,
    projects: snapshot.projects.map((project) => (project.private ? project : { ...project, links: [] }))
  })
  assert.deepEqual(without(buildSnapshot(state)), without(buildSnapshot(before)))
  assert.deepEqual(links(change(state, duty(1, 1, false), duty(1, 2, false))), links(before))
})

test('undo ends or restores one responsibility only, unless it changed again since', () => {
  const first = adjust(emptyAdjustments(), duty(1, 1))
  const other = adjust(first.adjustments, duty(1, 2))
  const undone = undoAdjustment(other.adjustments, first.undo)
  assert.ok(undone.undone)
  assert.deepEqual(Object.values(undone.adjustments.duty).map((entry) => entry.value), [false, true])
  const again = adjust(undone.adjustments, duty(1, 1))
  assert.equal(undoAdjustment(again.adjustments, first.undo).undone, false)
  const ended = adjust(again.adjustments, duty(1, 1, false))
  assert.deepEqual(Object.values(undoAdjustment(ended.adjustments, ended.undo).adjustments.duty).map((entry) => entry.value), [true, true])
})

test('a deleted bot is responsible for nothing; one that is only not listed keeps its line', () => {
  const read = timeline().read([{ n: 1, project: 1, sessions: [{ n: 1 }] }])
  const state = change(read, duty(1, 9))
  assert.deepEqual(open(buildSnapshot(state)).links, [])
  const fresh = applyWorktrees(
    createOverview(CONFIG, { adjustments: state.adjustments }),
    rows([{ n: 1, project: 1, sessions: [{ n: 1 }] }]),
    { round: 1, readAt: 1, intervalMs: 10_000 }
  )
  const partial = applyBots(fresh, { status: 'partial', reason: 'truncated', data: bots(1) }, {}, 1)
  assert.deepEqual(open(buildSnapshot(partial)).links, [{ botId: botId(9), sessions: 0, sources: [], responsible: true }])
  const complete = applyBots(partial, { status: 'complete', data: bots(1) }, {}, 2)
  assert.deepEqual(open(buildSnapshot(complete)).links, [])
})

test('what a bot is responsible for and Orca does not have any more comes with it, unless rows were left out', () => {
  const read = change(timeline().read([{ n: 1, project: 1, sessions: [{ n: 1 }] }]), duty(1, 1), duty(2, 1), duty(3, 1, false), duty(5, 2))
  const gone = (state: Overview) => buildSnapshot(state).bots.map((bot) => bot.gone).filter((each) => each.length)
  assert.deepEqual(gone(read), [[{ key: projectId(2), private: false }], [{ key: projectId(5), private: true }]])
  assert.deepEqual(gone({ ...read, reading: { ...read.reading!, atLeast: true } }), [])
})

test('a private project says who is responsible, and never whose its sessions are', () => {
  const at = (owner: number | undefined, ...changes: Change[]) => {
    const spaces: FakeWorkspace[] = [{ n: 5, project: 5, projectName: 'Locked', ...(owner ? { owner } : {}), sessions: [{ n: 50, state: 'working' }, { n: 51 }] }]
    return { ...buildSnapshot(change(timeline().read(spaces), ...changes)), version: 0 }
  }
  const owned: Change = { kind: 'owner', key: sessionId(50), botId: botId(2) }
  const told = (snapshot: Snapshot) => snapshot.projects.map((project) => project.private && project.responsible)
  assert.deepEqual(told(at(1)), [[]])
  assert.deepEqual(told(at(1, duty(5, 3))), [[botId(3)]])
  // Another owner in Orca, or by the owner's own hand: the same snapshot, to the letter.
  assert.deepEqual(at(1), at(undefined))
  assert.deepEqual(at(1, owned), at(undefined))
  assert.deepEqual(at(1, duty(5, 3), owned), at(2, duty(5, 3)))
  assert.deepEqual(at(3, duty(5, 3)), at(undefined, duty(5, 3)))
})

// ---- Hidden, pinned, private ----

test('hiding keeps the totals and gives way to a stopped or started session, or the one in view', () => {
  const time = timeline()
  const hide: Change = { kind: 'hidden', key: projectId(1), on: true }
  time.read(one({ n: 1, state: 'working' }))
  time.state = change(time.state, hide)
  let snapshot = buildSnapshot(time.state)
  assert.equal(bot(snapshot, 1).sessions, 1)
  assert.equal(bot(snapshot, 1).working, 1)
  assert.equal(isShown(open(snapshot)), false)
  assert.equal(isShown(open(snapshot), projectId(1)), true)

  snapshot = buildSnapshot(time.read(one({ n: 1, state: 'blocked' }, { n: 2 })))
  assert.deepEqual(open(snapshot).surfacedBy, ['stopped', 'started'])
  assert.ok(isShown(open(snapshot)))
  assert.deepEqual(snapshot.blocked.map((spot) => spot.sessionKey), [sessionId(1)])

  snapshot = buildSnapshot(time.read(one({ n: 1, state: 'working' }, { n: 2 })))
  assert.equal(isShown(open(snapshot)), false)
})

test('pinned projects come first and keep their own order; unhiding leaves a pin', () => {
  const state = timeline().read(
    range(1, 4).map((n) => ({ n, project: n, sessions: range(n * 10, n).map((session) => ({ n: session })) }))
  )
  const order = (now: Overview) => buildSnapshot(now).projects.map((project) => project.name.slice(-1)).join('')
  assert.equal(order(state), '4321')
  const pinned = change(
    state,
    { kind: 'pinned', key: projectId(1), on: true },
    { kind: 'pinned', key: projectId(3), on: true },
    { kind: 'hidden', key: projectId(1), on: true },
    { kind: 'hidden', key: projectId(1), on: false }
  )
  assert.equal(order(pinned), '3142')
})

test('a private project is a name and a total, whatever happens in it', () => {
  const locked = (...sessions: FakeSession[]): FakeWorkspace[] => [
    { n: 5, project: 5, projectName: 'Locked', owner: 1, sessions }
  ]
  const time = timeline()
  time.read(locked({ n: 50, state: 'blocked' }))
  time.read(locked({ n: 50, state: 'blocked' }, { n: 51, state: 'working' }, { n: 52, parent: pane(50) }))
  time.state = change(
    time.state,
    { kind: 'hidden', key: projectId(5), on: true },
    { kind: 'owner', key: sessionId(50), botId: botId(2) }
  )
  const snapshot = buildSnapshot(time.state)
  const expected: PrivateProjectView = {
    private: true,
    key: projectId(5),
    name: 'Locked',
    pinned: false,
    hidden: true,
    sessions: 2,
    responsible: []
  }
  assert.deepEqual(snapshot.projects, [expected])
  assert.equal(isShown(expected, projectId(5)), false)
  assert.deepEqual(snapshot.blocked, [])
  assert.deepEqual(snapshot.starts, { lastId: 0, unseen: 0, discovered: 0 })
  assert.ok(snapshot.bots.every((entry) => entry.sessions === 0 && entry.working === 0 && entry.stopped === 0))
  assert.deepEqual(storedStarts(time.state.starts).baseline?.sessionKeys, [])
})

test('private goes by repoId: renaming the project does not open it, and its name on another does nothing', () => {
  const snapshot = buildSnapshot(
    timeline().read([
      { n: 5, project: 5, projectName: 'New name', sessions: [{ n: 50 }] },
      { n: 6, project: 6, projectName: 'locked', sessions: [{ n: 60 }] }
    ])
  )
  assert.deepEqual(snapshot.projects.map((project) => [project.name, project.private]), [
    ['New name', true],
    ['locked', false]
  ])
})

test('a private repoId that is gone: the project of that name is private, and the page is told', () => {
  const again = (projectName: string) => ({ n: 6, project: 6, projectName, owner: 1, sessions: [{ n: 60, name: 'secret' }] })
  const other = { n: 1, project: 1, sessions: [{ n: 1 }] }
  const time = timeline()
  const view = (spaces: FakeWorkspace[]) => {
    const snapshot = buildSnapshot(time.read(spaces))
    const closed = snapshot.projects.filter((project) => project.private).map((project) => project.key)
    return [snapshot.privateNotFound, closed]
  }
  assert.deepEqual(view([{ n: 5, project: 5, sessions: [{ n: 50 }] }, other]), [false, [projectId(5)]])
  assert.deepEqual(view([again(' Locked'), other]), [true, [projectId(6)]])
  assert.ok(!JSON.stringify([time.state, buildSnapshot(time.state)]).includes('secret'))
  assert.deepEqual(view([again('another name'), other]), [true, []])

  // The repoId is back: project 6 opens, but its session has not started just now.
  time.read([again('locked'), other])
  assert.deepEqual(view([{ n: 5, project: 5, sessions: [] }, again('locked'), other]), [false, [projectId(5)]])
  assert.equal(buildSnapshot(time.state).starts.unseen, 0)

  // An incomplete read may just have left the row out: closed by name, but nothing is claimed.
  const partial = buildSnapshot(time.read(rows([again('locked')], { truncated: true })))
  assert.deepEqual([partial.privateNotFound, partial.projects[0]?.private], [false, true])
})

test('a private name left empty matches nothing', () => {
  const config = { ...CONFIG, privateProjects: [{ key: projectId(9), name: ' ' }] }
  const state = applyWorktrees(createOverview(config), rows(one({ n: 1 })), { round: 1, readAt: 1, intervalMs: 1 })
  assert.ok(!open(buildSnapshot(applyBots(state, { status: 'complete', data: bots(1) }, {}, 1))).private)
})

/** The settings changed, or the plugin restarted with other ones. */
function rebuild(state: Overview, config: Config): Overview {
  const stored = JSON.parse(JSON.stringify({ starts: storedStarts(state.starts), adjustments: state.adjustments }))
  return applyBots(createOverview(config, stored, state.version + 1), { status: 'complete', data: bots(3) }, {}, 1)
}
const read = (state: Overview, spaces: FakeWorkspace[], round = 1) =>
  applyWorktrees(state, rows(spaces), { round, readAt: 2_000_000 + round * 10_000, intervalMs: 10_000 })

test('a project that becomes private takes all its starts along, closed sessions too', () => {
  const time = timeline()
  const other: FakeWorkspace = { n: 2, project: 2, owner: 1, sessions: [] }
  time.read([...one({ n: 1 }), other])
  time.read([...one({ n: 1 }, { n: 2 }, { n: 3 }), { ...other, sessions: [{ n: 4 }] }])
  time.read([...one({ n: 1 }, { n: 3 }), { ...other, sessions: [{ n: 4 }] }])
  assert.deepEqual(bot(buildSnapshot(time.state), 1).unseenStarts, [1, 2, 3])

  // By repoId they go at once, before anything is read.
  const byKey = rebuild(time.state, { ...CONFIG, privateProjects: [{ key: projectId(1), name: 'project 1' }] })
  assert.deepEqual(startsAfter(byKey.starts, 0).events.map((event) => event.sessionKey), [sessionId(4)])
  // By name, at the first read, even an incomplete one, and the baseline forgets them too.
  const byName = rebuild(time.state, { ...CONFIG, privateProjects: [{ key: projectId(9), name: 'project 1' }] })
  const partial = applyWorktrees(byName, rows([...one({ n: 1 }, { n: 3 }), other], { truncated: true }), {
    round: 1,
    readAt: 2_000_000,
    intervalMs: 10_000
  })
  assert.deepEqual(partial.starts.events.map((event) => event.sessionKey), [sessionId(4)])
  for (const n of [1, 3]) assert.ok(!partial.starts.baseline?.sessionKeys.includes(sessionId(n)))
  assert.deepEqual(bot(buildSnapshot(partial), 1).unseenStarts, [3])
})

test('a session listed twice counts in the private place', () => {
  const twice = { n: 1, name: 'secret', state: 'blocked' }
  const time = timeline()
  time.read(one())
  time.read(one({ ...twice, name: 'not private yet' }))
  assert.equal(buildSnapshot(time.state).starts.unseen, 1)
  const snapshot = buildSnapshot(
    time.read([...one(twice), { n: 5, project: 5, projectName: 'locked', sessions: [twice] }])
  )
  assert.deepEqual(snapshot.projects.map((project) => [project.private, project.sessions]), [[true, 1], [false, 0]])
  assert.ok(!JSON.stringify([snapshot, time.state]).includes('secret'))
  assert.equal(snapshot.starts.unseen, 0)
})

test('new settings: marks, ids and the baseline go on, a new session is found, and nothing lights', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  // Changed twice before anything could be read.
  const again = rebuild(rebuild(time.state, { ...CONFIG, mainBotId: botId(2) }), { ...CONFIG, mainBotId: botId(3) })
  assert.equal(buildSnapshot(again).status, 'loading')
  assert.ok(again.version > time.state.version)
  const snapshot = buildSnapshot(read(again, one({ n: 1 }, { n: 2 }, { n: 3 })))
  assert.deepEqual(snapshot.starts, { lastId: 1, unseen: 1, discovered: 1 })
  assert.equal(snapshot.bots[0]?.id, botId(3))

  const locked = rebuild(time.state, { ...CONFIG, privateProjects: [{ key: projectId(1), name: 'project 1' }] })
  const opened = rebuild(read(locked, one({ n: 1 }, { n: 2 })), CONFIG)
  assert.equal(buildSnapshot(read(opened, one({ n: 1 }, { n: 2 }))).starts.unseen, 0)
})

// ---- Starts ----

const startedIn = (state: Overview) =>
  open(buildSnapshot(state))
    .active.filter((session) => session.justStarted)
    .map((session) => session.key)
    .sort()

test('the first read is only a baseline', () => {
  const { starts } = buildSnapshot(timeline().read(one({ n: 1 }, { n: 2 })))
  assert.deepEqual(starts, { lastId: 0, unseen: 0, discovered: 0 })
})

test('two starts at once; an old session working again is not one', () => {
  const time = timeline()
  time.read(one({ n: 1, state: 'done' }))
  time.read(one({ n: 1, state: 'working' }, { n: 2 }, { n: 3, state: 'working' }))
  assert.deepEqual(startedIn(time.state), [sessionId(2), sessionId(3)])
  assert.deepEqual(bot(buildSnapshot(time.state), 1).unseenStarts, [1, 2])
})

test('a session closed and reopened starts again, under a new id, once its first start was looked at', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  time.read(one({ n: 1 }))
  // Not looked at yet: still one new session.
  time.read(one({ n: 1 }, { n: 2 }))
  assert.deepEqual([buildSnapshot(time.state).starts.unseen, startedIn(time.state)], [1, []])
  time.state = markAllViewed(time.state, 1)
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  assert.deepEqual(startedIn(time.state), [sessionId(2)])
  assert.deepEqual(startsAfter(time.state.starts, 0).events.map((event) => [event.id, event.sessionKey]), [
    [2, sessionId(2)]
  ])
})

/** Orca was closed and opened: the plugin has only what it stored. */
const restart = (state: Overview): Overview =>
  applyBots(createOverview(CONFIG, { starts: JSON.parse(JSON.stringify(storedStarts(state.starts))) }), { status: 'complete', data: bots(3) }, {}, 1)

test('after a restart Orca answers before it has its sessions again: none of them is new, however often', () => {
  let time = timeline()
  time.read(one({ n: 1 }, { n: 2 }, { n: 3 }))
  for (let n = 0; n < 3; n++) {
    const again = timeline()
    again.state = restart(time.state)
    // None at all, twice; then one by one.
    for (const [i, now] of [[], [], [{ n: 2 }], [{ n: 2 }, { n: 3 }], [{ n: 1 }, { n: 2 }, { n: 3 }]].entries()) {
      again.read(one(...now), { after: i ? 10_000 : 60_000 })
      assert.deepEqual([startedIn(again.state), buildSnapshot(again.state).starts.unseen], [[], 0], `restart ${n}, read ${i}`)
    }
    assert.deepEqual(again.state.starts.waiting, [])
    time = again
  }
  // Closed for good and opened again later: that is a start as ever.
  time.read(one({ n: 1 }), { after: 10_000 })
  assert.deepEqual(startedIn(time.read(one({ n: 1 }, { n: 2 }))), [sessionId(2)])
})

test('a session that began while Orca was closed counts once, whenever it comes and however often Orca restarts', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  let { state } = time
  for (let n = 0; n < 3; n++) {
    const again = timeline()
    again.state = restart(state)
    again.read(one(), { after: 60_000 })
    again.read(one({ n: 1 }, { n: 4 }), { after: 10_000 })
    assert.deepEqual(startsAfter(again.state.starts, 0).events.map((event) => event.sessionKey), [sessionId(4)])
    state = again.state
  }
})

test('one mark for each session, also of those an earlier version stored', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }, { n: 3 }))
  const stored = storedStarts(time.state.starts)
  const [first, second] = stored.events as [StartEvent, StartEvent]
  const { starts } = createOverview(CONFIG, { starts: { ...stored, lastId: 4, events: [first, second, { ...first, id: 3 }, { ...first, id: 4 }] } })
  assert.deepEqual(starts.events, [second, { ...first, id: 4 }])
})

test('nothing of a private project is awaited after a restart', () => {
  const time = timeline()
  time.read(one({ n: 1 }, { n: 2 }))
  const locked = rebuild(time.state, { ...CONFIG, privateProjects: [{ key: projectId(1), name: 'project 1' }] })
  const first = read(locked, one())
  assert.equal(first.starts.waiting.length, 2)
  const then = read(first, one({ n: 1 }), 2)
  assert.deepEqual([then.starts.waiting, then.starts.baseline?.sessionKeys], [[sessionId(2)], [sessionId(2)]])
})

test('a failed or truncated read in between: the baseline stays, new sessions are only found', () => {
  for (const bad of [TIMEOUT, rows(one({ n: 2 }), { truncated: true })]) {
    const time = timeline()
    time.read(one({ n: 1 }))
    const { baseline } = time.state.starts
    time.read(bad, { after: 5_000 })
    assert.deepEqual(time.state.starts.baseline, baseline)
    time.read(one({ n: 1 }, { n: 2 }), { after: 5_000 })
    assert.deepEqual(startedIn(time.state), [])
    assert.equal(buildSnapshot(time.state).starts.discovered, 1)
    time.read(one({ n: 1 }, { n: 2 }, { n: 3 }))
    assert.deepEqual(startedIn(time.state), [sessionId(3)])
    assert.equal(buildSnapshot(time.state).starts.discovered, 0)
  }
})

test('the gap allowed is twice the wait planned at the previous read', () => {
  const found = (every: number, after: number) => {
    const time = timeline()
    time.read(one({ n: 1 }), { every })
    return startedIn(time.read(one({ n: 1 }, { n: 2 }), { after, every: 10_000 })).length
  }
  assert.equal(found(10_000, 20_000), 1)
  assert.equal(found(10_000, 20_001), 0)
  assert.equal(found(30_000, 60_000), 1)
  assert.equal(found(30_000, 60_001), 0)
  assert.equal(found(10_000, -1), 0)
})

test('after a restart the unseen marks and ids go on, and the first read only finds', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  const stored = JSON.parse(JSON.stringify(storedStarts(time.state.starts)))
  const again = timeline()
  again.state = applyBots(createOverview(CONFIG, { starts: stored }), { status: 'complete', data: bots(3) }, {}, 1)
  again.read(one({ n: 1 }, { n: 2 }, { n: 3 }), { after: 20_000 })
  const { starts } = buildSnapshot(again.state)
  assert.deepEqual(starts, { lastId: 1, unseen: 1, discovered: 1 })
  again.read(one({ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }))
  assert.equal(startsAfter(again.state.starts, 1).events[0]?.id, 2)

  for (const broken of [undefined, 'x', { ...stored, events: [{}] }, { ...stored, lastId: null }]) {
    assert.deepEqual(createOverview(CONFIG, { starts: broken }).starts, emptyStarts())
  }
  // Without a usable baseline only the comparison is lost, never a mark or the numbering.
  for (const baseline of [null, 'x', { ...stored.baseline, sessionKeys: [1] }, { ...stored.baseline, readAt: null }]) {
    const { starts } = createOverview(CONFIG, { starts: { ...stored, baseline } })
    assert.deepEqual([starts.baseline, starts.lastId, starts.events], [null, 1, stored.events])
  }
})

test('a page that was away gets what it missed; time clears no mark', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  time.read(one({ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }))
  const missed = startsAfter(time.state.starts, 1)
  assert.deepEqual([missed.reset, missed.lastId, missed.events.map((event) => event.id)], [false, 3, [2, 3]])
  assert.equal(startsAfter(time.state.starts, 99).reset, true)

  for (const _ of range(0, 50)) time.read(one({ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }), { after: 3_600_000 })
  assert.equal(buildSnapshot(time.state).starts.unseen, 3)
  time.state = markViewed(time.state, botId(1), 2)
  assert.deepEqual(bot(buildSnapshot(time.state), 1).unseenStarts, [3], 'start 3 was not on that page yet')
  assert.deepEqual(startsAfter(time.state.starts, 0).events.map((event) => event.id), [3])
})

test('one page looking at a start does not take it from another page before the next read', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  time.state = markViewed(time.state, botId(1), 1)
  assert.equal(buildSnapshot(time.state).starts.unseen, 0)
  assert.deepEqual(startedIn(time.state), [sessionId(2)])
  assert.deepEqual(startsAfter(time.state.starts, 0).events.map((event) => event.id), [1])
  time.read(one({ n: 1 }, { n: 2 }))
  assert.deepEqual(startsAfter(time.state.starts, 0).events, [])
})

test('opening a view marks all its starts seen, closed sessions too, and no other view\'s', () => {
  const time = timeline()
  const spaces = (sessions: boolean): FakeWorkspace[] => [
    { n: 1, project: 1, owner: 1, sessions: sessions ? [{ n: 1 }, { n: 2 }] : [] },
    { n: 2, project: 2, owner: 2, sessions: sessions ? [{ n: 3 }] : [] },
    { n: 3, project: 3, sessions: sessions ? [{ n: 4 }, { n: 5 }] : [] }
  ]
  time.read(spaces(false))
  time.read(spaces(true))
  // Given to bot 1 by hand, then everything closes, and Orca restarts.
  time.state = change(time.state, { kind: 'owner', key: sessionId(5), botId: botId(1) })
  time.read(spaces(false))
  const { adjustments } = time.state
  const starts = JSON.parse(JSON.stringify(storedStarts(time.state.starts)))
  time.state = applyBots(createOverview(CONFIG, { starts, adjustments }), { status: 'complete', data: bots(3) }, {}, 1)

  const unseen = () => {
    const snapshot = buildSnapshot(time.state)
    const groups = [bot(snapshot, 1), bot(snapshot, 2), snapshot.unassigned].map((group) => group.unseenStarts)
    return [...groups, snapshot.starts.unseen]
  }
  // Before the first read nothing is drawn, so nothing counts as viewed.
  assert.equal(markViewed(time.state, null, 5), time.state)
  time.state = applyWorktrees(time.state, rows(spaces(false)), { round: 1, readAt: 2_000_000, intervalMs: 10_000 })
  assert.deepEqual(unseen(), [[1, 2, 5], [3], [4], 5])
  time.state = markViewed(time.state, botId(1), 5)
  assert.deepEqual(unseen(), [[], [3], [4], 2])
  time.state = markViewed(time.state, null, 5)
  assert.deepEqual(unseen(), [[], [3], [], 1])
  time.state = markViewed(time.state, botId(2), 5)
  assert.deepEqual(unseen(), [[], [], [], 0])
})

// ---- When reading fails ----

test('a failed read keeps the old picture, with ? for what may have changed', () => {
  const time = timeline()
  time.read(one({ n: 1, state: 'working' }))
  time.read(one({ n: 1, state: 'working' }, { n: 2, state: 'blocked' }))
  const before = buildSnapshot(time.state)
  const after = buildSnapshot(time.read(TIMEOUT))
  assert.equal(after.status, 'stale')
  assert.equal(after.failure, 'timeout')
  assert.equal(after.readAt, before.readAt)
  assert.equal(open(after).sessions, 2)
  assert.equal(bot(after, 1).working, null)
  assert.equal(bot(after, 1).stopped, null)
  assert.equal(after.unassigned.stopped, null)
  assert.deepEqual(startedIn(time.state), [])
  assert.ok(after.version > before.version)
})

test('status: loading, failed with no picture, unreadable, truncated', () => {
  const state = createOverview(CONFIG)
  assert.equal(buildSnapshot(state).status, 'loading')
  assert.equal(buildSnapshot(timeline().read(TIMEOUT)).status, 'failed')
  const time = timeline()
  time.read(one({ n: 1 }))
  const unreadable = buildSnapshot(time.read({ status: 'failed', reason: 'missing-field', field: 'x' }))
  assert.equal(unreadable.status, 'unreadable')
  assert.deepEqual(unreadable.projects, [])
  assert.deepEqual(unreadable.bots, [])
  const partial = buildSnapshot(timeline().read(rows(one({ n: 1 }), { truncated: true })))
  assert.equal(partial.status, 'ok')
  assert.ok(partial.atLeast)
})

test('a changed bot list is a format change too', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  const renamed = parseBots(JSON.stringify(answer({ bots: [{ id: botId(1), label: 'x' }] })))
  const snapshot = buildSnapshot(applyBots(time.state, renamed, {}, 2))
  assert.deepEqual([snapshot.status, snapshot.projects, snapshot.bots], ['unreadable', [], []])
})

test('等你: a failed or incomplete count is unknown, not 0 and not exact', () => {
  const state = applyBots(
    timeline().state,
    { status: 'complete', data: bots(3) },
    { [botId(1)]: { status: 'complete', data: 4 }, [botId(2)]: TIMEOUT, [botId(3)]: { status: 'partial', reason: 'truncated', data: 2 } },
    2
  )
  const counts = buildSnapshot(applyWorktrees(state, rows([]), { round: 1, readAt: 1, intervalMs: 1 })).bots
  assert.deepEqual(counts.map((entry) => entry.needsYou), [4, null, null])
})

test('a late round changes nothing', () => {
  const time = timeline()
  time.read(one({ n: 1 }))
  time.read(one({ n: 1 }, { n: 2 }))
  const late = applyWorktrees(time.state, rows([]), { round: 1, readAt: 5, intervalMs: 10_000 })
  assert.equal(late, time.state)
  assert.equal(applyBots(time.state, { status: 'complete', data: [] }, {}, 1), time.state)
})

// ---- Size, samples, the sidebar ----

test('15 bots, 20 projects, 40 stopped at once in one of them', () => {
  const time = timeline({ ...CONFIG, privateProjects: [] }, 15)
  const spaces: FakeWorkspace[] = [
    ...range(1, 20).map((n) => ({
      n,
      project: n,
      ...(n % 4 === 0 ? {} : { owner: ((n - 1) % 14) + 2 }),
      sessions: [{ n: 1000 + n, state: n <= 9 ? 'working' : 'done' }]
    })),
    ...range(0, 4).map((n) => ({
      n: 100 + n,
      project: 1,
      owner: n + 3,
      sessions: range(n * 10, 10).map((session) => ({ n: session, state: 'waiting' }))
    }))
  ]
  const began = Date.now()
  time.read(spaces)
  const snapshot = buildSnapshot(time.state)
  assert.ok(Date.now() - began < 1_000)
  assert.equal(snapshot.bots.length, 15)
  assert.equal(snapshot.projects.length, 20)
  assert.equal(snapshot.bots[0]?.main, true)
  assert.equal(snapshot.bots[0]?.sessions, 0)
  const shared = snapshot.projects[0]
  assert.ok(shared && !shared.private)
  assert.equal(shared.sessions, 41)
  assert.equal(shared.links.length, 5)
  assert.equal(shared.active.length, 41)
  assert.equal(shared.workspaces.length, 5)
  assert.equal(snapshot.blocked.length, 40)

  const open = snapshot.projects.flatMap((project) => (project.private ? [] : [project]))
  const listed = open.flatMap((project) => [...project.active, ...project.done, ...project.unknown])
  assert.equal(listed.length, 60)
  assert.equal(new Set(listed.map((session) => session.key)).size, 60)
  const grouped = snapshot.bots.reduce((sum, entry) => sum + entry.sessions, snapshot.unassigned.sessions)
  assert.equal(grouped, 60)
  assert.equal(snapshot.bots.reduce((sum, entry) => sum + (entry.working ?? 0), snapshot.unassigned.working ?? 0), 9)
})

test('the samples give a picture, the session a bot sent out included', () => {
  const state = applyBots(createOverview(CONFIG), parseBots(sample('bot-list')), {}, 1)
  const snapshot = buildSnapshot(
    applyWorktrees(state, parseWorktrees(sample('worktree-ps')), { round: 1, readAt: 1, intervalMs: 10_000 })
  )
  assert.equal(snapshot.status, 'ok')
  assert.equal(snapshot.projects.length, 4)
  assert.equal(snapshot.projects.reduce((sum, project) => sum + project.sessions, 0), 9)
  assert.equal(snapshot.bots.reduce((sum, entry) => sum + entry.sessions, 0), 3)
  assert.equal(snapshot.bots.reduce((sum, entry) => sum + (entry.working ?? 0), 0), 1)
})

// ---- Privacy ----

test('no conversation text, path or private session name comes out or is logged', async () => {
  const logged: unknown[] = []
  const channels = ['log', 'info', 'warn', 'error', 'debug'] as const
  const real = Object.fromEntries(channels.map((name) => [name, console[name]]))
  for (const name of channels) console[name] = (...args: unknown[]) => void logged.push(args)
  let output = ''
  try {
    const secret = `${LEAK}-private-name`
    const spaces: FakeWorkspace[] = [
      ...one({ n: 1, name: `shown name\n${LEAK}-second-line`, state: 'blocked' }, { n: 2, parent: pane(1), name: `${LEAK}-sub` }),
      { n: 5, project: 5, projectName: 'locked', owner: 1, sessions: [{ n: 50, name: secret, state: 'blocked' }] },
      { n: 6, project: 6, botHome: true, kind: 'folder-workspace', sessions: [{ n: 60, name: `${LEAK}-bot-chat` }] },
      { n: 7, project: 7, hostId: 'ssh:x', projectName: `${LEAK}-other-host`, sessions: [{ n: 70 }] }
    ]
    const good = JSON.stringify(worktreeAnswer(spaces))
    const broken = [
      good.replaceAll('"orcaSessionId":', '"renamed":'),
      good.replaceAll('"local"', `"${LEAK}-host"`),
      good.slice(0, -40),
      `${LEAK} crashed`
    ]
    let stdout = ''
    const reader = createReader(async ({ args }) => {
      if (args[0] === 'worktree') return { kind: 'ok', stdout }
      if (args[1] === 'list') return { kind: 'ok', stdout: JSON.stringify(answer({ bots: bots(2), note: `${LEAK}-bots` })) }
      const items = [{ status: 'needs_you', title: `${LEAK}-title`, question: { text: `${LEAK}-question` } }]
      return { kind: 'ok', stdout: JSON.stringify(answer({ botId: args[4], items, nextCursor: null })) }
    }, {}, HERE)
    const time = timeline()
    time.state = applyBots(time.state, await reader.bots(), await reader.needsYou([botId(1), botId(2)]), 2)
    for (stdout of [good, ...broken, good]) {
      const result = await reader.worktrees()
      time.read(result)
      output += JSON.stringify([result.status === 'failed' ? result : null, time.state, buildSnapshot(time.state), storedStarts(time.state.starts)])
    }
  } finally {
    Object.assign(console, real)
  }
  assert.ok(output.includes('shown name'))
  assert.equal(output.indexOf(LEAK), -1, output.slice(Math.max(0, output.indexOf(LEAK) - 80), output.indexOf(LEAK) + 60))
  assert.ok(!output.includes('/Users/'))
  assert.ok(!output.includes(sessionId(50)))
  assert.deepEqual(logged, [])
})

test('what is stored holds no names', () => {
  const time = timeline()
  time.read(one({ n: 1, name: 'one name' }))
  time.read(one({ n: 1, name: 'one name' }, { n: 2, name: 'two name' }))
  const stored = JSON.stringify(storedStarts(time.state.starts))
  assert.ok(stored.includes(sessionId(2)))
  assert.ok(!/one name|two name|project 1|workspace 1/.test(stored))
})

test('a session that was not ready lights once it is, and one that is known does not light again', () => {
  const half = { lacks: ['stateStartedAt'] }
  const line = timeline()
  line.read(one({ n: 1 }, { n: 2 }))
  // Session 2 is known and lacks a field for one read; session 3 is new and not ready.
  line.read(one({ n: 1 }, { n: 2, ...half }, { n: 3, ...half }))
  assert.equal(line.state.starts.latest.length, 0)
  assert.equal(buildSnapshot(line.state).status, 'ok')
  assert.equal(buildSnapshot(line.state).atLeast, true)
  line.read(one({ n: 1 }, { n: 2 }, { n: 3 }))
  assert.deepEqual(line.state.starts.latest.map((event) => event.sessionKey), [sessionId(3)])
  assert.equal(buildSnapshot(line.state).atLeast, false)
  // Really closed, and opened again: that is a start.
  line.read(one({ n: 1 }, { n: 3 }))
  line.read(one({ n: 1 }, { n: 2 }, { n: 3 }))
  assert.deepEqual(line.state.starts.latest.map((event) => event.sessionKey), [sessionId(2)])
})
