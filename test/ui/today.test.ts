// What says "today" is of the calendar day, whatever hours are in view: random days, every range and a few zooms, against
// what the made-up day says by itself. And two days joined over midnight against each wait as it was.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { TimelineDay } from '../../src/protocol.ts'
import { buildDay, clip, lengthOf } from '../../src/timeline/day.ts'
import { boundsOf, moveDay, type Line, type WaitLine } from '../../src/timeline/lines.ts'
import { idOf, join } from '../../src/ui/time/shown.ts'
import { wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { at } from './days.ts'
import { deckOf, type Deck, type DeckItem, type DeckSession, type When } from './decks.ts'
import { inParallel, Kit } from './kit.ts'
import { drawn } from './only.ts'
import { pages } from './times-kit.ts'

const kit = await Kit.start()
const { on, settle } = pages(kit)
const { time: T, and } = wordsIn('en')
const [DAY, MINUTE] = ['2026-03-18', 60_000]

/** The same numbers with every run. */
const dice = (seed: number) => {
  let state = seed
  return (below: number): number => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return Math.floor((state / 2_147_483_648) * below)
  }
}
const said = (minutes: number): When => {
  const inDay = ((minutes % 1440) + 1440) % 1440
  const back = -Math.floor(minutes / 1440)
  return `${back > 0 ? `-${back} ` : ''}${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`
}
const clock = (minutes: number) => said(minutes).slice(-5)

const BOTS = ['Kite', 'Owl', 'Moss', 'Fern'] as const
const PROJECTS = ['shoreline', 'almanac', 'lantern'] as const
/** A day in minutes from midnight, some of it before that. */
function randomDay(seed: number) {
  const roll = dice(seed)
  const now = [25, 100, 560, 930, 1275][roll(5)]! + roll(30)
  const jobs = Array.from({ length: 3 + roll(6) }, (_, n) => {
    const [bot, project] = [BOTS[roll(3)]!, PROJECTS[roll(3)]!]
    const work = Array.from({ length: roll(4) }, () => {
      const from = roll(2) ? roll(Math.max(1, now - 6)) : roll(now + 400) - 400
      return [from, Math.min(now - 1, from + 5 + roll(90))] as [number, number]
    }).sort((x, y) => x[0] - y[0]).filter(([a, b], i, all) => b > a && (i === 0 || a > all[i - 1]![1]))
    return { bot, project, name: `Session ${n}`, work }
  }).filter(({ work }) => work.length > 0)
  const waits = Array.from({ length: roll(7) }, (_, n) => {
    const since = roll(now + 900) - 900
    const end = roll(3) ? Math.min(now - 1, since + 3 + roll(500)) : null
    return { bot: BOTS[roll(4)]!, title: `Question ${n}?`, since, end: end !== null && end > since ? end : null, by: (['owner', 'owner', 'bot', 'closed', undefined] as const)[roll(5)], to: roll(2) && jobs.length ? [jobs[roll(jobs.length)]!.name] : undefined }
  })
  const deck: Deck = {
    day: DAY, now: clock(now), bots: BOTS.map((name) => ({ id: name.toLowerCase(), name })),
    sessions: jobs.map(({ bot, project, name, work }): DeckSession => ({ bot: bot.toLowerCase(), project, name, work: work.map(([a, b]) => [said(a), said(b)]) })),
    items: waits.map(({ bot, title, since, end, by, to }): DeckItem => ({ title, bot: bot.toLowerCase(), since: said(since), ...(end === null ? {} : { end: said(end), ...(by ? { by } : {}) }), ...(to ? { to } : {}) }))
  }
  // What is true of today, without any of the code that draws it.
  const last = (test: (job: (typeof jobs)[number]) => boolean) => Math.max(0, ...jobs.filter(test).flatMap(({ work }) => work.map(([, b]) => b)))
  const answered = (bot?: string) => waits.filter((one) => one.end !== null && one.end > 0 && one.by === 'owner' && (bot === undefined || one.bot === bot))
  return { deck, now, jobs, last, answered }
}
type Truth = ReturnType<typeof randomDay>

