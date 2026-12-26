import { assert, describe, test } from 'orca/testing'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { LABELS_ZH } from '../src/earlier.ts'
import { MAX_MARKS } from '../src/model.ts'
import type { AdjustInput, Settings, SnapshotAnswer } from '../src/protocol.ts'
import { workspaceKeyOf } from '../src/read.ts'
import { wordsIn } from '../src/ui/words.ts'
import { PLUGIN_LABEL } from '../src/self.ts'
import { LEAK, one, pane, projectId, type FakeSession, type FakeWorkspace } from './orca.ts'
import { DEFAULTS } from '../src/worker.ts'
import { codeOf, png } from './png.ts'
import { address, apiId, botId, fresh, homeId, sessionId, start, START, SVG, World } from './world.ts'

const refusedWith = (code: string) => (error: unknown) => (error as { code?: string }).code === code
const gaps = (times: readonly number[]) => times.slice(1).map((time, index) => (time - times[index]!) / 1000)
const seconds = (world: World) => world.reads.map((time) => (time - START) / 1000)

/** Bot 1 in projects 1 and 2, bot 2 in project 1, one session nobody owns, a private project 5. */
const busy = (): FakeWorkspace[] => [
  { n: 1, project: 1, owner: 1, sessions: [{ n: 1, state: 'working' }, { n: 2 }] },
  { n: 2, project: 1, owner: 2, sessions: [{ n: 3, state: 'blocked' }] },
  { n: 3, project: 2, owner: 1, sessions: [{ n: 4 }] },
  { n: 4, project: 2, sessions: [{ n: 5 }] },
  { n: 5, project: 5, projectName: 'locked', owner: 1, sessions: [{ n: 6, name: 'secret-name', state: 'working' }] }
]
const LOCKED = { key: projectId(5), name: 'locked' }

async function ready(world?: World) {
  const w = world ?? (await fresh())
  if (!world) {
    w.spaces = busy()
    w.storage.set('settings', { privateProjects: [LOCKED] })
  }
  return { w, t: await start(w) }
}

/** The plain word is translated; a plugin with a name of its own keeps it. */
const LABEL_ZH = LABELS_ZH[PLUGIN_LABEL] ?? PLUGIN_LABEL

