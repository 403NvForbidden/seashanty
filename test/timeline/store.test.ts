import { afterEach, assert, describe, test } from 'orca/testing'
import { appendFile, chmod, mkdir, open, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { boundsOf, moveDay, type Line, type TurnLine, type WaitLine } from '../../src/timeline/lines.ts'
import { loadSqlite } from '../../src/timeline/sqlite.ts'
import { Store, timelineFolder, type Append } from '../../src/timeline/store.ts'
import { tempFolder } from '../world.ts'

process.env.TZ = 'America/New_York'
const DAY = '2026-12-24'
const at = (minute: number, day = DAY) => boundsOf(day)[0] + minute * 60_000
const turn = (session: string, start: number, more: Partial<TurnLine> = {}): TurnLine => ({
  v: 1, kind: 'turn', session, bot: 'bot-0001', project: 'project-1', projectName: 'one', name: 'a name', start, end: start + 60_000, exact: true, by: 'mail', ...more
})
const sqlite = (await loadSqlite())!
const held: Store[] = []
afterEach(() => held.splice(0).forEach((store) => store.release()))
async function make(folder?: string, write?: Append) {
  const store = new Store(folder ?? join(await tempFolder(), 'Sea Shanty/timeline'), write)
  held.push(store)
  const isWriter = await store.hold(sqlite)
  const file = (day = DAY) => join(store.folder, `${day}.jsonl`)
  return { store, isWriter, file, text: (day = DAY) => readFile(file(day), 'utf8') }
}
const same = (_: string, bot: string | null) => bot

describe('where', () => {
  test('beside the data of the other apps', () => {
    assert.equal(timelineFolder({ HOME: '/h' }), '/h/Library/Application Support/Sea Shanty/timeline')
    assert.equal(timelineFolder({}), null)
  })
  test('only the owner of the account can read it, also a folder that was there before', async () => {
    const { store, file } = await make()
    await chmod(store.folder, 0o755)
    store.release()
    await store.hold(sqlite)
    await store.add(DAY, [turn('session-1', at(1))])
    await store.changeAbout(sqlite, (about) => ({ ...about, since: 1 }))
    const mode = async (path: string) => ((await stat(path)) as unknown as { mode: number }).mode & 0o777
    assert.equal(await mode(store.folder), 0o700)
    for (const each of [file(), join(store.folder, 'about.json'), join(store.folder, 'writer.lock'), join(store.folder, 'about.lock')]) assert.equal(await mode(each), 0o600)
    // Also after a file was replaced.
    await store.hide(new Set(['project-1']))
    assert.equal(await mode(file()), 0o600)
  })
})

describe('adding', () => {
  test('no line twice, also after a restart', async () => {
    const { store, text } = await make()
    const lines = [turn('session-1', at(1)), turn('session-1', at(5)), turn('session-1', at(1))]
    await store.add(DAY, lines)
    await store.add(DAY, lines)
    store.release()
    const again = await make(store.folder)
    await again.store.add(DAY, lines)
    assert.equal((await text()).trim().split('\n').length, 2)
  })

  test('who ended a wait comes later: a line that says it keeps where the work went, which the new one does not know any more', async () => {
    const { store, text } = await make()
    const wait: WaitLine = { v: 1, kind: 'wait', item: 1, bot: 'bot-0001', start: at(1), end: at(2) }
    await store.add(DAY, [{ ...wait, from: ['project-1'] }])
    await store.add(DAY, [{ ...wait, by: 'owner' }])
    await store.add(DAY, [wait, { ...wait, by: 'owner' }])
    assert.deepEqual((await text()).trim().split('\n').map((line) => JSON.parse(line) as WaitLine).map(({ from, by }) => [from, by ?? null]), [[['project-1'], null], [['project-1'], 'owner']])
    // The project becomes private: then all of it goes.
    await store.hide(new Set(['project-1']))
    assert.ok(!(await text()).includes('"wait"'))
  })

  test('what would not be read back is not written, or it came again with every look', async () => {
    const { store } = await make()
    await store.add(DAY, [turn('session-1', at(1)), turn('no id', at(2)), turn('session-2', at(3), { bot: 'x"><i>' })])
    assert.deepEqual((await store.lines(DAY)).map((line) => (line as TurnLine).session), ['session-1'])
    assert.deepEqual((await new Store(store.folder).lines(DAY)).length, 1)
  })

  test('a cut last line is ignored, and does not swallow the next one', async () => {
    const { store, file } = await make()
    await store.add(DAY, [turn('session-1', at(1)), turn('session-2', at(2))])
    const whole = await readFile(file(), 'utf8')
    await writeFile(file(), whole.slice(0, -30))
    const again = new Store(store.folder)
    assert.deepEqual((await again.lines(DAY)).length, 1)
    await again.add(DAY, [turn('session-2', at(2)), turn('session-3', at(3))])
    const fresh = new Store(store.folder)
    assert.deepEqual((await fresh.lines(DAY)).map((line) => (line as TurnLine).session), ['session-1', 'session-2', 'session-3'])
  })

  test('a full disk: what fitted is not written again, the rest comes when there is room', async () => {
    let room = Infinity
    const write: Append = async (path, text) => {
      const fits = text.slice(0, room)
      await appendFile(path, fits)
      if (fits.length < text.length) throw Object.assign(new Error('no space'), { code: 'ENOSPC' })
    }
    const { store, text } = await make(undefined, write)
    const lines = [turn('session-1', at(1)), turn('session-2', at(2)), turn('session-3', at(3))]
    room = JSON.stringify(lines[0]).length + 50
    await assert.rejects(store.add(DAY, lines))
    room = 0
    await assert.rejects(store.add(DAY, lines))
    room = Infinity
    await store.add(DAY, lines)
    const good = (await text()).split('\n').flatMap((line) => {
      try {
        return [(JSON.parse(line) as TurnLine).session]
      } catch {
        return []
      }
    })
    assert.deepEqual(good, ['session-1', 'session-2', 'session-3'])
  })

  test('an estimate that became longer leaves the rest of it, once', async () => {
    const { store } = await make()
    // One of no length comes from nowhere known; it must not stop everything.
    await store.add(DAY, [turn('session-0', at(0), { exact: false, end: at(0) })])
    await store.add(DAY, [turn('session-0', at(0), { exact: false, end: at(1) })])
    assert.equal((await store.lines(DAY)).length, 2)
    const guess = (end: number) => turn('session-1', at(0), { exact: false, end })
    await store.add(DAY, [guess(at(5)), guess(at(9))])
    await store.add(DAY, [guess(at(9)), guess(at(12)), guess(at(5))])
    await store.add(DAY, [guess(at(12)), turn('session-1', at(0), { end: at(1) })])
    assert.deepEqual((await store.lines(DAY)).slice(2).map((line) => (line.kind === 'turn' ? [line.exact, line.start, line.end] : [])), [
      [false, at(0), at(5)], [false, at(5), at(9)], [false, at(9), at(12)], [true, at(0), at(1)]
    ])
  })

  test('another name leaves a line, and a private project only a higher number', async () => {
    const { store } = await make()
    await store.add(DAY, [turn('session-1', at(1)), { v: 1, kind: 'private', project: 'project-x', sessions: 2 }])
    await store.add(DAY, [turn('session-1', at(1), { name: 'new' }), { v: 1, kind: 'private', project: 'project-x', sessions: 1 }])
    await store.add(DAY, [turn('session-1', at(1), { name: 'new' }), { v: 1, kind: 'private', project: 'project-x', sessions: 3 }])
    const kinds = (await store.lines(DAY)).map((line) => (line.kind === 'name' ? line.name : line.kind === 'private' ? line.sessions : line.kind))
    assert.deepEqual(kinds, ['turn', 2, 'new', 3])
    // It moved to another project: what was written before stays as it was.
    await store.add(DAY, [turn('session-1', at(1), { name: 'newest', project: 'project-2' })])
    assert.equal((await store.lines(DAY)).length, 4)
  })
})

describe('one writer', () => {
  test('the second one waits until the first is gone', async () => {
    const first = await make()
    const second = await make(first.store.folder)
    assert.deepEqual([first.isWriter, second.isWriter], [true, false])
    assert.equal(await first.store.hold(sqlite), true)
    first.store.release()
    assert.equal(await second.store.hold(sqlite), true)
    assert.equal(await first.store.hold(sqlite), false)
  })
  test('the owner deletes the folder: a new one, and still only one writer', async () => {
    const { store } = await make()
    await rm(store.folder, { recursive: true, force: true })
    assert.equal(await store.hold(sqlite), true)
    assert.equal((await make(store.folder)).isWriter, false)
  })
})

describe('about.json, which every copy of the plugin changes', () => {
  const about = (folder: string) => readFile(join(folder, 'about.json'), 'utf8')

  test('three copies at once: one valid file, and nothing of any of them is lost', async () => {
    const first = (await make()).store
    const copies = [first, new Store(first.folder), new Store(first.folder)]
    await Promise.all(copies.flatMap((store, n) => Array.from({ length: 10 }, (_, i) =>
      store.changeAbout(sqlite, (now) => ({ ...now, private: [...now.private, `project-${n}-${i}`], sessions: { ...now.sessions, [`${n}-${i}`]: null } })))))
    const all = JSON.parse(await about(first.folder)) as { private: string[]; sessions: object }
    assert.deepEqual([new Set(all.private).size, Object.keys(all.sessions).length], [30, 30])
    assert.deepEqual((await readdir(first.folder)).filter((name) => !name.includes('writer.lock')).sort(), ['about.json', 'about.lock'])
  })

  test('two that write at the same moment without waiting for each other still leave a whole file', async () => {
    const { store } = await make()
    // As if the lock did not work, on a network volume for example.
    const open = { DatabaseSync: class { exec() {} close() {} prepare() { return { all: () => [] } } } } as unknown as typeof sqlite
    const copies = [store, new Store(store.folder)]
    for (let i = 0; i < 20; i++) await Promise.all(copies.map((each, n) => each.changeAbout(open, (now) => ({ ...now, private: [`project-${n}`.repeat(n * 40 + 1)] }))))
    assert.equal((JSON.parse(await about(store.folder)) as { private: string[] }).private.length, 1)
  })

  test('one that holds it for too long: the change fails, and is not made up', async () => {
    const { store } = await make()
    await store.changeAbout(sqlite, (now) => ({ ...now, private: ['project-1'] }))
    const other = new sqlite.DatabaseSync(join(store.folder, 'about.lock'))
    other.exec('BEGIN EXCLUSIVE')
    const waits = store.changeAbout(sqlite, (now) => ({ ...now, private: [] }))
    await assert.rejects(waits)
    other.close()
    assert.deepEqual((await store.about()).private, ['project-1'])
  })

  test('no such file says nothing; one that cannot be read, or makes no sense, is an error and stays as it is', async () => {
    const { store } = await make()
    assert.deepEqual((await store.about()).private, [])
    await store.changeAbout(sqlite, (now) => ({ ...now, private: ['project-1'], sessions: { one: null } }))
    const before = await about(store.folder)
    await chmod(join(store.folder, 'about.json'), 0)
    await assert.rejects(store.about())
    await assert.rejects(store.changeAbout(sqlite, (now) => ({ ...now, since: 5 })))
    await chmod(join(store.folder, 'about.json'), 0o600)
    assert.equal(await about(store.folder), before)
    for (const bad of [before.slice(0, 20), 'null\n', '']) {
      await writeFile(join(store.folder, 'about.json'), bad)
      await assert.rejects(store.changeAbout(sqlite, (now) => ({ ...now, since: 5 })))
      assert.equal(await about(store.folder), bad)
    }
  })

  test('a file is on the disk before it takes the place of the old one', async () => {
    const { store } = await make()
    await store.changeAbout(sqlite, (now) => ({ ...now, since: 1 }))
    const file = await open(join(store.folder, 'about.json'), 'r')
    const proto = Object.getPrototypeOf(file) as { sync(): Promise<void> }
    await file.close()
    const { sync } = proto
    const seen: string[] = []
    proto.sync = async function (this: { sync(): Promise<void> }) {
      await sync.call(this)
      seen.push(await about(store.folder))
    }
    try {
      await store.changeAbout(sqlite, (now) => ({ ...now, since: 2 }))
    } finally {
      proto.sync = sync
    }
    assert.deepEqual(seen.map((text) => (JSON.parse(text) as { since: number }).since), [1])
  })

  test('two texts in one file, as version 0.1.0 could leave them: everything either of them keeps private', async () => {
    const { store } = await make()
    const one = { v: 1, since: 20, private: ['project-1'], toHide: [], opened: ['project-3'], sessions: { a: null, b: 5 }, used: ['2026-12-20'] }
    const two = { v: 1, since: 10, private: ['project-2'], toHide: ['project-2'], opened: [], sessions: { b: 9, c: null }, used: ['2026-12-21'] }
    await writeFile(join(store.folder, 'about.json'), `${JSON.stringify(one)}\n${JSON.stringify(two)}\n`)
    assert.deepEqual(await store.about(), {
      since: 10, private: ['project-1', 'project-2'], toHide: ['project-2'], opened: [], sessions: { a: null, b: 9, c: null }, near: {}, used: ['2026-12-20', '2026-12-21']
    })
  })

  test('what a crash left goes after an hour, and a file somebody is writing now does not', async () => {
    const { store } = await make()
    const [old, now] = [`about.json.${'0'.repeat(8)}.new`, `${DAY}.jsonl.${'1'.repeat(8)}.new`].map((name) => join(store.folder, name)) as [string, string]
    for (const path of [old, now]) await writeFile(path, 'x')
    await utimes(old, new Date(Date.now() - 7_200_000), new Date(Date.now() - 7_200_000))
    await store.sweep(Date.now())
    assert.deepEqual((await readdir(store.folder)).filter((name) => name.endsWith('.new')), [`${DAY}.jsonl.11111111.new`])
    await store.clear()
    assert.equal(await store.exists(), false)
  })
})

describe('taking out', () => {
  test('a project that becomes private: only how many sessions, also in a cut line and in lines of a newer version', async () => {
    const { store, text, file } = await make()
    await store.add(DAY, [
      turn('session-1', at(1), { project: 'secret-p' }), turn('session-1', at(3), { project: 'secret-p' }), turn('session-2', at(2), { project: 'secret-p' }), turn('session-3', at(4)),
      { v: 1, kind: 'name', session: 'session-1', project: 'secret-p', name: 'new' },
      { v: 1, kind: 'dispatch', id: 'dispatch-1', session: 'session-1', project: 'secret-p', bot: null, start: at(1), end: at(2), ok: true, again: false }
    ])
    await appendFile(file(), `${JSON.stringify({ v: 9, kind: 'turn', project: 'secret-p', session: 'session-8' })}\n${JSON.stringify({ v: 9, kind: 'odd' })}\n${JSON.stringify(turn('session-9', at(9), { project: 'secret-p' })).slice(0, 80)}`)
    await writeFile(file('2026-12-23'), `${JSON.stringify(turn('session-4', at(1, '2026-12-23')))}\n`)
    const before = await stat(file('2026-12-23'))
    await store.hide(new Set(['secret-p']))
    const rows = (await text()).trim().split('\n').map((line) => JSON.parse(line) as Line & { v: number })
    assert.deepEqual(rows.map((line) => line.kind), ['turn', 'odd', 'private'])
    assert.deepEqual(rows[2], { v: 1, kind: 'private', project: 'secret-p', sessions: 3 } as never)
    assert.equal((await stat(file('2026-12-23'))).mtimeMs, before.mtimeMs, 'a day without it is not touched')
  })

  test('a bot that becomes private: its chats, items and the work it got go, its sessions in an open project stay without it', async () => {
    const { store, text } = await make()
    await store.add(DAY, [
      turn('chat-00-1', at(1), { project: null }), turn('chat-00-2', at(2), { project: null }), turn('chat-00-3', at(2), { project: null, bot: 'bot-0002' }), turn('session-1', at(1)),
      { v: 1, kind: 'wait', item: 1, bot: 'bot-0001', start: at(1), end: at(2) }, { v: 1, kind: 'wait', item: 2, bot: 'bot-0002', start: at(1), end: at(2) },
      { v: 1, kind: 'dispatch', id: 'dispatch-1', session: 'session-1', project: 'project-1', bot: 'bot-0001', start: at(1), end: at(2), ok: true, again: false },
      { v: 1, kind: 'dispatch', id: 'dispatch-2', session: 'chat-00-1', project: null, home: 'bot-0001', bot: 'bot-0002', start: at(1), end: at(2), ok: true, again: false },
      { v: 1, kind: 'wait', item: 3, bot: 'bot-0002', from: ['project-1', 'bot-0001'], start: at(1), end: at(2) }
    ])
    await store.hide(new Set(['bot-0001']))
    const rows = (await text()).trim().split('\n').map((line) => JSON.parse(line) as Line)
    assert.deepEqual(rows.map((line) => [line.kind, 'bot' in line ? line.bot : undefined]), [['turn', 'bot-0002'], ['turn', null], ['wait', 'bot-0002'], ['dispatch', null], ['private', 'bot-0001']])
    assert.equal((rows.at(-1) as { sessions: number }).sessions, 2)
  })

  test('a bot that becomes private in a day of sums: one sum for the project', async () => {
    const { store, text, file } = await make()
    const sum = (bot: string | null, project: string | null) => JSON.stringify({ v: 1, kind: 'sum', bot, project, work: 60_000, sessions: 2 })
    await writeFile(file(), [sum('bot-0001', 'project-1'), sum(null, 'project-1'), sum('bot-0002', 'project-1'), sum('bot-0001', null)].map((line) => `${line}\n`).join(''))
    await store.hide(new Set(['bot-0001']))
    const rows = (await text()).trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>)
    assert.deepEqual(rows.map((line) => [line.kind, line.bot, line.project, line.sessions]), [['sum', 'bot-0002', 'project-1', 2], ['sum', null, 'project-1', 4], ['private', 'bot-0001', undefined, 2]])
  })

  test('an item that names its project only in a later line: both go with the project', async () => {
    const { store, text } = await make()
    const wait: Line = { v: 1, kind: 'wait', item: 1, bot: 'bot-0001', start: at(1), end: at(2) }
    await store.add(DAY, [wait])
    await store.add(DAY, [{ ...wait, from: ['project-1'] }])
    await store.add(DAY, [wait, { ...wait, from: ['project-1'] }])
    assert.deepEqual((await text()).trim().split('\n').length, 2)
    assert.deepEqual(await store.lines(DAY), [{ ...wait, from: ['project-1'] }])
    await store.hide(new Set(['project-1']))
    assert.equal(await text(), '')
  })

  test('deleting takes the plugin\'s own files, and nothing else', async () => {
    const { store } = await make()
    await store.add(DAY, [turn('session-1', at(1))])
    await store.changeAbout(sqlite, (about) => ({ ...about, since: 1 }))
    await writeFile(join(store.folder, 'notes.txt'), 'mine')
    await store.clear()
    assert.deepEqual(await readdir(store.folder), ['notes.txt'])
    await rm(join(store.folder, 'notes.txt'), { recursive: true, force: true })
    await store.clear()
    assert.equal(await store.exists(), false)
  })

  test('the last hand-out of a session goes on to the next file that names it, before its own day becomes a sum', async () => {
    const { store } = await make()
    const old = '2026-09-01'
    const job = (id: string, session: string | null, start: number, bot = 'bot-0001'): Line => ({ v: 1, kind: 'dispatch', id, session, project: 'project-1', bot, start, end: start + 60_000, ok: true, again: false })
    await store.add(old, [
      job('early', 'session-1', at(1, old)), job('last', 'session-1', at(5, old)), job('nobody', null, at(6, old)), job('over', 'session-9', at(7, old)),
      // Two bots at one moment are both kept: only then it stays nobody's.
      job('one', 'session-2', at(8, old)), job('two', 'session-2', at(8, old), 'bot-0002')
    ])
    const since = Array.from({ length: 7 }, (_, n) => `2026-12-${17 + n}`)
    for (const [n, day] of since.entries()) await store.add(day, [turn(n < 2 ? 'session-3' : n === 2 ? 'session-1' : 'session-2', at(1, day))])
    await store.fold('2026-09-25', DAY, [], same)
    const given = async (day: string) => (await store.lines(day)).flatMap((line) => (line.kind === 'dispatch' ? [line.id] : []))
    assert.deepEqual(await Promise.all(since.map(given)), [[], [], ['last'], ['one', 'two'], [], [], []])
    assert.deepEqual((await store.lines(old)).map(({ kind }) => kind), ['sum'])
    // And from there, when that day becomes a sum in its turn.
    const later = Array.from({ length: 7 }, (_, n) => `2026-12-${24 + n}`)
    await store.fold('2026-12-21', '2026-12-31', later, same)
    assert.deepEqual([await given(since[3]!), await given(since[4]!), await given(since[5]!)], [[], ['one', 'two'], []])
  })
  test('after its time a day keeps a sum per bot and project, and what is private', async () => {
    const { store, text } = await make()
    const old = '2026-09-01'
    await store.add(old, [
      turn('session-1', at(1, old)), turn('session-2', at(1, old)), turn('session-3', at(9, old), { bot: null }), turn('chat-009', at(5, old), { project: null }),
      { v: 1, kind: 'private', project: 'project-x', sessions: 2 }, { v: 1, kind: 'read', at: at(3, old) }
    ])
    const since = Array.from({ length: 7 }, (_, n) => `2026-12-${17 + n}`)
    for (const day of since.slice(1)) await store.add(day, [turn('session-1', at(1, day))])
    await store.fold('2026-09-25', DAY, [], same)
    assert.equal((await store.lines(old)).length, 6, 'six days are not enough to believe the clock')
    await store.add(since[0]!, [turn('session-1', at(1, since[0]))])
    await store.fold('2026-09-25', DAY, [], same)
    const rows = (await text(old)).trim().split('\n').map((line) => JSON.parse(line) as Line)
    assert.deepEqual(rows.map((line) => (line.kind === 'sum' ? [line.bot, line.project, line.work, line.sessions] : line.kind)), [
      'private', ['bot-0001', 'project-1', 60_000, 2], ['bot-0001', null, 60_000, 1], [null, 'project-1', 60_000, 1]
    ])
    assert.equal((await store.lines('2026-12-23')).length, 1)
    // Nothing gets in any more, and folding again changes nothing.
    await store.add(old, [turn('session-7', at(20, old))])
    await store.fold('2026-09-25', DAY, [], same)
    assert.equal((await text(old)).trim().split('\n').length, 4)
  })

  describe('in another time zone than it was written in', () => {
    const H = 60
    const zones = ['America/New_York', 'America/Los_Angeles', 'Europe/Berlin', 'Pacific/Auckland', 'Pacific/Kiritimati']
    afterEach(() => void (process.env.TZ = 'America/New_York'))
    const old = Array.from({ length: 5 }, (_, n) => moveDay('2026-09-01', n))
    const used = Array.from({ length: 8 }, (_, n) => moveDay('2026-12-10', n))
    /** Five days from nine to five, and a turn over the last midnight. */
    const written = async (zone: string, write?: Append) => {
      process.env.TZ = zone
      const { store } = await make(undefined, write)
      for (const day of old) await store.add(day, [turn('session-1', at(9 * H, day), { end: at(17 * H, day) }), turn('session-2', at(16 * H, day), { end: at(17 * H, day) })])
      const last: Line = turn('session-3', at(23 * H, old[4]), { end: at(25 * H, old[4]) })
      for (const day of [old[4]!, moveDay(old[4]!, 1)]) await store.add(day, [last])
      return store
    }
    const FULL = 5 * 8 * H + 2 * H
    const worked = async (store: Store) => {
      let sum = 0
      for (const day of await store.listed()) for (const line of await store.lines(day)) if (line.kind === 'sum') sum += line.work / 60_000
      return sum
    }
    for (const from of zones) {
      test(`written in ${from}: no work is lost, and none counts twice`, async () => {
        for (const to of zones) {
          // All at once, after months.
          const whole = await written(from)
          process.env.TZ = to
          await whole.fold('2026-09-20', '2026-12-24', used, same)
          assert.equal(await worked(whole), FULL, `to ${to}`)
          // Day by day, and the zone changes in between.
          const daily = await written(from)
          for (let n = 0; n < 9; n++) {
            process.env.TZ = n % 3 === 1 ? to : from
            await daily.fold(moveDay('2026-08-31', n), '2026-12-24', used, same)
          }
          assert.equal(await worked(daily), FULL, `day by day, and to ${to}`)
        }
      })
    }
    test('interrupted between two files: the next start goes on, with the same sums', async () => {
      for (let stop = 1; stop < 7; stop++) {
        let left = Infinity
        const write: Append = async (path, text) => {
          if (left-- <= 0) throw new Error('killed')
          await appendFile(path, text)
        }
        const store = await written('Pacific/Auckland', write)
        process.env.TZ = 'America/New_York'
        left = stop
        await store.fold('2026-09-20', '2026-12-24', used, same).catch(() => undefined)
        store.release()
        const again = (await make(store.folder)).store
        await again.fold('2026-09-20', '2026-12-24', used, same)
        assert.equal(await worked(again), FULL, `after ${stop}`)
        assert.deepEqual((await readdir(store.folder)).filter((name) => !/^2026-|lock/.test(name)), [])
      }
    })
  })

  test('a clock that is a year ahead takes nothing away, also after some days', async () => {
    const { store, text } = await make()
    await store.add(DAY, [turn('session-1', at(1))])
    for (const day of ['2027-12-16', '2027-12-17', '2027-12-18']) await store.add(day, [{ v: 1, kind: 'read', at: at(1, day) }])
    await store.fold('2027-09-20', '2027-12-19', [], same)
    assert.equal((JSON.parse(await text()) as Line).kind, 'turn')
  })

  test('a day in which a newer version wrote stays as it is', async () => {
    const { store, text, file } = await make()
    await mkdir(store.folder, { recursive: true })
    await writeFile(file('2026-01-01'), `${JSON.stringify(turn('session-1', at(1, '2026-01-01')))}\n{"v":2,"kind":"turn"}\n`)
    for (let n = 17; n < 25; n++) await store.add(`2026-12-${n}`, [turn('session-1', at(1, `2026-12-${n}`))])
    await store.fold('2026-09-25', '2026-12-25', [], same)
    assert.match(await text('2026-01-01'), /"v":2/)
    assert.match(await text('2026-01-01'), /"kind":"turn","session":"session-1"/)
  })
})
