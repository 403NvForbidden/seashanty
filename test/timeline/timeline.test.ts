// The whole of it on made-up databases: a clock the test moves, a map the test knows, real files.
import { afterEach, assert, describe, test } from 'orca/testing'
import { appendFile, chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { TimelineDay } from '../../src/protocol.ts'
import { boundsOf, moveDay, dayOf, type Line, type TurnLine } from '../../src/timeline/lines.ts'
import { loadSqlite, type Sqlite } from '../../src/timeline/sqlite.ts'
import type { Append } from '../../src/timeline/store.ts'
import { parseOptions, Timeline, type Known } from '../../src/timeline/timeline.ts'
import { hashOf } from '../../src/read.ts'
import { botId, LEAK, projectId, sessionId } from '../orca.ts'
import { tempFolder } from '../world.ts'
import { FakeOrca } from './fake-orca.ts'

process.env.TZ = 'America/New_York'
const DAY = '2026-12-24'
const M = 60_000
const at = (hour: number, minute = 0, day = DAY) => boundsOf(day)[0] + (hour * 60 + minute) * M
const [s1, s2, s3, s4] = [1, 2, 3, 4].map(sessionId) as [string, string, string, string]
const space = (project: number, n = 1) => `${projectId(project)}::/Users/${LEAK}/p${project}/w${n}`
const HOME = `folder:${LEAK}-home`
const SECRET_HOME = `folder:${LEAK}-secret-home`
const pathOf = (workspace: string) => workspace.split('::')[1]!
const [OPEN, SECRET] = [projectId(1), projectId(5)]

const open: { close(): void }[] = []
const running: Timeline[] = []
afterEach(async () => {
  for (const timeline of running.splice(0)) await timeline.stop()
  for (const each of open.splice(0)) each.close()
})

/** Bot 1 lives in HOME and owns the workspaces of project 1; project 5 is private, and bot 4 only for it. */
class Map1 {
  locked = new Map([[SECRET, 'locked']])
  projects = new Map([[OPEN, 'one'], [projectId(2), 'two']])
  lockedBots = new Map([[botId(4), 'bot 4']])
  sessions = new Map<string, { name: string; agent: string; bot: string | null }>()
  /** By session, private ones too. */
  places = new Map<string, string>()
  spaces = [space(1), space(2), space(5)]
  chosen: Record<string, string> = {}
  gone = new Set<string>()
  near = new Map<string, Set<string>>()
  isSure = true
  secretSessions = () => [...this.places].flatMap(([session, workspace]) => (workspace === SECRET_HOME || this.locked.has(workspace.split('::')[0]!) ? [hashOf(session)] : []))
  known = (): Known => ({
    isSure: this.isSure,
    secretSessions: this.secretSessions(),
    placeOf: (workspace) => {
      if (workspace === HOME) return { project: null, bot: botId(1) }
      if (workspace === SECRET_HOME) return { project: null, bot: botId(4) }
      const project = workspace.split('::')[0]!
      return this.projects.has(project) || this.locked.has(project) ? { project, bot: this.gone.has(workspace) ? undefined : project === OPEN ? botId(1) : null } : null
    },
    workspaceOf: (session) => this.places.get(session) ?? null,
    folderOf: (folder) => {
      const found = this.spaces.find((each) => folder === pathOf(each) || folder.startsWith(`${pathOf(each)}/`))
      return found ? { workspace: found, exact: folder === pathOf(found) } : null
    },
    bots: new Map([[botId(1), 'bot 1']]), projects: this.projects, locked: this.locked, lockedBots: this.lockedBots, discreet: new Set([botId(3), botId(4)]), near: this.near,
    sessions: this.sessions, chosen: (session) => this.chosen[session] ?? null
  })
}

async function make({ now = at(12), orca, folder, write, sqlite = loadSqlite }: { now?: number; orca?: FakeOrca; folder?: string; write?: Append; sqlite?: typeof loadSqlite } = {}) {
  const root = await tempFolder()
  const db = orca ?? (await new FakeOrca(join(root, 'orca')).open())
  if (!orca) open.push(db)
  const clock = { now, up: 0 }
  const logs: string[] = []
  const map = new Map1()
  const files = folder ?? join(root, 'timeline')
  const timeline = new Timeline({ folder: files, orca: db.folder, now: () => clock.now, elapsed: () => clock.up, log: (code) => logs.push(code), sqlite, write })
  running.push(timeline)
  /** Lets a minute go by, and looks. */
  const look = async (ms = M) => {
    clock.now += ms
    clock.up += ms
    timeline.tick(map.known)
    await timeline.settled()
  }
  const lines = async (day = DAY): Promise<Line[]> => {
    const text = await readFile(join(files, `${day}.jsonl`), 'utf8').catch(() => '')
    return text.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Line)
  }
  const turns = async (day = DAY) => (await lines(day)).filter((line): line is TurnLine => line.kind === 'turn')
  return { db, clock, logs, map, timeline, look, lines, turns, folder: files, day: (day = DAY) => timeline.day(day, map.known()) }
}
/** Orca started the plugin again: the same files and the same map. */
async function restarted(t: Awaited<ReturnType<typeof make>>) {
  await t.timeline.stop()
  const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
  Object.assign(again.map, { locked: t.map.locked, projects: t.map.projects, lockedBots: t.map.lockedBots, places: t.map.places, gone: t.map.gone })
  await again.look()
  return again
}
/** What a file has besides the minutes it was read in. */
const kindsOf = async (t: { lines: () => Promise<Line[]> }) => (await t.lines()).flatMap((line) => (line.kind === 'read' ? [] : [line.kind]))
const spans = (day: TimelineDay) => day.sessions.map(({ key, pieces }) => [key, ...pieces.map(({ a, b }) => [(a - day.from) / M, (b - day.from) / M])])

describe('chats', () => {
  test('the first look takes in everything, later ones what is new, and nothing twice', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.message(s1, at(9), 'mail')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    t.db.chat(s2, HOME)
    t.db.message(s2, at(8, 59))
    t.db.turn(s2, { start: at(9), end: at(9, 5) })
    t.db.turn(s1, { start: at(10, 0, '2026-12-20'), end: at(11, 0, '2026-12-20') })
    await t.look()
    const [first, chat] = await t.turns()
    assert.deepEqual(first, {
      v: 1, kind: 'turn', session: s1, bot: botId(1), project: OPEN, projectName: 'one', name: 'name of 01', agent: 'claude', start: at(9), exact: true, by: 'mail', end: at(9, 30)
    })
    // The picture counts messages only in the bots' own chats.
    assert.deepEqual([chat!.project, chat!.bot, chat!.by, chat!.name, chat!.messages], [null, botId(1), 'owner', undefined, { owner: 1 }])
    assert.equal((await t.turns('2026-12-20')).length, 1)
    t.db.turn(s1, { start: at(12), end: at(12, 1) })
    await t.look()
    await t.look()
    assert.equal((await t.turns()).length, 3)
    assert.equal((await t.lines()).filter((line) => line.kind === 'read').length, 3)
    // After a restart it reads all of it again.
    await t.timeline.stop()
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await again.look()
    assert.equal((await again.turns()).length, 3)
    assert.deepEqual(again.logs, [])
  })

  test('who a turn answers', async () => {
    const t = await make()
    t.db.chat(s2, HOME)
    const kinds = ['owner', 'mail', 'schedule', 'command', 'other'] as const
    kinds.forEach((by, n) => {
      t.db.message(s2, at(8 + n), by)
      t.db.turn(s2, { start: at(8 + n) + 1000, end: at(8 + n, 10) })
    })
    // The owner writes while it runs: from then on it is for him.
    t.db.message(s2, at(14), 'mail')
    t.db.message(s2, at(14, 5), 'owner')
    t.db.turn(s2, { start: at(14), end: at(14, 10) })
    // Too long ago to have opened this one.
    t.db.message(s2, at(15), 'owner')
    t.db.turn(s2, { start: at(15, 5), end: at(15, 10) })
    t.clock.now = at(16)
    await t.look()
    assert.deepEqual((await t.turns()).map(({ by }) => by), [...kinds, 'owner', 'other'])
    assert.deepEqual((await t.turns())[5]!.messages, { mail: 1, owner: 1 })
  })

  test('a running turn is only in the answer, and gets one line when it is over', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    const item = t.db.turn(s1, { start: at(11, 50), end: null })
    await t.look()
    assert.deepEqual(await t.turns(), [])
    const [session] = (await t.day()).sessions
    assert.deepEqual(session!.pieces, [{ a: at(11, 50), b: t.clock.now, by: 'other', exact: true, running: true }])
    // Shorter ones after it do not hide it.
    t.db.turn(s1, { start: at(12), end: at(12, 1) })
    await t.look()
    t.db.finish(s1, item, at(12, 2))
    await t.look()
    assert.deepEqual((await t.turns()).map(({ start }) => start), [at(12), at(11, 50)])
    assert.ok(!(await t.day()).sessions[0]!.pieces.some((piece) => piece.running))
  })

  test('an interrupted turn ends at its last sign, not when Orca started again', async () => {
    const t = await make({ now: at(40) })
    t.db.chat(s1, space(1))
    const item = t.db.turn(s1, { start: at(9), end: at(34), state: 'interrupted' })
    for (const minute of [5, 12, 20, 60]) t.db.sign(s1, item, at(9, minute))
    const soon = t.db.turn(s1, { start: at(36), end: at(36, 10), state: 'interrupted' })
    t.db.sign(s1, soon, at(36, 1))
    await t.look()
    assert.deepEqual((await t.turns()).map(({ end }) => end), [at(9, 20)])
    assert.deepEqual((await t.turns('2026-12-25')).map(({ end }) => end), [at(36, 10)])
  })

  test('over midnight it stands in both files with its true times', async () => {
    const t = await make({ now: at(25) })
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(23, 30), end: at(24, 15) })
    await t.look()
    assert.deepEqual(await t.turns(), await t.turns('2026-12-25'))
    assert.deepEqual([spans(await t.day()), spans(await t.day('2026-12-25'))], [[[s1, [1410, 1440]]], [[s1, [0, 15]]]])
  })

  test('a day of 23 and one of 25 hours', async () => {
    const t = await make({ now: at(12, 0, '2027-11-08') })
    t.db.chat(s1, space(1))
    const [from, to] = boundsOf('2027-11-07')
    t.db.turn(s1, { start: from, end: from + 30 * M })
    t.db.turn(s1, { start: to - 30 * M, end: to })
    await t.look()
    assert.deepEqual(spans(await t.day('2027-11-07')), [[s1, [0, 30], [1470, 1500]]])
    assert.equal((await t.turns('2027-11-08')).length, 0)
  })

  test('questions to the owner are cut out, an open one stands', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.question(s1, at(9, 10), at(9, 40))
    t.db.turn(s1, { start: at(9), end: at(10) })
    t.db.turn(s1, { start: at(11), end: null })
    t.db.question(s1, at(11, 30), null)
    await t.look()
    assert.deepEqual((await t.turns())[0]!.waits, [[at(9, 10), at(9, 40)]])
    const [session] = (await t.day()).sessions
    assert.deepEqual(session!.asks, [[at(9, 10), at(9, 40)], [at(11, 30), null]])
    assert.deepEqual(session!.pieces.map(({ a, b }) => [a, b]), [[at(9), at(9, 10)], [at(9, 40), at(10)], [at(11), at(11, 30)]])
  })

  test('a session deleted in Orca keeps its times and its name; what it was doing ends there', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.message(s1, at(8), 'mail')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    t.db.turn(s1, { start: at(12), end: null })
    await t.look()
    t.db.forget(s1)
    t.map.gone.add(space(1))
    await t.look()
    await t.look()
    const [session] = (await t.day()).sessions
    assert.deepEqual([session!.name, session!.bot, session!.project], ['name of 01', botId(1), OPEN])
    assert.deepEqual(session!.pieces.map(({ a, b, exact }) => [a, b, exact]), [[at(9), at(9, 30), true], [at(12), at(12, 1), false]])
    // And from the files alone.
    await t.timeline.stop()
    const later = await make({ folder: t.folder, now: at(36) })
    assert.deepEqual((await later.day()).sessions[0]!.pieces.length, 2)
  })

  test('a name that comes later is kept too', async () => {
    const t = await make()
    t.db.chat(s1, space(1), '')
    t.db.message(s1, at(8), 'mail')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    // Nothing else is new in the chat: the map says that it has a name.
    t.db.rename(s1, 'the name')
    t.map.sessions.set(s1, { name: 'the name', agent: 'claude', bot: botId(1) })
    await t.look()
    await t.look()
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'name'), [{ v: 1, kind: 'name', session: s1, project: OPEN, name: 'the name' }])
    t.map.sessions.clear()
    assert.equal((await t.day()).sessions[0]!.name, 'the name')
  })

  test('whose a workspace was that is gone: the bot whose chat had it made', async () => {
    const t = await make()
    t.map.gone.add(space(2))
    t.db.chat(s2, HOME)
    t.db.chat(s1, space(2))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    t.db.dispatch('ctx-1', { session: s1, creator: s2, workspace: space(2), out: at(9), back: at(9, 30), made: true })
    await t.look()
    assert.equal((await t.turns())[0]!.bot, botId(1))
    t.map.chosen[s1] = botId(2)
    assert.equal((await t.day()).sessions[0]!.bot, botId(2))
  })

  test('a chat somewhere nobody knows waits until somebody does', async () => {
    const t = await make()
    t.map.projects.delete(projectId(2))
    t.db.chat(s1, space(2))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    assert.deepEqual(await t.turns(), [])
    t.map.projects.set(projectId(2), 'two')
    await t.look()
    assert.equal((await t.turns()).length, 1)
  })
})

