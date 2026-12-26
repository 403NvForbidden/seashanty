// The timeline when only a part of a day is in view, when a day ends or cannot be read, and what the page
// keeps over a drawing: every number has to be of the hours in view, and of nothing else.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { TimelineDay } from '../../src/protocol.ts'
import { boundsOf, moveDay, type Line } from '../../src/timeline/lines.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { at, dayOf, job, key, NOW, reads, timeline, today, TODAY, turns, yesterday } from './days.ts'
import { inParallel, Kit } from './kit.ts'
import { drawn } from './only.ts'
import { pages, type More } from './times-kit.ts'
import { busy, fixtureOf, overviewOf, type Fixture, type World } from './worlds.ts'

const kit = await Kit.start()
const { on, textOf, titleOf, asked, settle, hours, with_, waitFor, whose, workSaid, isPressed } = pages(kit)
/** What a bracket says when it is pointed at. */
const hintOf = (page: Page, n = 0) => page.run((i) => document.querySelectorAll<HTMLElement>('.burst')[i]!.title, n)
const T = words.time
const M = 60_000
const TIDE = key('p-shore', 0)
const KITE = { kind: 'bot' as const, bot: 'kite' }

/** The busy world at another time. */
const atTime = (now: number, days: Record<string, TimelineDay>, world: World = busy, more: Partial<Fixture> = {}): Partial<Fixture> => {
  const base = timeline(days, world)
  return { ...base, ...fixtureOf(world, { settings: base.settings!, lastViewed: { bot: 'kite' }, days: base.days!, now }, overviewOf(world, now)), ...more }
}
const side = (more: Partial<Fixture>, size: [number, number] = [300, 760]): More => ({ view: 'side', size, settings: { side: 'timeline' }, more: { ...more, focus: KITE } })
const tide = (day: string, list: Parameters<typeof turns>[5]): Line[] => turns(day, TIDE, 'kite', 'p-shore', '潮汐表 改版', list)
const wheel = async (page: Page, y: number, times: number, x = 300) => {
  for (let i = 0; i < times; i++) await page.wheel('.scale', x, { y })
  await settle(page)
}
/** The worker says something else from now on, and the clock of the page is moved. */
const later = (page: Page, days: Record<string, TimelineDay>, by = 0) =>
  page.run((next, ms) => {
    const { now } = Date
    Date.now = () => now() + ms
    Object.assign(fake.fixture!.days!, next)
    fake.push(['snapshot'])
  }, days, by)
/** The sum at a bot's line. */
const sumOf = (page: Page, bot: string, project: string) =>
  page.run((label) => document.querySelector(`.hit[data-key="${label}"]`)?.getAttribute('aria-label') ?? null, `l-${project}-${bot}`)