describe('the rhythm', () => {
  test('30 s with every page closed, 10 s with one open and with two', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.wait(90)
    assert.deepEqual(seconds(w), [0, 30, 60, 90])
    w.reads = []
    await t.watch(40)
    assert.deepEqual(gaps(w.reads), [10, 10, 10])
    w.reads = []
    await t.watch(40, 'page', 'panel')
    assert.deepEqual(gaps(w.reads), [10, 10, 10])
  })

  test('the first page to open gets a read at once when the last one is 10 s old', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.wait(4)
    await t.hello()
    await t.settle()
    assert.deepEqual(seconds(w), [0])
    await t.watch(6)
    assert.deepEqual(seconds(w), [0, 10])
    await t.hello('page', false)
    await t.wait(55)
    await t.hello()
    await t.settle()
    assert.deepEqual(seconds(w), [0, 10, 20, 50, 65])
  })

  test('after the last page closes the next read still comes at 10 s, and what started is lit', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(22)
    await t.hello('page', false)
    w.spaces = one({ n: 1 })
    await t.wait(40)
    assert.deepEqual(gaps(w.reads), [10, 10, 10, 30])
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 new`)
  })

  test('a page that goes without a goodbye counts for 25 s', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(10)
    w.reads = []
    await t.wait(100)
    assert.deepEqual(gaps(w.reads), [10, 10, 30, 30])
  })

  test('reads never overlap, however slow Orca is', async () => {
    const w = await fresh()
    w.takes = 14_000
    const t = await start(w)
    await t.watch(60)
    assert.equal(w.mostRunning, 1)
    // The next one starts with the first tick after the answer.
    assert.deepEqual(gaps(w.reads), [15, 15, 15, 15])
  })

  test('a status event brings the read forward, 5 s after the last at the earliest, only with a page open', async () => {
    const w = await fresh()
    const t = await start(w)
    const event = () =>
      t.worker.emit('agent.status.changed', { workspaceId: null, paneKey: pane(1), state: 'working', receivedAt: w.now })
    await t.wait(20, event)
    assert.deepEqual(seconds(w), [0])
    await t.hello()
    await t.settle()
    w.reads = []
    await t.wait(2)
    await event()
    await t.settle()
    assert.deepEqual(w.reads, [])
    await t.wait(3)
    assert.equal(w.reads.length, 1)
    // The rhythm goes on from there.
    await t.watch(20)
    assert.deepEqual(gaps(w.reads), [10, 10])
  })

  test('bots and what waits: at the start, then every 60 s while a page is open', async () => {
    const w = await fresh()
    const t = await start(w)
    const lists = () => w.commands.filter((command) => command === 'bot list --json').length
    await t.wait(150)
    assert.equal(lists(), 1)
    await t.watch(121)
    assert.equal(lists(), 4)
    assert.equal(w.commands.filter((command) => command.startsWith('bot item list')).length, 12)
  })

  test('a new bot, whose home Orca shows at once: the list is asked for then, once, and is not called complete before', async () => {
    const w = await fresh()
    const [first, ...others] = w.bots
    w.bots = []
    w.rows = w.rows.filter((row) => !row.id.startsWith('folder:home-'))
    const lists = () => w.commands.filter((command) => command === 'bot list --json').length
    const t = await start(w)
    await t.watch(15)
    const before = lists()
    assert.deepEqual([(await t.snapshot()).bots.length, (await t.snapshot()).botsStale], [0, false])
    // The first try fails: until the next one the page must not say that there is none.
    w.rows.push(w.row(homeId(1), 'folder', join(w.root, 'home-1')))
    w.failing = 'bot'
    await t.watch(12)
    assert.deepEqual([lists() - before, (await t.snapshot()).bots.length, (await t.snapshot()).botsStale], [1, 0, true])
    w.failing = null
    w.bots = [first!]
    await t.watch(60)
    assert.deepEqual([(await t.snapshot()).bots.length, (await t.snapshot()).botsStale], [1, false])
    // The next one, with the command in order but slow: as long as it runs, the list may be old.
    const then = lists()
    w.listTakes = 5_000
    w.bots.push(others[0]!)
    w.rows.push(w.row(homeId(2), 'folder', join(w.root, 'home-2')))
    const seen: boolean[] = []
    for (let n = 0; n < 20; n++) {
      await t.watch(1)
      const { bots, botsStale } = await t.snapshot()
      if (bots.length === 1) seen.push(botsStale)
      else assert.equal(botsStale, false)
    }
    assert.deepEqual([(await t.snapshot()).bots.length, seen.at(-1), lists() - then <= 2], [2, true, true])
    w.listTakes = 0
    // With everything closed it does not run for a new one.
    await t.wait(90)
    const now = lists()
    w.rows.push(w.row(homeId(3), 'folder', join(w.root, 'home-3')))
    await t.wait(300)
    assert.equal(lists(), now)
  })

  test('with everything closed no bot command runs: not without a workspace, and not while Orca does not answer', async () => {
    for (const change of [(w: World) => void (w.rows = []), (w: World) => void (w.failing = 'worktree')]) {
      const w = await fresh()
      w.spaces = []
      change(w)
      const t = await start(w)
      w.commands = []
      await t.wait(600)
      assert.deepEqual([...new Set(w.commands)], ['worktree ps --limit 300 --json'])
      assert.equal(w.commands.length, 20)
      // Orca answers again, or there is something: what is missing is asked for once.
      w.failing = null
      w.spaces = one({ n: 1 })
      await t.wait(120)
      const lists = w.commands.filter((command) => command === 'bot list --json').length
      assert.deepEqual([lists <= 1, (await t.snapshot()).status], [true, 'ok'])
    }
  })

  test('after a sleep it reads at once and lights nothing old', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(10)
    w.pass(3_600_000)
    w.spaces = one({ n: 1 })
    w.reads = []
    await t.wait(1)
    assert.equal(w.reads.length, 1)
    const snapshot = await t.snapshot()
    assert.deepEqual([snapshot.starts.unseen, snapshot.starts.discovered], [0, 1])
  })

  test('events during a slow read count their 5 s from its end, and the rhythm still holds', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.hello()
    w.takes = 3_000
    const event = () =>
      void t.worker.emit('agent.status.changed', { workspaceId: null, paneKey: pane(1), state: 'working', receivedAt: w.now })
    w.reads = []
    await t.watch(12)
    w.reads = []
    await t.wait(30, async () => {
      event()
      await t.hello()
    })
    // 3 s of reading and 5 s of rest.
    assert.ok(gaps(w.reads).every((gap) => gap === 8), String(gaps(w.reads)))
  })

  test('the clock set back stops neither the reads nor the bots, and a page that vanished still ages', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(5)
    w.now -= 3_600_000
    w.reads = []
    w.commands = []
    await t.wait(100)
    const reads = w.reads.map((time) => (time - START + 3_600_000) / 1000)
    assert.deepEqual(reads, [6, 16, 26, 36, 66, 96])
    assert.equal(w.commands.filter((command) => command === 'bot list --json').length, 1)
  })

  test('a slow answer is no gap: what counts is when the read began', async () => {
    const w = await fresh()
    const t = await start(w)
    // The read before this one was planned with a page open: 10 s, so a gap of 20 s is allowed.
    await t.watch(19)
    w.takes = 12_000
    w.spaces = one({ n: 1 })
    await t.watch(14)
    assert.equal((await t.snapshot()).starts.unseen, 1)
  })

  test('only the known commands run, with fixed arguments', async () => {
    const { w, t } = await ready()
    await t.watch(70)
    const known = /^(worktree ps --limit 300 --json|bot list --json|bot item list --bot [0-9a-f-]+ --status needs_you --json)$/
    assert.deepEqual(w.commands.filter((command) => !known.test(command)), [])
    assert.deepEqual(t.worker.refusals, [])
  })
})

describe('answers', () => {
  test('hello, snapshot and starts; the version only grows within a run, and a restart is a new run', async () => {
    const { w, t } = await ready()
    w.needsYou[botId(2)] = 2
    const hello = await t.hello()
    assert.deepEqual([hello.settings.theme, hello.settings.motion, hello.lastViewed, hello.show], ['console', null, null, undefined])
    await t.watch(61)
    const first = await t.answer()
    assert.equal(first.snapshot.status, 'ok')
    assert.equal(first.version, first.snapshot.version)
    assert.deepEqual(first.snapshot.bots.map((bot) => [bot.sessions, bot.needsYou]), [[3, 0], [1, 2], [0, 0]])

    w.spaces[0]!.sessions!.push({ n: 9, state: 'working' })
    await t.watch(10)
    const starts = await t.worker.request('starts', { after: first.starts.lastId })
    assert.deepEqual(starts.events.map((event) => event.sessionKey), [sessionId(9)])
    assert.deepEqual((await t.worker.request('starts', { after: starts.lastId })).events, [])
    // A page ahead of the worker's record gets everything.
    assert.equal((await t.worker.request('starts', { after: 99 })).events.length, 1)

    const versions = t.pushes().map((push) => push.version)
    assert.ok(versions.every((version, index) => index === 0 || version >= versions[index - 1]!))
    assert.ok(t.pushes().some((push) => push.what.includes('starts')))
    await t.worker.deactivate()
    w.pass(1000)
    const again = await start(w)
    const [run] = new Set(t.pushes().map((push) => push.run))
    assert.deepEqual([hello.run, first.run], [run, run])
    assert.deepEqual([(await again.answer()).run, again.pushes()[0]!.run], [(await again.hello()).run, (await again.hello()).run])
    assert.notEqual((await again.hello()).run, run)
  })

  test('wrong input is refused with invalid_params', async () => {
    const { t } = await ready()
    const bad: [string, unknown][] = [
      ['hello', { surface: 'window', visible: true }],
      ['hello', undefined],
      ['starts', { after: -1 }],
      ['avatars', { botIds: ['../x'] }],
      ['viewed', { bot: 3, upTo: 0 }],
      ['viewed', { upTo: 0 }],
      ['viewed', { all: false, upTo: 0 }],
      ['viewed', { all: true }],
      ['open', { kind: 'session', key: '/Users/x' }],
      ['open', { kind: 'thing', key: sessionId(1) }],
      ['adjust', { op: 'burn', key: sessionId(1) }],
      ['undo', { token: '{}' }],
      ['undo', { token: '{"version":1,"change":{"kind":"hidden","key":"__proto__","on":true}}' }],
      ['setSettings', { patch: { theme: 'neon' } }],
      ['setSettings', { patch: { other: 1 } }],
      ['setSettings', { patch: { privateProjects: [{ key: '/Users/x', name: 'x' }] } }],
      ['focus', { workspaceId: 3 }]
    ]
    for (const [name, input] of bad) {
      await assert.rejects(t.worker.request(name as string & {}, input as never), refusedWith('invalid_params'))
    }
  })

  test('a failed read keeps the old picture and says so; then it recovers', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    w.failing = 'worktree'
    await t.watch(10)
    const old = await t.snapshot()
    assert.deepEqual([old.status, old.failure, old.readAt], ['stale', 'exit-code', START])
    assert.equal(old.bots[0]!.working, null)
    w.failing = null
    w.spaces[0]!.sessions!.push({ n: 9 })
    await t.watch(10)
    const now = await t.snapshot()
    assert.deepEqual([now.status, now.starts.unseen, now.starts.discovered], ['ok', 0, 1])
  })

  test('bots that cannot be read at first are asked for again, with no page open', async () => {
    const { w } = await ready()
    w.failing = 'bot'
    const t = await start(w)
    assert.equal((await t.snapshot()).status, 'failed')
    w.failing = null
    await t.wait(60)
    assert.equal((await t.snapshot()).status, 'ok')
  })
})

describe('starts', () => {
  test('the status bar counts what nobody has looked at; looking clears only that bot, up to what was drawn', async () => {
    const { w, t } = await ready()
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 needs you`)
    await t.watch(5)
    w.spaces[0]!.sessions!.push({ n: 11 })
    w.spaces[1]!.sessions!.push({ n: 12 })
    await t.watch(5)
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 needs you · 2 new`)
    const drawn = (await t.snapshot()).starts.lastId
    w.spaces[0]!.sessions!.push({ n: 13 })
    await t.watch(10)
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 needs you · 3 new`)
    await t.worker.request('viewed', { bot: botId(1), upTo: drawn })
    await t.settle()
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 needs you · 2 new`)
    assert.deepEqual((await t.hello()).lastViewed, { bot: botId(1) })
  })

  test('the status bar says first how many need you, and nothing more than its name when there is nothing', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    w.spaces[0]!.sessions!.push({ n: 11, state: 'blocked' })
    await t.watch(10)
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 2 need you · 1 new`)
    await t.hello('page', true, 'zh')
    await t.settle()
    assert.equal(t.statusBar(), `${LABEL_ZH} · 2 个停下等你 · 新开 1 个`)
    // Nobody knows while Orca cannot be read.
    w.failing = 'worktree'
    await t.watch(10)
    assert.equal(t.statusBar(), `${LABEL_ZH} · 新开 1 个`)
    w.failing = null
    for (const space of w.spaces) for (const session of space.sessions!) session.state = 'done'
    await t.worker.request('viewed', { all: true, upTo: 9 })
    await t.watch(10)
    assert.equal(t.statusBar(), LABEL_ZH)
  })

  test('its hint says why Orca cannot be read, in the language of the pages', async () => {
    const { w, t } = await ready()
    const tip = () => (t.host.callsOf('statusBar.update').at(-1) as { tooltip: string }).tooltip
    const usual = tip()
    for (const language of ['en', 'zh'] as const) {
      const { cannot } = wordsIn(language)
      await t.hello('page', true, language)
      for (const missing of ['no-orca', 'not-mac'] as const) {
        w.missing = missing
        w.commands = []
        await t.watch(11)
        assert.ok(tip().endsWith(cannot[missing].short), tip())
        assert.deepEqual([w.commands, (await t.snapshot()).failure], [[], missing], 'nothing is started')
        assert.ok(String(await t.worker.command('open')).endsWith(cannot[missing].short))
      }
      w.missing = null
      w.failing = 'worktree'
      await t.watch(11)
      assert.ok(tip().endsWith(cannot.error.short), tip())
      w.failing = null
      await t.watch(11)
    }
    await t.hello('page', true, 'en')
    await t.settle()
    assert.equal(tip(), usual)
  })

  test('a restart keeps the marks and the view, and lights nothing', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    w.spaces[0]!.sessions!.push({ n: 11 })
    await t.watch(5)
    await t.worker.request('viewed', { bot: null, upTo: 5 })
    await t.settle()
    await t.worker.deactivate()
    w.spaces[0]!.sessions!.push({ n: 12 })
    w.pass(2000)
    const again = await start(w)
    const snapshot = await again.snapshot()
    assert.deepEqual([snapshot.starts.unseen, snapshot.starts.discovered], [1, 1])
    assert.equal(again.statusBar(), `${PLUGIN_LABEL} · 1 needs you · 1 new`)
    assert.deepEqual((await again.hello()).lastViewed, { bot: null })
  })

  test('the status bar is tried again when Orca refused', async () => {
    const { w } = await ready()
    let refuse = true
    const t = await start(w, {
      'statusBar.update': () => {
        if (refuse) throw new Error('no')
        return { ok: true }
      }
    })
    refuse = false
    const before = t.host.callsOf('statusBar.update').length
    await t.wait(30)
    assert.equal(t.host.callsOf('statusBar.update').length, before + 1)
  })
})