describe('agents in a terminal', () => {
  test('from message to message, as an estimate; written when the next one is too late', async () => {
    const t = await make()
    const folder = space(1).split('::')[1]!
    t.db.terminal(s3, folder, [
      [at(9), 'user'], [at(9, 5), 'assistant'], [at(9, 15), 'assistant'], [at(10), 'user'], [at(10, 1), 'assistant'], [at(10, 40), 'assistant'], [at(11, 55), 'user'], [at(11, 59), 'assistant']
    ])
    await t.look()
    assert.deepEqual((await t.turns()).map(({ start, end, exact, by }) => [start, end, exact, by]), [[at(9), at(9, 15), false, 'other'], [at(10), at(10, 1), false, 'other']])
    assert.equal((await t.day()).sessions[0]!.pieces.at(-1)!.a, at(11, 55))
    t.db.terminal(s3, folder, [[at(12, 1), 'assistant']])
    await t.look()
    assert.equal((await t.turns()).length, 2)
    for (let n = 0; n < 17; n++) await t.look()
    assert.deepEqual((await t.turns()).map(({ end }) => end).at(-1), at(12, 1))
    assert.equal((await t.turns()).length, 3)
  })

  test('one that Orca did not start, and one that became a chat, are left out', async () => {
    const t = await make()
    const folder = space(1).split('::')[1]!
    t.db.terminal(s3, folder, [[at(9), 'user'], [at(9, 5), 'assistant']])
    t.db.run('links', 'DELETE FROM provider_links')
    t.db.terminal(s4, folder, [[at(9), 'user'], [at(9, 5), 'assistant']])
    t.db.chat(s1, space(1))
    t.db.run('chats', 'UPDATE agent_session_records SET adopted_native_id = ?', `provider-${s4}`)
    await t.look()
    assert.deepEqual(await t.turns(), [])
  })
})

describe('work handed out, and what waits', () => {
  test('out and in, again, with the questions between; and only for projects that may be shown', async () => {
    const t = await make()
    t.db.chat(s2, HOME)
    t.db.chat(s1, space(1))
    t.db.dispatch('ctx-1', { session: s1, creator: s2, workspace: space(1), out: at(9), back: at(10) })
    t.db.thread('ctx-1', at(9, 10), at(9, 20))
    t.db.dispatch('ctx-2', { session: s1, creator: s2, workspace: space(1), out: at(11), follows: 'ctx-1' })
    t.db.dispatch('ctx-3', { session: s4, creator: s2, workspace: space(5), out: at(9), back: at(10) })
    await t.look()
    const [session] = (await t.day()).sessions
    assert.deepEqual(session!.dispatches, [
      { bot: botId(1), out: at(9), back: at(10), ok: true, again: false, asks: [[at(9, 10), at(9, 20)]] },
      { bot: botId(1), out: at(11), back: null, ok: true, again: true, asks: [] }
    ])
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'dispatch').map((line) => line.id), ['ctx-1'])
    t.db.dispatch('ctx-2', { session: s1, creator: s2, workspace: space(1), out: at(11), back: at(12), follows: 'ctx-1' })
    await t.look()
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'dispatch').map((line) => line.id), ['ctx-1', 'ctx-2'])
  })

  test('needs-you from status to status, over days, and titles only where nothing private is in them', async () => {
    const t = await make()
    t.db.botItem(1, botId(1), `call @somebody back`, [[at(-20), 'working'], [at(-19), 'needs_you'], [at(1), 'needs_you'], [at(3), 'done']])
    t.db.botItem(2, botId(1), 'secret-title', [[at(8), 'needs_you']], ['ctx-3'])
    t.db.botItem(3, botId(3), 'secret-title', [[at(9), 'needs_you']])
    t.db.dispatch('ctx-3', { session: s4, creator: s2, workspace: space(5), out: at(9), back: at(10) })
    await t.look()
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'wait'), [{ v: 1, kind: 'wait', item: 1, bot: botId(1), start: at(-19), end: at(3) }])
    assert.equal((await t.lines('2026-12-23')).filter((line) => line.kind === 'wait').length, 1)
    const { waiting } = await t.day()
    assert.deepEqual(waiting.items.map(({ item, title, spans, since }) => [item, title, spans[0]![1], since]), [
      [1, 'call … back', at(3), at(-19)], [3, null, null, at(9)]
    ])
    const files = await Promise.all((await readdir(t.folder)).filter((name) => name.endsWith('.jsonl')).map((name) => readFile(join(t.folder, name), 'utf8')))
    assert.ok(!files.join().includes('call'), 'titles are not stored')
  })
  describe('an item without work to go by, of a bot that has, or had, something in a private project', () => {
    const titleOf = async (t: Awaited<ReturnType<typeof make>>) => (await t.day()).waiting.items.map(({ item, title }) => [item, title])
    const make1 = async () => {
      const t = await make()
      t.db.chat(s2, HOME)
      t.db.botItem(1, botId(1), 'about the plan', [[at(8), 'needs_you']])
      t.db.dispatch('ctx-open', { session: s1, creator: s2, workspace: space(1), out: at(9), back: at(10) })
      t.db.botItem(2, botId(1), 'about open work', [[at(9), 'needs_you']], ['ctx-open'])
      return t
    }
    const hidden = [[1, null], [2, 'about open work']]
    test('nothing there: both titles', async () => {
      const t = await make1()
      await t.look()
      assert.deepEqual(await titleOf(t), [[1, 'about the plan'], [2, 'about open work']])
    })
    test('the map has a session or a workspace of it there; and still after it is gone and the plugin was started again', async () => {
      const t = await make1()
      t.map.near.set(SECRET, new Set([botId(1)]))
      assert.deepEqual(await titleOf(t), hidden, 'at once, before the first look')
      await t.look()
      t.map.near.clear()
      await t.look()
      assert.deepEqual(await titleOf(t), hidden)
      const again = await restarted(t)
      assert.deepEqual(await titleOf(again), hidden)
      // The project is open again: there is nothing to hide.
      again.map.locked.delete(SECRET)
      again.map.projects.set(SECRET, 'five')
      await again.timeline.setLocked(again.map.known(), [SECRET])
      await again.look()
      assert.deepEqual(await titleOf(again), [[1, 'about the plan'], [2, 'about open work']])
      assert.deepEqual((JSON.parse(await readFile(join(again.folder, 'about.json'), 'utf8')) as { near: object }).near, {})
    })
    test('it handed work out to it, or had a workspace made there, by Orca\'s records alone', async () => {
      for (const made of [false, true]) {
        const t = await make1()
        t.db.dispatch('ctx-secret', { session: s4, creator: s2, workspace: space(5), out: at(9), back: at(10), made })
        if (made) t.db.chat(s4, space(5))
        await t.look()
        assert.deepEqual(await titleOf(t), hidden)
      }
    })
    test('it handed work out to it, Orca has no record of that any more, and the plugin was started again', async () => {
      const t = await make1()
      t.db.dispatch('ctx-secret', { session: s4, creator: s2, workspace: space(5), out: at(9), back: at(10) })
      await t.look()
      t.db.run('mail', "DELETE FROM dispatch_contexts WHERE id = 'ctx-secret'")
      assert.deepEqual(await titleOf(await restarted(t)), hidden)
    })
    test('it worked in a project before that became private: the files say so, and Orca does not any more', async () => {
      const t = await make1()
      t.db.chat(s1, space(1))
      t.db.turn(s1, { start: at(9), end: at(9, 30) })
      await t.look()
      t.db.forget(s1)
      t.map.locked.set(OPEN, 'one')
      t.map.projects.delete(OPEN)
      t.db.run('mail', 'DELETE FROM dispatch_contexts')
      await t.timeline.setLocked(t.map.known(), [])
      await t.look()
      assert.deepEqual((await titleOf(t))[0], [1, null])
    })
  })
  test('the titles of a day that is over are read once, those of today every time', async () => {
    const t = await make()
    const past = '2026-12-23'
    t.db.botItem(1, botId(1), 'first', [[at(-19), 'needs_you']])
    await t.look()
    const titleOn = async (day?: string) => (await t.day(day)).waiting.items.map(({ title }) => title)
    const rename = (title: string) => t.db.run('items', 'UPDATE items SET title = ?', title)
    // Orca could not be asked: that is not kept as an answer.
    t.db.run('items', 'ALTER TABLE items RENAME TO elsewhere')
    assert.deepEqual(await titleOn(past), [null])
    t.db.run('items', 'ALTER TABLE elsewhere RENAME TO items')
    assert.deepEqual(await titleOn(past), ['first'])
    rename('second')
    assert.deepEqual([await titleOn(past), await titleOn()], [['first'], ['second']])
    // What today has read is newer.
    assert.deepEqual(await titleOn(past), ['second'])
    // Another project is private now: nothing stays in memory, and it is asked again.
    rename('third')
    t.map.locked = new Map([...t.map.locked, [projectId(2), 'two']])
    await t.timeline.setLocked(t.map.known(), [])
    await t.look()
    assert.deepEqual(await titleOn(past), ['third'])
  })
})

