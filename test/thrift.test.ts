// What the worker does not do twice. Each of these is only about work saved: what comes out is the same, and that is
// checked here too, against the plain way to get it.
import { assert, describe, test } from 'orca/testing'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { applyAdjustments, applyBots, applyNewBot, applyUnread, applyWorktrees, buildSnapshot, cleanLabel, cleanSessionName, createOverview, markAllViewed, nextSnapshot, storedStarts, type Overview } from '../src/model.ts'
import type { Snapshot } from '../src/types.ts'
import { dayOf } from '../src/timeline/lines.ts'
import { Store } from '../src/timeline/store.ts'
import { bots, CONFIG, one, projectId, rows, type FakeWorkspace } from './orca.ts'
import { botId, fresh, sessionId, start, type World } from './world.ts'

const LOCKED = { key: projectId(5), name: 'locked' }
const spaces = (): FakeWorkspace[] => [
  { n: 1, project: 1, owner: 1, sessions: [{ n: 1, state: 'working' }, { n: 2 }] },
  { n: 5, project: 5, projectName: 'locked', owner: 1, sessions: [{ n: 6, name: 'secret-name', state: 'working' }] }
]
async function ready(change: (world: World) => void = () => {}) {
  const w = await fresh()
  w.spaces = spaces()
  w.storage.set('settings', { privateProjects: [LOCKED] })
  change(w)
  return { w, t: await start(w) }
}
type Started = Awaited<ReturnType<typeof ready>>['t']
/** Lets time go by until it is so, and fails when it never is. */
async function until(t: Started, isSo: () => boolean | Promise<boolean>): Promise<void> {
  for (let second = 0; second < 90; second++) {
    if (await isSo()) return
    await t.watch(1)
  }
  assert.fail('not within 90 s')
}
const writes = (t: Started, key: string) => t.host.callsOf('storage.set').filter((call) => (call as { key?: string }).key === key).length

describe('names', () => {
  /** As it was until 0.1.1. */
  const plain = (name: string, length: number) => {
    const parts = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name), (part) => part.segment)
    return parts.length <= length ? name : `${parts.slice(0, length - 1).join('').trimEnd()}…`
  }
  test('cut as before, by what a person takes for one character', () => {
    for (const piece of ['a', '字', '\u{1f469}\u200d\u{1f469}\u200d\u{1f467}', 'e\u0301', '\u{1f1e6}\u{1f1fa}', 'b '])
      // Longer lines are cut before that, wherever 500 code units end.
      for (let count = 1; count < 90 && count * piece.length < 500; count++) {
        const name = piece.repeat(count).trim()
        assert.equal(cleanSessionName(name), plain(name, 24))
        assert.equal(cleanLabel(name), plain(name, 80))
      }
  })
  test('one that is short enough is not taken apart', () => {
    const { segment } = Intl.Segmenter.prototype
    let taken = 0
    Intl.Segmenter.prototype.segment = function (text: string) {
      taken++
      return segment.call(this, text)
    }
    try {
      cleanSessionName('x'.repeat(24))
      assert.equal(taken, 0)
      cleanSessionName('x'.repeat(25))
      assert.equal(taken, 1)
    } finally {
      Intl.Segmenter.prototype.segment = segment
    }
  })
})