test('a new terminal session without its name yet: lit at once, and not again when the name comes', async () => {
  const { w, t } = await ready()
  await t.watch(11)
  // The row as Orca 1.4.318 gives it in the first two seconds; the status event brings a read then.
  const session: FakeSession = { n: 8, state: 'working', name: 'its name', at: w.now, lacks: ['conversationName'] }
  w.spaces[0]!.sessions!.push(session)
  await t.worker.emit('agent.status.changed', { workspaceId: null, paneKey: pane(8), state: 'working', receivedAt: w.now })
  await t.watch(6)
  const found = async () => {
    const { status, atLeast, projects, starts } = await t.snapshot()
    assert.deepEqual([status, atLeast], ['ok', false])
    const all = projects.flatMap((project) => (project.private ? [] : project.active))
    return { session: all.find((one) => one.key === sessionId(8)), unseen: starts.unseen }
  }
  const first = await found()
  assert.deepEqual([first.session?.name, first.session?.agent, first.session?.justStarted, first.unseen], ['', 'claude', true, 1])
  delete session.lacks
  await t.watch(10)
  const then = await found()
  assert.deepEqual([then.session?.name, then.session?.justStarted, then.unseen], ['its name', false, 1])
  const { events } = await t.worker.request('starts', { after: 0 })
  assert.equal(events.filter((event) => event.sessionKey === sessionId(8)).length, 1)
})