describe('when something is wrong', () => {
  test('a column is gone: this source is off with one line, the others go on, and it comes back', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    t.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done']])
    t.db.run('items', 'ALTER TABLE item_events RENAME COLUMN created_at TO made_at')
    await t.look()
    await t.look()
    assert.deepEqual(t.logs, ['timeline-off items: created_at'])
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'read')[0], { v: 1, kind: 'read', at: at(12, 1), off: ['items'] })
    assert.equal((await t.turns()).length, 1)
    assert.deepEqual((await t.day()).off, ['items'])
    t.db.run('items', 'ALTER TABLE item_events RENAME COLUMN made_at TO created_at')
    await t.look()
    assert.equal((await t.lines()).filter((line) => line.kind === 'wait').length, 1)
  })

  describe('an Orca that is new', () => {
    const FILES = { items: ['bot-items.sqlite', ['items', 'item_events', 'item_links']], search: ['ai-vault/session-search.sqlite', ['sessions', 'messages']], links: ['agent-hooks/agent-identities.db', ['provider_links']] } as const
    const remove = async (t: Awaited<ReturnType<typeof make>>, name: keyof typeof FILES) => {
      t.db.dbs[name].close()
      Object.assign(t.db.dbs[name], { close: () => {} })
      for (const end of ['', '-wal', '-shm']) await rm(join(t.db.folder, FILES[name][0] + end), { recursive: true, force: true })
    }
    test('no file yet, or a file without tables: nothing is missing, and it comes when Orca begins with it', async () => {
      for (const how of ['no file', 'no table'] as const) {
        const t = await make()
        t.db.chat(s1, space(1))
        t.db.turn(s1, { start: at(9), end: at(9, 30) })
        for (const name of ['items', 'search', 'links'] as const) {
          if (how === 'no file') await remove(t, name)
          else for (const table of FILES[name][1]) t.db.run(name, `DROP TABLE ${table}`)
        }
        await t.look()
        assert.deepEqual([t.logs, (await t.day()).off, (await t.day()).sessions.length], [[], [], 1], how)
        assert.deepEqual((await t.lines()).filter((line) => line.kind === 'read'), [{ v: 1, kind: 'read', at: at(12, 1) }], how)
        if (how === 'no table') continue
        const real = (await loadSqlite())!
        const items = new real.DatabaseSync(join(t.db.folder, 'bot-items.sqlite'))
        items.exec(`PRAGMA journal_mode=WAL; CREATE TABLE items (uid TEXT, number INTEGER, owner_bot_id TEXT, title TEXT); CREATE TABLE item_links (item_uid TEXT, kind TEXT, ref TEXT);
          CREATE TABLE item_events (id INTEGER PRIMARY KEY, item_uid TEXT, kind TEXT, data TEXT, created_at INTEGER); INSERT INTO items VALUES ('u', 1, '${botId(1)}', 'first'); INSERT INTO item_events VALUES (1, 'u', 'status', '{"to":"needs_you"}', ${at(10)})`)
        open.push(items)
        await t.look()
        assert.deepEqual((await t.day()).waiting.items.map(({ title }) => title), ['first'])
      }
    })
    test('a table that is gone while others are there, and a file that was there a moment ago, are failures', async () => {
      const t = await make()
      t.db.run('items', 'ALTER TABLE items RENAME TO things')
      await t.look()
      assert.deepEqual([t.logs, (await t.day()).off], [['timeline-off items: items'], ['items']])
      const u = await make()
      u.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you']])
      await u.look()
      await remove(u, 'items')
      await u.look()
      assert.deepEqual([u.logs, (await u.day()).off], [['timeline-not-read items'], ['items']])
    })
  })

  test('a field inside is gone, or in seconds: the same; and one odd turn is only left out', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9) / 1000, end: at(9, 30) })
    await t.look()
    assert.deepEqual(t.logs, ['timeline-off turns: journal_items turn startedAt', 'timeline-not-read terminals'])
    // Without the turns nobody looked, as long as the map does not read either.
    assert.deepEqual(await t.lines(), [])
    t.db.turn(s1, { start: at(10), end: at(10, 30) })
    t.db.turn(s1, { start: at(11), end: null, state: 'completed' })
    await t.look()
    assert.deepEqual((await t.turns()).map(({ start }) => start), [at(10)])
    // Later, all by itself: Orca does not change while it runs.
    t.db.turn(s1, { start: 5, end: at(11, 30) })
    await t.look()
    await t.look()
    assert.equal(t.logs.length, 2)
  })

  test('without the turns the map stands in, as an estimate', async () => {
    const t = await make()
    t.db.run('chats', 'ALTER TABLE journal_items RENAME COLUMN turn_marker TO marker')
    t.db.chat(s1, space(1))
    const watch = (working: boolean, session = s1, workspace = space(1)) => t.timeline.watch([{ session, workspace, working }], t.clock.now, 30_000)
    for (const working of [true, true, true, true, false]) {
      watch(working)
      await t.look(30_000)
    }
    // Orca was not read for a while: nobody knows what was between.
    watch(true)
    await t.look(10 * M)
    watch(true)
    await t.look(30_000)
    watch(false)
    await t.look()
    assert.deepEqual((await t.turns()).map(({ start, end, exact }) => [start, end, exact]), [[at(12), at(12) + 90_000, false]])
    const marks = (await t.lines()).filter((line) => line.kind === 'read')
    assert.deepEqual(marks[0]!.off, ['turns', 'terminals'])
  })

  test('open and not in WAL mode, where a reader could hold Orca up: not read', async () => {
    const t = await make()
    t.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done']])
    t.db.dbs.items.exec('PRAGMA journal_mode=DELETE')
    // As if it was open.
    await writeFile(join(t.db.folder, 'bot-items.sqlite-wal'), '')
    await t.look()
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'wait'), [])
    assert.deepEqual(t.logs, ['timeline-off items: bot-items.sqlite journal_mode'])
  })

  test('every connection is closed again, also after an error', async () => {
    let [opened, closed] = [0, 0]
    const real = (await loadSqlite())!
    class Counted extends real.DatabaseSync {
      constructor(path: string | URL, options?: { readOnly?: boolean }) {
        super(path, options ?? {})
        if (options?.readOnly) opened++
        const close = this.close.bind(this)
        this.close = () => {
          if (options?.readOnly) closed++
          close()
        }
      }
    }
    const t = await make({ sqlite: async () => ({ DatabaseSync: Counted }) })
    t.db.run('items', 'ALTER TABLE items RENAME COLUMN number TO n')
    t.db.chat(s1, space(1))
    await t.look()
    await t.look()
    assert.ok(opened >= 7, String(opened))
    assert.equal(closed, opened)
  })

  test('reading holds nobody up: Orca writes while it is open, and nothing is changed in its folder', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    for (let n = 0; n < 300; n++) t.db.turn(s1, { start: at(1) + n * M, end: at(1) + n * M + 1000 })
    const before = (await readdir(t.db.folder)).sort()
    t.clock.now += M
    t.clock.up += M
    t.timeline.tick(t.map.known)
    let over = false
    const done = t.timeline.settled().then(() => (over = true))
    for (let n = 0; !over; n++) {
      t.db.message(s1, at(8) + n)
      await new Promise<void>((go) => setTimeout(go, 0))
    }
    await done
    assert.equal((await t.turns()).length, 300)
    assert.deepEqual((await readdir(t.db.folder)).sort(), before)
  })

  test('a database that Orca closed is read as well, and nothing is made in its folder', async () => {
    const root = await tempFolder()
    const db = await new FakeOrca(join(root, 'orca')).open()
    db.chat(s1, space(1))
    db.turn(s1, { start: at(9), end: at(9, 30) })
    db.botItem(1, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done']])
    db.close()
    const before = (await readdir(db.folder)).sort()
    const t = await make({ orca: db })
    await t.look()
    assert.deepEqual((await readdir(db.folder)).sort(), before)
    assert.deepEqual([t.logs, (await t.lines()).map((line) => line.kind).sort()], [[], ['read', 'turn', 'wait']])
  })

  /** Orca's databases, with somebody who does `what` each time one is opened without a lock, or asked for something. */
  const meddled = async ({ opened, asked }: { opened?: (path: string, real: Sqlite) => void; asked?: (sql: string) => void }) => {
    const real = (await loadSqlite())!
    return async (): Promise<Sqlite> => ({
      DatabaseSync: class extends real.DatabaseSync {
        constructor(path: string | URL, options?: { readOnly?: boolean }) {
          super(path, options ?? {})
          if (path instanceof URL) opened?.(path.pathname, real)
        }
        prepare(sql: string) {
          const statement = super.prepare(sql)
          if (!asked) return statement
          return { all: (...values: (string | number)[]) => (asked(sql), statement.all(...values)) }
        }
      }
    })
  }
  const write = (real: Sqlite, path: string, sql: string) => {
    const db = new real.DatabaseSync(path)
    db.exec(sql)
    db.close()
  }

  test('one that Orca opens while it is read without a lock: read again at once', async () => {
    let isTouched = false
    const t = await make({
      sqlite: await meddled({
        opened: (path, real) => {
          if (isTouched) return
          isTouched = true
          write(real, path, `INSERT INTO item_events (item_uid, kind, data, created_at) VALUES ('uid-1', 'status', '{"to":"done"}', ${at(10)})`)
        }
      })
    })
    t.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you']])
    t.db.dbs.items.close()
    await t.look()
    assert.deepEqual([isTouched, t.logs, (await t.lines()).filter((line) => line.kind === 'wait').length], [true, [], 1])
    Object.assign(t.db.dbs.items, { close: () => {} })
  })

  test('nothing of a chat gets out while every reading of it is disturbed; what was at work is not lost', async () => {
    let isBusy = false
    let count = 0
    const t = await make({ sqlite: await meddled({ opened: (path, real) => isBusy && path.endsWith('domain.db') && write(real, path, `INSERT INTO agent_session_records VALUES ('other-${++count}', '{}', NULL)`) }) })
    t.db.chat(s1, space(1))
    t.db.chat(s2, space(1))
    t.db.turn(s2, { start: at(11, 30), end: null })
    await t.look()
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    // While it worked, its workspace is deleted.
    t.db.forget(s2)
    t.db.dbs.chats.close()
    isBusy = true
    await t.look()
    assert.deepEqual([await t.turns(), t.logs, count], [[], ['timeline-not-read turns', 'timeline-not-read terminals'], 2], 'tried twice, and given up for now')
    isBusy = false
    await t.look()
    assert.deepEqual((await t.turns()).map(({ session, start, end }) => [session, start, end]).sort(), [[s1, at(9), at(9, 30)], [s2, at(11, 30), at(12, 1)]])
    Object.assign(t.db.dbs.chats, { close: () => {} })
  })

  for (const [name, table] of [['chats', 'journal_chat_state WHERE'], ['items', 'item_events WHERE'], ['terminals', 'max(id) AS id FROM messages'], ['dispatches', 'question_threads']] as const) {
    test(`${name}: SQLite says that the file is broken: read once more at once, and all of it comes`, async () => {
      let broken = 1
      const t = await make({
        sqlite: await meddled({
          asked: (sql) => {
            if (!sql.includes(table) || broken-- <= 0) return
            throw new Error('database disk image is malformed')
          }
        })
      })
      t.db.chat(s1, space(1))
      t.db.turn(s1, { start: at(9), end: at(9, 30) })
      t.db.terminal(s2, pathOf(space(1)), [[at(8), 'user'], [at(8, 5), 'assistant']])
      t.db.dispatch('d1', { session: s1, creator: s3, workspace: space(1), out: at(9), back: at(9, 30) })
      t.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done']])
      await t.look()
      assert.deepEqual([broken < 0, t.logs, (await kindsOf(t)).sort()], [true, [], ['dispatch', 'turn', 'turn', 'wait']])
      // And broken for good: said, and nothing half.
      broken = 9
      const [db, clock] = [t.db, t.clock]
      const again = await make({ orca: db, now: clock.now, sqlite: await meddled({ asked: (sql) => { if (sql.includes(table)) throw new Error('database disk image is malformed') } }) })
      await again.look()
      assert.ok(again.logs.length > 0 && again.logs.every((code) => code.startsWith('timeline-not-read')), again.logs.join())
    })
  }

  test('a clock that jumps: no time is made up, no minute twice, and nothing is lost', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    // It ran for 10 minutes, whatever the clock says; of the second one nobody knows.
    t.db.turn(s1, { start: at(11), end: at(9), lasted: 10 * M })
    t.db.turn(s1, { start: at(11, 20), end: at(400) })
    t.db.turn(s1, { start: at(11, 30), end: at(11, 40) })
    await t.look()
    // A year ahead and back.
    t.clock.now = at(12, 0, '2027-12-24')
    await t.look()
    t.clock.now = at(12)
    await t.look()
    await t.look()
    assert.deepEqual((await t.turns()).map(({ start, end }) => [start, end]), [[at(11), at(11, 10)], [at(11, 30), at(11, 40)]])
    const minutes = (await t.lines()).flatMap((line) => (line.kind === 'read' ? [Math.floor(line.at / M)] : []))
    assert.equal(new Set(minutes).size, minutes.length)
    assert.equal((await t.day()).sessions[0]!.pieces.length, 2)
  })

  test('after a sleep it looks at once, and what lay between is unknown', async () => {
    const t = await make()
    await t.look()
    await t.look()
    // Asleep: only the clock goes on.
    t.clock.now += 60 * M
    t.timeline.tick(t.map.known)
    await t.timeline.settled()
    const { unknown, keptSince } = await t.day()
    assert.deepEqual([unknown, keptSince], [[[at(12, 2), at(13, 2)]], at(12, 1)])
  })

  test('two plugins at once: one writes, both answer, and the other one takes over', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    const other = await make({ orca: t.db, folder: t.folder })
    t.db.turn(s1, { start: at(10), end: at(10, 30) })
    await other.look()
    assert.deepEqual(other.logs, ['timeline-written-by-another-plugin'])
    assert.equal((await t.turns()).length, 1)
    assert.deepEqual(spans(await other.day()), [[s1, [540, 570], [600, 630]]])
    assert.equal((await t.turns()).length, 1)
    await t.look()
    await t.timeline.stop()
    await other.look()
    await other.look()
    assert.equal((await t.turns()).length, 2)
  })

  test('a full disk: it is said once, the answer has everything, and nothing is lost or doubled', async () => {
    let isFull = true
    const write: Append = async (path, text) => {
      await appendFile(path, isFull ? text.slice(0, 40) : text)
      if (isFull) throw Object.assign(new Error('no space'), { code: 'ENOSPC' })
    }
    const t = await make({ write })
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    await t.look()
    assert.deepEqual(t.logs.filter((line) => line === 'timeline-not-written').length, 1)
    assert.deepEqual(spans(await t.day()), [[s1, [540, 570]]])
    isFull = false
    await t.look()
    const good = (await readFile(join(t.folder, `${DAY}.jsonl`), 'utf8')).split('\n').filter((line) => line.startsWith('{') && line.endsWith('}'))
    assert.equal(good.filter((line) => line.includes('"turn"')).length, 1)
    assert.equal(good.filter((line) => line.includes('"read"')).length, 3)
  })
})