describe('a part of the day', () => {
  drawn('work handed out to a hidden project counts nowhere', () => {
    const lines = [...tide(TODAY, [[[9, 0], 30]]), job(TODAY, TIDE, 'kite', 'p-shore', [9, 0], [9, 30]), { ...job(TODAY, 'x', 'kite', 'p-lantern', [9, 5], [9, 20]), session: null } as Line]
    const world = { ...busy, changes: [{ kind: 'hidden' as const, key: 'p-lantern', on: true }] }
    return on({ view: 'one', more: timeline({ [TODAY]: dayOf(TODAY, { lines }) }, world) }, async (page) => {
      assert.ok((await hintOf(page)).includes(T.given(1, 1, 0)), await hintOf(page))
    })
  })
  drawn('the hours go on answering where nothing is in view', () =>
    on({ view: 'one', more: with_(dayOf(TODAY, { lines: tide(TODAY, [[[9, 0], 60], [[14, 0], 60]]) })) }, async (page) => {
      await page.click('[data-tl="range:day"]')
      // To the evening, where the bot did nothing.
      await wheel(page, -300, 6, 600)
      const empty = await hours(page)
      assert.equal(await page.run(() => document.querySelectorAll('.work').length), 0, empty)
      await wheel(page, 300, 2, 600)
      const wider = await hours(page)
      assert.notEqual(wider, empty)
      await page.run(() => document.querySelector<HTMLElement>('.scale')!.focus())
      await page.press('-')
      await settle(page)
      assert.notEqual(await hours(page), wider)
      await page.press('0')
      await settle(page)
      assert.equal(await hours(page), T.fromTo('00:00', '00:00'))
    }))
  drawn('short sessions are one number with their work of the hours in view, and have their lines when it is opened', () => {
    const lines = [...tide(TODAY, [[[9, 0], 20]]), ...turns(TODAY, 's1', 'kite', 'p-shore', 'a', [[[9, 5], 0.5]]), ...turns(TODAY, 's2', 'kite', 'p-shore', 'b', [[[14, 0], 0.5]])]
    return on({ view: 'one', more: with_(dayOf(TODAY, { lines })) }, async (page) => {
      const fold = async () => (await textOf(page, '[data-old="tl|rest-p-shore"]')).replace(/\s+/g, ' ').trim()
      assert.equal(await fold(), `${T.smallOnes(2)} ${T.len(M)}`)
      await wheel(page, -300, 5, 58)
      // The rows stay while somebody zooms.
      assert.equal(await fold(), `${T.smallOnes(2)} ${T.len(M / 2)}`, await hours(page))
      const lanes = () => page.run(() => document.querySelectorAll('.hit[data-tl^="session:"]').length)
      const before = await lanes()
      await page.click('[data-old="tl|rest-p-shore"]')
      assert.deepEqual([before, await lanes()], [1, 3])
    })
  })
  drawn('the page of a session tells all of its day, from a burst and from every range', () =>
    inParallel(['burst', 'h3', 'work', 'wheel'], (from) =>
      on({ view: 'one' }, async (page) => {
        const open = `.hit[data-tl="session:${TIDE} p-shore"]`
        await page.click(open)
        const whole = [await titleOf(page), await textOf(page)]
        assert.equal(whole[0], T.titleSession(T.len(149 * M), T.len(236 * M)))
        await page.press('Escape')
        if (from === 'burst') await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.burst')).at(-1)!.click())
        else if (from === 'wheel') await wheel(page, -300, 3, 600)
        else await page.click(`[data-tl="range:${from}"]`)
        await page.run((query) => document.querySelector<HTMLElement>(query)!.click(), open)
        assert.deepEqual([await titleOf(page), await textOf(page)], whole, from)
      })))

  drawn('zoomed out again after a burst: every row and sum of the hours that are in view now', () =>
    on({}, async (page) => {
      // From a burst of one bot to all of them, in the same hours.
      const all = async () => [await workSaid(page), await sumOf(page, '纸鸢工坊', 'shoreline'), await sumOf(page, T.goneBot, 'sunken-wreck')]
      const before = await all()
      await page.click('.hit[data-tl="bot:kite"]')
      const lanes = () => page.run(() => document.querySelectorAll('.hit[data-tl^="session:"]').length)
      const [many, whole] = [await lanes(), await titleOf(page)]
      await page.click('.burst')
      assert.ok((await lanes()) < many)
      const hint = await hintOf(page)
      await wheel(page, 400, 12, 500)
      assert.equal(await hours(page), T.fromTo('00:00', '15:30'))
      assert.deepEqual([await lanes(), await titleOf(page)], [many, whole])
      assert.notEqual(await hintOf(page, 1), hint)
      await page.click('.tl-pick')
      await page.click('#who [data-tl="all"]')
      assert.deepEqual(await all(), before)
      assert.ok((await page.run(() => Array.from(document.querySelectorAll('g.x[data-b="纸鸢工坊"] .work')).length)) > 1)
    }))
  drawn('the same in the sidebar', () =>
    on(side(timeline()), async (page) => {
      const sum = T.len(today().bots.find(({ id }) => id === 'kite')!.work)
      assert.ok((await textOf(page, '.tl-when')).includes(sum))
      await page.click('.tl-block')
      assert.ok(!(await textOf(page, '.tl-when')).includes(sum))
      for (let i = 0; i < 12; i++) await page.wheel('.scale', 20, { y: 400 })
      await settle(page)
      assert.ok((await textOf(page, '.tl-when')).includes(sum), await textOf(page, '.tl-when'))
    }))
  drawn('a piece that reaches out of the hours counts only with what lies in them', () =>
    on({ more: with_(dayOf(TODAY, { lines: tide(TODAY, [[[7, 30], 60]]) })) }, async (page) => {
      await page.click('[data-tl="range:work"]')
      assert.ok((await sumOf(page, '纸鸢工坊', 'shoreline'))!.includes(T.len(30 * M)))
      assert.ok((await workSaid(page)).startsWith(T.len(30 * M)))
    }))

  drawn('a zoom left open for hours: what came since has its row and its sum', () =>
    on({ more: atTime(NOW, { [TODAY]: dayOf(TODAY, { lines: tide(TODAY, [[[9, 0], 60]]) }) }) }, async (page) => {
      await wheel(page, -100, 1, 500)
      const now = at(TODAY, 19)
      await later(page, { [TODAY]: dayOf(TODAY, { now, lines: [...tide(TODAY, [[[9, 0], 60], [[16, 30], 120]]), ...turns(TODAY, 'new', 'moss', 'p-compass', '后来的', [[[17, 0], 30]])] }) }, now - NOW)
      await page.until(() => fake.asked.filter(({ name }) => name === 'timeline').length === 2)
      await wheel(page, 400, 12, 500)
      assert.equal(await hours(page), T.fromTo('00:00', '19:00'))
      assert.ok((await sumOf(page, '纸鸢工坊', 'shoreline'))!.includes(T.len(180 * M)))
      assert.ok((await sumOf(page, '青苔', 'compass'))!.includes(T.len(30 * M)))
      assert.ok((await workSaid(page)).endsWith(T.workIn(2, false)), await workSaid(page))
    }))
  drawn('sessions are counted once, and handovers alike, on the whole day and after a press', () => {
    const lines = [
      ...turns(TODAY, 'both', 'kite', 'p-shore', '两边跑', [[[9, 0], 20], [[9, 40], 20]]), ...turns(TODAY, 'both', 'kite', 'p-almanac', '两边跑', [[[9, 25], 12]]),
      job(TODAY, 'both', 'kite', 'p-shore', [9, 0], [9, 20]), { ...job(TODAY, 'x', 'kite', 'p-shore', [9, 5], [9, 30]), session: null } as Line
    ]
    return on({ view: 'one', more: with_(dayOf(TODAY, { lines })) }, async (page) => {
      for (const press of [false, true]) {
        if (press) await page.click('.burst')
        const text = `${await textOf(page, '.tl-pj small')} ${await hintOf(page)}`
        // Beside the project all that have a line there, two of them without work. The second one was handed in after the
        // first burst of this project was over.
        assert.ok(text.startsWith('3 个会话') && (text.match(/(^|\D)1 个会话/g) ?? []).length === 1 && text.includes(T.given(2, 1, 0)), text)
      }
      await page.press('Escape')
      await page.click('.hit[data-tl="session:both p-shore"]')
      assert.ok(!(await textOf(page)).includes(T.meanwhile('纸鸢工坊', 1)))
    })
  })
})