describe('many starts', () => {
  test('the newest are marked, the older ones counted; the all-bots page clears both', async () => {
    const w = await fresh()
    w.spaces = one({ n: 1 })
    const t = await start(w)
    await t.watch(5)
    const add = (from: number, count: number) =>
      w.spaces[0]!.sessions!.push(...Array.from({ length: count }, (_, index) => ({ n: from + index })))
    add(1000, 300)
    await t.watch(10)
    add(2000, 1400)
    await t.watch(10)
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1700 new`)
    const snapshot = await t.snapshot()
    assert.deepEqual([snapshot.starts.unseen, snapshot.bots[0]!.unseenStarts.length], [1700, MAX_MARKS])
    assert.equal(snapshot.bots[0]!.unseenStarts.at(-1), 1700)
    assert.ok(JSON.stringify(w.storage.get('starts')).length < 256 * 1024)
    assert.ok(!t.worker.logs.includes('storage-not-written'))

    // A restart keeps the number, the bot's own view clears its marks, and the count stays.
    await t.worker.deactivate()
    const again = await start(w)
    assert.equal(again.statusBar(), `${PLUGIN_LABEL} · 1700 new`)
    await again.worker.request('viewed', { bot: botId(1), upTo: 1700 })
    await again.settle()
    assert.equal(again.statusBar(), `${PLUGIN_LABEL} · 1200 new`)
    // Drawn before the last of the older ones: it did not see them all.
    await again.worker.request('viewed', { all: true, upTo: 600 })
    await again.settle()
    assert.equal(again.statusBar(), `${PLUGIN_LABEL} · 1200 new`)
    await again.worker.request('viewed', { all: true, upTo: 1700 })
    await again.settle()
    assert.equal(again.statusBar(), PLUGIN_LABEL)
    // The all-bots page is no bot's view.
    assert.deepEqual((await again.hello()).lastViewed, { bot: botId(1) })
  })

  test('the all-bots page clears every bot up to what it drew, at once in storage too', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    w.spaces[0]!.sessions!.push({ n: 11 })
    w.spaces[1]!.sessions!.push({ n: 12 })
    await t.watch(5)
    w.spaces[3]!.sessions!.push({ n: 13 })
    await t.watch(10)
    await t.worker.request('viewed', { all: true, upTo: 2 })
    await t.backend.settled()
    const stored = w.storage.get('starts') as { events: { id: number }[] }
    assert.deepEqual(stored.events.map((event) => event.id), [3])
    await t.worker.request('viewed', { bot: null, upTo: 3 })
    await t.backend.settled()
    assert.deepEqual((w.storage.get('starts') as typeof stored).events, [])
  })
})

describe('storage and logs', () => {
  test('a failure is logged once, not every round', async () => {
    const { w, t } = await ready()
    w.failing = 'worktree'
    await t.watch(45)
    assert.deepEqual(t.worker.logs, ['read-failed exit-code'])
  })

  test('nothing of a private project stays in memory but its name, total and workspaces', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    const holds = (...words: string[]) => {
      const all = inside(t.backend)
      return words.filter((word) => all.some((text) => text.includes(word)))
    }
    assert.deepEqual(holds(sessionId(1), address(1)), [sessionId(1), address(1)])
    assert.deepEqual(holds(sessionId(6), address(6), 'secret-name', `${LEAK}-prompt`), [])
    // Locked now: what was read before is gone before Orca answers again.
    w.takes = 5_000
    await t.worker.request('setSettings', { patch: { privateProjects: [LOCKED, { key: projectId(2), name: 'x' }] } })
    assert.deepEqual(holds(sessionId(4), sessionId(5), address(4), address(5)), [])
    await t.settle()
    assert.ok(!JSON.stringify(w.storage.get('starts')).includes(sessionId(4)))
    await t.wait(6)
    assert.deepEqual(holds(sessionId(4), sessionId(5), address(4), address(5)), [])
    const spots = (t.backend as unknown as { spots: Map<string, { projectKey: string; ownerBotId: string | null; sessions: number }> }).spots
    const locked = [...spots.values()].filter((spot) => spot.projectKey === projectId(5) || spot.projectKey === projectId(2))
    assert.deepEqual(locked.map((spot) => [spot.ownerBotId, spot.sessions]), [[null, 0], [null, 0], [null, 0]])
  })

  test('what Orca answers after the time limit is not kept', async () => {
    const { w, t } = await ready()
    const run = w.run
    let late = (): void => {}
    w.run = async (command) => {
      if (command.args[0] !== 'worktree') return run(command)
      await new Promise<void>((resolve) => (late = resolve))
      return run(command)
    }
    w.spaces.push({ n: 8, project: 8, sessions: [{ n: 8, name: 'too-late' }] })
    const read = t.backend.read()
    assert.equal(await read, false)
    late()
    await new Promise((resolve) => setTimeout(resolve, 5))
    assert.deepEqual(inside(t.backend).filter((text) => text.includes('too-late') || text.includes(sessionId(8)) || text.includes(`${LEAK}-prompt`)), [])
  })
  test('hold ids, numbers and choices only', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    w.spaces[0]!.sessions!.push({ n: 11, name: 'a session name' })
    w.spaces[4]!.sessions!.push({ n: 12, name: 'secret-name-2' })
    await t.watch(5)
    await t.worker.request('adjust', { op: 'assign', key: sessionId(5), bot: botId(2) })
    await t.worker.request('viewed', { bot: null, upTo: 0 })
    await t.worker.request('setSettings', { patch: { theme: 'sea' } })
    w.failing = 'worktree'
    await t.watch(10)
    assert.deepEqual([...w.storage.keys()].sort(), ['adjustments', 'lastViewed', 'settings', 'starts'])
    const stored = JSON.stringify([...w.storage.values()])
    const everything = stored + JSON.stringify(t.worker.logs) + JSON.stringify(t.worker.posts)
    for (const word of [LEAK, 'session name', 'secret-name', '/Users', '::', 'bot 1', 'workspace 1']) {
      assert.ok(!everything.includes(word), word)
    }
    // Nothing of the private project but its own entry in the settings.
    for (const id of [sessionId(6), sessionId(12)]) assert.ok(!stored.includes(id))
    assert.ok(t.worker.logs.includes('read-failed exit-code'))
  })

  test('nothing is read or shown until the settings are: a project could be private', async () => {
    const { w } = await ready()
    w.storageFails = 'get'
    w.reads = []
    const t = await start(w)
    assert.deepEqual(w.reads, [])
    assert.deepEqual(await t.worker.request('snapshot'), { unreadable: true })
    w.storageFails = null
    await t.wait(31)
    const project = (await t.snapshot()).projects.find((each) => each.name === 'locked')
    assert.deepEqual([w.reads.length, project?.private], [1, true])
  })

  test('a private list that makes no sense shows nothing at all', async () => {
    const { w } = await ready()
    w.storage.set('settings', { privateProjects: 'locked' })
    w.reads = []
    const t = await start(w)
    await t.wait(60)
    assert.deepEqual(w.reads, [])
    assert.ok(t.worker.logs.includes('storage-unreadable'))
  })
})

describe('storage that cannot be read', () => {
  /** Ran once with a private project, then stopped. */
  const used = async () => {
    const { w, t } = await ready()
    await t.watch(5)
    await t.worker.request('adjust', { op: 'pin', key: projectId(1) })
    await t.worker.deactivate()
    w.reads = []
    w.commands = []
    return w
  }
  const dark = async (w: World, t: Awaited<ReturnType<typeof start>>) => {
    for (const [name, input] of [['hello', { surface: 'page', visible: true }], ['snapshot', undefined]] as const) {
      assert.deepEqual(await t.worker.request(name as string & {}, input, { panel: 'page' }), { unreadable: true })
    }
    for (const [name, input] of [
      ['starts', { after: 0 }], ['avatars', { botIds: [] }], ['settings', undefined], ['focus', { workspaceId: null }],
      ['viewed', { bot: null, upTo: 0 }], ['undo', { token: '{}' }], ['setSettings', { patch: {} }],
      ['adjust', { op: 'pin', key: projectId(1) }], ['open', { kind: 'session', key: sessionId(1) }]
    ] as [string, never][]) {
      await assert.rejects(t.worker.request(name as string & {}, input), refusedWith('unavailable'))
    }
    assert.deepEqual([w.reads, w.commands], [[], []])
  }

  test('cut off: nothing is read or drawn, until the person starts over', async () => {
    const w = await used()
    w.damaged = 'cut-off'
    const t = await start(w)
    await dark(w, t)
    await t.wait(65)
    await dark(w, t)
    assert.deepEqual(t.worker.logs, ['storage-unreadable'])
    assert.equal(t.statusBar(), PLUGIN_LABEL)

    const pushed = t.pushes().length
    assert.deepEqual(await t.worker.request('reset'), { ok: true })
    assert.ok(t.pushes().slice(pushed).some((push) => push.what.includes('settings')))
    assert.deepEqual((await t.hello()).settings.privateProjects, [])
    await t.settle()
    const snapshot = await t.snapshot()
    assert.deepEqual([snapshot.status, snapshot.adjustmentsMissing, snapshot.projects.some((each) => each.pinned)], ['ok', false, false])
  })

  test('the page still opens, to say so, and nothing is written over the file', async () => {
    const w = await used()
    w.damaged = 'cut-off'
    const t = await start(w)
    assert.equal(await t.worker.command('open'), undefined)
    assert.deepEqual(await t.worker.request('open', { kind: 'page', bot: null }), { ok: true })
    assert.equal(w.damaged, 'cut-off')
  })

  test('no permission: starting over is refused; once it can be read again nothing is lost', async () => {
    const w = await used()
    w.damaged = 'no-permission'
    const t = await start(w)
    await dark(w, t)
    await assert.rejects(t.worker.request('reset'), refusedWith('unavailable'))
    w.damaged = null
    assert.deepEqual(await t.worker.request('reset'), { ok: true })
    assert.deepEqual((await t.hello()).settings.privateProjects, [LOCKED])
    await t.settle()
    assert.equal((await t.snapshot()).projects.find((each) => each.key === projectId(1))!.pinned, true)
  })

  test('damaged while the worker ran and then written over: settings that are missing are no first install', async () => {
    const w = await used()
    w.storage.delete('settings')
    await dark(w, await start(w))
  })

  test('its file deleted while the page’s folder is still there: no first install either', async () => {
    const w = await fresh()
    w.spaces = busy()
    w.storage.set('settings', { privateProjects: [LOCKED] })
    const t = await start(w)
    await t.wait(1)
    assert.equal(await t.worker.command('open'), undefined)
    await t.worker.deactivate()
    w.storage.clear()
    await rm(join(w.dataFolder, 'storage.json'), { recursive: true, force: true })
    w.reads = []
    w.commands = []
    await dark(w, await start(w))
  })
  test('damaged while the worker ran, then a setting changed: the adjustments and the starts are written again too', async () => {
    const { w, t } = await ready()
    await t.worker.request('adjust', { op: 'pin', key: projectId(1) })
    w.spaces[0]!.sessions!.push({ n: 9, state: 'working', at: w.now })
    await t.watch(11)
    assert.equal((await t.snapshot()).starts.unseen, 1)
    w.damaged = 'cut-off'
    await t.worker.request('setSettings', { patch: { theme: 'sea' } })
    await t.worker.deactivate()
    const again = await start(w)
    await again.wait(1)
    const { projects, starts } = await again.snapshot()
    assert.equal(projects.find((project) => project.key === projectId(1))?.pinned, true)
    assert.equal(projects.find((project) => project.key === LOCKED.key)?.private, true)
    assert.equal(starts.unseen, 1, 'the mark of the new session')
  })
  test('a first install draws at once, and stores its settings before anything else', async () => {
    const w = await fresh()
    w.spaces = busy()
    const t = await start(w)
    assert.equal((await t.snapshot()).status, 'ok')
    assert.equal((t.host.callsOf('storage.set')[0] as { key: string }).key, 'settings')
  })

  test('starting over repairs settings or adjustments of the wrong shape, and touches nothing that is right', async () => {
    const w = await used()
    w.storage.set('adjustments', { version: 'x' })
    const t = await start(w)
    assert.equal((await t.snapshot()).adjustmentsMissing, true)
    await t.worker.request('reset')
    assert.equal((await t.snapshot()).adjustmentsMissing, false)
    assert.deepEqual((await t.hello()).settings.privateProjects, [LOCKED])
    const { undo } = await t.worker.request('adjust', { op: 'pin', key: projectId(1) })
    // Pressed on the other page as well: nothing is lost.
    const written = t.host.callsOf('storage.set').length
    await t.worker.request('reset')
    assert.equal(t.host.callsOf('storage.set').length, written)
    assert.equal((await t.snapshot()).projects.find((each) => each.key === projectId(1))!.pinned, true)
    assert.deepEqual(await t.worker.request('undo', { token: undo }), { ok: true })

    await t.worker.deactivate()
    w.storage.set('settings', { privateProjects: 'x' })
    const again = await start(w)
    assert.deepEqual(await again.worker.request('snapshot'), { unreadable: true })
    await again.worker.request('reset')
    assert.deepEqual((await again.hello()).settings.privateProjects, [])
  })
})

describe('adjustments', () => {
  const owners = async (t: Awaited<ReturnType<typeof start>>) =>
    Object.fromEntries(
      (await t.snapshot()).projects.flatMap((project) =>
        project.private
          ? []
          : [...project.active, ...project.done].map((session) => [session.key, session.owner?.botId ?? null])
      )
    )
  const project = async (t: Awaited<ReturnType<typeof start>>, n: number) =>
    (await t.snapshot()).projects.find((each) => each.key === projectId(n))!

  test('each one, and its undo', async () => {
    const { t } = await ready()
    const press = (input: AdjustInput) => t.worker.request('adjust', input)
    const given = await press({ op: 'assign', key: sessionId(5), bot: botId(3) })
    assert.equal((await owners(t))[sessionId(5)], botId(3))
    await press({ op: 'assign', key: sessionId(1), bot: botId(2) })
    await press({ op: 'auto', key: sessionId(1) })
    assert.equal((await owners(t))[sessionId(1)], botId(1))
    assert.deepEqual(await t.worker.request('undo', { token: given.undo }), { ok: true })
    assert.equal((await owners(t))[sessionId(5)], null)

    for (const [on, off, field] of [['hide', 'show', 'hidden'], ['pin', 'unpin', 'pinned']] as const) {
      // A private project can be hidden and pinned too.
      for (const n of [2, 5]) {
        const { undo } = await press({ op: on, key: projectId(n) })
        assert.equal((await project(t, n))[field], true)
        await t.worker.request('undo', { token: undo })
        assert.equal((await project(t, n))[field], false)
        await press({ op: on, key: projectId(n) })
        await press({ op: off, key: projectId(n) })
        assert.equal((await project(t, n))[field], false)
      }
    }
  })

  test('responsible for a project: on and off, undone, stored by project and bot', async () => {
    const { w, t } = await ready()
    const press = (input: AdjustInput) => t.worker.request('adjust', input)
    const responsible = async (n: number) => {
      const found = await project(t, n)
      return found.private ? found.responsible : found.links.filter((link) => link.responsible).map((link) => link.botId)
    }
    // Project 5 is private.
    for (const n of [2, 5]) {
      const { undo } = await press({ op: 'duty', key: projectId(n), bot: botId(3) })
      assert.deepEqual(await responsible(n), [botId(3)])
      assert.deepEqual(await t.worker.request('undo', { token: undo }), { ok: true })
      assert.deepEqual(await responsible(n), [])
      await press({ op: 'duty', key: projectId(n), bot: botId(3) })
      await press({ op: 'offDuty', key: projectId(n), bot: botId(3) })
      assert.deepEqual(await responsible(n), [])
    }
    const { duty } = w.storage.get('adjustments') as { duty: object }
    assert.deepEqual(Object.keys(duty), [`${projectId(2)}|${botId(3)}`, `${projectId(5)}|${botId(3)}`])
    const wrong: AdjustInput[] = [
      { op: 'duty', key: projectId(2) },
      { op: 'duty', key: projectId(2), bot: botId(9) },
      { op: 'duty', key: projectId(9), bot: botId(3) },
      { op: 'offDuty', key: projectId(1), bot: botId(9) }
    ]
    for (const input of wrong) await assert.rejects(press(input), refusedWith('invalid_params'))
    const token = JSON.stringify({ version: 1, change: { kind: 'duty', key: projectId(2), on: true } })
    await assert.rejects(t.worker.request('undo', { token }), refusedWith('invalid_params'))
  })

  test('adjustments stored before there was 「负责」 stay, and take one', async () => {
    const w = await fresh()
    w.spaces = busy()
    w.storage.set('settings', { privateProjects: [LOCKED] })
    const pinned = { [projectId(1)]: { value: true, version: 1 } }
    w.storage.set('adjustments', { version: 1, owners: {}, hidden: {}, pinned })
    const { t } = await ready(w)
    const { adjustmentsMissing } = await t.snapshot()
    assert.deepEqual([adjustmentsMissing, (await project(t, 1)).pinned], [false, true])
    await t.worker.request('adjust', { op: 'duty', key: projectId(1), bot: botId(3) })
    assert.deepEqual(w.storage.get('adjustments'), {
      version: 2, owners: {}, hidden: {}, pinned, duty: { [`${projectId(1)}|${botId(3)}`]: { value: true, version: 2 } }
    })
  })

  test('two at once both land, and each undo puts back only its own', async () => {
    const { w, t } = await ready()
    const [a, b] = await Promise.all([
      t.worker.request('adjust', { op: 'hide', key: projectId(1) }, { panel: 'page' }),
      t.worker.request('adjust', { op: 'pin', key: projectId(1) }, { panel: 'panel' })
    ])
    const stored = () => w.storage.get('adjustments') as { hidden: object; pinned: object }
    assert.deepEqual([Object.keys(stored().hidden), Object.keys(stored().pinned)], [[projectId(1)], [projectId(1)]])
    assert.deepEqual(await t.worker.request('undo', { token: a.undo }), { ok: true })
    const now = await project(t, 1)
    assert.deepEqual([now.hidden, now.pinned], [false, true])
    assert.deepEqual(await t.worker.request('undo', { token: b.undo }), { ok: true })
    // Pressed twice: the second finds nothing of its own any more.
    assert.deepEqual(await t.worker.request('undo', { token: b.undo }), { ok: false })
  })

  test('an undo after another page changed the same entry changes nothing', async () => {
    const { t } = await ready()
    const mine = await t.worker.request('adjust', { op: 'assign', key: sessionId(5), bot: botId(1) })
    await t.worker.request('adjust', { op: 'assign', key: sessionId(5), bot: botId(2) })
    assert.deepEqual(await t.worker.request('undo', { token: mine.undo }), { ok: false })
    assert.equal((await owners(t))[sessionId(5)], botId(2))
  })

  test('an undo still works after a restart', async () => {
    const { w, t } = await ready()
    const { undo } = await t.worker.request('adjust', { op: 'hide', key: projectId(1) })
    await t.worker.deactivate()
    const again = await start(w)
    assert.equal((await project(again, 1)).hidden, true)
    assert.deepEqual(await again.worker.request('undo', { token: undo }), { ok: true })
    assert.equal((await project(again, 1)).hidden, false)
  })

  test('what is not on the picture cannot be adjusted', async () => {
    const { t } = await ready()
    const wrong: AdjustInput[] = [
      { op: 'assign', key: sessionId(6), bot: botId(1) }, // in the private project
      { op: 'assign', key: sessionId(5), bot: botId(9) },
      { op: 'assign', key: sessionId(5) },
      { op: 'auto', key: sessionId(6) },
      { op: 'hide', key: projectId(9) }
    ]
    for (const input of wrong) await assert.rejects(t.worker.request('adjust', input), refusedWith('invalid_params'))
  })

  test('nothing changes when it cannot be stored, and the next one goes through', async () => {
    const { w, t } = await ready()
    w.storageFails = 'set'
    const pushed = t.pushes().length
    await assert.rejects(t.worker.request('adjust', { op: 'hide', key: projectId(1) }), refusedWith('unavailable'))
    assert.deepEqual([(await project(t, 1)).hidden, t.pushes().length], [false, pushed])
    w.storageFails = null
    await t.worker.request('adjust', { op: 'hide', key: projectId(1) })
    assert.equal((await project(t, 1)).hidden, true)
  })

  test('adjustments that could not be read are not overwritten, and come back', async () => {
    const { w, t } = await ready()
    await t.worker.request('adjust', { op: 'hide', key: projectId(1) })
    await t.worker.deactivate()
    w.storageFails = 'get'
    w.failingKey = 'adjustments'
    const again = await start(w)
    assert.equal((await again.snapshot()).adjustmentsMissing, true)
    await assert.rejects(again.worker.request('adjust', { op: 'pin', key: projectId(1) }), refusedWith('unavailable'))
    w.storageFails = null
    await again.wait(30)
    assert.deepEqual([(await again.snapshot()).adjustmentsMissing, (await project(again, 1)).hidden], [false, true])
  })
})

describe('settings', () => {
  test('are checked, stored, told to every page and kept', async () => {
    const { w, t } = await ready()
    const patch: Partial<Settings> = { theme: 'metro' as never }
    await assert.rejects(t.worker.request('setSettings', { patch }), refusedWith('invalid_params'))
    const next = await t.worker.request('setSettings', { patch: { theme: 'grid', motion: 'off', mainBot: botId(2) } })
    assert.deepEqual([next.theme, next.motion, next.mode], ['grid', 'off', 'follow'])
    assert.ok(t.pushes().at(-1)!.what.includes('settings'))
    const snapshot = await t.snapshot()
    assert.deepEqual([snapshot.status, snapshot.bots[0]!.id, snapshot.bots[0]!.main], ['ok', botId(2), true])
    await t.worker.deactivate()
    const again = await start(w)
    assert.deepEqual(await again.worker.request('settings'), next)
  })

  test('two changes at once both land', async () => {
    const { t } = await ready()
    await Promise.all([
      t.worker.request('setSettings', { patch: { side: 'line' } }),
      t.worker.request('setSettings', { patch: { layout: 'hub' } })
    ])
    const now = await t.worker.request('settings')
    assert.deepEqual([now.side, now.layout], ['line', 'hub'])
  })

  test('a choice that no longer exists falls back, the private list stays', async () => {
    const { w } = await ready()
    w.storage.set('settings', { theme: 'gone', side: 'icons', privateProjects: [LOCKED], old: 1 })
    const t = await start(w)
    const now = await t.worker.request('settings')
    assert.deepEqual([now.theme, now.side, now.privateProjects, 'old' in now], ['console', 'icons', [LOCKED], false])
  })

  test('a project made private is only a name and a total, at once and everywhere', async () => {
    const { w, t } = await ready()
    await t.watch(5)
    w.spaces[2]!.sessions!.push({ n: 21, name: 'hush' })
    await t.watch(5)
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 needs you · 1 new`)
    const settings = await t.worker.request('setSettings', {
      patch: { privateProjects: [LOCKED, { key: projectId(2), name: 'what the page says' }] }
    })
    assert.equal(settings.privateProjects[1]!.name, 'project 2')
    assert.ok(!JSON.stringify(await t.snapshot()).includes('hush'))
    await t.settle()
    const project = (await t.snapshot()).projects.find((each) => each.key === projectId(2))
    assert.deepEqual(project, { private: true, key: projectId(2), name: 'project 2', pinned: false, hidden: false, sessions: 3, responsible: [] })
    assert.equal(t.statusBar(), `${PLUGIN_LABEL} · 1 needs you`)
    assert.ok(!JSON.stringify(w.storage.get('starts')).includes(sessionId(21)))
    assert.deepEqual((await t.worker.request('starts', { after: 0 })).events, [])
    assert.deepEqual(await t.worker.request('focus', { workspaceId: apiId(3) }), { kind: 'private', project: projectId(2) })
    assert.deepEqual(await t.worker.request('open', { kind: 'session', key: sessionId(4) }), { ok: false, why: 'gone' })
  })
})