describe('private projects', () => {
  test('of one only the number of its sessions gets out, for each day', async () => {
    const t = await make()
    for (const [n, session] of [s1, s2].entries()) {
      t.db.chat(session, space(5, n), 'secret-name')
      t.db.turn(session, { start: at(9), end: at(9, 30) })
      t.db.turn(session, { start: at(10), end: at(10, 30) })
    }
    t.db.terminal(s3, space(5).split('::')[1]!, [[at(9), 'user'], [at(9, 5), 'assistant']])
    t.db.dispatch('ctx-3', { session: s1, creator: s4, workspace: space(5), out: at(9), back: at(10) })
    await t.look()
    const lines = (await t.lines()).filter((line) => line.kind !== 'read')
    assert.deepEqual(lines, [{ v: 1, kind: 'private', project: SECRET, sessions: 3 }])
    const made = await t.day()
    assert.deepEqual([made.private, made.sessions, made.all.work], [[{ of: 'project', key: SECRET, name: 'locked', sessions: 3 }], [], 0])
  })

  test('one that becomes private is taken out of the files, and one that is open again comes back from Orca', async () => {
    const t = await make()
    t.db.chat(s1, space(1), 'secret-name')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    t.map.locked.set(OPEN, 'now locked')
    t.map.projects.delete(OPEN)
    await t.timeline.setLocked(t.map.known(), [])
    assert.deepEqual((await t.lines()).filter((line) => line.kind !== 'read'), [{ v: 1, kind: 'private', project: OPEN, sessions: 1 }])
    await t.look()
    assert.ok(!JSON.stringify([await t.lines(), await t.day(), t.logs]).includes('secret-name'))
    t.map.locked.delete(OPEN)
    t.map.projects.set(OPEN, 'one')
    await t.timeline.setLocked(t.map.known(), [OPEN])
    await t.look()
    assert.equal((await t.turns()).length, 1)
    assert.deepEqual((await t.day()).private, [])
  })

  test('what another copy of the plugin keeps private stays private here, and what it left is taken out', async () => {
    const t = await make()
    t.db.chat(s1, space(1), 'secret-name')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    const other = await make({ orca: t.db, folder: t.folder })
    other.map.locked.set(OPEN, 'locked there')
    await other.timeline.setLocked(other.map.known(), [])
    assert.deepEqual((await t.day()).sessions, [])
    await t.look()
    assert.ok(!JSON.stringify(await t.lines()).includes('secret-name'))
  })
})