describe('what waits', () => {
  const twice = { item: 21, bot: 'kite', title: '问了两次', spans: [[at(TODAY, 9, 10), at(TODAY, 9, 30)], [at(TODAY, 14, 30), null]] as [number, number | null][], since: at(TODAY, 14, 30) }
  drawn('twice on a day: only the wait that is still open has a row, and the first one is over', () =>
    on({ more: with_({ ...today(), waiting: { items: [{ ...twice, began: [at(TODAY, 9, 10), at(TODAY, 14, 30)], by: ['owner', null] }], steps: [] } }) }, async (page) => {
      const row = (await textOf(page, '.tq')).replace(/\s+/g, ' ')
      assert.ok(row.includes('14:30') && !row.includes('09:10'), row)
      assert.equal((await textOf(page, '.tl-tail strong')), T.len(60 * M))
      assert.equal((await textOf(page, '.tl-folds')).replace(/\s+/g, ' ').trim(), `${T.answered(1, true)} ${T.median(T.len(20 * M))}`)
      // In the morning alone it is over.
      await page.click('.hit[data-tl="bot:kite"]')
      await page.click('.burst')
      assert.ok((await titleOf(page)).startsWith(T.nothingThen('').slice(1)) || (await titleOf(page)).endsWith(T.nothingThen('').slice(1)), await titleOf(page))
    }))
  drawn('the sidebar names the longest that still waits, not one that is settled', () =>
    on(side(timeline()), async (page) => {
      assert.equal((await textOf(page, '.tl-first')).replace(/\s+/g, ' ').trim(), `批准发布 ${T.len(140 * M)}`)
    }))
  drawn('open over midnight it is one wait, and one question is one', () => {
    const now = at(TODAY, 1)
    const wait: Line = { v: 1, kind: 'wait', item: 7, bot: 'kite', start: at(yesterday, 21), end: 0 }
    const open = { dispatches: [], waits: [{ v: 1 as const, kind: 'wait' as const, item: wait.item, bot: 'kite', start: at(yesterday, 21) }] }
    const running = [{ v: 1 as const, kind: 'turn' as const, session: TIDE, bot: 'kite', project: 'p-shore', name: '潮汐表 改版', start: at(yesterday, 23), exact: true, by: 'mail' as const, waits: [[at(yesterday, 23, 40), null]] as [number, null][] }]
    const days = { [yesterday]: dayOf(yesterday, { now, lines: [], open, running }), [TODAY]: dayOf(TODAY, { now, lines: [], open, running }) }
    return on({ more: atTime(now, days) }, async (page) => {
      await page.click('[data-tl="range:h6"]')
      await isPressed(page, 'h6')
      assert.deepEqual([await textOf(page, '.th-you b'), await textOf(page, '.tl-tail strong')], [words.glance.forYou(1), T.len(240 * M)])
      await page.click('.hit[data-tl="bot:kite"]')
      await page.click(`.hit[data-tl^="session:${TIDE}"]`)
      assert.ok((await textOf(page)).includes(T.askedTimes(1)), await textOf(page))
    })
  })
  drawn('while somebody zooms, the sentence, the rows and the place of the hours stay; only the lines are cut', () => {
    const items = [
      { item: 1, bot: 'kite', title: 'A', spans: [[at(TODAY, 14), null]] as [number, null][], since: at(TODAY, 14) },
      { item: 2, bot: 'kite', title: 'B', spans: [[at(TODAY, 9, 40), null]] as [number, null][], since: at(TODAY, 9, 40) }
    ]
    return on({ more: with_({ ...today(), waiting: { items, steps: [] } }) }, async (page) => {
      await page.click('[data-tl="range:day"]')
      const said = async () => [await titleOf(page), ...(await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tq,.tl-tail strong')).map((one) => one.innerText))), await page.run(() => document.querySelector('.scale')!.getBoundingClientRect().top)]
      const bars = () => page.run(() => document.querySelectorAll('rect.amber').length)
      const before = await said()
      assert.equal(await bars(), 2)
      await wheel(page, -100, 3, 1)
      await page.wheel('.scale', 300, { x: -900 })
      await settle(page)
      const [from, to] = (await hours(page)).match(/\d\d:\d\d/g)!
      assert.ok(from === '00:00' && to! > '10:00' && to! < '14:00', `${from} ${to}`)
      assert.deepEqual([await said(), await bars()], [before, 1])
    })
  })
  drawn('working hours that have not begun: what waits now still does', () => {
    const now = at(TODAY, 7)
    const day = dayOf(TODAY, { now, lines: tide(TODAY, [[[6, 0], 40]]), open: { dispatches: [], waits: [{ v: 1, kind: 'wait', item: 7, bot: 'kite', start: at(TODAY, 1) }] } })
    return on({ more: atTime(now, { [TODAY]: day }) }, async (page) => {
      await page.click('[data-tl="range:work"]')
      assert.ok((await textOf(page, '.tq')).includes('挑三张封面'))
      assert.equal(await textOf(page, '.th-you b'), words.glance.forYou(1))
    })
  })
})

describe('the end of a day, and answers that fail', () => {
  drawn('a zoom does not go over to the next day', () =>
    on({}, async (page) => {
      await wheel(page, -200, 2, 400)
      const next = moveDay(TODAY, 1)
      const now = at(next, 9)
      await later(page, { [next]: dayOf(next, { now, lines: tide(next, [[[7, 0], 60]]) }) }, now - NOW)
      const whole = [`${T.len(60 * M)} ${T.workIn(1, false)}`, T.fromTo('00:00', '09:00')]
      await page.until((wanted) => document.querySelector('.tl-h')?.textContent!.startsWith(wanted), T.len(60 * M))
      assert.deepEqual([await workSaid(page), await hours(page)], whole)
      await page.press('Escape')
      assert.deepEqual([await workSaid(page), await hours(page)], whole)
    }))
  drawn('in the last six hours a zoom goes when its day is not among them any more', () => {
    const now = at(TODAY, 1)
    const late = tide(yesterday, [[[20, 56], 60], [[22, 4], 30]])
    return on({ more: atTime(now, { [yesterday]: dayOf(yesterday, { now, lines: late }), [TODAY]: dayOf(TODAY, { now, lines: [] }) }) }, async (page) => {
      await page.click('[data-tl="range:h6"]')
      await isPressed(page, 'h6')
      await page.click('.hit[data-tl="bot:kite"]')
      await page.click('.burst')
      assert.ok((await textOf(page)).includes(T.ofWork(T.len(90 * M), false)))
      const morning = at(TODAY, 7)
      await later(page, { [TODAY]: dayOf(TODAY, { now: morning, lines: tide(TODAY, [[[6, 0], 40]]) }) }, morning - now)
      await page.until((wanted) => document.getElementById('stage')!.innerText.includes(wanted), T.ofWork(T.len(40 * M), false))
      assert.equal(await hours(page), T.fromTo('01:00', '07:00'))
    })
  })
  drawn('a range pressed while an answer is on its way stays, on this day and on another', () =>
    inParallel(['same', 'other', 'side'] as const, (what) =>
      on(what === 'side' ? side(timeline()) : {}, async (page) => {
        await page.run(() => void (fake.slow.timeline = 300))
        const before = (await asked(page)).length
        if (what === 'other') await page.click('[data-tl="day:-1"]')
        else await page.run(() => fake.push(['snapshot']))
        await page.until((n) => fake.asked.filter(({ name }) => name === 'timeline').length > n, before)
        await page.click('[data-tl="range:work"]')
        await new Promise((resolve) => setTimeout(resolve, 700))
        assert.equal(await page.run(() => document.querySelector('.tabs [data-tl^="range"][aria-pressed=true]')?.getAttribute('data-tl')), 'range:work')
        if (what !== 'side') assert.deepEqual([(await textOf(page, '.tl-day b')).trim(), await hours(page)], [what === 'other' ? T.day(new Date(boundsOf(yesterday)[0])) : T.today, T.fromTo('08:00', '20:00')])
        assert.equal((await asked(page)).length, before + 1)
      })))
  drawn('a day that failed: the next press asks for it again, and skips none', () =>
    on({}, async (page) => {
      await page.run(() => void (fake.failing.timeline = 'unavailable'))
      await page.click('[data-tl="day:-1"]')
      await page.until((say) => document.getElementById('ov-toast')!.innerText.includes(say), T.failedDay)
      await page.run(() => void delete fake.failing.timeline)
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, T.day(new Date(boundsOf(yesterday)[0])))
      assert.deepEqual(await asked(page), [TODAY, yesterday, yesterday])
    }))
  drawn('a range that failed: the day on screen keeps its hours, also with the next snapshot', () =>
    on({}, async (page) => {
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, T.day(new Date(boundsOf(yesterday)[0])))
      const before = await titleOf(page)
      await page.run(() => void (fake.failing.timeline = 'unavailable'))
      await page.click('[data-tl="range:h6"]')
      await page.until((say) => document.getElementById('ov-toast')!.innerText.includes(say), T.failedDay)
      assert.deepEqual([await titleOf(page), await page.run(() => document.querySelector('.tl-bar [aria-pressed=true]')!.getAttribute('aria-label'))], [before, T.ranges.busy])
      await page.run(() => {
        delete fake.failing.timeline
        fake.push(['snapshot'])
      })
      await page.until(() => fake.asked.filter(({ name }) => name === 'timeline').length === 4)
      await settle(page)
      assert.deepEqual([await titleOf(page), (await asked(page)).at(-1)], [before, yesterday])
    }))
  drawn('a deleted bot stays on screen on a day it did nothing', () =>
    on({ more: timeline({ [yesterday]: dayOf(yesterday, { lines: tide(yesterday, [[[9, 0], 30]]) }) }) }, async (page) => {
      await page.click('.hit[data-tl="bot:gone-bot"]')
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, T.day(new Date(boundsOf(yesterday)[0])))
      assert.deepEqual([await whose(page), (await textOf(page)).includes(T.nothing)], [T.goneBot, true])
      await page.click('[data-tl="day:1"]')
      await waitFor(page, T.today)
      assert.deepEqual([await whose(page), (await textOf(page)).includes('旧地图')], [T.goneBot, true])
    }))
  drawn('the sidebar sends the page to another bot: nothing of the one before stays', () =>
    on({ view: 'one' }, async (page) => {
      await page.click(`.hit[data-tl="session:${TIDE} p-shore"]`)
      await page.run(() => {
        fake.fixture!.show = { bot: 'owl' }
        fake.push(['show'])
      })
      await waitFor(page, 'Night Owl')
      assert.ok(!(await textOf(page, '#crumbs')).includes('潮汐表') && !(await textOf(page)).includes(T.goTo))
      await page.press('Escape')
      assert.notEqual(await whose(page), '纸鸢工坊')
    }))
})

