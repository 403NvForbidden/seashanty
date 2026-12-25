import { afterEach, assert, describe, test } from 'orca/testing'
import { appendFile, chmod, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { boundsOf, type Line, type TurnLine } from '../../src/timeline/lines.ts'
import { loadSqlite } from '../../src/timeline/sqlite.ts'
import { Store, timelineFolder, type Append } from '../../src/timeline/store.ts'
import { tempFolder } from '../world.ts'

process.env.TZ = 'America/New_York'
const DAY = '2026-12-24'
const at = (minute: number, day = DAY) => boundsOf(day)[0] + minute * 60_000
const turn = (session: string, start: number, more: Partial<TurnLine> = {}): TurnLine => ({
  v: 1, kind: 'turn', session, bot: 'bot-1', project: 'p1', projectName: 'one', name: 'a name', start, end: start + 60_000, exact: true, by: 'mail', ...more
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
    await store.add(DAY, [turn('s1', at(1))])
    await store.setAbout({ since: 1, private: [], toHide: [], opened: [], sessions: {}, used: [] })
    const mode = async (path: string) => ((await stat(path)) as unknown as { mode: number }).mode & 0o777
    assert.equal(await mode(store.folder), 0o700)
    for (const each of [file(), join(store.folder, 'about.json'), join(store.folder, 'writer.lock')]) assert.equal(await mode(each), 0o600)
    // Also after a file was replaced.
    await store.hide(new Set(['p1']))
    assert.equal(await mode(file()), 0o600)
  })
})