describe('two copies of the plugin, and about.json', () => {
  const about = async (t: { folder: string }) => JSON.parse(await readFile(join(t.folder, 'about.json'), 'utf8')) as { private: string[]; toHide: string[]; since: number | null; used: string[]; sessions: Record<string, unknown> }

  test('each makes a project private while the other one works: neither is lost, also while the files are tidied', async () => {
    const t = await make()
    for (const n of [1, 2]) {
      t.db.chat(sessionId(n), space(n))
      t.db.turn(sessionId(n), { start: at(9), end: at(9, 30) })
    }
    await t.look()
    const other = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    t.map.locked.set(OPEN, 'one')
    other.map.locked.set(projectId(2), 'two')
    await Promise.all([t.timeline.setLocked(t.map.known(), []), other.timeline.setLocked(other.map.known(), []), other.look(), t.look()])
    await t.look()
    const found = await about(t)
    assert.deepEqual([OPEN, projectId(2), SECRET].map((key) => found.private.includes(key)), [true, true, true])
    assert.deepEqual([found.toHide, (await t.lines()).filter((line) => line.kind === 'turn')], [[], []])
    assert.ok([1, 2].every((n) => hashOf(sessionId(n)) in found.sessions))
  })

  test('one that cannot be read for a moment is not taken for a new one: nothing is read, written or shown until it can', async () => {
    const t = await make()
    t.db.chat(s1, space(5))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    const before = await about(t)
    const path = join(t.folder, 'about.json')
    await chmod(path, 0)
    t.db.chat(s2, space(1))
    t.db.turn(s2, { start: at(10), end: at(10, 30) })
    // As after a restart, when only this file knows what is private.
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await t.timeline.stop()
    await again.look()
    await assert.rejects(again.day())
    assert.deepEqual([again.logs, (await t.turns()).length], [['timeline-about-not-read'], 0])
    await chmod(path, 0o600)
    await again.look()
    const now = await about(t)
    assert.deepEqual([now.private, now.sessions, (await t.turns()).length], [before.private, before.sessions, 1])
  })

  const DAMAGED: [string, (good: string) => string][] = [['empty', () => ''], ['cut', (good) => good.slice(0, 25)], ['300 zero bytes', () => '\0'.repeat(300)], ['no object', () => '[]\n']]
  for (const [name, broken] of DAMAGED) {
    test(`damaged (${name}): it is set aside, a new one begins, and all that is private by the settings goes out of the files again`, async () => {
      const t = await make()
      for (const [session, n] of [[s1, 1], [s2, 2]] as const) {
        t.db.chat(session, space(n), `name in ${n}`)
        t.db.turn(session, { start: at(9), end: at(9, 30) })
      }
      await t.look()
      const { since } = await about(t)
      await t.timeline.stop()
      const path = join(t.folder, 'about.json')
      const bad = broken(await readFile(path, 'utf8'))
      await writeFile(path, bad)
      // Project 2 became private, and only the old file could have said that its lines are still there.
      const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
      again.map.locked.set(projectId(2), 'two')
      again.map.projects.delete(projectId(2))
      // The settings are not read yet: nothing is written, not even for a page that asks.
      again.map.isSure = false
      const files = async () => Promise.all((await readdir(t.folder)).filter((each) => /json/.test(each)).sort().map(async (each) => [each, await readFile(join(t.folder, each), 'utf8')]))
      const before = await files()
      await again.look()
      await assert.rejects(again.day())
      assert.deepEqual([await files(), again.logs], [before, ['timeline-about-not-read']])

      again.map.isSure = true
      await again.look()
      const now = await about(t)
      assert.deepEqual([now.private.sort(), now.toHide, now.since], [[projectId(2), SECRET, botId(4)].sort(), [], since])
      assert.equal(await readFile(`${path}.damaged`, 'utf8'), bad)
      assert.deepEqual([(await t.turns()).map((line) => line.session), /in 2|"two"/.test(JSON.stringify(await t.lines()))], [[s1], false])
      assert.deepEqual((await again.day()).sessions.map(({ key }) => key), [s1])
      // And it goes on.
      t.db.turn(s1, { start: at(12), end: at(12, 1) })
      await again.look()
      assert.deepEqual([(await t.turns()).length, again.logs], [2, ['timeline-about-not-read', 'timeline-about-damaged']])
      assert.equal(await again.timeline.forget(), true)
      assert.deepEqual((await readdir(join(t.folder, '..'))).includes('timeline'), false)
    })
  }

  test('damaged while it runs: what another copy keeps private, and which sessions were private, is not forgotten', async () => {
    const t = await make()
    t.db.chat(s1, space(1), 'open name')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    t.db.chat(s2, space(5), 'secret name')
    t.db.turn(s2, { start: at(9), end: at(9, 30) })
    const other = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await t.look()
    other.map.locked.set(projectId(2), 'two')
    await other.timeline.setLocked(other.map.known(), [])
    await t.look()
    const before = await about(t)
    assert.ok(before.private.includes(projectId(2)))
    // The one that does not write leaves it to the one that does.
    await writeFile(join(t.folder, 'about.json'), '')
    await assert.rejects(other.day())
    assert.equal(await readFile(join(t.folder, 'about.json'), 'utf8'), '')
    await t.look()
    const now = await about(t)
    assert.deepEqual([now.private.sort(), now.sessions, now.used], [before.private.sort(), before.sessions, [DAY]])
    assert.equal(now.sessions[hashOf(s2)], null)
  })

  test('damaged, and the new one cannot be written, as on a full disk: nothing is lost by that, also over a restart', async () => {
    const disk = { isFull: false }
    const write: Append = async (path, text) => {
      if (disk.isFull) throw new Error('ENOSPC')
      await appendFile(path, text)
    }
    for (const isRestarted of [false, true]) {
      const t = await make({ write })
      const path = join(t.folder, 'about.json')
      for (const n of [1, 2]) {
        t.db.chat(sessionId(n), space(n), `name in ${n}`)
        t.db.turn(sessionId(n), { start: at(9), end: at(9, 30) })
      }
      // Only the other copy keeps project 2 private.
      const other = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
      other.map.locked.set(projectId(2), 'two')
      await t.look()
      await other.timeline.setLocked(other.map.known(), [])
      await t.look()
      const before = await about(t)
      let one = t
      if (isRestarted) {
        await t.timeline.stop()
        one = await make({ write, orca: t.db, folder: t.folder, now: t.clock.now })
      }
      await writeFile(path, 'cut')
      disk.isFull = true
      for (let n = 0; n < 5; n++) await one.look(60 * M)
      assert.equal(await readFile(path, 'utf8'), 'cut')
      assert.deepEqual((await readdir(t.folder)).filter((name) => /damaged|new/.test(name)), [])
      disk.isFull = false
      await one.look()
      const now = await about(t)
      assert.equal(now.since, before.since, `since, ${isRestarted ? 'restarted' : 'running'}`)
      assert.equal(await readFile(`${path}.damaged`, 'utf8'), 'cut')
      // What only the old file knew nobody has after a restart. This one still runs, and does.
      if (isRestarted) continue
      assert.deepEqual([now.private.sort(), now.sessions], [before.private.sort(), before.sessions])
      assert.ok(!JSON.stringify(await t.lines()).includes('name in 2'))
    }
  })

  test('old days half folded, then a project becomes private, then a restart: its name does not come back', async () => {
    const t = await make()
    const old = '2026-09-01'
    const line = (project: string, projectName: string) => ({ v: 1, kind: 'turn', session: s1, bot: null, project, projectName, name: `name in ${projectName}`, start: at(9, 0, old), end: at(10, 0, old), exact: true, by: 'other' })
    const text = `${JSON.stringify(line(projectId(2), 'two'))}\n`
    await t.look()
    await t.timeline.stop()
    // Killed after folding.json was written, and before the days were.
    await writeFile(join(t.folder, `${old}.jsonl`), text)
    await writeFile(join(t.folder, 'folding.json'), JSON.stringify({ [old]: `${JSON.stringify({ v: 1, kind: 'sum', bot: null, project: projectId(2), work: 3_600_000, sessions: 1 })}\n` }))
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    again.map.locked.set(projectId(2), 'two')
    again.map.projects.delete(projectId(2))
    await again.look()
    assert.deepEqual((await t.lines(old)).map((each) => each.kind), ['private'])
    assert.ok(!(await readdir(t.folder)).includes('folding.json'))
  })
})

