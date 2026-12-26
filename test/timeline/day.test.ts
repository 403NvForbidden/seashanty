import { assert, describe, test } from 'orca/testing'
import { buildDay, lengthOf, merge, minus, stepsOf, sumsOf, type DayInput } from '../../src/timeline/day.ts'
import { boundsOf, dayOf, daysOf, keyOf, moveDay, parseDay, parseLine, type DispatchLine, type Line, type ReadLine, type TurnLine, type WaitLine } from '../../src/timeline/lines.ts'

process.env.TZ = 'America/New_York'
const DAY = '2026-12-24'
/** On that day, by the clock: `at(9, 30)`. */
const at = (hour: number, minute = 0, day = DAY) => boundsOf(day)[0] + (hour * 60 + minute) * 60_000
const M = 60_000
const turn = (session: string, start: number, end: number, more: Partial<TurnLine> = {}): TurnLine => ({
  v: 1, kind: 'turn', session, bot: 'bot-1', project: 'p1', projectName: 'one', name: `name ${session}`, start, end, exact: true, by: 'mail', ...more
})
const reads = (from: number, to: number): ReadLine[] => Array.from({ length: Math.ceil((to - from) / M) }, (_, n) => ({ v: 1, kind: 'read', at: from + n * M }))
const day = (lines: Line[], more: Partial<DayInput> = {}) => buildDay({ day: DAY, now: at(48), keptSince: null, lines, ...more })

describe('stretches', () => {
  test('overlaps count once, and holes are cut out', () => {
    assert.deepEqual(merge([[5, 9], [1, 3], [2, 4], [9, 10]]), [[1, 4], [5, 10]])
    assert.deepEqual(merge([[1, 2], [5, 6]], 3), [[1, 6]])
    assert.equal(lengthOf([[0, 10], [5, 12], [20, 21]]), 13)
    assert.deepEqual(minus([0, 10], [[2, 3], [8, 20], [-5, 1]]), [[1, 2], [3, 8]])
    assert.deepEqual(minus([0, 10], [[-1, 11]]), [])
  })
})

describe('days', () => {
  test('a day has 23 or 25 hours when the clocks change', () => {
    const hours = (which: string) => (boundsOf(which)[1] - boundsOf(which)[0]) / 3_600_000
    assert.deepEqual([hours('2027-03-14'), hours('2026-12-24'), hours('2026-11-01')], [23, 24, 25])
    assert.equal(moveDay('2026-11-01', 1), '2026-11-02')
    assert.equal(moveDay('2027-03-15', -1), '2027-03-14')
    assert.equal(moveDay('2026-12-31', 1), '2027-01-01')
  })
  test('only days that exist', () => {
    assert.equal(parseDay(DAY), DAY)
    for (const bad of ['2026-02-30', '2026-13-01', '26-12-24', '../2026-12-24', '2026-12-24.jsonl', null, 5]) assert.equal(parseDay(bad), null)
  })
  test('a stretch touches every day it is in, but not one it only reaches', () => {
    assert.deepEqual(daysOf(at(23), at(25)), ['2026-12-24', '2026-12-25'])
    assert.deepEqual(daysOf(at(23), at(24)), ['2026-12-24'])
    assert.deepEqual(daysOf(at(24), at(24)), ['2026-12-25'])
    assert.deepEqual(daysOf(at(1), at(50)), ['2026-12-24', '2026-12-25', '2026-12-26'])
  })
})