describe('the picture', () => {
  /** The made-up answer names every workspace anew; Orca does not. */
  const steady = (now: FakeWorkspace[], more: object = {}) => {
    const read = rows(now, more)
    if (read.status === 'failed') throw new Error(read.reason)
    return { ...read, data: read.data.map((row, index) => ({ ...row, key: `w-${now[index]!.n}` })) }
  }
  const read = (state: Overview, round: number, now = spaces()) => applyWorktrees(state, steady(now), { round, readAt: round * 10_000, intervalMs: 10_000 })
  const listed = (state: Overview, round: number, counts = 0) =>
    applyBots(state, { status: 'complete', data: bots(3) }, Object.fromEntries(bots(3).map(({ id }) => [id, { status: 'complete' as const, data: counts }])), round)
  const begun = () => read(listed(createOverview(CONFIG), 1), 1)

  test('a reading with nothing new keeps it, with the new time and version', () => {
    const state = begun()
    const before = { state, snapshot: buildSnapshot(state) }
    const later = listed(read(state, 2), 2)
    const after = nextSnapshot(later, before)
    assert.equal(after.projects, before.snapshot.projects, 'not built again')
    assert.deepEqual([after.readAt, after.version], [20_000, later.version])
    assert.deepEqual(after, buildSnapshot(later))
  })

  test('whatever does change is in it: the same as built anew, step by step', () => {
    const with1 = (session: object): FakeWorkspace[] => [{ n: 1, project: 1, owner: 1, sessions: [{ n: 1, state: 'working', ...session }, { n: 2 }] }, spaces()[1]!]
    const failedRead = (state: Overview, round: number) => applyWorktrees(state, { status: 'failed', reason: 'timeout' }, { round, readAt: round * 10_000, intervalMs: 10_000 })
    const steps: [string, (state: Overview, round: number) => Overview][] = [
      ['nothing', (state, round) => read(state, round)],
      ['needs the owner', (state, round) => read(state, round, with1({ state: 'blocked' }))],
      ['works again', (state, round) => read(state, round)],
      ['failed', (state, round) => read(state, round, with1({ state: 'done', failed: 'both' }))],
      ['another name', (state, round) => read(state, round, with1({ name: 'renamed' }))],
      ['a new state of the same kind', (state, round) => read(state, round, with1({ name: 'renamed', at: 77 }))],
      ['a new session', (state, round) => read(state, round, [...spaces(), ...one({ n: 9, state: 'working' }).map((space) => ({ ...space, n: 9, project: 2 }))])],
      ['it is not new any more', (state, round) => read(state, round, [...spaces(), ...one({ n: 9, state: 'working' }).map((space) => ({ ...space, n: 9, project: 2 }))])],
      ['looked at', (state) => markAllViewed(state, 99)],
      ['an item', (state, round) => listed(state, round, 2)],
      ['a count that cannot be read', (state, round) => applyBots(state, { status: 'complete', data: bots(3) }, {}, round)],
      ['another bot is gone', (state, round) => applyBots(state, { status: 'complete', data: bots(2) }, {}, round)],
      ['the list failed', (state, round) => applyBots(state, { status: 'failed', reason: 'timeout' }, {}, round)],
      ['an answer nobody saw', (state) => applyUnread(state, { [botId(1)]: true })],
      ['Orca does not answer', failedRead],
      ['still not', failedRead],
      ['it does', (state, round) => read(state, round)],
      ['pinned', (state) => applyAdjustments(state, { ...state.adjustments!, version: 1, pinned: { [projectId(1)]: { value: true, version: 1 } } })],
      ['private', (state) => ({ ...state, config: { mainBotId: null, privateProjects: [LOCKED, { key: projectId(1), name: 'x' }] }, version: state.version + 1 })],
      ['and read as private', (state, round) => read(state, round)],
      ['cut short', (state, round) => applyWorktrees(state, steady(spaces(), { totalCount: 9 }), { round, readAt: round * 10_000, intervalMs: 10_000 })]
    ]
    let state = begun()
    let before: { state: Overview; snapshot: Snapshot } | null = null
    for (const [index, [what, step]] of steps.entries()) {
      state = step(state, index + 2)
      before = { state, snapshot: nextSnapshot(state, before) }
      assert.deepEqual(before.snapshot, buildSnapshot(state), what)
    }
  })
})

test('a part of the list of bots, once before and once after it was whole: only then a bot that is not in it is deleted', () => {
  const part = (state: Overview, round: number) => applyBots(state, { status: 'partial', reason: 'truncated', data: bots(1) }, {}, round)
  const read = rows([{ n: 1, project: 1, owner: 3, sessions: [{ n: 1 }] }])
  const first = part(applyWorktrees(createOverview(CONFIG), read, { round: 1, readAt: 1, intervalMs: 10_000 }), 1)
  const before = { state: first, snapshot: buildSnapshot(first) }
  // Nobody looked while it was whole.
  const later = part(applyBots(first, { status: 'complete', data: bots(1) }, {}, 2), 3)
  assert.deepEqual([before.snapshot.bots.length, nextSnapshot(later, before).bots.length], [2, 1])
})

