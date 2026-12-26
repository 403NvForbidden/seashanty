// The timeline inside the plugin: the map's own reading says what belongs where.
import { afterEach, assert, describe, test } from 'orca/testing'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SnapshotAnswer, TimelineDay } from '../../src/protocol.ts'
import { boundsOf, dayOf, type Line } from '../../src/timeline/lines.ts'
import { LEAK, projectId, type FakeWorkspace } from '../orca.ts'
import { botId, fresh, homeId, sessionId, start, START, type World } from '../world.ts'
import { FakeOrca } from './fake-orca.ts'

process.env.TZ = 'America/New_York'
const M = 60_000
const DAY = dayOf(START)
const LOCKED = { key: projectId(5), name: 'locked' }
const spaces = (): FakeWorkspace[] => [
  { n: 1, project: 1, owner: 1, sessions: [{ n: 1, state: 'working', name: 'open-name' }] },
  { n: 5, project: 5, projectName: 'locked', owner: 1, sessions: [{ n: 6, name: 'secret-name', state: 'working' }] }
]
/** As the fake map names the workspace. */
const space = (project: number, n: number) => `${projectId(project)}::/Users/${LEAK}/w${n}`

const open: FakeOrca[] = []
afterEach(() => open.splice(0).forEach((db) => db.close()))
async function ready(change: (world: World, db: FakeOrca) => void = () => {}) {
  const w = await fresh()
  w.timeline = true
  w.spaces = spaces()
  w.storage.set('settings', { privateProjects: [LOCKED] })
  const db = await new FakeOrca(join(w.root, 'data')).open()
  open.push(db)
  db.chat(sessionId(1), space(1, 1), 'open-name')
  db.message(sessionId(1), START - 61 * M, 'mail')
  db.turn(sessionId(1), { start: START - 60 * M, end: START - 30 * M })
  db.chat(sessionId(6), space(5, 5), 'secret-name')
  db.turn(sessionId(6), { start: START - 60 * M, end: START - 30 * M })
  db.chat(sessionId(7), homeId(2))
  db.message(sessionId(7), START - 20 * M)
  db.turn(sessionId(7), { start: START - 20 * M, end: START - 10 * M })
  change(w, db)
  const t = await start(w)
  await t.wait(1)
  const day = (which = DAY) => t.worker.request('timeline', { day: which }) as Promise<TimelineDay>
  const text = () => readFile(join(w.root, 'timeline', `${DAY}.jsonl`), 'utf8')
  const kinds = async () => (await text()).trim().split('\n').map((line) => JSON.parse(line) as Line).filter((line) => line.kind !== 'read').map((line) => line.kind)
  return { w, t, db, day, text, kinds }
}