describe('lines', () => {
  test('a line that is cut off, of another version or not ours is no line', () => {
    const own = turn('session-1', at(9), at(10), { bot: 'bot-0001', project: 'project-1' })
    const good = JSON.stringify(own)
    assert.deepEqual(parseLine(good), own)
    for (const bad of [good.slice(0, -5), good.replace('"v":1', '"v":2'), '', 'null', '[]', '{"v":1,"kind":"other"}', good.replace('"turn"', '"toString"')]) assert.equal(parseLine(bad), null)
    // Seconds, or an end before the start, are no times.
    assert.equal(parseLine(JSON.stringify({ ...own, start: 1_798_000_000, end: 1_798_000_100 })), null)
    assert.equal(parseLine(JSON.stringify({ ...own, start: at(10), end: at(9) })), null)
  })
  test('ids are what Orca gives, in every line: one with a quote, a tag or a path in it is not ours', () => {
    const [session, bot, project] = ['orca_session_id:3abcf2b1-3de5-47a4-a217-306a63e7918f', '4f2a1c9e-0d7b-4e53-9a61-5b8c2d7e9f01', '9b0e6a52-7c1d-4f38-8e24-1a5d3c7b9f60']
    const time = { start: at(9), end: at(10) }
    const turned = (more: Partial<TurnLine>): Line => turn(session, time.start, time.end, { name: 'a name', ...more })
    // As the first version wrote them.
    const lines: Line[] = [
      turned({ bot, project }), turned({ bot: null, project: null }),
      { v: 1, kind: 'dispatch', id: 'ctx_2207ec4a4679', session, project: null, home: bot, bot, ...time, ok: true, again: false },
      { v: 1, kind: 'dispatch', id: 'ctx_2207ec4a4679', session: null, project, bot: null, ...time, ok: true, again: false },
      { v: 1, kind: 'wait', item: 1, bot, from: [project, bot], ...time },
      { v: 1, kind: 'name', session, project, name: 'a name' },
      { v: 1, kind: 'private', project, sessions: 1 }, { v: 1, kind: 'private', bot, sessions: 1 },
      { v: 1, kind: 'sum', bot, project, work: 1, sessions: 1 }, { v: 1, kind: 'sum', bot: null, project: null, work: 0, sessions: 0 }
    ]
    for (const line of lines) assert.deepEqual(parseLine(JSON.stringify(line)), line)
    for (const bad of ['x" autofocus onfocus="alert(1)', 'bot"><img src=x onerror=alert(1)>', '../../etc/passwd']) {
      for (const line of lines) {
        for (const [field, value] of Object.entries(line)) {
          if (!['session', 'project', 'bot', 'home', 'from'].includes(field) || value === null) continue
          const changed = JSON.stringify({ ...line, [field]: field === 'from' ? [project, bad] : bad })
          assert.equal(parseLine(changed), null, `${line.kind} ${field}`)
        }
      }
    }
  })
})