const FAILED_ZH = `${LABEL_ZH}${LABEL_ZH === PLUGIN_LABEL ? ' ' : ''}没有打开，请再试一次`
describe('language', () => {
  const shown = (t: Awaited<ReturnType<typeof start>>) => t.host.callsOf('statusBar.update').at(-1) as { text: string; tooltip: string }
  test('English until a page was open, then what the last page says, also after a restart', async () => {
    const w = await fresh()
    const t = await start(w)
    assert.equal(shown(t).text, PLUGIN_LABEL)
    await t.hello('page', true, 'zh')
    await t.settle()
    assert.deepEqual([shown(t).text, /[a-z]/i.test(shown(t).tooltip.replace(PLUGIN_LABEL, ''))], [LABEL_ZH, false])
    // An older page says nothing about it, and changes nothing.
    await t.hello('panel')
    await t.settle()
    assert.equal(shown(t).text, LABEL_ZH)
    w.failing = 'plugin'
    assert.equal(await t.worker.command('open'), FAILED_ZH)
    await t.worker.deactivate()
    const again = await start(w)
    assert.equal(shown(again).text, LABEL_ZH)
    await again.hello('page', true, 'en')
    await again.settle()
    assert.equal(shown(again).text, PLUGIN_LABEL)
    assert.equal(await again.worker.command('open'), `${PLUGIN_LABEL} did not open, please try again`)
  })
  test('what was chosen in the gear goes before what Orca speaks, at once', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.hello('page', true, 'en')
    await t.worker.request('setSettings', { patch: { language: 'zh' } })
    await t.settle()
    assert.equal(shown(t).text, LABEL_ZH)
    await t.worker.request('setSettings', { patch: { language: 'follow' } })
    await t.settle()
    assert.equal(shown(t).text, PLUGIN_LABEL)
    await assert.rejects(t.worker.request('setSettings', { patch: { language: 'fr' } } as never), /language/)
    await assert.rejects(t.worker.request('hello', { surface: 'page', visible: true, locale: 'zh-CN' } as never), /locale/)
  })
  test('settings that make no sense: the status bar and the message keep the language', async () => {
    const w = await fresh()
    w.storage.set('settings', { privateProjects: 'x' })
    w.storage.set('locale', 'zh')
    w.failing = 'plugin'
    const t = await start(w)
    assert.equal(shown(t).text, LABEL_ZH)
    assert.equal(await t.worker.command('open'), FAILED_ZH)
  })
  test('settings stored before there was a language open as before, and follow Orca', async () => {
    const w = await fresh()
    const { language: _language, ...older } = DEFAULTS
    w.storage.set('settings', { ...older, theme: 'sea', privateProjects: [{ key: projectId(5), name: 'locked' }] })
    const { settings } = await (await start(w)).hello()
    assert.deepEqual([settings.language, settings.theme, settings.privateProjects.length], ['follow', 'sea', 1])
  })
})