describe('the picture, by chance', () => {
  /** Everything that changes a state, in any order; each time the picture is the one built anew. */
  test('300 made-up days of 40 steps', () => {
    let seed = 5
    const below = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const flag = () => below(2) === 0
    const states = ['working', 'blocked', 'done', null]
    const world = (): FakeWorkspace[] => [1, 2, 3].flatMap((n) => (below(6) === 0 ? [] : [{
      n, project: n === 3 ? 5 : n, projectName: n === 3 ? 'locked' : `project ${n}`, owner: below(3) + 1,
      sessions: [1, 2].flatMap((m) => (below(4) === 0 ? [] : [{ n: n * 10 + m, name: `name ${below(2)}`, state: states[below(4)]!, at: below(2) }]))
    }]))
    const counts = () => Object.fromEntries(bots(3).map(({ id }) => [id, flag() ? { status: 'complete' as const, data: below(2) } : { status: 'failed' as const, reason: 'timeout' as const }]))
    let [now, clock] = [world(), 0]
    const steps: ((state: Overview, round: number) => Overview)[] = [
      (state, round) => {
        // Often the same answer again.
        if (below(3) === 0) now = world()
        clock += 10_000
        const read = rows(now, flag() ? {} : { totalCount: now.length + below(2) })
        if (read.status === 'failed') throw new Error(read.reason)
        return applyWorktrees(state, { ...read, data: read.data.map((row, index) => ({ ...row, key: `w-${now[index]!.n}` })) }, { round, readAt: clock, intervalMs: 10_000 })
      },
      (state, round) => applyWorktrees(state, { status: 'failed', reason: flag() ? 'timeout' : 'missing-field' }, { round, readAt: clock, intervalMs: 10_000 }),
      (state, round) => applyBots(state, { status: 'complete', data: bots(1 + below(3)) }, counts(), round),
      (state, round) => applyBots(state, { status: 'partial', reason: 'truncated', data: bots(below(3)) }, counts(), round),
      (state, round) => applyBots(state, { status: 'failed', reason: 'timeout' }, counts(), round),
      (state) => applyNewBot(state, flag()),
      (state) => applyUnread(state, flag() ? { [botId(1)]: flag() } : {}),
      (state) => applyAdjustments(state, {
        version: below(9), owners: flag() ? { [sessionId(11)]: { value: botId(3), version: 1 } } : {}, hidden: flag() ? { [projectId(1)]: { value: true, version: 1 } } : {},
        pinned: flag() ? { [projectId(2)]: { value: true, version: 1 } } : {}, duty: flag() ? { [`${projectId(5)}|${botId(2)}`]: { value: true, version: 1 } } : {}
      }),
      (state) => ({ ...state, version: state.version + 1, config: { mainBotId: flag() ? botId(1) : null, privateProjects: flag() ? [LOCKED] : [] } }),
      (state) => markAllViewed(state, below(20)),
      // A restart, also with more marks than are kept one by one.
      (state) => createOverview(state.config, {
        starts: { ...storedStarts(state.starts), lastId: state.starts.lastId + below(2), ...(flag() ? { older: { count: below(3), upTo: 1 } } : {}) }, adjustments: flag() ? state.adjustments : 'broken'
      }, state.version + 1)
    ]
    for (let day = 0; day < 300; day++) {
      let state = createOverview(CONFIG)
      let before: { state: Overview; snapshot: Snapshot } | null = null
      const seen: number[] = []
      for (let round = 1; round <= 40; round++) {
        const step = Math.max(0, below(steps.length + 5) - 5)
        seen.push(step)
        state = steps[step]!(state, round)
        // Nobody looked between two steps.
        if (below(3) === 0) continue
        before = { state, snapshot: nextSnapshot(state, before) }
        assert.deepEqual(before.snapshot, buildSnapshot(state), `day ${day}, steps ${seen.join()}`)
      }
    }
  })
})

describe('one answer of Orca', () => {
  test('is parsed once, and nothing of it stays that is not needed', async () => {
    const { t } = await ready()
    const { parse } = JSON
    let parsed = 0
    JSON.parse = ((text: string, ...more: []) => {
      if (String(text).includes('"worktrees"')) parsed++
      return parse(text, ...more)
    }) as typeof JSON.parse
    try {
      await t.backend.read()
    } finally {
      JSON.parse = parse
    }
    assert.equal(parsed, 1)
    assert.equal(((t.backend as unknown as { places: { keys: Map<string, string> } }).places.keys.size > 0), true)
  })
})