describe('one session', () => {
  drawn('work that failed: not “done in one go”, and not counted as handed in', async () => {
    const lines = (ok: boolean) => [
      ...tide(TODAY, [[[9, 0], 100]]), job(TODAY, TIDE, 'kite', 'p-shore', [9, 0], [10, 40], { ok }),
      ...turns(TODAY, 'other', 'kite', 'p-shore', '另一个', [[[9, 10], 30]]), job(TODAY, 'other', 'kite', 'p-shore', [9, 10], [9, 40])
    ]
    for (const language of ['zh', 'en'] as const) for (const ok of [true, false]) {
      const { time } = wordsIn(language)
      const day = dayOf(TODAY, { lines: lines(ok) })
      const base = timeline({ [TODAY]: day })
      const settings = { language }
      await on({ view: 'one', settings, more: base }, async (page) => {
        assert.ok((await hintOf(page)).includes(time.given(2, ok ? 2 : 1, ok ? 0 : 1)), await hintOf(page))
        await page.click(`.hit[data-tl^="session:${TIDE}"]`)
        await page.until(() => document.querySelector('[data-key="tl-owner"]') !== null)
        const text = await textOf(page)
        assert.deepEqual([text.includes(time.inOneGo), text.includes(time.failedOne)], [ok, !ok], text)
      })
      await on({ ...side(base), settings: { ...settings, side: 'timeline' } }, async (page) => assert.ok((await textOf(page)).includes(time.sideGiven(2, ok ? 2 : 1, ok ? 0 : 1)), await textOf(page)))
    }
    // The words themselves: a number that is not said is what this is about.
    assert.deepEqual(['zh', 'en'].map((each) => wordsIn(each as 'zh').time.given(2, 1, 1)), ['派出 2 次，交回 1 次，没做成 1 次', '2 handed out, 1 handed in, 1 failed'])
  })
  drawn('handed work, and nobody knows its hours: that is said, not 0 min', () => {
    const session = key('p-compass', 0)
    const given = { v: 1 as const, kind: 'dispatch' as const, id: 'd', session, project: 'p-compass', bot: 'harbor', start: at(TODAY, 9), ok: true, again: false }
    return inParallel([true, false], (runs) =>
      on({ view: 'one', more: { ...with_(dayOf(TODAY, runs ? { lines: [], open: { dispatches: [given], waits: [] } } : { lines: [{ ...given, end: at(TODAY, 10) }] })), lastViewed: { bot: 'harbor' } } }, async (page) => {
        await page.click('.job[data-tl^="session:"]')
        const text = await textOf(page)
        assert.equal(await titleOf(page), T.titleSessionBlank)
        assert.ok(text.includes(T.notKnown) && text.includes(T.blank) && text.includes(runs ? T.now : '10:00'), text)
        for (const wrong of [/(^|\D)0 分/, /干了/, /等 \d/]) assert.ok(!wrong.test(text), `${wrong}: ${text}`)
      }))
  })
  drawn('hours nobody saw between two rounds are no waiting', () => {
    const lines = [...tide(yesterday, [[[9, 50], 20], [[10, 40], 15]]), job(yesterday, TIDE, 'kite', 'p-shore', [9, 50], [10, 10]), job(yesterday, TIDE, 'kite', 'p-shore', [10, 40], [10, 55], { again: true })]
    const near = [...reads(yesterday, [0, 0], [10, 10]), ...reads(yesterday, [10, 40], [23, 59])]
    return on({ view: 'one', more: timeline({ [yesterday]: dayOf(yesterday, { lines, near }) }) }, async (page) => {
      await page.click('[data-tl="day:-1"]')
      await page.until(() => document.querySelectorAll('.hit[data-tl^="session:"]').length === 1)
      await page.click('.hit[data-tl^="session:"]')
      const text = await textOf(page)
      assert.equal(await titleOf(page), T.titleSession(T.len(35 * M), T.len(0)))
      assert.ok(!text.replace(/\s+/g, ' ').includes(T.waitedFor(T.len(30 * M))) && text.split(T.notSeen).length > 2, text)
    })
  })
  drawn('work it went on with after handing in is no waiting between two rounds', () => {
    const lines = [...tide(TODAY, [[[9, 0], 40], [[10, 30], 20]]), job(TODAY, TIDE, 'kite', 'p-shore', [9, 0], [9, 10]), job(TODAY, TIDE, 'kite', 'p-shore', [10, 30], [10, 50], { again: true })]
    return on({ view: 'one', more: with_(dayOf(TODAY, { lines, near: reads(TODAY, [0, 0], [15, 30]) })) }, async (page) => {
      await page.click('.hit[data-tl^="session:"]')
      const text = (await textOf(page)).replace(/\s+/g, ' ')
      assert.equal(await titleOf(page), T.titleSession(T.len(60 * M), T.len(50 * M)))
      assert.ok(text.split(T.waitedFor(T.len(50 * M))).length === 3 && !text.includes(T.waitedFor(T.len(80 * M))), text)
    })
  })
  drawn('it begins at its top, wherever the page of its bot was', () =>
    on({ view: 'one', size: [1280, 420] }, async (page) => {
      await page.run(() => void (document.scrollingElement!.scrollTop = 300))
      await page.run((query) => {
        const line = document.querySelector<HTMLElement>(query)!
        line.focus({ preventScroll: true })
        line.click()
      }, `.hit[data-tl="session:${TIDE} p-shore"]`)
      assert.equal(await page.run(() => document.scrollingElement!.scrollTop), 0)
      await page.press('Escape')
      const seen = await page.run(() => {
        const { top, bottom } = document.activeElement!.getBoundingClientRect()
        return [document.activeElement!.className, top >= 0 && bottom <= innerHeight + 1]
      })
      assert.deepEqual(seen, ['hit', true])
    }))
  drawn('gone from the day while its page is open: its bot from the top, and then a scrolled page stays where it is', () =>
    on({ view: 'one', size: [1280, 420] }, async (page) => {
      const answers = () => page.run(() => fake.asked.filter(({ name }) => name === 'timeline').length)
      const top = () => page.run(() => document.scrollingElement!.scrollTop)
      await page.click(`.hit[data-tl="session:${TIDE} p-shore"]`)
      await page.run(() => void (document.scrollingElement!.scrollTop = 40))
      const day = dayOf(TODAY)
      await later(page, { [TODAY]: { ...day, sessions: day.sessions.filter((one) => one.key !== TIDE) } })
      await page.until(() => document.querySelector('.hit[data-tl^="session:"]'))
      assert.equal(await top(), 0)
      await page.run(() => void (document.scrollingElement!.scrollTop = 200))
      const before = await answers()
      // Something that is drawn has to be new, or nothing is drawn at all.
      await page.run(() => {
        fake.fixture!.snapshot.bots[0]!.needsYou = 9
        fake.push(['snapshot'])
      })
      await page.until((n) => fake.asked.filter(({ name }) => name === 'timeline').length > n, before)
      await settle(page)
      assert.equal(await top(), 200)
    }))
  drawn('no line runs through a word above it, with few rounds and with many, narrow and wide', () => {
    const real: [number, number, number][] = [[9, 50, 20], [10, 28, 15], [10, 57, 7], [11, 10, 3], [11, 15, 7], [11, 27, 5], [11, 36, 2]]
    const many = Array.from({ length: 14 }, (_, i): [number, number, number] => [9 + Math.floor((i * 15) / 60), (i * 15) % 60, 10])
    const looks = [real, many, real.slice(0, 1)].flatMap((rounds) => [360, 460, 1024, 1280, 1920].flatMap((width) => ['zh-CN', 'en'].map((locale) => ({ rounds, width, locale }))))
    return inParallel(looks, ({ rounds, width, locale }) => {
      const lines = rounds.flatMap(([hour, minute, long], i): Line[] => [
        ...tide(TODAY, [[[hour, minute], long]]),
        job(TODAY, TIDE, 'kite', 'p-shore', [hour, minute], [hour + Math.floor((minute + long) / 60), (minute + long) % 60], { again: i > 0, ...(i ? {} : { asks: [[2, 3]] as [number, number][] }) })
      ])
      return on({ view: 'one', locale, size: [width, 860], more: with_(dayOf(TODAY, { lines })) }, async (page) => {
        await page.click('.hit[data-tl^="session:"]')
        const found = await page.run(() => {
          const words = Array.from(document.querySelectorAll('.cell.pin span,.cell.pin i')).map((one) => ({ text: one.textContent!, box: one.getBoundingClientRect() }))
          const through = Array.from(document.querySelectorAll<SVGPathElement>('path.lead')).flatMap((line) => {
            const at = line.getBoundingClientRect()
            return words.filter(({ box }) => at.left > box.left + 1 && at.left < box.right - 1 && at.bottom > box.top + 2 && at.top < box.bottom - 2).map(({ text }) => text)
          })
          return { words: words.length, through }
        })
        assert.deepEqual(found.through, [], `${rounds.length} rounds, ${width}, ${locale}`)
        assert.ok(found.words >= 6, `${rounds.length} rounds, ${width}: only ${found.words / 2} have words`)
      })
    })
  })
})