interface Seen {
  folds: string[]
  rows: { row: string; tail: string }[]
}
/** The folded lines, and what stands at the end of each line with whose it is. */
const look = (page: Page): Promise<Seen> =>
  page.run(() => {
    const list = (query: string) => Array.from(document.querySelectorAll<HTMLElement>(query))
    const middle = (one: HTMLElement) => one.getBoundingClientRect().top + one.getBoundingClientRect().height / 2
    const names = list('button.tn[data-key^="n-"],button.tq.job')
    return {
      folds: list('.tl-fold').map((one) => one.innerText.replace(/\s+/g, ' ').trim()),
      rows: list('.tl-tail').flatMap((tail) => {
        const own = names.filter((one) => Math.abs(middle(one) - middle(tail)) < 12)[0]
        return own ? [{ row: own.dataset.key!, tail: tail.innerText.replace(/\s+/g, ' ').trim() }] : []
      })
    }
  })

function check(where: string, { folds, rows }: Seen, { last, answered, jobs }: Truth, bot?: string): string[] {
  const wrong: string[] = []
  const fail = (say: string) => wrong.push(`${where}: ${say}`)
  const mine = answered(bot)
  const line = folds.find((one) => /answered/.test(one)) ?? ''
  if (line ? !line.startsWith(T.answered(mine.length, true)) : mine.length > 0) fail(`${mine.length} answered, said “${line}”`)
  if (mine.length) {
    const longs = mine.map(({ since, end }) => end! - since).sort((x, y) => x - y)
    const half = longs.length >> 1
    const median = longs.length % 2 ? longs[half]! : (longs[half - 1]! + longs[half]!) / 2
    if (median < 1440 && !line.includes(`${T.median(T.len(median * MINUTE))}`)) fail(`median ${median} min, said “${line}”`)
  }
  for (const { row, tail } of rows) {
    const [, project, name] = /^n-(shoreline|almanac|lantern)-(\w+)$/.exec(row) ?? []
    const session = jobs.find((one) => row.includes(`${one.name} `))
    const end = name ? last((one) => one.bot === name && one.project === project) : session ? last((one) => one === session) : null
    if (end === null) continue
    const isNone = tail.includes(T.noWorkYet(true))
    if (isNone && end > 0) fail(`${row} worked until ${clock(end)}, said “${tail}”`)
    if (end === 0 && /\d\d:\d\d/.test(tail)) fail(`${row} did nothing today, said “${tail}”`)
    const time = /(?:last )?(\d\d:\d\d)/.exec(tail)?.[1]
    if (time && end > 0 && time !== clock(end)) fail(`${row} worked until ${clock(end)}, said “${tail}”`)
  }
  if (bot !== undefined) return wrong
  // One with a line of its own says it there.
  const drawn = new Set(rows.map(({ row }) => row.split('-').at(-1)))
  const lazy = BOTS.filter((one) => last((job) => job.bot === one) === 0 && !drawn.has(one))
  const none = folds.find((one) => one.endsWith(` ${lazy.join(and)}`) || /without project work today/.test(one)) ?? ''
  if (/today/.test(none) && !none.endsWith(lazy.join(and))) fail(`without work today: ${lazy.join()}, said “${none}”`)
  const away = folds.find((one) => /without project work in these hours/.test(one)) ?? ''
  for (const one of lazy) if (new RegExp(`\\b${one}\\b`).test(away)) fail(`${one} did nothing at all today, said “${away}”`)
  return wrong
}