describe('the timeline in the plugin', () => {
  test('one day, by the bots, projects and names of the map', async () => {
    const { day } = await ready()
    const made = await day()
    assert.deepEqual(made.sessions.map(({ key, bot, project, name, work }) => [key, bot, project, name, work / M]), [
      [sessionId(1), botId(1), projectId(1), 'open-name', 30],
      [sessionId(7), botId(2), null, '', 10]
    ])
    assert.deepEqual(made.bots.map(({ id, name, work, chat, mine }) => [id, name, work / M, chat / M, mine / M]), [[botId(1), 'bot 1', 30, 0, 0], [botId(2), 'bot 2', 0, 10, 10]])
    assert.deepEqual(made.private, [{ of: 'project', ...LOCKED, sessions: 1 }])
    assert.deepEqual([made.from, made.to], boundsOf(DAY))
    assert.ok(!/secret-name|LEAK/.test(JSON.stringify(made)))
  })

  test('an item without work to go by: no title when its bot has a workspace in a private project, or a session the owner gave it there', async () => {
    const items = (_: World, db: FakeOrca) => {
      for (const n of [1, 2]) db.botItem(n, botId(n), `title ${n}`, [[START - 9 * M, 'needs_you']])
    }
    const { w, t, day } = await ready(items)
    const titles = async () => (await day()).waiting.items.map(({ title }) => title)
    assert.deepEqual(await titles(), [null, 'title 2'])
    // The project is open for a moment, and the owner gives its session to bot 2.
    await t.worker.request('setSettings', { patch: { privateProjects: [] } })
    await t.wait(11)
    assert.deepEqual(await titles(), ['title 1', 'title 2'])
    await t.worker.request('adjust', { op: 'assign', key: sessionId(6), bot: botId(2) })
    w.spaces[1]!.owner = undefined
    await t.worker.request('setSettings', { patch: { privateProjects: [LOCKED] } })
    await t.wait(11)
    assert.deepEqual((await titles())[1], null)
  })

  test('it looks once a minute with every page closed, and only a page that asks makes it look sooner', async () => {
    const { t, db, text, day } = await ready()
    const reads = async () => (await text()).match(/"kind":"read"/g)!.length
    await t.wait(240)
    assert.equal(await reads(), 5)
    const at = START + 200_000
    db.turn(sessionId(1), { start: at, end: at + 1000 })
    await t.wait(15)
    assert.equal((await day()).sessions.find((session) => session.key === sessionId(1))!.pieces.length, 2)
  })

  test('a wrong day is refused, and without a timeline the request says so', async () => {
    const { day } = await ready()
    for (const bad of ['', '../x', '2026-02-30', 5, null]) await assert.rejects(day(bad as string), (error: unknown) => (error as { code?: string }).code === 'invalid_params')
    const t = await start(await fresh())
    await assert.rejects(t.worker.request('timeline', { day: DAY }), (error: unknown) => (error as { code?: string }).code === 'unavailable')
  })

  test('a project made private in the gear leaves the files, and its number stays', async () => {
    const { t, day, text, kinds, w } = await ready()
    assert.match(await text(), /open-name/)
    await t.worker.request('setSettings', { patch: { privateProjects: [LOCKED, { key: projectId(1), name: 'project 1' }] } })
    await t.settle()
    assert.ok(!/open-name/.test(await text()))
    assert.deepEqual((await kinds()).sort(), ['private', 'private', 'turn'])
    await t.wait(70)
    const made = await day()
    assert.deepEqual(made.private.map(({ sessions }) => sessions), [1, 1])
    assert.deepEqual(made.sessions.map(({ key }) => key), [sessionId(7)])
    // Open again: Orca still has it.
    await t.worker.request('setSettings', { patch: { privateProjects: [LOCKED] } })
    await t.wait(70)
    assert.match(await text(), /open-name/)
    assert.ok(!/open-name|secret-name|LEAK/.test(JSON.stringify([...w.storage]) + t.worker.logs.join()))
  })

  test('settings that cannot be read: nothing is read or written, because nobody knows what is private', async () => {
    const { t, w } = await ready((world) => world.storage.set('settings', 'broken'))
    await t.wait(130)
    assert.deepEqual((await readdir(w.root)).filter((name) => name === 'timeline'), [])
  })

  test('about.json is damaged, and the owner\'s changes cannot be read: they say what is private too, so it waits', async () => {
    const { t, w, day } = await ready((world) => world.storage.set('adjustments', 'broken'))
    const file = (name: string) => join(w.root, 'timeline', name)
    await mkdir(file(''), { recursive: true })
    await writeFile(file('about.json'), '')
    await assert.rejects(day())
    await t.wait(130)
    assert.equal(await readFile(file('about.json'), 'utf8'), '')
    assert.deepEqual((await readdir(file(''))).filter((name) => name.includes('damaged') || name.endsWith('.jsonl')), [])
    await t.worker.deactivate()
    w.storage.delete('adjustments')
    const again = await start(w)
    await again.wait(1)
    assert.match(await readFile(file('about.json'), 'utf8'), new RegExp(LOCKED.key))
  })

  test('a terminal agent in a private workspace, its transcript in a folder of an open one: also when the map forgets it', async () => {
    const { w, t, day, text } = await ready((world, db) => {
      world.spaces[1]!.sessions!.push({ n: 9, name: 'private-terminal', state: 'working' })
      db.terminal(sessionId(9), `/Users/${LEAK}/w1`, [[START - 50 * M, 'user'], [START - 45 * M, 'assistant']])
    })
    for (const seconds of [0, 100]) {
      await t.wait(seconds)
      assert.deepEqual((await day()).sessions.map(({ key }) => key), [sessionId(1), sessionId(7)])
      assert.ok(!(await text()).includes(sessionId(9)))
      w.spaces[1]!.sessions!.pop()
    }
  })

  test('a bot that is responsible for a private project only is private as a whole, until it has an open one', async () => {
    const { t, db, day, text } = await ready()
    db.botItem(1, botId(2), 'secret-title', [[START - 9 * M, 'needs_you']])
    const change = async (op: 'duty' | 'offDuty', project: number) => {
      await t.worker.request('adjust', { op, key: projectId(project), bot: botId(2) })
      await t.wait(70)
    }
    await change('duty', 5)
    assert.ok(!(await text()).includes(sessionId(7)))
    const made = await day()
    assert.deepEqual(made.private.map(({ of, key, sessions }) => [of, key, sessions]).sort(), [['bot', botId(2), 1], ['project', projectId(5), 1]])
    assert.deepEqual([made.sessions.map(({ key }) => key), made.waiting.items], [[sessionId(1)], []])
    await change('duty', 1)
    assert.ok((await text()).includes(sessionId(7)))
    const both = await day()
    assert.deepEqual([both.sessions.length, both.waiting.items.map(({ title }) => title)], [2, [null]])
    // Its open project becomes private: so does the bot.
    await t.worker.request('setSettings', { patch: { privateProjects: [LOCKED, { key: projectId(1), name: 'project 1' }] } })
    await t.wait(70)
    assert.ok(!(await text()).includes(sessionId(7)))
  })

  test("a terminal agent in a private bot's home, its transcript in the folder of an open project", async () => {
    const { w, t, text } = await ready((world, db) => {
      world.spaces.push({ n: 2, project: 90, kind: 'folder-workspace', botHome: true, sessions: [{ n: 9 }] })
      world.storage.set('adjustments', { version: 1, owners: {}, hidden: {}, pinned: {}, duty: { [`${projectId(5)}|${botId(2)}`]: { value: true, version: 1 } } })
      db.terminal(sessionId(9), `/Users/${LEAK}/w1`, [[START - 50 * M, 'user'], [START - 45 * M, 'assistant']])
    })
    w.spaces.at(-1)!.sessions = []
    await t.wait(70)
    assert.ok(!(await text()).includes(sessionId(9)))
    assert.match(await text(), new RegExp(`"sessions":2,"bot":"${botId(2)}"`))
    await start(w).then((again) => again.wait(70))
    assert.ok(!(await text()).includes(sessionId(9)))
  })

  test('the switch in the gear: off keeps nothing new, and only then the old times can be deleted', async () => {
    const { w, t, db, day, text } = await ready()
    const code = (wanted: string) => (error: unknown) => (error as { code?: string }).code === wanted
    await assert.rejects(t.worker.request('forgetTimes'), code('invalid_params'))
    await t.worker.request('setSettings', { patch: { times: 'off' } })
    const before = await text()
    db.turn(sessionId(1), { start: w.now, end: w.now + 1000 })
    await t.wait(130)
    assert.equal(await text(), before)
    const made = await day()
    assert.deepEqual([made.keeping, made.sessions.length], [false, 2])
    await t.worker.request('forgetTimes')
    assert.ok(!(await readdir(w.root)).includes('timeline'))
    assert.deepEqual((await day()).sessions, [])
    // And it stays off after a restart.
    const again = await start(w)
    await again.wait(70)
    assert.ok(!(await readdir(w.root)).includes('timeline'))
  })

  // Until 0.1.2 each of these answers was news, and the news made the page ask again: hundreds of commands a minute.
  const cannotBePlaced: [string, (world: World) => void, (world: World, t: Awaited<ReturnType<typeof start>>) => unknown][] = [
    ['the owner\'s changes cannot be read', (world) => world.storage.set('adjustments', 'broken'), (_, t) => t.worker.request('reset')],
    ['the homes of the bots cannot be listed', (world) => (world.homesFail = true), (world) => (world.homesFail = false)],
    ['Orca has no workspace', (world) => [world.spaces, world.rows, world.bots] = [[], [], []], (world) => (world.spaces = spaces())]
  ]
  for (const [why, breaks, repairs] of cannotBePlaced) {
    test(`${why}: a page with the timeline asks once for each news, and that makes no news`, async () => {
      const { w, t, day } = await ready(breaks)
      /** Two pages: each asks for its day when it hears of another version. Stops after a while, to fail and not to hang. */
      let heard = t.worker.posts.length
      const follow = async () => {
        let rounds = 0
        for (; t.worker.posts.length > heard && rounds < 20; rounds++) {
          heard = t.worker.posts.length
          await Promise.all([day(), day()]).catch(() => undefined)
          await t.settle()
        }
        return rounds
      }
      await t.hello()
      await day().catch(() => undefined)
      const before = w.commands.length
      assert.ok(await follow() < 4)
      assert.ok(w.commands.length - before <= 1 + 1 + w.bots.length, 'no more than one read of everything')
      const quiet = w.commands.length
      await Promise.all([day(), day()]).catch(() => undefined)
      assert.equal(w.commands.length, quiet, 'asked again, and the clock stood still')

      const minute = w.commands.length
      await t.wait(60, async () => {
        await t.hello()
        await follow()
      })
      assert.ok(w.commands.length - minute <= 7 + 2 * (1 + w.bots.length), 'the rhythm of any open page')

      await repairs(w, t)
      await t.wait(11, async () => {
        await t.hello()
        await follow()
      })
      assert.deepEqual((await day()).private, [{ of: 'project', ...LOCKED, sessions: 1 }])
      assert.ok((await day()).sessions.some((session) => session.name === 'open-name'))
      assert.ok(!/secret-name/.test(JSON.stringify(await day())))
    })
  }

  test('the homes can be listed again: the page has the whole day at its next question, not only with the next list of the bots', async () => {
    const { w, t, day } = await ready((world) => (world.homesFail = true))
    let heard = -1
    /** Of the bots' own chats: whose home is whose is what is missing. */
    let chats: string[] = []
    const live = (seconds: number) => t.wait(seconds, async () => {
      await t.hello()
      if (t.worker.posts.length === heard) return
      heard = t.worker.posts.length
      chats = (await day()).sessions.flatMap(({ key, project }) => (project === null ? [key] : []))
    })
    await live(25)
    assert.deepEqual(chats, [])
    w.homesFail = false
    await live(15)
    assert.deepEqual(chats, [sessionId(7)])
  })

  test('asked for while Orca is read for the first time: the answer waits for it', async () => {
    const { t, day } = await ready((world) => Object.assign(world, { takes: 2_000, listTakes: 3_000 }))
    assert.ok((await t.during(day())).sessions.some((session) => session.name === 'open-name'))
  })

  test("a bot that is new gets its home found, with every page closed", async () => {
    const { w, t, db, day } = await ready()
    await w.addBots([4])
    db.chat(sessionId(8), homeId(4))
    db.turn(sessionId(8), { start: w.now, end: w.now + 1000 })
    await t.wait(130)
    assert.ok((await day()).sessions.some((session) => session.bot === botId(4)))
  })

  test('an item taken out of the timeline: kept, told to every page, and back when it asks again later', async () => {
    const { w, t, db, day } = await ready((_, each) => each.botItem(7, botId(1), 'made-up title', [[START - 90 * M, 'needs_you']]))
    const [item] = (await day()).waiting.items
    assert.deepEqual([item!.item, item!.since, item!.ignored], [7, START - 90 * M, undefined])
    const { version } = t.worker.posts.at(-1)!.payload as { version: number }
    await t.worker.request('ignore', { item: 7, since: START - 90 * M, on: true })
    const post = t.worker.posts.at(-1)!.payload as { version: number; what: string[] }
    assert.ok(post.version > version && post.what.includes('snapshot'))
    assert.deepEqual(w.storage.get('ignored'), [[7, START - 90 * M]])
    const after = await day()
    assert.equal(after.waiting.items[0]!.ignored, START - 90 * M)
    assert.equal(after.waiting.steps.at(-1)!.count, 1, 'the worker goes on counting it')
    // It left, and asks again: the page compares the start with what was ignored.
    db.botItem(7, botId(1), 'made-up title', [[w.now, 'done'], [w.now + M, 'needs_you']])
    await t.wait(180)
    const again = (await day()).waiting.items[0]!
    assert.ok(again.since > again.ignored!)
    await t.worker.request('ignore', { item: 7, since: again.since, on: false })
    assert.equal((await day()).waiting.items[0]!.ignored, undefined)
    for (const wrong of [{}, { item: 7, since: 1 }, { item: -1, since: 1, on: true }, { item: 7, since: 'x', on: true }]) await assert.rejects(t.worker.request('ignore', wrong as never), (error: unknown) => (error as { code?: string }).code === 'invalid_params')
  })
  test('what was ignored goes with the times, and with a bot or project that becomes private', async () => {
    const items = (_: World, each: FakeOrca) => {
      each.botItem(7, botId(1), 'one', [[START - 90 * M, 'needs_you']])
      each.botItem(8, botId(2), 'two', [[START - 80 * M, 'needs_you']])
      each.botItem(9, botId(2), 'three', [[START - 70 * M, 'needs_you']], ['d-9'])
      each.dispatch('d-9', { session: sessionId(1), creator: sessionId(7), workspace: space(1, 1), out: START - 60 * M, back: START - 30 * M })
    }
    const ready3 = async () => {
      const made = await ready(items)
      await made.day()
      // One of long ago: nobody can say any more whose it was.
      for (const item of [7, 8, 9, 77]) await made.t.worker.request('ignore', { item, since: START - 60 * M, on: true })
      return { ...made, kept: () => ((made.w.storage.get('ignored') ?? []) as [number, number][]).map(([item]) => item) }
    }
    const times = await ready3()
    await times.t.worker.request('setSettings', { patch: { times: 'off' } })
    assert.deepEqual(times.kept(), [7, 8, 9, 77])
    await times.t.worker.request('forgetTimes')
    assert.deepEqual(times.kept(), [])
    const project = await ready3()
    await project.t.worker.request('setSettings', { patch: { privateProjects: [LOCKED, { key: projectId(1), name: 'one' }] } })
    assert.deepEqual(project.kept(), [7, 8])
    const bot = await ready3()
    await bot.t.worker.request('adjust', { op: 'duty', key: projectId(5), bot: botId(1) })
    assert.deepEqual(bot.kept(), [8, 9])
    // Open again: nothing more has to go.
    await bot.t.worker.request('adjust', { op: 'offDuty', key: projectId(5), bot: botId(1) })
    assert.deepEqual(bot.kept(), [8, 9])
  })
  test('a write that fails while the times are deleted: the next try finds what is left', async () => {
    const { w, t, day } = await ready((_, db) => db.botItem(8, botId(1), 'x', [[START - 90 * M, 'needs_you']]))
    await day()
    await t.worker.request('ignore', { item: 8, since: START - 90 * M, on: true })
    await t.worker.request('setSettings', { patch: { times: 'off' } })
    ;[w.storageFails, w.failingKey] = ['set', 'ignored']
    await assert.rejects(t.worker.request('forgetTimes'))
    w.storageFails = null
    await t.worker.request('forgetTimes')
    assert.deepEqual(w.storage.get('ignored'), [])
  })
  test('a bot whose open project is gone from Orca: the page and the worker say the same of it', async () => {
    const { w, t, day } = await ready()
    for (const project of [5, 1]) await t.worker.request('adjust', { op: 'duty', key: projectId(project), bot: botId(1) })
    const both = async () => {
      const { snapshot } = (await t.worker.request('snapshot')) as SnapshotAnswer
      return [snapshot.bots.find(({ id }) => id === botId(1))!.private, (await day()).private.some(({ key }) => key === botId(1))]
    }
    assert.deepEqual(await both(), [false, false])
    w.spaces = w.spaces.filter(({ project }) => project !== 1)
    await t.wait(31)
    assert.deepEqual(await both(), [false, false])
    const goneOf = async () => ((await t.worker.request('snapshot')) as SnapshotAnswer).snapshot.bots.find(({ id }) => id === botId(1))!.gone
    assert.deepEqual(await goneOf(), [{ key: projectId(1), private: false }])
    await t.worker.request('adjust', { op: 'offDuty', key: projectId(1), bot: botId(1) })
    assert.equal((await both())[0], true)
    assert.deepEqual(await goneOf(), [])
  })
  test('what was ignored is there after a restart, and what is damaged is only shown again', async () => {
    for (const [stored, ignored] of [[[[7, START - 90 * M]], START - 90 * M], [{ 7: 1 }, undefined], [[[7, 'x'], 3], undefined]] as const) {
      const { day } = await ready((w, db) => {
        w.storage.set('ignored', stored)
        db.botItem(7, botId(1), 'made-up title', [[START - 90 * M, 'needs_you']])
      })
      assert.equal((await day()).waiting.items[0]!.ignored, ignored)
    }
  })
  test('the first day there is anything of, and when a session was closed', async () => {
    const { day } = await ready((_, db) => {
      db.turn(sessionId(1), { start: START - 50 * 60 * M, end: START - 49 * 60 * M })
      db.dispatch('d-1', { session: sessionId(1), creator: sessionId(7), workspace: space(1, 1), out: START - 60 * M, back: START - 30 * M })
      db.released('d-1', START - 29 * M)
    })
    const made = await day()
    assert.equal(made.first, dayOf(START - 50 * 60 * M))
    assert.equal(made.sessions.find(({ key }) => key === sessionId(1))!.dispatches[0]!.closed, Math.floor((START - 29 * M) / 1000) * 1000)
  })
  test('without the table that says so, everything else of the work handed out is still there', async () => {
    const { day } = await ready((_, db) => {
      db.dispatch('d-1', { session: sessionId(1), creator: sessionId(7), workspace: space(1, 1), out: START - 60 * M, back: START - 30 * M })
      db.run('mail', 'DROP TABLE worker_terminal_resources')
    })
    const made = await day()
    assert.deepEqual([made.off, made.sessions.find(({ key }) => key === sessionId(1))!.dispatches.map(({ closed }) => closed)], [[], [undefined]])
  })
  test('the file to take in comes from storage', async () => {
    const { t } = await ready((world) => world.storage.set('timeline', { import: '/nowhere/turns.jsonl' }))
    await t.wait(130)
    assert.deepEqual(t.worker.logs, ['timeline-import-not-read'])
  })
})