describe('a bot that is only for private projects', () => {
  const quill = (duty: boolean): World => ({
    ...busy,
    projects: busy.projects.map((project) => (project.key === 'p-almanac' ? { ...project, sessions: [...project.sessions, { name: 'QUILL-SESSION', state: 'run' as const, bot: 'quill', space: 'q' }] } : project)),
    changes: [{ kind: 'duty', key: 'p-vault', botId: 'quill', on: true }, ...(duty ? [{ kind: 'duty' as const, key: 'p-compass', botId: 'quill', on: true }] : [])]
  })
  const html = (page: Page) => page.run(() => document.body.innerHTML.replace(/<script[^]*?<\/script>/g, ''))
  const lines = turns(TODAY, key('p-almanac', 0), 'quill', 'p-almanac', '节气 数据', [[[9, 0], 50]])
  drawn('is nobody on the whole page, also for what runs', () =>
    on({ more: { ...timeline({ [TODAY]: { ...dayOf(TODAY, { lines: turns(TODAY, 'q', null, 'p-almanac', '节气 数据', [[[9, 0], 50]]) }), private: [] } }, quill(false)) } }, async (page) => {
      assert.ok(!(await html(page)).includes('Quill'))
      await page.click('.hit[data-tl="bot:"]')
      assert.ok((await textOf(page)).includes('QUILL') && !(await html(page)).includes('Quill'))
    }))
  drawn('what the worker says of a bot counts for a session too: nothing names it on the way there', () =>
    on({ more: timeline({ [TODAY]: dayOf(TODAY, { lines }) }, quill(false)) }, async (page) => {
      await page.click('.hit[data-tl="bot:"]')
      await page.click('.hit[data-tl$=" p-almanac"]')
      assert.ok((await textOf(page, '#crumbs')).includes(words.loose) && !(await html(page)).includes('Quill'), await textOf(page, '#crumbs'))
    }))
  drawn('became one a moment ago: its hours go at once, before the next answer', () =>
    on({ more: timeline({ [TODAY]: dayOf(TODAY, { lines }) }, quill(true)) }, async (page) => {
      assert.ok((await textOf(page)).includes('Quill') || (await html(page)).includes('Quill'))
      await page.run((projects) => {
        fake.failing.timeline = 'unavailable'
        ;[fake.fixture!.snapshot.projects, fake.fixture!.snapshot.bots] = projects
        fake.push(['snapshot'])
      }, [timeline({}, quill(false)).snapshot!.projects, timeline({}, quill(false)).snapshot!.bots] as const)
      await page.until(() => !document.querySelector('.tl-sheet'))
      assert.ok(!(await html(page)).includes('Quill'))
    }))
  drawn('what named a session leaves the page with it, also where nobody sees it', () =>
    on({ view: 'one' }, async (page) => {
      await page.run((query) => document.querySelector<HTMLElement>(query)!.focus(), `.hit[data-tl="session:${TIDE} p-shore"]`)
      await page.press('ArrowRight')
      await page.until(() => document.getElementById('tl-tip')!.innerText.includes('潮汐表'))
      await page.click(`.hit[data-tl="session:${TIDE} p-shore"]`)
      await page.click('[data-key="look-map"]')
      await page.until(() => document.body.dataset.look === 'map')
      const left = await page.run(() => ['tl-tip', 'crumbs', 'news', 'bar', 'who'].map((id) => document.getElementById(id)!.outerHTML).join())
      assert.ok(!left.includes('潮汐表') && !left.includes('纸鸢'), left)
    }))
})