describe('“today” is the calendar day', () => {
  drawn('random days: in every range and at any zoom each sentence with “today”, and each “last”, says the same as the whole day', async () => {
    const wrong: string[] = []
    let count = 0
    await inParallel(Array.from({ length: 48 }, (_, n) => n + 1), async (seed) => {
      const truth = randomDay(seed)
      const roll = dice(seed * 7)
      const bot = seed % 3 === 0 ? BOTS[seed % 4]! : undefined
      const more = { ...deckOf(truth.deck), ...(bot ? { lastViewed: { bot: bot.toLowerCase() } } : {}) }
      await on({ locale: 'en', view: bot ? 'one' : 'all', size: [1280, 900], settings: { view: 'timeline' }, more }, async (page) => {
        for (const range of ['day', 'busy', 'h3', 'h6', 'work'] as const) {
          await page.click(`[data-tl="range:${range}"]`)
          await page.until((one) => document.querySelector(`[data-tl="range:${one}"]`)!.getAttribute('aria-pressed') === 'true', range)
          await settle(page)
          wrong.push(...check(`${seed} ${range}`, await look(page), truth, bot))
          count++
          const isThere = await page.run(() => document.querySelector('.scale') !== null)
          if (!isThere || range === 'busy') continue
          for (let i = 0; i < 2 + roll(6); i++) await page.wheel('.scale', 60 + roll(500), { y: -300 })
          await settle(page)
          wrong.push(...check(`${seed} ${range}, zoomed`, await look(page), truth, bot))
          count++
        }
      })
    }, 5)
    if (kit) assert.ok(count > 300, String(count))
    assert.equal(wrong.slice(0, 20).join('\n'), '')
  })
  drawn('three answers, the last hours hold one of them: three, in every range; a bot that worked in the morning is not said to have done nothing', async () => {
    const deck: Deck = {
      day: DAY, now: '15:30', bots: [{ id: 'kite', name: 'Kite' }, { id: 'owl', name: 'Owl' }, { id: 'moss', name: 'Moss' }],
      sessions: [{ bot: 'kite', project: 'shoreline', name: 'Tide table', work: [['08:00', '11:00']] }, { bot: 'owl', project: 'almanac', name: 'Season data', work: [['14:00', '15:00']] }],
      items: [['06:30', '07:30'], ['08:00', '09:00'], ['13:00', '14:30']].map(([since, end], n): DeckItem => ({ title: `Question ${n}?`, bot: 'kite', since: since!, end: end!, by: 'owner' }))
    }
    await on({ locale: 'en', view: 'all', settings: { view: 'timeline' }, more: deckOf(deck) }, async (page) => {
      for (const [range, away] of [['day', []], ['h3', [`${T.awayBots(1)} Kite`]], ['h6', []]] as const) {
        await page.click(`[data-tl="range:${range}"]`)
        await settle(page)
        const { folds } = await look(page)
        assert.deepEqual(folds, [`${T.answered(3, true)} ${T.median('1 h')}`, ...away, `${T.restBots(1, true, true)} Moss`], range)
      }
      assert.ok((await page.run(() => document.querySelector('.tl-h')!.textContent!)).endsWith(T.workIn(2, true)))
      await page.click('[data-tl="range:h3"]')
      await settle(page)
      await page.click('[data-old="tl|away"]')
      assert.ok((await page.run(() => document.getElementById('stage')!.innerText)).includes(T.last('11:00')))
    })
  })
})