describe('adding', () => {
  test('no line twice, also after a restart', async () => {
    const { store, text } = await make()
    const lines = [turn('s1', at(1)), turn('s1', at(5)), turn('s1', at(1))]
    await store.add(DAY, lines)
    await store.add(DAY, lines)
    store.release()
    const again = await make(store.folder)
    await again.store.add(DAY, lines)
    assert.equal((await text()).trim().split('\n').length, 2)
  })

  test('a cut last line is ignored, and does not swallow the next one', async () => {
    const { store, file } = await make()
    await store.add(DAY, [turn('s1', at(1)), turn('s2', at(2))])
    const whole = await readFile(file(), 'utf8')
    await writeFile(file(), whole.slice(0, -30))
    const again = new Store(store.folder)
    assert.deepEqual((await again.lines(DAY)).length, 1)
    await again.add(DAY, [turn('s2', at(2)), turn('s3', at(3))])
    const fresh = new Store(store.folder)
    assert.deepEqual((await fresh.lines(DAY)).map((line) => (line as TurnLine).session), ['s1', 's2', 's3'])
  })

  test('a full disk: what fitted is not written again, the rest comes when there is room', async () => {
    let room = Infinity
    const write: Append = async (path, text) => {
      const fits = text.slice(0, room)
      await appendFile(path, fits)
      if (fits.length < text.length) throw Object.assign(new Error('no space'), { code: 'ENOSPC' })
    }
    const { store, text } = await make(undefined, write)
    const lines = [turn('s1', at(1)), turn('s2', at(2)), turn('s3', at(3))]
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
    assert.deepEqual(good, ['s1', 's2', 's3'])
  })

  test('an estimate that became longer leaves the rest of it, once', async () => {
    const { store } = await make()
    // One of no length comes from nowhere known; it must not stop everything.
    await store.add(DAY, [turn('s0', at(0), { exact: false, end: at(0) })])
    await store.add(DAY, [turn('s0', at(0), { exact: false, end: at(1) })])
    assert.equal((await store.lines(DAY)).length, 2)
    const guess = (end: number) => turn('s1', at(0), { exact: false, end })
    await store.add(DAY, [guess(at(5)), guess(at(9))])
    await store.add(DAY, [guess(at(9)), guess(at(12)), guess(at(5))])
    await store.add(DAY, [guess(at(12)), turn('s1', at(0), { end: at(1) })])
    assert.deepEqual((await store.lines(DAY)).slice(2).map((line) => (line.kind === 'turn' ? [line.exact, line.start, line.end] : [])), [
      [false, at(0), at(5)], [false, at(5), at(9)], [false, at(9), at(12)], [true, at(0), at(1)]
    ])
  })

  test('another name leaves a line, and a private project only a higher number', async () => {
    const { store } = await make()
    await store.add(DAY, [turn('s1', at(1)), { v: 1, kind: 'private', project: 'x', sessions: 2 }])
    await store.add(DAY, [turn('s1', at(1), { name: 'new' }), { v: 1, kind: 'private', project: 'x', sessions: 1 }])
    await store.add(DAY, [turn('s1', at(1), { name: 'new' }), { v: 1, kind: 'private', project: 'x', sessions: 3 }])
    const kinds = (await store.lines(DAY)).map((line) => (line.kind === 'name' ? line.name : line.kind === 'private' ? line.sessions : line.kind))
    assert.deepEqual(kinds, ['turn', 2, 'new', 3])
    // It moved to another project: what was written before stays as it was.
    await store.add(DAY, [turn('s1', at(1), { name: 'newest', project: 'p2' })])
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

describe('taking out', () => {
  test('a project that becomes private: only how many sessions, also in a cut line and in lines of a newer version', async () => {
    const { store, text, file } = await make()
    await store.add(DAY, [
      turn('s1', at(1), { project: 'secret-p' }), turn('s1', at(3), { project: 'secret-p' }), turn('s2', at(2), { project: 'secret-p' }), turn('s3', at(4)),
      { v: 1, kind: 'name', session: 's1', project: 'secret-p', name: 'new' },
      { v: 1, kind: 'dispatch', id: 'd1', session: 's1', project: 'secret-p', bot: null, start: at(1), end: at(2), ok: true, again: false }
    ])
    await appendFile(file(), `${JSON.stringify({ v: 9, kind: 'turn', project: 'secret-p', session: 's8' })}\n${JSON.stringify({ v: 9, kind: 'odd' })}\n${JSON.stringify(turn('s9', at(9), { project: 'secret-p' })).slice(0, 80)}`)
    await writeFile(file('2026-12-23'), `${JSON.stringify(turn('s4', at(1, '2026-12-23')))}\n`)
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
      turn('c1', at(1), { project: null }), turn('c2', at(2), { project: null }), turn('c3', at(2), { project: null, bot: 'bot-2' }), turn('s1', at(1)),
      { v: 1, kind: 'wait', item: 1, bot: 'bot-1', start: at(1), end: at(2) }, { v: 1, kind: 'wait', item: 2, bot: 'bot-2', start: at(1), end: at(2) },
      { v: 1, kind: 'dispatch', id: 'd1', session: 's1', project: 'p1', bot: 'bot-1', start: at(1), end: at(2), ok: true, again: false },
      { v: 1, kind: 'dispatch', id: 'd2', session: 'c1', project: null, home: 'bot-1', bot: 'bot-2', start: at(1), end: at(2), ok: true, again: false },
      { v: 1, kind: 'wait', item: 3, bot: 'bot-2', from: ['p1', 'bot-1'], start: at(1), end: at(2) }
    ])
    await store.hide(new Set(['bot-1']))
    const rows = (await text()).trim().split('\n').map((line) => JSON.parse(line) as Line)
    assert.deepEqual(rows.map((line) => [line.kind, 'bot' in line ? line.bot : undefined]), [['turn', 'bot-2'], ['turn', null], ['wait', 'bot-2'], ['dispatch', null], ['private', 'bot-1']])
    assert.equal((rows.at(-1) as { sessions: number }).sessions, 2)
  })

  test('a bot that becomes private in a day of sums: one sum for the project', async () => {
    const { store, text, file } = await make()
    const sum = (bot: string | null, project: string | null) => JSON.stringify({ v: 1, kind: 'sum', bot, project, work: 60_000, sessions: 2 })
    await writeFile(file(), [sum('bot-1', 'p1'), sum(null, 'p1'), sum('bot-2', 'p1'), sum('bot-1', null)].map((line) => `${line}\n`).join(''))
    await store.hide(new Set(['bot-1']))
    const rows = (await text()).trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>)
    assert.deepEqual(rows.map((line) => [line.kind, line.bot, line.project, line.sessions]), [['sum', 'bot-2', 'p1', 2], ['sum', null, 'p1', 4], ['private', 'bot-1', undefined, 2]])
  })

  test('an item that names its project only in a later line: both go with the project', async () => {
    const { store, text } = await make()
    const wait: Line = { v: 1, kind: 'wait', item: 1, bot: 'bot-1', start: at(1), end: at(2) }
    await store.add(DAY, [wait])
    await store.add(DAY, [{ ...wait, from: ['p1'] }])
    await store.add(DAY, [wait, { ...wait, from: ['p1'] }])
    assert.deepEqual((await text()).trim().split('\n').length, 2)
    assert.deepEqual(await store.lines(DAY), [{ ...wait, from: ['p1'] }])
    await store.hide(new Set(['p1']))
    assert.equal(await text(), '')
  })

  test('deleting takes the plugin\'s own files, and nothing else', async () => {
    const { store } = await make()
    await store.add(DAY, [turn('s1', at(1))])
    await store.setAbout({ since: 1, private: [], toHide: [], opened: [], sessions: {}, used: [] })
    await writeFile(join(store.folder, 'notes.txt'), 'mine')
    await store.clear()
    assert.deepEqual(await readdir(store.folder), ['notes.txt'])
    await rm(join(store.folder, 'notes.txt'), { recursive: true, force: true })
    await store.clear()
    assert.equal(await store.exists(), false)
  })

  test('after its time a day keeps a sum per bot and project, and what is private', async () => {
    const { store, text } = await make()
    const old = '2026-09-01'
    await store.add(old, [
      turn('s1', at(1, old)), turn('s2', at(1, old)), turn('s3', at(9, old), { bot: null }), turn('c', at(5, old), { project: null }),
      { v: 1, kind: 'private', project: 'x', sessions: 2 }, { v: 1, kind: 'read', at: at(3, old) }
    ])
    const since = Array.from({ length: 7 }, (_, n) => `2026-12-${17 + n}`)
    for (const day of since.slice(1)) await store.add(day, [turn('s1', at(1, day))])
    await store.fold('2026-09-25', DAY, [], same)
    assert.equal((await store.lines(old)).length, 6, 'six days are not enough to believe the clock')
    await store.add(since[0]!, [turn('s1', at(1, since[0]))])
    await store.fold('2026-09-25', DAY, [], same)
    const rows = (await text(old)).trim().split('\n').map((line) => JSON.parse(line) as Line)
    assert.deepEqual(rows.map((line) => (line.kind === 'sum' ? [line.bot, line.project, line.work, line.sessions] : line.kind)), [
      'private', ['bot-1', 'p1', 60_000, 2], ['bot-1', null, 60_000, 1], [null, 'p1', 60_000, 1]
    ])
    assert.equal((await store.lines('2026-12-23')).length, 1)
    // Nothing gets in any more, and folding again changes nothing.
    await store.add(old, [turn('s7', at(20, old))])
    await store.fold('2026-09-25', DAY, [], same)
    assert.equal((await text(old)).trim().split('\n').length, 4)
  })

  test('a clock that is a year ahead takes nothing away, also after some days', async () => {
    const { store, text } = await make()
    await store.add(DAY, [turn('s1', at(1))])
    for (const day of ['2027-12-16', '2027-12-17', '2027-12-18']) await store.add(day, [{ v: 1, kind: 'read', at: at(1, day) }])
    await store.fold('2027-09-20', '2027-12-19', [], same)
    assert.equal((JSON.parse(await text()) as Line).kind, 'turn')
  })

  test('a day in which a newer version wrote stays as it is', async () => {
    const { store, text, file } = await make()
    await mkdir(store.folder, { recursive: true })
    await writeFile(file('2026-01-01'), `${JSON.stringify(turn('s1', at(1, '2026-01-01')))}\n{"v":2,"kind":"turn"}\n`)
    for (let n = 17; n < 25; n++) await store.add(`2026-12-${n}`, [turn('s1', at(1, `2026-12-${n}`))])
    await store.fold('2026-09-25', '2026-12-25', [], same)
    assert.match(await text('2026-01-01'), /"v":2/)
    assert.match(await text('2026-01-01'), /"kind":"turn","session":"s1"/)
  })
})