describe('one day', () => {
  test('two sessions at once count once together and each for itself', () => {
    const made = day([turn('s1', at(9), at(10)), turn('s2', at(9, 30), at(10, 30), { bot: 'bot-2' })])
    assert.equal(made.all.work, 90 * M)
    assert.deepEqual(made.sessions.map((session) => [session.key, session.work / M]), [['s1', 60], ['s2', 60]])
    assert.deepEqual(made.bots.map((bot) => [bot.id, bot.work / M]), [['bot-1', 60], ['bot-2', 60]])
    assert.deepEqual(made.projects, [{ key: 'p1', name: 'one' }])
  })

  test('a turn over midnight gives each day its part, from either file', () => {
    const over = turn('s1', at(23, 40), at(24, 20))
    assert.deepEqual(day([over]).sessions[0]!.pieces, [{ a: at(23, 40), b: at(24), by: 'mail', exact: true }])
    const next = buildDay({ day: '2026-12-25', now: at(48), keptSince: null, lines: [over], near: [over] })
    assert.deepEqual(next.sessions[0]!.pieces.map(({ a, b }) => [a, b]), [[at(24), at(24, 20)]])
    assert.equal(next.all.work, 20 * M)
    // Its file was written in another time zone, so that only the neighbour has it.
    assert.equal(day([], { near: [over] }).all.work, 20 * M)
  })

  test('the day the clocks go back has its 25 hours', () => {
    const which = '2026-11-01'
    const [from, to] = boundsOf(which)
    const made = buildDay({ day: which, now: to + 1, keptSince: null, lines: [turn('s1', from, to)] })
    assert.equal(made.all.work, 25 * 60 * M)
    assert.deepEqual([made.from, made.to], [from, to])
  })

  test('the time a turn waits for the owner is no work', () => {
    const made = day([turn('s1', at(9), at(10), { waits: [[at(9, 10), at(9, 40)]] })])
    assert.deepEqual(made.sessions[0]!.pieces.map(({ a, b }) => [a, b]), [[at(9), at(9, 10)], [at(9, 40), at(10)]])
    assert.deepEqual(made.sessions[0]!.asks, [[at(9, 10), at(9, 40)]])
    assert.equal(made.all.work, 30 * M)
  })

  test('what goes on now ends now; with an open question it stands still', () => {
    const now = at(12)
    const { end: _, ...open } = turn('s1', at(11), at(12))
    const made = day([], { now, running: [open, { ...open, session: 's2', waits: [[at(11, 30), null]] }] })
    assert.deepEqual(made.sessions[0]!.pieces, [{ a: at(11), b: now, by: 'mail', exact: true, running: true }])
    assert.deepEqual(made.sessions[1]!.pieces, [{ a: at(11), b: at(11, 30), by: 'mail', exact: true }])
    assert.deepEqual(made.sessions[1]!.asks, [[at(11, 30), null]])
    // Written meanwhile: the line counts, not what was still open a moment ago.
    assert.equal(day([turn('s1', at(11), at(11, 5))], { now, running: [open] }).sessions[0]!.pieces.length, 1)
  })

  test('an estimate goes when the record of the same time is there', () => {
    const guess = turn('s1', at(9, 1), at(9, 50), { exact: false })
    const made = day([guess, turn('s1', at(9), at(10)), turn('s1', at(11), at(12), { exact: false })])
    assert.deepEqual(made.sessions[0]!.pieces.map(({ a, exact }) => [a, exact]), [[at(9), true], [at(11), false]])
  })

  test('bursts: under 15 minutes apart is one, with its numbers', () => {
    const job = (id: string, start: number, end: number, bot: string | null = 'bot-1'): DispatchLine => ({
      v: 1, kind: 'dispatch', id, session: 's1', project: 'p1', bot, start, end, ok: true, again: false
    })
    const made = day([
      turn('s1', at(9), at(9, 20)), turn('s2', at(9, 34), at(10), { project: 'p2', bot: 'bot-2' }),
      turn('s3', at(10, 16), at(10, 18)),
      turn('chat', at(9, 50), at(10, 5), { project: null }),
      job('d1', at(8, 59, DAY), at(9, 21)), job('d2', at(8), at(10, 1)), job('d3', at(9), at(9, 1), null),
      // Of other days: not even counted.
      job('d4', at(-3), at(-2)), job('d5', at(30), at(31))
    ])
    assert.deepEqual(made.all.bursts, [
      { a: at(9), b: at(10), work: 46 * M, sessions: ['s2', 's1'], projects: ['p2', 'p1'], bots: ['bot-2', 'bot-1'], out: 1, back: 2, failed: 0 },
      { a: at(10, 16), b: at(10, 18), work: 2 * M, sessions: ['s3'], projects: ['p1'], bots: ['bot-1'], out: 0, back: 0, failed: 0 }
    ])
    assert.equal(made.sessions.find(({ key }) => key === 's1')!.dispatches.length, 3)
    const [first] = made.bots
    assert.deepEqual([first!.id, first!.bursts.length, first!.bursts[0]!.b, first!.bursts[0]!.back], ['bot-2', 1, at(10), 0])
    // A bot without work in a project: its chats.
    const chats = day([turn('chat', at(9), at(9, 30), { project: null, by: 'owner' })])
    assert.deepEqual([chats.all.work, chats.all.chat, chats.all.bursts.length], [0, 30 * M, 1])
  })

  test('pauses: over 45 minutes, and the little work in them', () => {
    const made = day([turn('s1', at(9), at(9, 30)), turn('s1', at(11), at(11, 2)), turn('s1', at(13), at(13, 30)), turn('s1', at(14), at(14, 30))])
    assert.deepEqual(made.all.pauses, [{ a: at(9, 30), b: at(13), work: 2 * M }])
    // Up to now, while the day goes on.
    const { pauses } = day([turn('s1', at(9), at(9, 30))], { now: at(11) }).all
    assert.deepEqual(pauses, [{ a: at(9, 30), b: at(11), work: 0 }])
  })

  test('what waited: how many at a time, since when, and only this day', () => {
    const wait = (item: number, start: number, end: number): WaitLine => ({ v: 1, kind: 'wait', item, bot: 'bot-1', start, end })
    const made = day([wait(1, at(-30), at(10)), wait(2, at(9), at(11)), wait(2, at(12), at(30))], {
      open: { dispatches: [], waits: [{ v: 1, kind: 'wait', item: 3, bot: 'bot-2', start: at(20) }] }
    })
    assert.deepEqual(made.waiting.items.map(({ item, spans, since }) => [item, spans, since]), [
      [1, [[at(0), at(10)]], at(-30)],
      [2, [[at(9), at(11)], [at(12), at(24)]], at(12)],
      [3, [[at(20), null]], at(20)]
    ])
    assert.deepEqual(made.waiting.steps.map(({ a, count }) => [(a - at(0)) / 3_600_000, count]), [[0, 1], [9, 2], [10, 1], [11, 0], [12, 1], [20, 2]])
  })

  test('each wait keeps its true start, also when the day cuts it, and says who ended it', () => {
    const wait = (item: number, start: number, end: number, by?: WaitLine['by']): WaitLine => ({ v: 1, kind: 'wait', item, bot: 'bot-1', start, end, ...(by ? { by } : {}) })
    // One twice: it began two days ago, was answered, and began again. The bot closed the second.
    const lines = [wait(1, at(-30), at(2), 'owner'), wait(1, at(5), at(6), 'bot'), wait(2, at(4), at(7)), wait(3, at(8), at(30), 'owner')]
    const items = (from: Line[], more: Partial<DayInput> = {}) => day(from, more).waiting.items.map(({ item, began, by }) => [item, began, by])
    // The third is still open when this day ends: who ended it tomorrow is not said today.
    assert.deepEqual(items(lines), [[1, [at(-30), at(5)], ['owner', 'bot']], [2, [at(4)], [null]], [3, [at(8)], [null]]])
    // A line from before says less than the one that came later, in any order.
    const [old, late] = [wait(4, at(1), at(2)), wait(4, at(1), at(2), 'owner')]
    for (const both of [[old, late], [late, old]]) assert.deepEqual(items(both), [[4, [at(1)], ['owner']]])
    assert.deepEqual(items([old], { near: [late] }), [[4, [at(1)], ['owner']]])
    for (const line of lines) assert.deepEqual(parseLine(JSON.stringify({ ...line, bot: 'bot-0001' })), { ...line, bot: 'bot-0001' })
    assert.equal(parseLine(JSON.stringify({ ...lines[0], bot: 'bot-0001', by: 'somebody' })), null)
  })

  test('a session without a bot counts for the one bot that handed it its work; with two, or somebody unknown, for nobody', () => {
    const job = (session: string, bot: string | null, n = 0): DispatchLine => ({ v: 1, kind: 'dispatch', id: `d-${session}-${bot}-${n}`, session, project: 'p1', bot, start: at(9), end: at(10), ok: true, again: n > 0 })
    const loose = (session: string, more: Partial<TurnLine> = {}) => turn(session, at(9), at(10), { bot: null, ...more })
    const lines: Line[] = [
      loose('one'), job('one', 'bot-1'), job('one', 'bot-1', 1), loose('two'), job('two', 'bot-1'), job('two', 'bot-2'), loose('unknown'), job('unknown', 'bot-1'), job('unknown', null),
      loose('nobody'), loose('owned', { bot: 'bot-3' }), job('owned', 'bot-1'), job('no-times', 'bot-2')
    ]
    const owners = (more: Partial<DayInput> = {}) => Object.fromEntries(day(lines, more).sessions.map(({ key, bot }) => [key, bot]))
    assert.deepEqual(owners(), { one: 'bot-1', two: null, unknown: null, nobody: null, owned: 'bot-3', 'no-times': 'bot-2' })
    const made = day(lines)
    assert.deepEqual(made.bots.map(({ id, work }) => [id, work / M]), [['bot-1', 60], [null, 60], ['bot-3', 60], ['bot-2', 0]])
    // What the owner chose goes first, and one of a private bot stays nobody's, whoever handed it work.
    assert.equal(owners({ ownerOf: (session, bot) => (session === 'one' ? 'bot-9' : bot) }).one, 'bot-9')
    assert.equal(owners({ ownerOf: (session, bot) => (session === 'one' ? undefined : bot) }).one, null)
    assert.equal(owners({ lockedBots: new Map([['bot-3', 'locked']]) }).owned, null)
    // A private bot that handed it out is nobody, and not a name either.
    assert.equal(owners({ lockedBots: new Map([['bot-1', 'locked']]) }).one, null)
    // The same when only the sum of the day stays.
    assert.deepEqual(sumsOf(DAY, [loose('one'), job('one', 'bot-1')], (_, bot) => bot).map(({ bot }) => bot), ['bot-1'])
  })

  test('two bots, one after the other: each has the work that came after its hand-out; a turn may begin a little sooner', () => {
    const job = (bot: string | null, start: number): DispatchLine => ({ v: 1, kind: 'dispatch', id: `d-${bot}-${start}`, session: 's', project: 'p1', bot, start, end: start + M, ok: true, again: false })
    const loose = (start: number, end: number) => turn('s', start, end, { bot: null })
    const parts = (lines: Line[], more: Partial<DayInput> = {}) => day(lines, more).sessions.map(({ bot, earlier, work, dispatches }) => [bot, earlier ?? false, work / M, dispatches.length])
    const both = [loose(at(9), at(10)), loose(at(12), at(13)), loose(at(15), at(15, 30)), job('bot-1', at(9)), job('bot-2', at(12)), job('bot-1', at(14, 59))]
    // The last one has the plain name, and all work is there once.
    assert.deepEqual(parts(both), [['bot-1', false, 90, 2], ['bot-2', true, 60, 1]])
    assert.equal(day(both).all.work, 150 * M)
    assert.deepEqual(sumsOf(DAY, both, (_, bot) => bot).map(({ bot, work }) => [bot, work / M]).sort(), [['bot-1', 90], ['bot-2', 60]])
    // Half a minute sooner than its hand-out by Orca's clocks; two minutes sooner nobody had handed it out.
    assert.deepEqual([parts([loose(at(9), at(10)), job('bot-1', at(9) + M / 2)]), parts([loose(at(9), at(10)), job('bot-1', at(9, 2))])], [[['bot-1', false, 60, 1]], [[null, false, 60, 1]]])
    // Any day counts, and somebody unknown, or private, who came later is nobody.
    const before = (bot: string | null, start = at(-20)) => ({ givers: () => [{ id: 'before', bot, out: start }] })
    assert.deepEqual(parts([loose(at(9), at(10))], before('bot-7')), [['bot-7', false, 60, 0]])
    assert.deepEqual(parts([loose(at(9), at(10)), job('bot-1', at(8))], before(null, at(8, 30))), [[null, false, 60, 1]])
    assert.deepEqual(parts([loose(at(9), at(10))], { ...before('bot-3'), lockedBots: new Map([['bot-3', 'locked']]) }), [[null, false, 60, 0]])
  })

  test('one hand-out counts once: Orca does not know its bot any more and the file does, also in a sum; private in either is nobody', () => {
    const job: DispatchLine = { v: 1, kind: 'dispatch', id: 'd-1', session: 's', project: 'p1', bot: 'bot-1', start: at(8), end: at(9), ok: true, again: false }
    const lines = [turn('s', at(8), at(8, 39), { bot: null }), job]
    const orca = (bot: string | null | undefined, id = 'd-1') => ({ givers: () => [{ id, bot, out: at(8) }] })
    const whose = (more: Partial<DayInput>, from: Line[] = lines) => day(from, more).sessions.map(({ bot }) => bot)
    const same = (_: string, bot: string | null) => bot
    assert.deepEqual([whose(orca(null)), whose(orca('bot-1')), whose({})], [['bot-1'], ['bot-1'], ['bot-1']])
    assert.deepEqual(sumsOf(DAY, lines, same, undefined, orca(null).givers).map(({ bot, work }) => [bot, work / M]), [['bot-1', 39]])
    // The other way round as well.
    assert.deepEqual(whose(orca('bot-2'), [lines[0]!, { ...job, bot: null }]), ['bot-2'])
    // Another hand-out at that moment is another one: then it is nobody's.
    assert.deepEqual(whose(orca(null, 'd-2')), [null])
    assert.deepEqual([whose(orca(undefined)), whose({ ...orca(null), lockedBots: new Map([['bot-1', 'locked']]) }), whose({ ...orca('bot-1'), lockedBots: new Map([['bot-1', 'locked']]) })], [[null], [null], [null]])
    assert.deepEqual(sumsOf(DAY, lines, same, undefined, orca(undefined).givers).map(({ bot }) => bot), [null])
    // The earlier of its two times counts, whichever record has it.
    const late = (bot: string | null) => ({ givers: () => [{ id: 'd-1', bot, out: at(11) }] })
    assert.deepEqual([whose(late('bot-1')), whose(late(null)), whose({ givers: () => [{ id: 'd-1', bot: 'bot-1', out: at(7) }] }, [lines[0]!, { ...job, start: at(8, 30) }])], [['bot-1'], ['bot-1'], ['bot-1']])
  })

  test('an item that was given to another bot is that one’s', () => {
    const wait = (bot: string, start: number, end: number): WaitLine => ({ v: 1, kind: 'wait', item: 1, bot, start, end })
    assert.deepEqual(day([wait('bot-1', at(8), at(9)), wait('bot-2', at(13), at(14))]).waiting.items.map(({ bot, since }) => [bot, since]), [['bot-2', at(13)]])
  })

  test('the items could not be read: also a day before does not say that nothing waited', () => {
    assert.deepEqual([day([], { off: ['turns', 'items'] }).off, day([], { off: ['turns', 'items'], now: at(12) }).off], [['items'], ['turns', 'items']])
  })

  test('an open item says what its sessions did since it began to wait, up to the end of that day', () => {
    const wait = (item: number, start: number, end: number): WaitLine => ({ v: 1, kind: 'wait', item, bot: 'bot-1', start, end })
    const work = (session: string | null, spans: [number, number][] | null) => ({ session, project: 'p1', spans })
    const links = new Map([
      [1, [work('s1', [[at(-60), at(-58)], [at(9), at(9, 30)], [at(26), at(28)]]), work('s2', null), work(null, null)]],
      [2, [work('s1', [[at(-60), at(-58)]])]], [3, [work('s1', [[at(9), at(10)]])]]
    ])
    // The third ended on this day: nothing stands still for it any more.
    const made = day([wait(1, at(-50), at(40)), wait(2, at(1), at(40)), wait(3, at(1), at(12))], { links })
    assert.deepEqual(made.waiting.items.map(({ item, links: found }) => [item, found]), [
      [1, [{ session: 's1', project: 'p1', last: at(9, 30), since: 30 * M }, { session: 's2', project: 'p1', last: null, since: 0 }, { session: null, project: 'p1', last: null, since: 0 }]],
      [2, [{ session: 's1', project: 'p1', last: at(-58), since: 0 }]], [3, undefined]
    ])
  })

  test('unknown is where nobody read for over two minutes, from the first time on', () => {
    const since = at(8)
    const lines = [...reads(since, at(9)), ...reads(at(10), at(12)), ...reads(at(12, 2), at(13))]
    const made = day(lines, { keptSince: since, now: at(13, 10) })
    assert.deepEqual(made.unknown, [[at(8, 59), at(10)], [at(11, 59), at(12, 2)], [at(12, 59), at(13, 10)]])
    assert.deepEqual(day(lines).unknown, [], 'nothing was kept yet')
    // The lines of the day before and after say that midnight was not missed.
    const all = [...reads(at(-1), at(0)), ...reads(at(24), at(25))]
    assert.deepEqual(day(reads(at(0), at(24)), { near: all, keptSince: at(-1), now: at(30) }).unknown, [])
  })

  test('of a private project only the number, whatever the lines say', () => {
    const lines: Line[] = [
      turn('s1', at(9), at(10), { project: 'secret', projectName: 'secret-name', name: 'secret-session' }),
      turn('s2', at(11), at(12), { project: 'secret' }),
      { v: 1, kind: 'dispatch', id: 'd1', session: 's1', project: 'secret', bot: 'bot-1', start: at(9), end: at(10), ok: true, again: false },
      { v: 1, kind: 'private', project: 'secret', sessions: 1 }, { v: 1, kind: 'private', project: 'secret', sessions: 3 }
    ]
    const made = day(lines, { locked: new Map([['secret', 'locked name']]) })
    assert.deepEqual(made.private, [{ of: 'project', key: 'secret', name: 'locked name', sessions: 3 }])
    assert.deepEqual([made.sessions, made.projects, made.all.bursts, made.bots], [[], [], [], []])
    assert.ok(!JSON.stringify(made).includes('secret-'))
  })

  test('of a bot that is only for private projects: how many chats, and what it did in an open one', () => {
    const lines: Line[] = [
      turn('c1', at(9), at(10), { project: null, by: 'owner', messages: { owner: 3 } }), turn('s1', at(9), at(10)),
      { v: 1, kind: 'wait', item: 1, bot: 'bot-1', start: at(9), end: at(10) }, { v: 1, kind: 'private', bot: 'bot-1', sessions: 2 },
      { v: 1, kind: 'dispatch', id: 'd1', session: 's1', project: 'p1', bot: 'bot-1', start: at(9), end: at(10), ok: true, again: false },
      { v: 1, kind: 'dispatch', id: 'd2', session: 'c1', project: null, home: 'bot-1', bot: 'bot-2', start: at(9), end: at(10), ok: true, again: false },
      { v: 1, kind: 'wait', item: 2, bot: 'bot-2', from: ['bot-1'], start: at(9), end: at(10) }
    ]
    const made = day(lines, { lockedBots: new Map([['bot-1', 'the bot']]) })
    assert.deepEqual(made.private, [{ of: 'bot', key: 'bot-1', name: 'the bot', sessions: 2 }])
    assert.deepEqual([made.sessions.map(({ key, bot }) => [key, bot]), made.all.chat, made.waiting.items, made.bots.map(({ id }) => id)], [[['s1', null]], 0, [], [null]])
    assert.equal(made.sessions[0]!.dispatches[0]!.bot, null)
  })

  test('a session that moved to another project is in both, each with its own time', () => {
    const made = day([turn('s1', at(9), at(10), { name: 'before' }), turn('s1', at(11), at(11, 30), { project: 'p2', name: 'after' })])
    assert.deepEqual(made.sessions.map(({ key, project, name, work }) => [key, project, name, work / M]), [['s1', 'p1', 'before', 60], ['s1', 'p2', 'after', 30]])
  })

  test('the owner decides whose a session is, and a new name goes before the old one', () => {
    const lines: Line[] = [turn('s1', at(9), at(10)), { v: 1, kind: 'name', session: 's1', project: 'p1', name: 'later' }]
    const made = day(lines, { ownerOf: () => 'bot-9', bots: new Map([['bot-9', 'nine']]) })
    assert.deepEqual([made.sessions[0]!.bot, made.sessions[0]!.name, made.bots[0]!.name], ['bot-9', 'later', 'nine'])
    assert.equal(day(lines, { sessions: new Map([['s1', 'live']]) }).sessions[0]!.name, 'live')
  })

  test("in a bot's own chat: what answers the owner, and who wrote", () => {
    const made = day([
      turn('c', at(9), at(9, 10), { project: null, by: 'owner', messages: { owner: 1 } }),
      turn('c', at(10), at(10, 30), { project: null, by: 'mail', messages: { mail: 2, schedule: 1 } })
    ])
    const [bot] = made.bots
    assert.deepEqual([bot!.chat / M, bot!.mine / M, bot!.messages], [40, 10, { owner: 1, mail: 2, schedule: 1, command: 0, other: 0 }])
    assert.equal(made.sessions[0]!.name, '')
  })

  test('a session whose times are gone still shows what it was handed', () => {
    const made = day([{ v: 1, kind: 'dispatch', id: 'd1', session: 's7', project: 'p1', bot: 'bot-1', start: at(9), end: at(10), ok: false, again: true, asks: [[at(9, 5), at(9, 6)]] }])
    assert.deepEqual(made.sessions[0]!.dispatches, [{ bot: 'bot-1', out: at(9), back: at(10), ok: false, again: true, asks: [[at(9, 5), at(9, 6)]] }])
    assert.deepEqual([made.sessions[0]!.pieces, made.all.work], [[], 0])
  })

  test('what a day comes to later', () => {
    const lines = [turn('s1', at(9), at(10)), turn('s2', at(9, 30), at(10, 30)), turn('c', at(23, 50), at(24, 10), { project: null })]
    assert.deepEqual(sumsOf(DAY, lines, (_, bot) => bot), [
      { bot: 'bot-1', project: 'p1', projectName: 'one', work: 90 * M, sessions: 2 },
      { bot: 'bot-1', project: null, work: 10 * M, sessions: 1 }
    ])
    const made = day([{ v: 1, kind: 'sum', bot: 'bot-1', project: 'p1', projectName: 'one', work: 90 * M, sessions: 2 }], { keptSince: at(0) })
    assert.deepEqual([made.detail, made.unknown, made.projects[0]!.name, made.sums[0]!.work], ['sums', [], 'one', 90 * M])
  })

  test('work handed to a session nobody knows stands by itself, so that all of it can be counted again', () => {
    const lines: Line[] = [turn('s', at(9), at(10), { bot: 'bot-1' }), { v: 1, kind: 'dispatch', id: 'd', session: null, project: 'p1', bot: 'bot-1', start: at(9), end: at(9.5), ok: true, again: false }]
    const made = day(lines)
    assert.deepEqual(made.handed, [{ bot: 'bot-1', project: 'p1', out: at(9), back: at(9.5), ok: true }])
    assert.deepEqual([made.bots[0]!.bursts[0]!.out, made.bots[0]!.bursts[0]!.back], [1, 1])
    assert.deepEqual(day(lines, { locked: new Map([['p1', 'one']]) }).handed, [])
  })

  test('500 turns take less than 100 ms, and the answer fits', () => {
    const lines: Line[] = reads(at(0), at(24))
    for (let n = 0; n < 500; n++) lines.push(turn(`session-${n % 80}`, at(0, n * 2.5), at(0, n * 2.5 + 20), { bot: `bot-${n % 8}`, project: n % 3 ? `p${n % 12}` : null }))
    const make = () => day(lines, { keptSince: at(0) })
    // Only the time it had the processor: on a busy Mac it waits for that, and waiting is not slow code. The best of a few.
    const { cpuUsage } = process as unknown as { cpuUsage(since?: { user: number; system: number }): { user: number; system: number } }
    const took: number[] = []
    while (took.length < 10 && !(Math.min(...took) < 100)) {
      const start = cpuUsage()
      make()
      const { user, system } = cpuUsage(start)
      took.push((user + system) / 1000)
    }
    assert.ok(Math.min(...took) < 100, `${took.map(Math.round).join(', ')} ms`)
    const made = make()
    assert.equal(made.sessions.reduce((sum, session) => sum + session.pieces.length, 0), 500)
    assert.ok(JSON.stringify(made).length < 500_000)
    assert.equal(new Set(lines.map(keyOf)).size, lines.length)
    assert.equal(dayOf(at(0)), DAY)
  })
})