describe('when in doubt it is private', () => {
  test('a bot only for private projects: how many chats, and no time, message, item or work it handed out', async () => {
    const t = await make()
    t.db.chat(s2, SECRET_HOME)
    t.db.message(s2, at(9))
    t.db.turn(s2, { start: at(9), end: at(9, 30) })
    t.db.turn(s2, { start: at(12), end: null })
    t.db.botItem(3, botId(4), 'secret-title', [[at(9), 'needs_you'], [at(10), 'done'], [at(11), 'needs_you']])
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    t.db.dispatch('ctx-1', { session: s1, creator: s2, workspace: space(1), out: at(9), back: at(10) })
    await t.look()
    const lines = (await t.lines()).filter((line) => JSON.stringify(line).includes(botId(4)))
    assert.deepEqual(lines, [{ v: 1, kind: 'private', bot: botId(4), sessions: 1 }])
    const made = await t.day()
    assert.deepEqual(made.private, [{ of: 'bot', key: botId(4), name: 'bot 4', sessions: 1 }])
    assert.deepEqual([made.waiting.items, made.bots.map(({ id }) => id), made.sessions[0]!.dispatches[0]!.bot], [[], [botId(1)], null])
  })

  test('a bot that becomes private later, and open again', async () => {
    const t = await make()
    t.db.chat(s2, HOME)
    t.db.turn(s2, { start: at(9), end: at(9, 30) })
    t.db.botItem(1, botId(1), 'title', [[at(9), 'needs_you'], [at(10), 'done']])
    await t.look()
    t.map.lockedBots.set(botId(1), 'bot 1')
    await t.timeline.setLocked(t.map.known(), [])
    assert.deepEqual((await t.lines()).filter((line) => line.kind !== 'read'), [{ v: 1, kind: 'private', bot: botId(1), sessions: 1 }])
    await t.look()
    assert.deepEqual((await t.day()).sessions, [])
    t.map.lockedBots.delete(botId(1))
    await t.timeline.setLocked(t.map.known(), [botId(1)])
    await t.look()
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'turn' || line.kind === 'wait').length, 2)
  })

  test('an item linked to a private project is nowhere, also when the link comes later or while the plugin is away', async () => {
    const t = await make()
    t.db.botItem(2, botId(1), 'secret-title', [[at(8), 'needs_you'], [at(9), 'done']], ['ctx-3'])
    t.db.dispatch('ctx-3', { session: s4, creator: s2, workspace: space(5), out: at(9), back: at(10) })
    for (const item of [4, 5]) t.db.botItem(item, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done']])
    const waits = async () => (await t.lines()).flatMap((line) => (line.kind === 'wait' ? [line.item] : []))
    await t.look()
    assert.deepEqual(await waits(), [4, 5])
    t.db.run('items', `INSERT INTO item_links VALUES ('uid-4', 'dispatch', 'ctx-3')`)
    await t.look()
    assert.deepEqual([await waits(), (await t.day()).waiting.items.map(({ item }) => item)], [[5], [5]])
    await t.timeline.stop()
    t.db.run('items', `INSERT INTO item_links VALUES ('uid-5', 'dispatch', 'ctx-3')`)
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await again.look()
    assert.deepEqual(await waits(), [])
  })

  test('an item whose work Orca has forgotten waits until somebody can say', async () => {
    const t = await make()
    t.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done'], [at(10), 'needs_you']], ['ctx-1'])
    await t.look()
    assert.deepEqual([(await t.lines()).filter((line) => line.kind === 'wait'), (await t.day()).waiting.items], [[], []])
    t.db.dispatch('ctx-1', { session: s4, creator: s2, workspace: space(1), out: at(9), back: at(10) })
    await t.look()
    assert.equal((await t.lines()).filter((line) => line.kind === 'wait').length, 1)
  })

  test('a terminal agent in a folder deeper than any workspace, that the map does not have', async () => {
    const t = await make()
    t.db.terminal(s3, `${pathOf(space(1))}/private-repo`, [[at(9), 'user'], [at(9, 5), 'assistant']])
    await t.look()
    assert.deepEqual(await t.turns(), [])
    // The map says where it is: no doubt any more.
    t.map.places.set(s3, space(1))
    await t.look()
    assert.deepEqual((await t.turns()).map(({ agent, name }) => [agent, name]), [['codex', undefined]])
  })

  test('a terminal agent the map has in a private project, in the folder of an open one: also later, and after a restart', async () => {
    const t = await make()
    t.map.places.set(s3, space(5))
    t.db.terminal(s3, pathOf(space(1)), [[at(9), 'user'], [at(9, 5), 'assistant']])
    await t.look()
    assert.deepEqual((await t.lines()).filter((line) => line.kind !== 'read'), [{ v: 1, kind: 'private', project: SECRET, sessions: 1 }])
    await t.timeline.stop()
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await again.look()
    assert.deepEqual(await again.turns(), [])
    const files = await Promise.all((await readdir(t.folder)).map((name) => readFile(join(t.folder, name), 'utf8')))
    assert.ok(!files.join().includes(s3))
  })

  test('a chat moved into a private project: nothing new of it, what was written before stays', async () => {
    const t = await make()
    t.db.chat(s1, space(1), 'harmless')
    t.db.message(s1, at(8), 'mail')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    const going = t.db.turn(s1, { start: at(12), end: null })
    await t.look()
    t.db.run('chats', 'UPDATE journal_chat_state SET workspace_id = ? WHERE session_id = ?', space(5), s1)
    await t.look()
    assert.ok(!(await t.day()).sessions[0]!.pieces.some((piece) => piece.running), 'what goes on is private now')
    t.db.rename(s1, 'secret-name')
    t.db.finish(s1, going, at(12, 1))
    await t.look()
    await t.look()
    const all = JSON.stringify([await t.lines(), await t.day()])
    assert.ok(!all.includes('secret-name') && all.includes('harmless'))
    assert.deepEqual((await t.turns()).map(({ start }) => start), [at(9)])
    // The same when the plugin starts afterwards.
    await t.timeline.stop()
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await again.look()
    assert.ok(!JSON.stringify(await again.lines()).includes('secret-name'))
    assert.deepEqual((await again.turns()).length, 1)
  })

  test('a chat moved between open projects: the new one from then on, and no new name for the old one', async () => {
    const t = await make()
    t.db.chat(s1, space(1), 'first')
    t.db.message(s1, at(8), 'mail')
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    await t.look()
    t.db.run('chats', 'UPDATE journal_chat_state SET workspace_id = ? WHERE session_id = ?', space(2), s1)
    t.db.rename(s1, 'second')
    t.db.turn(s1, { start: at(11), end: at(11, 30) })
    await t.look()
    await t.timeline.stop()
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await again.look()
    assert.deepEqual((await again.lines()).flatMap((line) => (line.kind === 'read' ? [] : line.kind === 'turn' ? [[line.project, line.name]] : [line.kind])), [[OPEN, 'first'], [projectId(2), 'second']])
  })

  test('a private project with a dispatch, a session that is deleted and new names leaves one number', async () => {
    const t = await make()
    t.db.chat(s1, space(5), 'secret-name')
    t.db.turn(s1, { start: at(9), end: null })
    await t.look()
    t.db.rename(s1, 'secret-two')
    t.map.locked.set(SECRET, 'renamed')
    await t.look()
    t.db.forget(s1)
    await t.look()
    const lines = (await t.lines()).filter((line) => line.kind !== 'read')
    assert.deepEqual(lines.map((line) => line.kind), ['private'])
    assert.ok(!JSON.stringify([lines, await t.day(), t.logs]).includes('secret-'))
  })

  test('private with a full disk: not shown at once, and taken out when there is room', async () => {
    let isFull = false
    const write: Append = async (path, text) => {
      if (isFull) throw Object.assign(new Error('x'), { code: 'ENOSPC' })
      await appendFile(path, text)
    }
    const t = await make({ write })
    t.db.chat(s1, space(1), 'secret-name')
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    t.map.locked.set(OPEN, 'x')
    t.map.projects.delete(OPEN)
    isFull = true
    await t.timeline.setLocked(t.map.known(), [])
    await t.look()
    assert.deepEqual((await t.day()).sessions, [])
    isFull = false
    await t.look()
    assert.ok(!JSON.stringify(await t.lines()).includes('secret-name'))
  })
})