describe('what is told and stored', () => {
  test('a reading with nothing new: the pages hear of it, for its time, and nothing is built', async () => {
    const { t } = await ready()
    await t.watch(20)
    const held = t.backend as unknown as { snapshot(): Snapshot }
    const [before, from] = [held.snapshot(), t.pushes().length]
    await t.watch(10)
    const after = held.snapshot()
    assert.equal(after.projects, before.projects)
    assert.deepEqual([after.readAt! - before.readAt!, t.pushes().length - from], [10_000, 1])
    assert.equal(t.pushes().at(-1)!.version, after.version)
  })

  test('a home without a bot in the list: that the list is whole again is told with it', async () => {
    const { w, t } = await ready()
    await t.watch(20)
    const known = w.bots
    await w.addBots([4])
    w.bots = known
    w.listTakes = 3_000
    const stale = async () => (await t.snapshot()).botsStale
    await until(t, stale)
    await until(t, async () => !(await stale()))
    assert.equal(t.pushes().at(-1)!.version, (await t.answer()).version)
  })

  test('the list of the bots, the same as a minute ago, is no news; an item for the owner is, at once', async () => {
    const { w, t } = await ready()
    await t.watch(65)
    const from = t.pushes().length
    await t.watch(120)
    assert.equal(t.pushes().length - from, 12, 'one for each reading')
    w.needsYou = { [botId(1)]: 1 }
    const { length } = w.commands
    await until(t, () => w.commands.slice(length).some((command) => command.startsWith('bot item list')))
    assert.equal((await t.snapshot()).bots[0]!.needsYou, 1)
    assert.equal(t.pushes().at(-1)!.version, (await t.answer()).version, 'and the pages were told')
  })

  test('a page with the timeline still hears of each list: it looks for its day with every version', async () => {
    const { w, t } = await ready((world) => (world.timeline = true))
    const ask = () => t.worker.request('timeline', { day: dayOf(w.now) })
    const count = async () => {
      const from = t.pushes().length
      await t.wait(120, async () => {
        await t.hello()
        if ((w.now / 1000) % 10 === 0) await ask()
      })
      return t.pushes().length - from
    }
    await count()
    assert.equal(await count(), 14)
  })

  test('the starts are stored when a restart would miss something, not with every reading', async () => {
    const { w, t } = await ready()
    await t.watch(20)
    const quiet = writes(t, 'starts')
    await t.watch(120)
    assert.equal(writes(t, 'starts'), quiet)

    w.spaces[0]!.sessions!.push({ n: 9, state: 'working', at: w.now })
    await t.watch(11)
    const stored = () => w.storage.get('starts') as { events: { sessionKey: string }[]; baseline: { sessionKeys: string[] } }
    assert.deepEqual(stored().events.map((event) => event.sessionKey), [sessionId(9)])
    assert.ok(stored().baseline.sessionKeys.includes(sessionId(9)))
    w.spaces[0]!.sessions!.pop()
    await t.watch(11)
    assert.ok(!stored().baseline.sessionKeys.includes(sessionId(9)), 'one that is gone, too')
    assert.ok(!JSON.stringify(stored()).includes(sessionId(6)))
  })

  test('the same sessions in another order are nothing to store: Orca lists the workspace first that wrote last', async () => {
    const { w, t } = await ready()
    w.spaces.push({ n: 2, project: 2, owner: 1, sessions: [{ n: 3, state: 'working' }] })
    await t.watch(20)
    const quiet = writes(t, 'starts')
    for (let n = 0; n < 6; n++) {
      w.spaces.reverse()
      await t.watch(10)
    }
    assert.equal(writes(t, 'starts'), quiet)
  })

  test('after minutes in which nothing was stored a restart knows the same, and lights nothing old', async () => {
    const { w, t } = await ready()
    await t.watch(300)
    await t.worker.deactivate()
    w.pass(5_000)
    w.spaces[0]!.sessions!.push({ n: 9, state: 'working', at: w.now })
    const again = await start(w)
    const { starts, projects } = await again.snapshot()
    assert.deepEqual([starts.unseen, starts.discovered], [0, 1])
    assert.ok(projects.every((project) => project.private || project.active.every((session) => !session.justStarted)))
    w.spaces[0]!.sessions!.push({ n: 10, state: 'working', at: w.now })
    await again.watch(11)
    assert.equal((await again.snapshot()).starts.unseen, 1)
  })

  test('a write that failed is made again with the next reading', async () => {
    const { w, t } = await ready()
    await t.watch(20)
    w.spaces[0]!.sessions!.push({ n: 9, state: 'working', at: w.now })
    Object.assign(w, { storageFails: 'set', failingKey: 'starts' })
    await t.watch(11)
    assert.ok(!JSON.stringify(w.storage.get('starts')).includes(sessionId(9)))
    // Back as it was: what is stored now is still not what this worker knows.
    w.storageFails = null
    await t.watch(11)
    assert.ok(JSON.stringify(w.storage.get('starts')).includes(sessionId(9)))
  })

  test('bots that cannot be read are logged once, though the workspaces go on being read, and again after they could', async () => {
    const { w, t } = await ready()
    w.failing = 'bot'
    await t.watch(300)
    assert.deepEqual(t.worker.logs, ['bots-failed exit-code'])
    w.failing = null
    await t.watch(61)
    w.failing = 'bot'
    await t.watch(61)
    assert.deepEqual(t.worker.logs, ['bots-failed exit-code', 'bots-failed exit-code'])
  })
})