describe('how many items wait', () => {
  type Spans = [number, number | null][]
  /** As it was until 0.1.1: every item looked at again at every moment. */
  const plain = (items: { spans: Spans }[], end: number) => {
    const edges = [...new Set(items.flatMap((item) => item.spans.flatMap(([a, b]) => [a, b ?? end])))].sort((x, y) => x - y)
    return edges.slice(0, -1).map((a, index) => ({ a, b: edges[index + 1]!, count: items.filter((item) => item.spans.some(([x, y]) => x <= a && (y ?? end) > a)).length }))
  }
  test('the same steps as counting them one by one: ties, gaps, no length, open ones, two waits of one item at once', () => {
    assert.deepEqual(stepsOf([], 9), [])
    assert.deepEqual(stepsOf([{ spans: [[1, 4], [2, 6]] }, { spans: [[4, 4]] }, { spans: [[8, null]] }], 9), [
      { a: 1, b: 2, count: 1 }, { a: 2, b: 4, count: 1 }, { a: 4, b: 6, count: 1 }, { a: 6, b: 8, count: 0 }, { a: 8, b: 9, count: 1 }
    ])
    let seed = 7
    const below = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let round = 0; round < 500; round++) {
      const items = Array.from({ length: below(8) }, () => ({
        spans: Array.from({ length: 1 + below(3) }, (): [number, number | null] => {
          const a = below(20)
          return [a, below(5) === 0 ? null : a + below(6)]
        })
      }))
      assert.deepEqual(stepsOf(items, 26), plain(items, 26))
    }
  })
  test('each item is looked at once, not once for each moment', () => {
    let looks = 0
    const items = Array.from({ length: 200 }, (_, n) => ({
      get spans(): Spans {
        looks++
        return [[n * 2, n * 2 + 3]]
      }
    }))
    assert.equal(stepsOf(items, 1000).length, 399)
    assert.equal(looks, 200)
  })
})