describe('what stays over a drawing', () => {
  const push = async (page: Page) => {
    const before = (await asked(page)).length
    await page.run(() => {
      const day = Object.values(fake.fixture!.days!)[0]!
      day.now += 1000
      fake.push(['snapshot'])
    })
    await page.until((n) => fake.asked.filter(({ name }) => name === 'timeline').length > n, before)
    await settle(page)
    await settle(page)
  }
  const crowded = () => with_({ ...today(), waiting: { items: Array.from({ length: 30 }, (_, i) => ({ item: 100 + i, bot: 'kite', title: `事项 ${i}`, spans: [[at(TODAY, 0), null]] as [number, null][], since: at(TODAY, 0) - i * M })), steps: [] } })
  const scrolled = (page: Page, query: string) => page.run((q) => Math.round(document.querySelector(q)!.scrollTop), query)
  drawn('the open list and its place, with the next snapshot and after ignoring one; the focus goes to the next', () =>
    on({ more: crowded() }, async (page) => {
      await page.click('[data-old="tl|items"]')
      await page.run(() => void (document.scrollingElement!.scrollTop = 300))
      await push(page)
      const top = () => page.run(() => document.scrollingElement!.scrollTop)
      assert.deepEqual([await top(), await page.run(() => document.querySelectorAll('.tq').length)], [300, 30])
      const [chosen, next] = await page.run(() => {
        const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-key^="w-"]'))
        const i = rows.findIndex((one) => one.getBoundingClientRect().top > 200)
        rows[i]!.focus({ preventScroll: true })
        rows[i]!.click()
        return [rows[i]!.dataset.key, rows[i + 1]!.dataset.key]
      })
      assert.ok(chosen !== next)
      assert.deepEqual([await top(), await page.run(() => (document.activeElement as HTMLElement).dataset.key)], [300, next])
    }))
  drawn('the place in a low sidebar', () =>
    on(side(timeline(), [300, 420]), async (page) => {
      await page.run(() => void (document.querySelector('.tl')!.scrollTop = 40))
      const before = await scrolled(page, '.tl')
      assert.ok(before > 0)
      await push(page)
      assert.equal(await scrolled(page, '.tl'), before)
    }))
  drawn('the moment that the arrow keys reached', () =>
    on({}, async (page) => {
      await page.run(() => document.querySelector<HTMLElement>('.hit')!.focus())
      await page.press('ArrowRight')
      await page.press('ArrowRight')
      const second = await textOf(page, '#tl-tip')
      await push(page)
      assert.deepEqual([await textOf(page, '#tl-tip'), await page.run(() => document.activeElement?.className)], [second, 'hit'])
      await page.press('ArrowRight')
      const third = await textOf(page, '#tl-tip')
      await page.press('ArrowLeft')
      assert.ok(third !== second && (await textOf(page, '#tl-tip')) === second)
    }))
  drawn('one Escape goes back, also with the pointer on a project or a line', () =>
    inParallel(['[data-proj="shoreline"]', '.hit'], (under) =>
      on({}, async (page) => {
        const before = await hours(page)
        await wheel(page, -200, 2, 400)
        await page.hover(under)
        await page.press('Escape')
        assert.equal(await hours(page), before)
      })))
})

describe('the first frame', () => {
  drawn('before the worker has answered: colours are there, and the sidebar has nothing of the full page', () =>
    inParallel((['side', 'one'] as const).flatMap((view) => [false, true].map((dark) => ({ view, dark }))), async ({ view, dark }) => {
      if (!kit) return
      const page = await kit.first({ fixture: 'busy', view, dark, size: [300, 700], more: { ...timeline(), helloMs: 4000 } })
      const seen = await page.run(() => {
        const style = getComputedStyle(document.body)
        return { ground: style.backgroundColor, ink: style.color, shown: Array.from(document.querySelectorAll('.top,.foot,.tabs')).filter((one) => one.checkVisibility()).length, text: document.body.innerText.trim() }
      })
      assert.deepEqual([seen.ground, seen.ink], dark ? ['rgb(22, 24, 28)', 'rgb(236, 238, 241)'] : ['rgb(247, 248, 250)', 'rgb(25, 28, 33)'])
      if (view === 'side') assert.deepEqual([seen.shown, seen.text], [0, words.loading])
      else assert.ok(seen.shown > 0)
      assert.deepEqual(page.errors, [])
      await page.close()
    }))
})