describe('what a new installation begins with', () => {
  test('the look of the cover: Sea, from left to right, light or dark as Orca is', async () => {
    const { theme, layout, mode, beforeDeepSea } = (await (await start(await fresh())).hello()).settings
    assert.deepEqual([theme, layout, mode, beforeDeepSea], ['sea', 'wires', 'follow', null])
  })
  test('what Deep sea replaced is kept over a restart, and nothing else can be put there', async () => {
    const w = await fresh()
    const t = await start(w)
    const patch = { theme: 'sea', mode: 'dark', layout: 'topdown', beforeDeepSea: { layout: 'metro', mode: 'light' } } as const
    await t.worker.request('setSettings', { patch })
    await t.worker.deactivate()
    const again = await start(w)
    assert.deepEqual((await again.hello()).settings.beforeDeepSea, patch.beforeDeepSea)
    for (const beforeDeepSea of [{ layout: 'gone' }, { theme: 'sea' }, ['metro'], 'x']) await assert.rejects(again.worker.request('setSettings', { patch: { beforeDeepSea } } as never), /beforeDeepSea/)
  })
  test('the theme Sea, and whoever has settings keeps his, also without a theme in them', async () => {
    const themeOf = async (stored?: object) => {
      const w = await fresh()
      if (stored) w.storage.set('settings', stored)
      return (await (await start(w)).hello()).settings.theme
    }
    const { theme: _theme, ...older } = DEFAULTS
    assert.deepEqual(await Promise.all([themeOf(), themeOf({ ...older, theme: 'grid' }), themeOf({ ...older, theme: 'console' }), themeOf(older)]), ['sea', 'grid', 'console', 'console'])
  })
  test('the page of a plugin whose settings were taken over is not in the picture; other work beside it is', async () => {
    const w = await fresh()
    w.spaces = busy()
    const names = async (earlier: unknown) => {
      w.storage.set('earlierPages', earlier)
      const run = w.run
      w.run = async (command) => {
        const outcome = await run(command)
        if (command.args[0] !== 'worktree' || outcome.kind !== 'ok') return outcome
        const all = JSON.parse(outcome.stdout) as { result: { worktrees: Record<string, unknown>[] } }
        const [first] = all.result.worktrees
        for (const [n, path] of ['local.before/Page', 'local.before/Work'].entries()) {
          all.result.worktrees.push({ ...first, worktreeId: `${projectId(70 + n)}::/x/plugins-data/${path}`, repoId: projectId(70 + n), repo: path, identity: { key: path }, agents: [] })
        }
        return { ...outcome, stdout: JSON.stringify(all) }
      }
      const t = await start(w)
      await t.watch(2)
      w.run = run
      const found = (await t.snapshot()).projects.map((project) => project.name).filter((name) => name.startsWith('local.'))
      await t.worker.deactivate()
      return found
    }
    assert.deepEqual(await names(['local.before/Page']), ['local.before/Work'])
    assert.equal((await names([3, '/x', 'local.before'])).length, 2)
  })
})

describe('focus', () => {
  test('a bot home, a project, a private one, and nothing', async () => {
    const { w, t } = await ready()
    w.spaces.push(
      { n: 1, project: 90, kind: 'folder-workspace', botHome: true, sessions: [{ n: 40 }] },
      { n: 7, project: 3, owner: 2 }
    )
    await t.wait(30)
    const at = (workspaceId: string | null) => t.worker.request('focus', { workspaceId })
    assert.deepEqual(await at(homeId(1)), { kind: 'bot', bot: botId(1) })
    // Two sessions: only as far as the project.
    assert.deepEqual(await at(apiId(1)), { kind: 'project', project: projectId(1), bot: botId(1), session: null })
    assert.deepEqual(await at(apiId(2)), { kind: 'project', project: projectId(1), bot: botId(2), session: sessionId(3) })
    assert.deepEqual(await at(apiId(4)), { kind: 'project', project: projectId(2), bot: null, session: sessionId(5) })
    // Nothing in it yet: whoever opened it.
    assert.deepEqual(await at(apiId(7)), { kind: 'project', project: projectId(3), bot: botId(2), session: null })
    assert.deepEqual(await at(apiId(5)), { kind: 'private', project: projectId(5) })
    for (const nowhere of [null, 'identity:other', 'x']) assert.deepEqual(await at(nowhere), { kind: 'none' })
  })

  test('a session next to one that is not ready is not taken for the only one', async () => {
    const { w, t } = await ready()
    w.spaces[2]!.sessions!.push({ n: 8, lacks: ['stateStartedAt'] })
    await t.wait(30)
    assert.deepEqual(await t.worker.request('focus', { workspaceId: apiId(3) }), { kind: 'project', project: projectId(2), bot: botId(1), session: null })
  })
  test('sessions of two bots in one workspace: no bot; a subtask next to a session: no session', async () => {
    const { w, t } = await ready()
    await t.worker.request('adjust', { op: 'assign', key: sessionId(2), bot: botId(3) })
    w.spaces[1]!.sessions!.push({ n: 30, parent: pane(3) })
    await t.wait(30)
    const at = (workspaceId: string) => t.worker.request('focus', { workspaceId })
    assert.deepEqual(await at(apiId(1)), { kind: 'project', project: projectId(1), bot: null, session: null })
    assert.deepEqual(await at(apiId(2)), { kind: 'project', project: projectId(1), bot: botId(2), session: null })
  })
})