describe('what is private, in every order of events', () => {
  const workFor = async (session: string, workspace: string) => {
    const t = await make()
    t.db.chat(s1, HOME)
    t.db.dispatch('c1', { session, creator: s1, workspace, out: at(9), back: at(10) })
    return t
  }

  test('work handed to the chat of a private bot, also written before the bot was private', async () => {
    for (const isLater of [false, true]) {
      const t = await workFor(s2, SECRET_HOME)
      t.db.chat(s2, SECRET_HOME)
      t.db.turn(s2, { start: at(9), end: at(9, 30) })
      t.db.botItem(2, botId(1), 'x', [[at(8), 'needs_you'], [at(9), 'done']], ['c1'])
      if (isLater) {
        t.map.lockedBots.clear()
        await t.look()
        assert.deepEqual((await kindsOf(t)).sort(), ['dispatch', 'turn', 'wait'])
        t.map.lockedBots.set(botId(4), 'bot 4')
        await t.timeline.setLocked(t.map.known(), [])
      }
      await t.look()
      assert.deepEqual([await kindsOf(t), (await t.day()).waiting.items], [['private'], []])
    }
  })

  test('a terminal agent of a private bot in the folder of an open project, after a restart', async () => {
    const t = await make()
    t.map.places.set(s3, SECRET_HOME)
    t.db.terminal(s3, pathOf(space(1)), [[at(9), 'user'], [at(9, 5), 'assistant']])
    await t.look()
    t.map.places.clear()
    await t.look()
    assert.deepEqual([await kindsOf(t), await kindsOf(await restarted(t))], [['private'], ['private']])
  })

  test('one the map saw before its messages were there, then a restart', async () => {
    const t = await make()
    t.map.places.set(s3, space(5))
    await t.look()
    t.map.places.clear()
    t.db.terminal(s3, pathOf(space(1)), [[at(9), 'user'], [at(9, 5), 'assistant']])
    assert.deepEqual(await kindsOf(await restarted(t)), [])
  })

  test('work of a private session that names an open workspace: a terminal agent, a chat that is deleted, chats that cannot be read', async () => {
    const terminal = await workFor(s3, space(1))
    terminal.map.places.set(s3, space(5))
    terminal.db.terminal(s3, pathOf(space(5)), [[at(9), 'user'], [at(9, 5), 'assistant']])
    await terminal.look()
    assert.deepEqual(await kindsOf(terminal), ['private'])

    const deleted = await make()
    deleted.db.chat(s2, HOME)
    deleted.db.chat(s1, space(5))
    deleted.db.turn(s1, { start: at(9), end: at(9, 5) })
    deleted.db.dispatch('c1', { session: s1, creator: s2, workspace: space(1), out: at(9) })
    await deleted.look()
    deleted.db.forget(s1)
    deleted.db.dispatch('c1', { session: s1, creator: s2, workspace: space(1), out: at(9), back: at(10) })
    await deleted.look()
    assert.deepEqual([await kindsOf(deleted), await kindsOf(await restarted(deleted))], [['private'], ['private']])

    const unread = await workFor(s2, space(1))
    unread.db.chat(s2, space(5))
    unread.db.run('chats', 'ALTER TABLE journal_chat_state RENAME COLUMN workspace_id TO place')
    await unread.look()
    assert.deepEqual(await kindsOf(unread), [])
    unread.db.run('chats', 'ALTER TABLE journal_chat_state RENAME COLUMN place TO workspace_id')
    await unread.look()
    assert.deepEqual(await kindsOf(unread), [])
  })

  test('switched off, then the project becomes private: what an item waited goes, also when its work came later', async () => {
    for (const isLater of [false, true]) {
      const t = await workFor(s2, space(1))
      t.db.chat(s2, space(1))
      t.db.botItem(2, botId(1), 'x', [[at(8), 'needs_you'], [at(9), 'done']], isLater ? [] : ['c1'])
      await t.look()
      if (isLater) {
        t.db.run('items', `INSERT INTO item_links VALUES ('uid-2', 'dispatch', 'c1')`)
        await t.look()
      }
      assert.deepEqual((await t.day()).waiting.items.length, 1)
      t.timeline.switch(false)
      t.map.locked.set(OPEN, 'x')
      t.map.projects.delete(OPEN)
      await t.timeline.setLocked(t.map.known(), [])
      assert.deepEqual([(await t.day()).waiting.items, (await kindsOf(t)).includes('wait')], [[], false])
    }
  })

  /** Begins a look, and comes back while it reads Orca. */
  const during = async (t: Awaited<ReturnType<typeof make>>) => {
    t.clock.now += M
    t.clock.up += M
    t.timeline.tick(t.map.known)
    while (!(t.timeline as unknown as { orca: unknown }).orca) await new Promise<void>((go) => setTimeout(go, 0))
  }
  test('a project made private in the middle of a look', async () => {
    const t = await workFor(s2, space(1))
    t.db.chat(s2, space(1))
    t.db.botItem(2, botId(1), 'x', [[at(8), 'needs_you'], [at(9), 'done']], ['c1'])
    await during(t)
    t.map.locked.set(OPEN, 'x')
    t.map.projects.delete(OPEN)
    await t.timeline.setLocked(t.map.known(), [])
    const now = await kindsOf(t)
    await t.look()
    assert.deepEqual([now, await kindsOf(t)], [[], []])
  })
  test('switched off in the middle of a look: it writes nothing more', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await during(t)
    t.timeline.switch(false)
    await t.timeline.settled()
    assert.deepEqual(await t.lines(), [])
  })

  test('a session of an open project that a private bot owns keeps its time, and is nobody\'s', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    assert.equal((await t.turns())[0]!.bot, botId(1))
    t.map.lockedBots.set(botId(1), 'bot 1')
    t.map.sessions.set(s1, { name: '', agent: 'claude', bot: botId(1) })
    await t.timeline.setLocked(t.map.known(), [])
    t.db.turn(s1, { start: at(11), end: at(11, 30) })
    await t.look()
    assert.deepEqual((await t.turns()).map(({ bot }) => bot), [null, null])
    const made = await t.day()
    assert.deepEqual([made.sessions[0]!.bot, made.sessions[0]!.work / M, made.bots.map(({ id }) => id)], [null, 90, [null]])
    assert.ok(!JSON.stringify([await t.lines(), made]).includes(botId(1)))
  })

  test('a chat moved out of a private project: only what begins after it was seen there, and no name; the same after a restart', async () => {
    const t = await make()
    t.db.chat(s1, space(5), 'secret-name')
    t.db.message(s1, at(8), 'mail')
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    const move = 'UPDATE journal_chat_state SET workspace_id = ? WHERE session_id = ?'
    t.db.run('chats', move, space(1), s1)
    // Begun before anybody saw it in the open project.
    t.db.turn(s1, { start: at(12, 1), end: at(12, 1) + 1000 })
    await t.look()
    t.db.turn(s1, { start: at(12, 3), end: at(12, 4) })
    t.db.dispatch('c1', { session: s1, creator: s2, workspace: space(1), out: at(9), back: at(10) })
    await t.look()
    await t.look()
    const starts = async (from: typeof t) => (await from.turns()).map(({ start }) => start)
    assert.deepEqual([await starts(t), (await kindsOf(t)).sort()], [[at(12, 3)], ['private', 'turn']])
    const again = await restarted(t)
    assert.deepEqual([await starts(again), (await kindsOf(again)).sort()], [[at(12, 3)], ['private', 'turn']])
    assert.ok(!JSON.stringify([await again.lines(), await again.day()]).includes('secret-name'))
    // The same when it moves while the plugin is away.
    const away = await make()
    away.db.chat(s1, space(5))
    away.db.turn(s1, { start: at(9), end: at(10) })
    await away.look()
    await away.timeline.stop()
    away.db.run('chats', move, space(1), s1)
    away.db.turn(s1, { start: at(11), end: at(11, 30) })
    assert.deepEqual(await starts(await restarted(away)), [])
  })
})

describe('names', () => {
  const named = async (name: string, said: string) => {
    const t = await make()
    t.db.chat(s1, space(1), name)
    t.db.message(s1, at(9), 'owner', said)
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    return { t, turn: (await t.turns())[0]! }
  }
  test('one that is the beginning of a message is not written: the agent and the start stand for it', async () => {
    for (const [name, said] of [
      ['My salary is 95000 and I want to ask for more, how', 'My salary is 95000 and I want to ask for more, how do I do it?'],
      ['Fix the login…', '# Fix  the\n**login** page'],
      ['帮我看看工资', '帮我看看工资单，明天要用'],
      ['[ACME] pay', 'ACME: pay the invoice'],
      // Only what would be written counts: 24 characters.
      ['My salary is 95000 dollars, a summary', 'my salary is 95000 dollars and more']
    ] as const) {
      const { t, turn } = await named(name, said)
      assert.deepEqual([turn.name, turn.agent, turn.start], [undefined, 'claude', at(9)], name)
      assert.deepEqual((await t.day()).sessions.map((session) => [session.name, session.agent]), [['', 'claude']])
      // As long as Orca has the session, the view shows what the map shows.
      t.map.sessions.set(s1, { name: 'on the map', agent: 'claude', bot: null })
      await t.look()
      assert.equal((await t.day()).sessions[0]!.name, 'on the map')
      assert.ok(!JSON.stringify(await t.lines()).includes('on the map'))
    }
  })
  test('nor one that stands further inside, whatever Orca dropped or changed', async () => {
    for (const [name, said] of [
      ['Check https://a.b/c my salary is 95000', 'Check https://a.b/c my salary is 95000 now'],
      ['My salary is 95000', '\u{1f44b} My salary is 95000 now'],
      ['My salary is 95000', 'My \u200bsal\u200bary is\u{1f4b0} 95000 now'],
      ['\u00c9sta es mi n\u00f3mina', '\u00e9sta es mi n\u00f3mina de mayo'],
      ['Моя зарплата', 'МОЯ ЗАРПЛАТА мала'],
      ['My salary is 95000', '@/Users/x/a.pdf My salary is 95000 now'],
      ['My salary\u0007 is 95000', 'My salary\u0007 is 95000 now'],
      ['My salary is 95000', '\u2022 My salary is 95000 now'],
      ['My salary is 95000', '<note>x</note>My salary is 95000 now'],
      ['My salary is 95000', `${'x'.repeat(5000)} My salary is 95000 now`],
      // Nothing to compare: nobody can say.
      ['\u{1f44b}', 'hello']
    ] as const) assert.equal((await named(name, said)).turn.name, undefined, name)
  })
  test('any other is', async () => {
    assert.equal((await named('Login page', 'Please repair what people see when they sign in')).turn.name, 'Login page')
    assert.equal((await named('Страница входа', 'Почини вход')).turn.name, 'Страница входа')
  })
  test('without the first message nobody can say: gone, or in another epoch', async () => {
    const { t } = await named('My salary is 95000', 'My salary is 95000 now')
    t.db.run('chats', `UPDATE journal_chat_state SET epoch = 'e2'`)
    t.db.turn(s1, { start: at(11), end: at(11, 5) })
    t.db.run('chats', `UPDATE journal_items SET epoch = 'e2' WHERE kind = 'turn'`)
    await t.look()
    t.db.run('chats', `DELETE FROM journal_items WHERE kind = 'message'`)
    const again = await restarted(t)
    await again.look()
    assert.equal((await again.turns()).length, 2)
    assert.ok(!JSON.stringify(await again.lines()).includes('salary'))
  })
  test('one that is the beginning of a later message, after a new name', async () => {
    const { t } = await named('Login page', 'Please fix it')
    t.db.message(s1, at(11), 'owner', 'My salary is low')
    t.db.rename(s1, 'My salary is low')
    t.db.turn(s1, { start: at(11), end: at(11, 30) })
    await t.look()
    await t.look()
    assert.deepEqual((await t.lines()).flatMap((line) => (line.kind === 'read' ? [] : [[line.kind, 'name' in line ? line.name : null]])), [['turn', 'Login page'], ['turn', null]])
  })
})