describe('small things', () => {
  drawn('who needs somebody has a name on the line of its bot, and a press goes to that session', () =>
    on({}, async (page) => {
      await page.click('.st.stop')
      assert.deepEqual(await page.run(() => fake.asked.filter(({ name }) => name === 'open').map(({ input }) => input)), [{ kind: 'session', key: key('p-shore', 1) }])
    }))
  drawn('the sidebar names the working hours when it counts only them', () =>
    on(side(atTime(at(TODAY, 23, 30), { [TODAY]: dayOf(TODAY, { now: at(TODAY, 23, 30), lines: tide(TODAY, [[[9, 0], 30], [[21, 0], 90]]) }) })), async (page) => {
      await page.click('[data-tl="range:work"]')
      assert.equal((await textOf(page, '.tl-when')).trim().replace(/\s+/g, ' '), `${T.sideWork(T.today)} ${T.len(30 * M)}`)
    }))
  drawn('more sessions go on than have a place in the sidebar: how many, and the way to them', () => {
    const more = Array.from({ length: 9 }, (_, i) => ({ name: `多 ${i}`, state: 'run' as const, bot: 'kite', space: `m${i}` }))
    const world = { ...busy, projects: busy.projects.map((project) => (project.key === 'p-shore' ? { ...project, sessions: [...project.sessions, ...more] } : project)) }
    return on(side(timeline({}, world)), async (page) => {
      assert.deepEqual(await page.run(() => [document.querySelectorAll('.tl-end').length, document.querySelector<HTMLElement>('.tl-more')!.innerText]), [4, '+7'])
      await page.click('.tl-more')
      assert.deepEqual(await page.run(() => fake.asked.filter(({ name }) => name === 'open').map(({ input }) => input)), [{ kind: 'page', bot: 'kite' }])
    })
  })
  const long: World = { ...busy, projects: busy.projects.map((project) => ({ ...project, name: `my-company-${project.name}-new`.slice(0, 22) })) }
  drawn('long project names lie on nothing, on every page and width', () =>
    inParallel([300, 1000, 1280, 1440].flatMap((width) => (['all', 'one'] as const).map((view) => ({ width, view }))), ({ width, view }) =>
      on({ view, size: [width, 860], more: timeline({}, long) }, async (page) => {
        const over = await page.run(() => {
          const texts = Array.from(document.querySelectorAll('.tl-sheet .tp>b,.tl-sheet .tn>*,.tl-sheet .did,.tl-sheet .tl-pj>*,.tl-sheet .th,.tl-sheet time,.tl-tail>*,.burst')).filter((one) => one.textContent!.trim()).map((one) => ({ text: one.textContent!, box: one.getBoundingClientRect() }))
          return texts.flatMap((a, i) => texts.slice(i + 1).flatMap((b) => {
            const [x, y] = [Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)]
            return x > 2 && y > 4 ? [`${a.text} / ${b.text}`] : []
          }))
        })
        assert.deepEqual(over, [], `${view} ${width}`)
      })))
  drawn('early in the day no words run off a narrow page', () => {
    const early: Line[] = [
      ...tide(TODAY, [[[5, 5], 75]]), ...turns(TODAY, 's2', 'kite', 'p-shore', 'b', [[[5, 10], 40]]),
      ...turns(TODAY, 'chat-kite', 'kite', null, '', [[[5, 0], 3], [[5, 30], 20, { by: 'mail' }], [[6, 0], 6, { by: 'schedule' }]])
    ]
    const looks = (['all', 'one'] as const).flatMap((view) => ['zh-CN', 'en'].flatMap((locale) => [7.5, 10.5, 13.5].map((hour) => ({ view, locale, now: at(TODAY, Math.floor(hour), 30) }))))
    return inParallel(looks, ({ view, locale, now }) =>
      on({ view, locale, size: [300, 860], more: atTime(now, { [TODAY]: dayOf(TODAY, { now, lines: early }) }) }, async (page) => {
        for (const range of ['busy', 'day']) {
          await page.click(`[data-tl="range:${range}"]`)
          await settle(page)
          const words = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tl-tail,.tl-sheet time,.burst')).filter((one) => one.innerText.trim()).map((one) => ({ text: one.innerText, left: one.getBoundingClientRect().left, right: one.getBoundingClientRect().right })))
          assert.ok(words.length > 0)
          assert.deepEqual(words.filter(({ left, right }) => left < -1 || right > 301), [], `${view} ${locale} ${range} ${new Date(now).getHours()}`)
        }
      }))
  })
  drawn('a long project name on a narrow page keeps to its line', () => {
    const world = { ...busy, projects: busy.projects.map((project) => (project.key === 'p-shore' ? { ...project, name: 'my-company-website-new' } : project)) }
    return on({ view: 'one', size: [300, 800], more: timeline({}, world) }, async (page) => {
      const [name, first] = await page.run(() => [document.querySelector('.tl-pj')!.getBoundingClientRect().bottom, document.querySelector('.job')!.getBoundingClientRect().top])
      assert.ok(name! <= first! + 1, `${name} ${first}`)
      assert.equal(await page.run(() => document.querySelector<HTMLElement>('.tl-pj')!.title), 'my-company-website-new')
    })
  })
  drawn('in both languages names, lines and what stands at their end keep to their columns', () =>
    inParallel([950, 1000, 1060, 1280, 1920].flatMap((width) => ['en', 'zh-CN'].map((locale) => ({ width, locale }))), ({ width, locale }) =>
      on({ view: 'one', locale, size: [width, 860] }, async (page) => {
        const found = await page.run(() => {
          const { left, right } = document.querySelector('.scale')!.getBoundingClientRect()
          const names = Array.from(document.querySelectorAll('.job b,.tl-pj,.tq-t>*')).map((one) => one.getBoundingClientRect().right)
          const ends = Array.from(document.querySelectorAll('.tl-tail')).map((one) => one.getBoundingClientRect().left)
          return { names: Math.max(...names) - left, ends: Math.min(...ends) - right }
        })
        assert.ok(found.names <= 0 && found.ends >= 8, `${width} ${locale} ${JSON.stringify(found)}`)
      })))
})