describe('answers nobody looked at', () => {
  const home = (n: number, unread?: unknown): FakeWorkspace => ({ n, project: 90, kind: 'folder-workspace', botHome: true, unread })
  const unreadOf = async (t: Awaited<ReturnType<typeof ready>>['t']) => {
    const { snapshot } = (await t.worker.request('snapshot')) as SnapshotAnswer
    return Object.fromEntries(snapshot.bots.map(({ id, unread }) => [id, unread]))
  }
  test('by bot, from the workspace of its home; not known is not "none"', async () => {
    const world = await fresh()
    world.spaces = [...busy(), home(1, true), home(2, false), home(3)]
    const { w, t } = await ready(world)
    await t.wait(61)
    assert.deepEqual(await unreadOf(t), { [botId(1)]: true, [botId(2)]: false, [botId(3)]: null })
    // Somebody looked, and Orca writes something else there now: only this mark goes, the picture stays.
    w.spaces = [...w.spaces.filter(({ botHome }) => !botHome), home(1, false), home(2, 'yes'), home(3, true)]
    await t.wait(31)
    assert.deepEqual(await unreadOf(t), { [botId(1)]: false, [botId(2)]: null, [botId(3)]: true })
    assert.equal(((await t.worker.request('snapshot')) as SnapshotAnswer).snapshot.status, 'ok')
  })
  test('not of a bot that is only for private projects', async () => {
    const world = await fresh()
    world.spaces = [...busy(), home(3, true)]
    world.storage.set('settings', { privateProjects: [LOCKED] })
    world.storage.set('adjustments', { version: 1, owners: {}, hidden: {}, pinned: {}, duty: { [`${projectId(5)}|${botId(3)}`]: { value: true, version: 1 } } })
    const { t } = await ready(world)
    await t.wait(61)
    assert.equal((await unreadOf(t))[botId(3)], null)
  })
})

describe('a press', () => {
  const keyOf = async (t: Awaited<ReturnType<typeof start>>, n: number) =>
    (await t.snapshot()).projects.flatMap((each) => (each.private ? [] : each.workspaces)).find((space) => space.name === `workspace ${n}`)!.key

  test('on a session reads again first, then goes to its pane', async () => {
    const { w, t } = await ready()
    w.reads = []
    assert.deepEqual(await t.worker.request('open', { kind: 'session', key: sessionId(3) }), { ok: true })
    assert.equal(w.reads.length, 1)
    assert.deepEqual(t.host.callsOf('terminal.focus'), [{ terminalId: address(3) }])
    assert.deepEqual(t.host.callsOf('workspace.open'), [])
  })

  test('says when only the workspace could be opened, when it is gone, and when Orca did not answer', async () => {
    const { w } = await ready()
    const t = await start(w, { 'terminal.focus': { focused: false } })
    const press = () => t.worker.request('open', { kind: 'session', key: sessionId(3) })
    assert.deepEqual(await press(), { ok: false, why: 'only-workspace' })
    assert.deepEqual(t.host.callsOf('workspace.open'), [{ workspaceId: apiId(2) }])
    t.host.respond('workspace.open', () => {
      throw new Error('no')
    })
    assert.deepEqual(await press(), { ok: false, why: 'failed' })
    w.failing = 'worktree'
    const calls = t.host.calls.length
    assert.deepEqual(await press(), { ok: false, why: 'failed' })
    assert.ok(t.host.calls.slice(calls).every(({ method }) => method === 'storage.set' || method === 'statusBar.update'))
    w.failing = null
    w.spaces[1]!.sessions = []
    assert.deepEqual(await press(), { ok: false, why: 'gone' })
    assert.equal((await t.snapshot()).blocked.length, 0)
  })

  test('a newer press wins: the older one opens nothing more', async () => {
    const { w } = await ready()
    let answerA = () => {}
    const t = await start(w, {
      'terminal.focus': ({ terminalId }: { terminalId: string }) =>
        terminalId === address(1)
          ? new Promise((resolve) => (answerA = () => resolve({ focused: false })))
          : { focused: true }
    })
    const focusCalls = async (count: number) => {
      while (t.host.callsOf('terminal.focus').length < count) await new Promise<void>((resolve) => setTimeout(resolve, 1))
    }
    const a = t.worker.request('open', { kind: 'session', key: sessionId(1) })
    await focusCalls(1)
    const b = t.worker.request('open', { kind: 'session', key: sessionId(3) })
    await focusCalls(2)
    answerA()
    assert.deepEqual([await a, await b], [{ ok: true }, { ok: true }])
    assert.deepEqual(t.host.callsOf('workspace.open'), [])

    // Both waiting for the same read: only the newer one goes anywhere.
    w.takes = 2_000
    const focused = t.host.callsOf('terminal.focus').length
    const two = [2, 3].map((n) => t.worker.request('open', { kind: 'session', key: sessionId(n) }))
    assert.deepEqual(await t.during(Promise.all(two)), [{ ok: true }, { ok: true }])
    assert.deepEqual(t.host.callsOf('terminal.focus').slice(focused), [{ terminalId: address(3) }])
  })

  test('before everything was read it waits for it, and says failed rather than gone', async () => {
    const { w, t: first } = await ready()
    await first.worker.deactivate()
    w.takes = 2_000
    const t = await start(w)
    assert.deepEqual(await t.during(t.worker.request('open', { kind: 'bot', key: botId(1) })), { ok: true })
    await t.worker.deactivate()
    const again = await start(w)
    assert.deepEqual(await again.during(again.worker.request('open', { kind: 'session', key: sessionId(3) })), { ok: true })
    await again.worker.deactivate()

    w.takes = 0
    w.failing = 'bot'
    const blind = await start(w)
    assert.deepEqual(await blind.worker.request('open', { kind: 'session', key: sessionId(3) }), { ok: false, why: 'failed' })
    // Readable now, but not read again yet: the press does that itself.
    w.failing = null
    assert.deepEqual(await blind.worker.request('open', { kind: 'session', key: sessionId(3) }), { ok: true })
    await blind.worker.deactivate()
    w.failing = 'worktree'
    const blinder = await start(w)
    assert.deepEqual(await blinder.worker.request('open', { kind: 'bot', key: botId(1) }), { ok: false, why: 'failed' })
  })

  test('on a workspace, on a bot, and on something private', async () => {
    const { w, t } = await ready()
    const key = await keyOf(t, 3)
    assert.deepEqual(await t.worker.request('open', { kind: 'workspace', key }), { ok: true })
    assert.deepEqual(await t.worker.request('open', { kind: 'bot', key: botId(2) }), { ok: true })
    assert.deepEqual(t.host.callsOf('workspace.open'), [{ workspaceId: apiId(3) }, { workspaceId: homeId(2) }])
    w.rows = []
    // Still in the bot list, so nobody can say it is gone.
    assert.deepEqual(await t.worker.request('open', { kind: 'bot', key: botId(2) }), { ok: false, why: 'failed' })
    w.bots = w.bots.filter((bot) => bot.id !== botId(2))
    assert.deepEqual(await t.worker.request('open', { kind: 'bot', key: botId(2) }), { ok: false, why: 'gone' })
    for (const input of [
      { kind: 'session', key: sessionId(6) },
      { kind: 'workspace', key: workspaceKeyOf('x') },
      // The private project's own workspace, by its real key.
      { kind: 'workspace', key: workspaceKeyOf(`${projectId(5)}::/Users/${LEAK}/w5`) }
    ] as const) {
      assert.deepEqual(await t.worker.request('open', input), { ok: false, why: 'gone' })
    }
    assert.equal(t.host.callsOf('workspace.open').length, 2)
  })
})