describe('the log: one line while something fails, and one again after it went well', () => {
  let refused = false
  const start9 = (w: World) => w.spaces[0]!.sessions!.push({ n: 20 + w.commands.length, state: 'working', at: w.now })
  const table: [string, string, (w: World, on: boolean) => unknown, ((w: World) => unknown)?][] = [
    ['the workspaces', 'read-failed exit-code', (w, on) => (w.failing = on ? 'worktree' : null)],
    ['the homes', 'homes-not-read', (w, on) => (w.homesFail = on)],
    ['the starts', 'storage-not-written', (w, on) => [Object.assign(w, on ? { storageFails: 'set', failingKey: 'starts' } : { storageFails: null }), on && start9(w)]],
    ['the owner\'s changes', 'storage-not-read', (w, on) => Object.assign(w, on ? { storageFails: 'get', failingKey: 'adjustments' } : { storageFails: null }), (w) => w.storage.set('adjustments', 'broken')],
    ['the status bar', 'status-bar-not-updated', (w, on) => [(refused = on), start9(w)]]
  ]
  for (const [what, code, fail, before] of table) {
    test(what, async () => {
      const w = await fresh()
      w.spaces = spaces()
      w.storage.set('settings', { privateProjects: [LOCKED] })
      before?.(w)
      refused = false
      const t = await start(w, {
        'statusBar.update': () => {
          if (refused) throw new Error('no')
          return { ok: true }
        }
      })
      await t.watch(20)
      for (const times of [1, 2]) {
        fail(w, true)
        await t.watch(130)
        assert.deepEqual(t.worker.logs, Array(times).fill(code))
        fail(w, false)
        await t.watch(65)
        assert.deepEqual(t.worker.logs, Array(times).fill(code))
      }
    })
  }
})

describe('the times', () => {
  test('about.json is read twice in a look, and a restart on the same day does not write it again', async () => {
    const { w, t } = await ready((world) => (world.timeline = true))
    await t.wait(61)
    const { about } = Store.prototype
    let reads = 0
    Store.prototype.about = function () {
      reads++
      return about.call(this)
    }
    try {
      await t.wait(60)
    } finally {
      Store.prototype.about = about
    }
    assert.equal(reads, 2)
    const file = async () => (await stat(join(w.root, 'timeline', 'about.json')) as unknown as { ino: number }).ino
    const before = await file()
    await t.worker.deactivate()
    const again = await start(w)
    await again.wait(61)
    assert.equal(await file(), before)
  })

  test('switched off and tidied, nobody asks what belongs where before tomorrow', async () => {
    const { w, t } = await ready((world) => (world.timeline = true))
    await t.wait(61)
    await t.worker.request('setSettings', { patch: { times: 'off' } })
    await t.wait(61)
    const held = t.backend as unknown as { known(): unknown }
    const { known } = held
    let asked = 0
    held.known = function () {
      asked++
      return known.call(this)
    }
    await t.wait(300)
    assert.equal(asked, 0)
    w.pass(86_400_000)
    await t.wait(61)
    assert.ok(asked > 0, 'a new day')
  })
})