describe('late, missing and strange', () => {
  test('messages of a terminal agent that come after its stretch was written', async () => {
    const t = await make()
    t.db.terminal(s3, pathOf(space(1)), [[at(9), 'user'], [at(9, 5), 'assistant']])
    await t.look()
    t.db.terminal(s3, pathOf(space(1)), [[at(9, 10), 'assistant'], [at(9, 20), 'assistant'], [at(9, 30), 'assistant']])
    await t.look()
    assert.equal((await t.day()).sessions[0]!.work / M, 30)
    await t.timeline.stop()
    t.db.terminal(s3, pathOf(space(1)), [[at(9, 40), 'assistant']])
    const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
    await again.look()
    assert.equal((await again.day()).sessions[0]!.work / M, 40)
  })

  test('a chat that is missing for one look keeps its whole turn', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    const item = t.db.turn(s1, { start: at(12), end: null })
    await t.look()
    t.db.run('chats', 'UPDATE journal_chat_state SET epoch = NULL')
    await t.look()
    t.db.run('chats', `UPDATE journal_chat_state SET epoch = 'e1'`)
    for (let n = 0; n < 30; n++) await t.look()
    t.db.finish(s1, item, at(12, 30))
    await t.look()
    assert.equal((await t.day()).sessions[0]!.work / M, 30)
  })

  test('a clock a year ahead for two days: the detail stays, and what ended meanwhile is found', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    t.clock.now = at(12, 0, '2027-12-24')
    t.db.turn(s1, { start: at(12, 10), end: at(12, 20) })
    await t.look()
    t.clock.now = at(12, 0, '2027-12-25')
    await t.look()
    t.clock.now = at(13)
    await t.look()
    assert.equal((await t.turns()).length, 2)
  })

  test('off for months: old days are summed up after a week of use', async () => {
    const old = '2026-09-01'
    const t = await make({ now: at(12, 0, old) })
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9, 0, old), end: at(10, 0, old) })
    await t.look()
    for (let n = 0; n < 8; n++) {
      assert.equal((await t.turns(old)).length, 1)
      t.clock.now = at(12 + 24 * n, 0, '2026-12-16')
      await t.look()
    }
    assert.deepEqual((await t.lines(old)).map((line) => line.kind), ['sum'])
  })

  test('a folder that cannot be written: the page still gets its day, and it is written later', async () => {
    const root = await tempFolder()
    await mkdir(join(root, 'ro'), { recursive: true })
    await chmod(join(root, 'ro'), 0o500)
    const t = await make({ folder: join(root, 'ro', 'timeline') })
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    await t.look()
    assert.equal((await t.day()).sessions[0]?.work, 60 * M)
    assert.ok(t.logs.includes('timeline-folder-not-usable'))
    await chmod(join(root, 'ro'), 0o700)
    await t.look()
    assert.equal((await t.turns()).length, 1)
  })

  test('a file that becomes read-only: said once, and written when it is not any more', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    await t.look()
    await chmod(join(t.folder, `${DAY}.jsonl`), 0o400)
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    await t.look()
    assert.deepEqual(t.logs, ['timeline-not-written'])
    assert.equal((await t.day()).sessions[0]?.work, 60 * M)
    await chmod(join(t.folder, `${DAY}.jsonl`), 0o600)
    await t.look()
    assert.equal((await t.turns()).length, 1)
  })

  test('the folder deleted while it runs begins again with what Orca still has', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    await rm(t.folder, { recursive: true, force: true })
    await t.look()
    assert.equal((await t.turns()).length, 1)
  })
})

describe('switched off', () => {
  test('nothing is read or written, the old days are there, and on again it goes on', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    t.timeline.switch(false)
    t.db.turn(s1, { start: at(11), end: at(11, 30) })
    const before = await t.lines()
    t.timeline.watch([{ session: s1, workspace: space(1), working: true }], t.clock.now, 30_000)
    await t.look()
    await t.look()
    const made = await t.day()
    assert.deepEqual([await t.lines(), made.keeping, made.all.work / M], [before, false, 60])
    // Another copy of the plugin may write now.
    const other = await make({ orca: t.db, folder: t.folder })
    await other.look()
    assert.equal((await t.turns()).length, 2)
    await other.timeline.stop()
    t.timeline.switch(true)
    await t.look()
    assert.equal((await t.day()).keeping, true)
  })

  test('off for good, and the files left: a day keeps its detail for its time, and then only sums', async () => {
    let t = await make()
    t.db.chat(s1, space(1), 'the name')
    const days = Array.from({ length: 5 }, (_, n) => moveDay(DAY, n))
    for (const day of days) {
      t.clock.now = at(12, 0, day)
      t.db.turn(s1, { start: at(9, 0, day), end: at(10, 0, day) })
      await t.look()
    }
    t.timeline.switch(false)
    const kinds = async (day: string) => [...new Set((await t.lines(day)).map((line) => line.kind))].filter((kind) => kind !== 'read')
    for (let n = 5; n <= 100; n++) {
      t.clock.now = at(12, 0, moveDay(DAY, n))
      // Orca starts anew now and then.
      if (n % 30 === 0) {
        await t.timeline.stop()
        const again = await make({ orca: t.db, folder: t.folder, now: t.clock.now })
        again.timeline.configure(parseOptions(null), false)
        t = again
      }
      await t.look()
      if (n === 90) assert.deepEqual(await kinds(DAY), ['turn'])
    }
    for (const day of days) assert.deepEqual(await kinds(day), ['sum'], day)
    assert.ok(!(await readFile(join(t.folder, `${DAY}.jsonl`), 'utf8')).includes('the name'))
    // It writes no day while it is off, and remembers no more of them than it needs.
    assert.equal((await readdir(t.folder)).filter((name) => name.endsWith('.jsonl')).length, 5)
    assert.equal((JSON.parse(await readFile(join(t.folder, 'about.json'), 'utf8')) as { used: string[] }).used.length, 8)
  })

  test('off, and the clock a year ahead for some days: the detail stays, and the days to come are forgotten', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    t.timeline.switch(false)
    for (const n of [365, 366, 367]) {
      t.clock.now = at(12, 0, moveDay(DAY, n))
      await t.look()
    }
    t.clock.now = at(13)
    await t.look()
    assert.equal((await t.turns()).length, 1)
    assert.deepEqual((JSON.parse(await readFile(join(t.folder, 'about.json'), 'utf8')) as { used: string[] }).used, [DAY])
  })

  test('off from the start it makes no folder, and a private project still leaves the files', async () => {
    const t = await make()
    t.timeline.configure(parseOptions(null), false)
    t.db.chat(s1, space(1), 'secret-name')
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    await t.day()
    await assert.rejects(readdir(t.folder))
    t.timeline.switch(true)
    await t.look()
    t.timeline.switch(false)
    t.map.locked.set(OPEN, 'locked now')
    await t.timeline.setLocked(t.map.known(), [])
    assert.ok(!JSON.stringify(await t.lines()).includes('secret-name'))
  })

  test('deleting takes all of it, but not from another copy that writes', async () => {
    const t = await make()
    await t.look()
    t.timeline.switch(false)
    assert.equal(await t.timeline.forget(), true)
    await assert.rejects(readdir(t.folder))
    const other = await make({ folder: t.folder })
    await other.look()
    assert.equal(await t.timeline.forget(), false)
    assert.ok((await readdir(t.folder)).length > 1)
  })
})

describe('taking in', () => {
  const row = (session: string, start: number, end: number | null, more: object = {}) => `${JSON.stringify({ v: 1, session, workspace: space(1), start, end, state: 'completed', ...more })}\n`

  test('earlier turns: only what Orca does not have, and nothing private', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.message(s1, at(9))
    t.db.turn(s1, { start: at(9), end: at(9, 30) })
    const file = join(t.db.folder, 'earlier.jsonl')
    await writeFile(file, [
      row(s1, at(9), at(9, 30) + 0.5), row(s2, at(8), at(8, 10)), row(s2, at(10), null), row(s2, at(1), at(20), { state: 'interrupted' }),
      row(s3, at(8), at(9), { workspace: space(5) }), row(s4, at(8), at(9), { workspace: 'folder:unknown' }), '{"v":1,"ses'
    ].join(''))
    t.timeline.configure(parseOptions({ import: file }))
    await t.look()
    await t.look()
    assert.deepEqual((await t.turns()).map(({ session, start, end, exact, by }) => [session, start, end, exact, by]), [
      [s1, at(9), at(9, 30), true, 'owner'], [s2, at(8), at(8, 10), true, 'other'], [s2, at(1), at(1, 15), false, 'other']
    ])
    assert.deepEqual((await t.lines()).filter((line) => line.kind === 'private').map((line) => line.sessions), [1])
    assert.deepEqual(t.logs, ['timeline-import 4 turns, 3 lines left out'])
  })

  test('the options: a path and days, anything else is as if it was not there', () => {
    assert.deepEqual(parseOptions({ import: '/a/b.jsonl', days: 30 }), { import: '/a/b.jsonl', days: 30 })
    for (const odd of [null, 5, [], { import: 'relative', days: 0 }, { days: '30' }]) assert.deepEqual(parseOptions(odd), { import: null, days: 90 })
  })

  test('older than the time in detail: not taken in; the owner deletes the folder: it begins again', async () => {
    const t = await make()
    t.db.chat(s1, space(1))
    t.db.turn(s1, { start: at(9, 0, '2026-09-01'), end: at(10, 0, '2026-09-01') })
    t.db.turn(s1, { start: at(9), end: at(10) })
    await t.look()
    assert.deepEqual((await readdir(t.folder)).filter((name) => name.endsWith('.jsonl')), [`${DAY}.jsonl`])
    await rm(t.folder, { recursive: true, force: true })
    await t.look()
    assert.equal(dayOf(t.clock.now), DAY)
    assert.deepEqual((await t.lines()).map((line) => line.kind).sort(), ['read', 'turn'])
  })
})

test('nothing that was said, no path and no title of a session is in the files, the answers or the log', async () => {
  const t = await make()
  t.db.chat(s1, space(1))
  t.db.message(s1, at(9))
  t.db.sign(s1, t.db.turn(s1, { start: at(9), end: at(11), state: 'interrupted' }), at(9, 5))
  t.db.question(s1, at(9, 2), at(9, 3))
  t.db.chat(s2, HOME)
  t.db.message(s2, at(9), 'command')
  t.db.turn(s2, { start: at(9), end: null })
  t.db.terminal(s3, space(1).split('::')[1]!, [[at(9), 'user'], [at(9, 5), 'assistant']])
  t.db.dispatch('ctx-1', { session: s1, creator: s2, workspace: space(1), out: at(9), back: at(10), made: true })
  t.db.thread('ctx-1', at(9, 10), null)
  t.db.botItem(1, botId(1), 'title', [[at(8), 'needs_you'], [at(9), 'done'], [at(10), 'needs_you']])
  t.db.run('mail', 'UPDATE question_threads SET created_at = ?', `${LEAK}-odd`)
  await t.look()
  t.timeline.configure({ import: `/${LEAK}`, days: 90 })
  const files = await Promise.all((await readdir(t.folder)).map((name) => readFile(join(t.folder, name), 'utf8')))
  const everything = JSON.stringify([files, await t.day(), t.logs])
  assert.ok(everything.includes('name of 01') && everything.includes('timeline-off dispatches'))
  assert.ok(!everything.includes(LEAK))
})