describe('two days as one', () => {
  test('3000 random items around midnight: each wait has its own start, end and who ended it, and none is shorter than nothing', () => {
    const [from, to] = [boundsOf(moveDay(DAY, -1))[0], boundsOf(DAY)[0]]
    const roll = dice(4242)
    for (let round = 0; round < 3000; round++) {
      const now = to + (1 + roll(170)) * MINUTE
      const lines: WaitLine[] = []
      let time = from - roll(2000) * MINUTE
      let open: WaitLine | null = null
      while (time < now) {
        const start = time + (1 + roll(900)) * MINUTE
        const end = start + (1 + roll(900)) * MINUTE
        if (start >= now) break
        const wait: WaitLine = { v: 1, kind: 'wait', item: 1, bot: 'bot-0001', start, end, by: (['owner', 'bot', 'closed'] as const)[roll(3)]! }
        if (end >= now) open = wait
        else lines.push(wait)
        time = end
      }
      const { end: _end, by: _by, ...going } = open ?? ({} as WaitLine)
      const make = (day: string): TimelineDay => buildDay({ day, now, keptSince: null, lines, open: { dispatches: [], waits: open ? [going] : [] } })
      const [item] = join(make(moveDay(DAY, -1)), make(DAY)).waiting.items
      const all = [...lines, ...(open ? [open] : [])].filter(({ end }) => end > from)
      if (!all.length) {
        assert.equal(item, undefined)
        continue
      }
      const expected = all.map((wait) => [Math.max(from, wait.start), wait === open ? null : wait.end, wait.start, wait === open ? null : wait.by])
      assert.deepEqual(item!.spans.map(([a, b], i) => [a, b, item!.began![i], item!.by![i]]), expected, `round ${round}`)
      assert.equal(item!.since, all.at(-1)!.start)
    }
  })
  test('other items may have waited on one of the two days: then on both together', () => {
    const make = (day: string, unsure: boolean) => buildDay({ day, now: boundsOf(DAY)[0] + 60 * MINUTE, keptSince: null, lines: [], unsure })
    const said = [[false, false], [true, false], [false, true]].map(([a, b]) => join(make(moveDay(DAY, -1), a!), make(DAY, b!)).waiting.unsure)
    assert.deepEqual(said, [undefined, true, true])
  })
  test('400 random nights: work of each bot, and of nobody, over both days is that of the two days cut to the hours in view', () => {
    const [from, to] = [boundsOf(moveDay(DAY, -1))[0], boundsOf(DAY)[0]]
    const roll = dice(77)
    for (let round = 0; round < 400; round++) {
      const now = to + (10 + roll(300)) * MINUTE
      const lines: Line[] = []
      for (let n = 0; n < 3; n++) {
        let time = to - (30 + roll(500)) * MINUTE
        while (time < now) {
          const start = time + roll(60) * MINUTE
          const end = Math.min(now, start + (5 + roll(120)) * MINUTE)
          if (start >= now) break
          if (roll(2)) lines.push({ v: 1, kind: 'dispatch', id: `d-${lines.length}`, session: `s-${n}`, project: 'p1', bot: [null, 'bot-1', 'bot-2', 'bot-3'][roll(4)]!, start, end: Math.min(now, start + (1 + roll(400)) * MINUTE), ok: true, again: false })
          lines.push({ v: 1, kind: 'turn', session: `s-${n}`, bot: null, project: 'p1', agent: 'claude', start, end, exact: true, by: 'mail' })
          time = end + MINUTE
        }
      }
      const givers = (session: string) => lines.flatMap((line) => (line.kind === 'dispatch' && line.session === session ? [{ id: line.id, bot: line.bot, out: line.start }] : []))
      const [before, day] = [moveDay(DAY, -1), DAY].map((one) => buildDay({ day: one, now, keptSince: null, lines, givers })) as [TimelineDay, TimelineDay]
      const both = join(before, day)
      const view: [number, number] = [Math.max(from, now - (1 + roll(360)) * MINUTE), now]
      const workOf = ({ sessions }: TimelineDay) => {
        const found: Record<string, number> = {}
        for (const { key, bot, pieces } of sessions) found[`${key} ${bot}`] = (found[`${key} ${bot}`] ?? 0) + lengthOf(clip(pieces.map(({ a, b }): [number, number] => [a, b]), ...view)) / MINUTE
        return found
      }
      const [one, two] = [workOf(before), workOf(day)]
      const sum = Object.fromEntries([...new Set([...Object.keys(one), ...Object.keys(two)])].map((key) => [key, (one[key] ?? 0) + (two[key] ?? 0)]))
      assert.deepEqual(workOf(both), sum, `round ${round}`)
      // Nobody has two names for one line, the newest has the plain one, and each hand-out is there once.
      const ids = both.sessions.map(idOf)
      assert.equal(new Set(ids).size, ids.length)
      const outs = both.sessions.flatMap(({ key, dispatches }) => dispatches.map(({ out }) => `${key} ${out}`))
      assert.equal(outs.length, new Set(lines.flatMap((line) => (line.kind === 'dispatch' && line.end >= from ? [`${line.session} ${line.start}`] : []))).size)
    }
  })
  drawn('just after midnight, asked twice around it: the last hours say of today what the whole day says', () => {
    const wait = (from: [number, number, number], end: [number, number, number] | null, by?: WaitLine['by']): WaitLine => ({
      v: 1, kind: 'wait', item: 1, bot: 'kite', start: at(moveDay(DAY, from[0]), from[1], from[2]), end: end ? at(moveDay(DAY, end[0]), end[1], end[2]) : 0, ...(by ? { by } : {})
    })
    const deck: Deck = {
      day: DAY, now: '00:40', bots: [{ id: 'kite', name: 'Kite' }], sessions: [{ bot: 'kite', project: 'shoreline', name: 'Tide table', work: [['-1 20:00', '-1 23:30']] }],
      items: [{ title: 'Twice?', bot: 'kite', since: '-1 22:00', end: '-1 23:00', by: 'bot' }],
      more: {}
    }
    const more = deckOf(deck)
    for (const day of Object.values(more.days!)) {
      const { waiting } = buildDay({ day: day.day, now: more.now!, keptSince: null, lines: [wait([-1, 22, 0], [-1, 23, 0], 'bot'), wait([0, 0, 10], [0, 0, 20], 'owner')] })
      day.waiting = { ...waiting, items: waiting.items.map((item) => ({ ...item, title: 'Twice?' })) }
    }
    return on({ locale: 'en', view: 'all', settings: { view: 'timeline' }, more }, async (page) => {
      for (const range of ['day', 'h3', 'h6']) {
        await page.click(`[data-tl="range:${range}"]`)
        await page.until((one) => document.querySelector(`[data-tl="range:${one}"]`)!.getAttribute('aria-pressed') === 'true', range)
        await settle(page)
        assert.equal((await look(page)).folds[0], `${T.answered(1, true)} ${T.median('10 min')}`, range)
      }
    })
  })
})

test('ends', () => kit?.close())