describe('an id that is no id', () => {
  // The files say which bots a day had. Whoever wrote something else in there gets it back as text, not as a part of the page.
  const odd = ['x" autofocus onfocus="window.hit=1', 'y"><img class="odd" src="x" onerror="window.hit=1">']
  const lines = odd.flatMap((bot, i) => [
    ...turns(TODAY, `odd-${i}`, bot, 'p-shore', `会话 ${i}`, [[[9, 5], 38], [[13, 40], 45]]),
    ...turns(TODAY, `chat-odd-${i}`, bot, null, '', [[[9, 1], 4]]),
    job(TODAY, `odd-${i}`, bot, 'p-shore', [9, 5], [9, 43])
  ])
  const sums: Line[] = odd.map((bot) => ({ v: 1, kind: 'sum', bot, project: 'p-shore', projectName: 'shoreline', work: 3 * 3_600_000, sessions: 6 }))
  const clean = async (page: Page, where: string) =>
    assert.deepEqual(await page.run(() => [(window as { hit?: number }).hit ?? 0, document.querySelectorAll('.odd,[autofocus],[onfocus],[onerror]').length]), [0, 0], where)
  drawn('on every page of the timeline it stays inside its attribute, and its bot can still be opened', () =>
    on({ more: with_(dayOf(TODAY, { lines })) }, async (page) => {
      await clean(page, 'all bots')
      for (const id of odd) {
        assert.ok(await page.run((bot) => Array.from(document.querySelectorAll<HTMLElement>('[data-tl]')).some((one) => one.dataset.tl === `bot:${bot}`), id))
        await page.run((bot) => Array.from(document.querySelectorAll<HTMLElement>('.hit')).find((one) => one.dataset.tl === `bot:${bot}`)!.click(), id)
        await page.until(() => document.querySelector('.tl .job') !== null)
        await page.click('.tl-pick')
        await clean(page, 'one bot')
        await page.press('Escape')
        await page.click('.hit[data-tl^="session:"]')
        await page.until(() => document.querySelector('[data-key="tl-owner"]') !== null)
        await clean(page, 'one session')
        await page.click('[data-go="all"]')
        await page.until(() => document.querySelector('.tl .job') === null && document.querySelector('.tl .hit') !== null)
      }
    }))
  drawn('the same where only sums are left', () =>
    on({ more: with_(dayOf(TODAY, { lines: sums })) }, (page) => clean(page, 'sums')))
})

describe('names with signs in them, and the menu by keyboard', () => {
  drawn('who sent a session is bold, whatever its name is', async () => {
    for (const [language, name, says] of [['en', 'A$&B', 'sent by '], ['en', 'A$$B', 'sent by '], ['en', 'sent', 'sent by '], ['en', '<b>', 'sent by '], ['zh', '派的', ''], ['zh', 'A$&B', '']] as const) {
      const world: World = { ...busy, bots: busy.bots.map((bot) => (bot.id === 'kite' ? { ...bot, name } : bot)) }
      const base = timeline({}, world)
      await on({ view: 'one', settings: { language }, more: base }, async (page) => {
        await page.click(`.hit[data-tl^="session:${TIDE}"]`)
        await page.until(() => document.querySelector('[data-key="tl-owner"]') !== null)
        const [bold, before] = await page.run(() => {
          const one = document.querySelector<HTMLElement>('[data-key="tl-owner"] + span')!
          return [one.querySelector('b')!.textContent!, one.firstChild!.nodeType === 3 ? one.firstChild!.textContent! : '']
        }) as [string, string]
        assert.deepEqual([bold, before], [name, says], `${language} ${name}`)
      })
    }
  })
  const focusOn = (page: Page, query: string) => page.run((q) => document.querySelector<HTMLElement>(q)!.focus(), query)
  const menuOf = (page: Page) => page.run(() => (document.getElementById('ov-menu')!.hidden ? null : document.getElementById('ov-menu')!.getAttribute('aria-label')))
  drawn('M and Shift+F10 are for what the pointer is on while “⋯” shows, and for the focus once the keyboard goes on', async () => {
    if (!kit) return
    const [TIDY, HOME] = ['潮汐表 改版', '首页 加载慢']
    const ses = (name: string) => `#stage [data-ses="${name}"]`
    for (const view of ['one', 'all'] as const) {
      const { page } = await kit.open({ fixture: 'busy', view, size: [1280, 800] })
      const opens = async (name: string, why: string) => {
        for (const press of [() => page.press('m'), () => page.press('F10', { shift: true })]) {
          await press()
          assert.ok((await menuOf(page))?.includes(name), `${view}, ${why}: ${await menuOf(page)}`)
          await page.press('Escape')
          await page.hover('#title')
          await page.hover(ses(name))
        }
      }
      const isThere = await page.run((q) => document.querySelector(q) !== null, ses(TIDY))
      if (!isThere) assert.fail(await page.run(() => document.getElementById('stage')!.innerHTML.slice(0, 600)))
      await page.hover(ses(TIDY))
      await opens(TIDY, 'nothing has the focus')
      // Something else has the focus: a bot that was clicked, or the switch at the top.
      await page.click(view === 'all' ? '#stage [data-bot="青苔"]' : '[data-key="b-青苔"]')
      if (view === 'one') await page.click('[data-key="b-纸鸢工坊"]')
      await page.hover(ses(HOME))
      await opens(HOME, 'something else has the focus')
      // Again, with the pointer still on it: only a little further, or not moved at all.
      for (const event of [() => page.hover(`${ses(HOME)} b, ${ses(HOME)}`), async () => {}]) {
        await event()
        await page.press('m')
        assert.ok((await menuOf(page))?.includes(HOME), `${view}, again: ${await menuOf(page)}`)
        await page.press('Escape')
      }
      // In a field it is a letter.
      await page.run(() => document.body.appendChild(document.createElement('input')).focus())
      await page.press('m')
      assert.equal(await menuOf(page), null)
      // The keyboard goes on, and the pointer only lies there.
      await page.press('Tab')
      await page.run((q) => document.querySelector<HTMLElement>(q)!.focus(), ses(TIDY))
      assert.equal(await page.run(() => document.getElementById('ov-more')!.hidden), true)
      await page.press('m')
      assert.ok((await menuOf(page))?.includes(TIDY), await menuOf(page) ?? 'none')
      assert.deepEqual(page.errors, [])
      await page.close()
    }
  })
  drawn('M, Shift+F10 and a right click open the menu of a line; the pointer brings no “⋯” there, and M with another key does nothing', async () => {
    for (const [view, line, whose] of [['all', '.hit[data-key="l-shoreline-纸鸢工坊"]', '纸鸢工坊'], ['one', `.hit[data-tl^="session:${TIDE}"]`, '潮汐表 改版']] as const) {
      await on({ view }, async (page) => {
        for (const open of [() => page.press('m'), () => page.press('F10', { shift: true }), () => page.click(line, { right: true })]) {
          await focusOn(page, line)
          assert.equal(await menuOf(page), null)
          await open()
          assert.ok((await menuOf(page))?.includes(whose), `${view}: ${await menuOf(page)}`)
          await page.press('Escape')
          assert.equal(await page.run((q) => document.activeElement === document.querySelector(q), line), true, 'the focus comes back')
        }
        await page.run((q) => document.querySelector(q)!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })), line)
        assert.equal(await page.run(() => document.getElementById('ov-more')!.hidden), true)
        for (const key of ['ctrlKey', 'metaKey', 'altKey']) await page.run((q, held) => document.querySelector(q)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', [held]: true, bubbles: true })), line, key)
        assert.equal(await menuOf(page), null)
      })
    }
  })
})