describe('the full page', () => {
  test('from the sidebar: told once to the page that says hello, and pushed', async () => {
    const { t } = await ready()
    await t.watch(2, 'page', 'panel')
    assert.deepEqual(await t.worker.request('open', { kind: 'page', bot: botId(2) }), { ok: true })
    assert.deepEqual(t.pushes().at(-1)!.what, ['show'])
    assert.equal((await t.hello('panel')).show, undefined)
    assert.deepEqual((await t.hello()).show, { bot: botId(2) })
    assert.equal((await t.hello()).show, undefined)
    await t.worker.request('open', { kind: 'page', bot: null })
    assert.deepEqual((await t.hello()).show, { bot: null })
    // The status bar opens the last view, not one asked for earlier.
    await t.worker.request('open', { kind: 'page', bot: botId(2) })
    await t.worker.command('open')
    assert.equal((await t.hello()).show, undefined)
  })

  test('a failure leaves nothing behind', async () => {
    const { w, t } = await ready()
    w.failing = 'plugin'
    assert.deepEqual(await t.worker.request('open', { kind: 'page', bot: botId(2) }), { ok: false, why: 'failed' })
    assert.equal((await t.hello()).show, undefined)
    assert.match(String(await t.worker.command('open')), /did not open/)
  })

  test('from the status bar: the last view, and its own folder never shows in the picture', async () => {
    const { w, t } = await ready()
    assert.equal(await t.worker.command('open'), undefined)
    assert.equal((await t.hello()).show, undefined)
    const before = (await t.snapshot()).projects.length
    const rows = w.run
    w.run = async (command) => {
      const outcome = await rows(command)
      if (command.args[0] !== 'worktree' || outcome.kind !== 'ok') return outcome
      const fake = JSON.parse(outcome.stdout)
      const own = { ...fake.result.worktrees[0], repoId: projectId(77), worktreeId: `${projectId(77)}::${w.pageFolder}`, agents: [] }
      fake.result.worktrees.push(own)
      fake.result.totalCount += 1
      return { kind: 'ok', stdout: JSON.stringify(fake) }
    }
    const again = await start(w)
    assert.equal((await again.snapshot()).status, 'ok')
    assert.equal((await again.snapshot()).projects.length, before)
  })
})

describe('avatars', () => {
  test('the picture, the reason when there is none, and a push when one changes', async () => {
    const { w, t } = await ready()
    const ask = () => t.worker.request('avatars', { botIds: [botId(1), botId(2), botId(9)] })
    const first = await ask()
    assert.deepEqual(first[botId(1)], { svg: SVG })
    assert.deepEqual(first[botId(9)], { missing: 'no-home' })
    await w.writeBotFile(2, 'image:custom')
    const pushed = t.pushes().length
    await t.watch(61)
    assert.ok(t.pushes().slice(pushed).some((push) => push.what.includes('avatars')))
    assert.deepEqual((await ask())[botId(2)], { missing: 'unknown-code' })
  })

  test('a folder that is not a bot home is not looked into', async () => {
    const w = await fresh()
    w.rows[0] = { ...w.rows[0]!, id: 'folder:something-else' }
    const t = await start(w)
    assert.deepEqual(await t.worker.request('avatars', { botIds: [botId(1)] }), { [botId(1)]: { missing: 'no-home' } })
    assert.deepEqual(await t.worker.request('open', { kind: 'bot', key: botId(1) }), { ok: false, why: 'failed' })
  })

  test('an answer stays under what Orca passes on', async () => {
    const w = await fresh()
    const codes = Array.from({ length: 20 }, (_, index) => `mascot:B${index}`)
    const big = SVG.replace('</svg>', '<path d="M0 0"/>'.repeat(3700) + '</svg>')
    const homes = Array.from({ length: 20 }, (_, index) => index + 1)
    await w.addBots(homes.slice(3))
    for (const n of homes) {
      await w.writeBotFile(n, codes[n - 1]!)
      await w.addPicture(`B${n - 1}`, big)
    }
    const t = await start(w)
    const answer = await t.worker.request('avatars', { botIds: homes.map(botId) })
    assert.ok(JSON.stringify(answer).length < 1024 * 1024)
    const kinds = Object.values(answer).map((each) => ('missing' in each ? each.missing : 'svg'))
    assert.deepEqual([...new Set(kinds)], ['svg', 'too-big'])
  })

  /** As a page does it. */
  async function whole(t: Awaited<ReturnType<typeof start>>, n: number, code: string): Promise<Uint8Array> {
    let text = ''
    for (let part = 0, parts = 1; part < parts; part++) {
      const answer = await t.worker.request('upload', { bot: botId(n), code, part })
      if ('missing' in answer) throw new Error(answer.missing)
      assert.ok(JSON.stringify(answer).length < 900_000)
      text += answer.png
      parts = answer.parts
    }
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
  }

  test('uploads: twenty bots with 1 MB each all arrive whole, and the worker keeps none', async () => {
    const w = await fresh()
    const numbers = Array.from({ length: 20 }, (_, index) => index + 1)
    await w.addBots(numbers.slice(3))
    const uploads = numbers.map((n) => png({ noise: n }))
    assert.ok(uploads.every((each) => each.length > 1_000_000))
    for (const n of numbers) await w.upload(n, uploads[n - 1]!)
    const t = await start(w)
    const answer = await t.worker.request('avatars', { botIds: numbers.map(botId) })
    assert.deepEqual(answer, Object.fromEntries(numbers.map((n) => [botId(n), { upload: codeOf(uploads[n - 1]!) }])))
    for (const n of numbers) assert.equal(codeOf(await whole(t, n, codeOf(uploads[n - 1]!))), codeOf(uploads[n - 1]!))
    assert.ok(inside(t.backend).every((text) => text.length < 100_000))
  })

  test('an upload that cannot be read says why, and the others do not notice', async () => {
    const w = await fresh()
    const [good, wrong] = [png(), png({ side: 300 })]
    await w.upload(1, good)
    await w.upload(2, wrong)
    await w.upload(3, good, 'aaaaaaaaaaaaaaaa')
    const t = await start(w)
    const ask = (bot: string, code: string, part = 0) => t.worker.request('upload', { bot, code, part })
    assert.deepEqual(await ask(botId(2), codeOf(wrong)), { missing: 'unsafe-picture' })
    assert.deepEqual(await ask(botId(3), 'aaaaaaaaaaaaaaaa'), { missing: 'changed' })
    assert.deepEqual(await ask(botId(1), codeOf(wrong)), { missing: 'changed' })
    assert.deepEqual(await ask(botId(9), codeOf(good)), { missing: 'no-home' })
    assert.deepEqual(await whole(t, 1, codeOf(good)), good)
    for (const [bot, code, part] of [['../x', codeOf(good), 0], [botId(1), '../avatar.png', 0], [botId(1), codeOf(good), -1], [botId(1), codeOf(good), 1]] as const) {
      await assert.rejects(() => ask(bot, code, part))
    }
  })

  test('an upload is asked for before the worker has read the homes: it reads them then', async () => {
    const w = await fresh()
    const t = await start(w)
    await w.addBots([4])
    await w.upload(4, png())
    // Without a page only the workspaces are read, not the homes.
    await t.wait(31)
    assert.deepEqual(await whole(t, 4, codeOf(png())), png())
  })

  test('a page that asks while the picture is being replaced hears of the new one at once', async () => {
    const w = await fresh()
    const [old, next] = [png(), png({ ground: [200, 60, 60, 255] })]
    await w.upload(1, old)
    const t = await start(w)
    await w.upload(1, next)
    const pushed = t.pushes().length
    assert.deepEqual(await t.worker.request('upload', { bot: botId(1), code: codeOf(old), part: 0 }), { missing: 'changed' })
    for (let i = 0; i < 100 && t.pushes().length === pushed; i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.ok(t.pushes().slice(pushed).some((push) => push.what.includes('avatars')))
    assert.deepEqual(await t.worker.request('avatars', { botIds: [botId(1)] }), { [botId(1)]: { upload: codeOf(next) } })
  })
})

/** Every text an object holds, however deep. */
function inside(value: unknown, seen = new Set<unknown>()): string[] {
  if (typeof value === 'string') return [value]
  if (typeof value !== 'object' || value === null || seen.has(value)) return []
  seen.add(value)
  const parts = value instanceof Map ? [...value.entries()].flat() : value instanceof Set ? [...value] : Object.values(value)
  return parts.flatMap((part) => inside(part, seen))
}
