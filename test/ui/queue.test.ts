// The timeline from the top: the sentence, what is for the owner and how long, whether its work goes on, and the work under it on
// the same clock. Each row of the design has its test here or in times.test.ts.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import { dayScale } from '../../src/ui/time/axis.ts'
import type { Line } from '../../src/timeline/lines.ts'
import { HOUR } from '../../src/ui/time/clock.ts'
import { MINUTE } from '../../src/ui/time/scope.ts'
import { wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { at } from './days.ts'
import { deckOf, hard, proposal, type Deck } from './decks.ts'
import { flaws } from './flaws.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'
import { pages } from './times-kit.ts'

const kit = await Kit.start()
const { on, textOf, titleOf, hours, waitFor, settle, whose, workSaid } = pages(kit)
const { time: T, glance: G } = wordsIn('en')

type More = Omit<Partial<Look>, 'more'> & { bot?: string | null }
const see = (deck: Deck, { bot, ...look }: More, work: (page: Page) => Promise<void>) =>
  on({ locale: 'en', view: bot === undefined ? 'all' : 'one', ...look, settings: { view: 'timeline', ...look.settings }, more: { ...deckOf(deck), ...(bot === undefined ? {} : { lastViewed: { bot } }) } }, work)
/** The words of each of these, on one line. */
const all = (page: Page, query: string) => page.run((q) => Array.from(document.querySelectorAll<HTMLElement>(q)).filter((one) => one.checkVisibility()).map((one) => one.innerText.replace(/\s+/g, ' ').trim()), query)
const sub = (page: Page) => textOf(page, '#sub')
/** The amber lines: where each begins and ends, in shares of the hours, and whether it began before what is in view. */
const bars = (page: Page) =>
  page.run(() => {
    const { left, width } = document.querySelector('.scale')!.getBoundingClientRect()
    return Array.from(document.querySelectorAll('rect.amber')).map((one) => {
      const box = one.getBoundingClientRect()
      return { from: Math.round((1000 * (box.left - left)) / width) / 10, to: Math.round((1000 * (box.right - left)) / width) / 10, isEarlier: one.parentElement!.querySelector('.chevron') !== null }
    })
  })

describe('one clock', () => {
  const FROM = 1_800_000_000_000
  const at = (hour: number) => FROM + hour * HOUR
  const quiet = (a: number, b: number) => ({ a: at(a), b: at(b), work: 0 })
  test('the days before have 29 % of the width, whatever they are, and today has the rest', () => {
    for (const days of [1, 9, 60]) {
      const axis = dayScale([at(0), at(10)], at(-24 * days), null, 100, 1100)
      assert.deepEqual([axis.X(at(-24 * days)), Math.round(axis.X(at(0))), axis.X(at(10))], [100, 390, 1100])
      // Half of them is half of that part.
      assert.ok(Math.abs(axis.X(at(-12 * days)) - 245) < 1)
      assert.ok(Math.abs(axis.X(at(5)) - 745) < 1)
      assert.equal(axis.parts.filter(({ squeezed }) => squeezed === 'before').length, 1)
    }
    for (const first of [null, at(0), at(3)]) assert.deepEqual(dayScale([at(0), at(10)], first, null, 100, 1100).parts.map(({ squeezed }) => squeezed), [undefined])
  })
  test('hours without work at the beginning are narrow, and the rest of the day has one scale', () => {
    const axis = dayScale([at(0), at(17)], null, [quiet(0, 7.8), quiet(12, 15)], 0, 1000)
    assert.deepEqual(axis.parts.map(({ a, b, squeezed }) => [(a - FROM) / HOUR, (b - FROM) / HOUR, squeezed ?? '']), [[0, 7, 'night'], [7, 17, '']])
    assert.equal(Math.round(axis.X(at(7))), 70)
    assert.ok(Math.abs(axis.X(at(12)) - axis.X(at(11)) - 93) < 0.1 && Math.abs(axis.X(at(14)) - axis.X(at(13)) - 93) < 0.1)
    // There and back.
    for (const hour of [1, 6.9, 7, 11.3, 17]) assert.ok(Math.abs(axis.T(axis.X(at(hour))) - at(hour)) < MINUTE, String(hour))
  })
  test('whoever worked past midnight sleeps later; a short pause, or one by day, is no night', () => {
    const kinds = (list: ReturnType<typeof quiet>[]) => dayScale([at(0), at(17)], null, list, 0, 1000).parts.map(({ a, squeezed }) => [(a - FROM) / HOUR, squeezed ?? ''])
    assert.deepEqual(kinds([quiet(1.5, 9)]), [[0, ''], [1.5, 'night'], [9, '']])
    assert.deepEqual(kinds([quiet(0, 1.8)]), [[0, '']])
    assert.deepEqual(kinds([quiet(9, 16)]), [[0, '']])
    // Nothing would be left for the day itself.
    assert.deepEqual(kinds([quiet(0, 16.9)]).length, 2)
    assert.deepEqual(dayScale([at(0), at(7.3)], null, [quiet(0, 7.2)], 0, 1000).parts.length, 1)
  })
})

describe('the sentence, and one line', () => {
  drawn('who has waited, how long, for what: the longest of all bots, and of one', async () => {
    await see(proposal, {}, async (page) => {
      assert.equal(await titleOf(page), 'Release bot has waited 3 d 4 h for you on “Choose a launch date”.')
      assert.equal(await sub(page), '2 of 9 have waited since before today. Release bot has the most: 4.')
    })
    await see(proposal, { bot: 'design' }, async (page) => {
      assert.equal(await titleOf(page), 'Designer has waited 9 h 14 min for you on “Pick a tab layout”.')
      assert.deepEqual([await sub(page), await whose(page)], ['', 'Designer'])
    })
  })
  drawn('one that is ignored is not it; one without a title is only counted', async () => {
    const [first, ...rest] = proposal.items!
    await see({ ...proposal, items: [{ ...first!, ignored: true }, ...rest] }, {}, async (page) => {
      assert.equal(await titleOf(page), 'Bug hunter has waited 1 d for you on “Retry failed charges?”.')
      assert.equal(await textOf(page, '.th-you b'), '8 for you')
    })
    // Without a title it is no row, but a number: the longest that may be named is on top.
    await see({ ...proposal, items: [{ ...first!, title: null }, ...rest] }, {}, async (page) => {
      assert.equal(await titleOf(page), 'Bug hunter has waited 1 d for you on “Retry failed charges?”.')
      assert.deepEqual([await textOf(page, '.th-you b'), await all(page, '[data-held]')], ['9 for you', [G.cannotShow(1, true)]])
    })
    await see({ ...proposal, items: [{ ...first!, title: null }] }, {}, async (page) => assert.deepEqual([await titleOf(page), await all(page, '[data-held]')], ['1 for you.', [G.cannotShow(1, false)]]))
  })
  drawn('nothing, and not read, are two different things', async () => {
    const quiet = (page: Page) => page.run(() => document.getElementById('title')!.classList.contains('quiet'))
    const bots = (needsYou: number | null) => [{ id: 'kite', name: 'Kite Workshop', needsYou }]
    for (const [deck, say] of [[hard.none, G.nothing], [hard.notRead, '3 for you. The titles could not be read.'], [{ ...hard.notRead, bots: bots(null) }, T.itemsUnread('?')]] as const) {
      for (const bot of [undefined, 'kite']) await see(deck, { bot }, async (page) => assert.deepEqual([await titleOf(page), await quiet(page), (await all(page, '.tq:not(.job)')).length], [say, true, 0]))
    }
  })
  drawn('no item, but a session that needs somebody: never "nothing for you"', async () => {
    const stopped: Deck = { ...proposal, items: [] }
    for (const [bot, say] of [[undefined, T.onlyStops(1)], ['release', T.onlyStops(1)], ['bugs', G.nothing]] as const) await see(stopped, { bot }, async (page) => assert.equal(await titleOf(page), say))
    // On a day that is over nobody needs anybody now.
    await see(stopped, {}, async (page) => {
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, '13 Jan')
      assert.equal(await titleOf(page), T.nothingThen(T.dayOver))
    })
  })
  drawn('of yesterday, as it was when that day ended, with a wait that is still open', () =>
    see(hard.stillOpen, { bot: 'kite' }, async (page) => {
      assert.equal(await titleOf(page), 'Kite Workshop has waited 1 d 3 h for you on “Approve the release”.')
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, '17 Mar')
      assert.equal(await titleOf(page), 'When this day ended, Kite Workshop had waited 11 h 55 min for you on “Approve the release”.')
      assert.deepEqual([await all(page, '.tl-tail strong'), await all(page, '.tl-folds')], [['11 h 55 min'], [`${T.answered(1, false)} ${T.median('1 h 30 min')}`]])
      assert.equal(await hours(page), T.fromTo('00:00', '00:00'))
      assert.deepEqual([(await all(page, 'time.h')).includes('24:00'), await all(page, 'time.now')], [true, []])
    }))
})

describe('for you', () => {
  drawn('five rows, the longest first, with who, since when, the line on the hours and the length', () =>
    see(proposal, { size: [1280, 860] }, async (page) => {
      assert.deepEqual(await all(page, '.tq-t'), ['Choose a launch date Release bot · Since 11 Jan, 13:00', 'Retry failed charges? Bug hunter · Since 13 Jan, 16:15', 'Pick a tab layout Designer · Since 07:46', 'Keep the old checkout? Release bot · Since 09:12', 'Choose a guide title Docs writer · Since 10:07'])
      assert.deepEqual(await all(page, '.tl-tail strong'), ['3 d 4 h', '1 d', '9 h 14 min', '7 h 48 min', '6 h 53 min'])
      const found = await bars(page)
      assert.ok(found.length === 5 && found.every(({ to, isEarlier }) => to === 100 && !isEarlier), JSON.stringify(found))
      // 13:00 on the first of three days before.
      assert.ok(Math.abs(found[0]!.from - (29 * 13) / 72) < 0.3 && found[1]!.from < 29 && found[2]!.from > 29, JSON.stringify(found))
      assert.deepEqual((await all(page, 'time.h')).slice(0, 5), ['11 Jan', '12 Jan', '13 Jan', '00:00', '07:00'])
      assert.ok((await all(page, 'span.h')).every((say) => say === '7 h'))
    }))
  drawn('the others and what is over are two numbers; their rows are only made when somebody opens them', () =>
    see(proposal, {}, async (page) => {
      assert.deepEqual(await all(page, '.tl-fold'), ['4 more for you 4 from today', '2 answered today median 1 h 23 min, 1 more ended by the bot'])
      const names = () => all(page, '.tq-t b')
      assert.equal((await names()).length, 5)
      await page.click('[data-old="tl|items"]')
      assert.deepEqual((await names()).slice(5), ['Refund after 30 days?', 'Choose a badge colour', 'Include gift cards?', 'Which French variant?'])
      await page.click('[data-old="tl|items"]')
      await page.click('[data-old="tl|over"]')
      assert.deepEqual((await names()).slice(5), ['Rename the button?', 'Old question', 'Ship the hotfix?'])
      assert.deepEqual((await all(page, '.tl-tail small')).filter((say) => /Answered|Ended/.test(say)), ['Answered 11:10', 'Ended by the bot 10:20', 'Answered 08:40'])
      await page.press('Escape')
      assert.equal((await names()).length, 5)
    }))
  drawn('the list of bots: those that have something for the owner first, with how much, the most first; not on a day that is over', () =>
    see(proposal, {}, async (page) => {
      const list = () => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#who .tl-pop button')).map((one) => Array.from(one.children as unknown as ArrayLike<HTMLElement>).slice(1).map((part) => part.innerText.trim()).join('|')))
      await page.click('.tl-pick')
      const today = await list()
      const wants = today.slice(1).map((one) => parseInt(one.split('|').at(-2)!) || 0)
      assert.deepEqual([today[1]!.split('|').slice(0, 2), wants], [['Release bot', G.forYou(4)], [...wants].sort((x, y) => y - x)])
      assert.deepEqual([wants.reduce((sum, one) => sum + one), wants.at(-1)], [9, 0])
      await page.press('Escape')
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, '13 Jan')
      await page.click('.tl-pick')
      assert.ok((await list()).every((one) => one.split('|').length === 2))
    }))
  drawn('one bot, several projects: hours above the first, and again only 400 px below or when those are off the screen', () =>
    see({ ...hard.sessions12, items: [] }, { bot: 'kite', size: [1280, 420] }, async (page) => {
      /** Where hours are to be seen, from the top of the page; and where each project is. */
      const seen = () =>
        page.run(() => {
          const tops = (query: string) => [...new Set(Array.from(document.querySelectorAll<HTMLElement>(query)).filter((one) => one.checkVisibility({ visibilityProperty: true })).map((one) => Math.round(one.getBoundingClientRect().top + document.scrollingElement!.scrollTop)))]
          return { hours: tops('.tl time.at'), now: tops('.tl .th').length, projects: tops('.tl-pj[data-p]') }
        })
      const { hours, now, projects } = await seen()
      assert.equal(projects.length, 3)
      assert.ok(hours.length < 3 && hours.length === now, `${hours} ${projects}`)
      assert.ok(Math.abs(hours[0]! - projects[0]!) < 20)
      for (const place of projects) assert.ok(place - hours.filter((one) => one < place + 20).at(-1)! <= 420, `${place}: ${hours}`)
      await page.run((to) => document.scrollingElement!.scrollTo(0, to), hours[0]! + 60)
      assert.ok((await page.run(() => document.scrollingElement!.scrollTop)) > hours[0]! + 30)
      await page.until((count) => Array.from(document.querySelectorAll('.tl .th')).filter((one) => one.checkVisibility({ visibilityProperty: true })).length > count, now)
      assert.equal((await seen()).hours.length, 3)
      await page.run(() => document.scrollingElement!.scrollTo(0, 0))
      await page.until((count) => Array.from(document.querySelectorAll('.tl .th')).filter((one) => one.checkVisibility({ visibilityProperty: true })).length === count, now)
    }))
  drawn('asked last evening, answered, and asked again: each wait has its own length, from its true start', () =>
    see(hard.asksAgain, { bot: 'kite' }, async (page) => {
      assert.equal(await titleOf(page), 'Kite Workshop has waited 4 h for you on “Approve the release”.')
      assert.deepEqual(await all(page, '.tl-fold'), [`${T.answered(1, true)} ${T.median('13 h 30 min')}`])
    }))
  drawn('25 items: 8 from before today; none from before: no days before', async () => {
    await see(hard.items25, { bot: 'kite' }, async (page) => assert.deepEqual([await textOf(page, '.th-you b'), await all(page, '.tl-fold')], ['25 for you', ['20 more for you 8 from before today, 12 from today']]))
    await see(hard.todayOnly, { bot: 'kite' }, async (page) => {
      assert.ok(!(await all(page, 'time.h')).some((say) => /Mar/.test(say)) && (await page.run(() => document.querySelectorAll('.earlier').length)) === 0)
      assert.deepEqual([(await all(page, '.tq:not(.job) .tq-t b')).length, await all(page, '[data-held]')], [2, [G.cannotShow(1, true)]])
    })
  })
  drawn('hours that begin after a wait: its line comes in from the left', () =>
    see(proposal, {}, async (page) => {
      await page.click('[data-tl="range:h3"]')
      await settle(page)
      const found = await bars(page)
      assert.ok(found.length === 5 && found.every(({ from, isEarlier }) => from === 0 && isEarlier), JSON.stringify(found))
      assert.equal((await all(page, '.tl-tail strong'))[0], '3 d 4 h')
    }))
})

describe('what stands still', () => {
  /** An item since ten, whose work went to these sessions. */
  const deck = (sessions: Deck['sessions'], to?: string[]): Deck => ({ ...hard.none, sessions, items: [{ title: 'Approve the release', bot: 'kite', since: '10:00', ...(to ? { to } : {}) }] })
  const old = { project: 'shoreline', bot: 'kite', name: 'Old', work: [['08:10', '09:05']] as [string, string][] }
  const busy = { project: 'shoreline', bot: 'kite', name: 'Busy', work: [['09:30', '10:40'], ['12:00', '12:30']] as [string, string][] }
  const blank = { project: 'shoreline', bot: 'kite', name: 'Blank' }
  const said = (page: Page) => all(page, '.tl-tail strong + small')
  const gaps = (page: Page) => page.run(() => document.querySelectorAll('path.gap').length)
  drawn('“no work since” when no session of it worked, “work since” when one did, and nothing when nobody can say', async () => {
    const cases: [Deck, string[], number][] = [
      [deck([old], ['Old']), ['no work since 09:05'], 1],
      [deck([busy], ['Busy']), ['1 h 10 min work since'], 0],
      [deck([old, busy], ['Old', 'Busy']), ['1 h 10 min work since'], 1],
      // Two at once count once.
      [deck([busy, { ...busy, name: 'Twin' }], ['Busy', 'Twin']), ['1 h 10 min work since'], 0],
      [deck([old, blank], ['Old', 'Blank']), [], 1],
      [deck([old, busy]), [], 0]
    ]
    for (const [one, words, lines] of cases) await see(one, { bot: 'kite' }, async (page) => assert.deepEqual([await said(page), await gaps(page)], [words, lines], JSON.stringify(one.items)))
  })
  drawn('in the picture of all bots: on the line of its bot, also without work today, but not of one that Orca does not have any more', async () => {
    await see(proposal, {}, async (page) => {
      assert.ok((await all(page, '.tl-gap')).includes('no work since 13 Jan'))
      assert.equal(await page.run(() => document.querySelector('[data-key="l-web-shop-Bug hunter"]') !== null), true)
    })
    const sessions = proposal.sessions.map((one) => (one.name === 'Retry policy' ? { ...one, gone: true as const } : one))
    await see({ ...proposal, sessions }, {}, async (page) => assert.equal(await page.run(() => document.querySelector('[data-key="l-web-shop-Bug hunter"]')), null))
  })
  drawn('never why: no word says that one waits for the other', async () => {
    for (const locale of ['en', 'zh-CN']) for (const bot of [undefined, 'release']) await see(proposal, { bot, locale }, async (page) => assert.ok(!/held up|blocked|on hold|卡住|挂起|暂停/i.test(await page.run(() => document.body.innerText))))
  })
  drawn('pointing at an item shows its sessions, and the other way round', () =>
    see(proposal, { bot: 'release' }, async (page) => {
      const linked = () => all(page, '.linked b')
      await page.hover('.tq[data-link="4"]')
      assert.deepEqual(await linked(), ['Keep the old checkout?', 'Checkout switch'])
      await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.job')).find((one) => one.innerText.includes('Email copy'))!.focus())
      assert.deepEqual(await linked(), ['Include gift cards?', 'Email copy'])
      await page.hover('#title')
    }))
  drawn('sessions of the open items without work today are a number, by name when it is opened', () =>
    see(proposal, { bot: 'bugs' }, async (page) => {
      const fold = '[data-old="tl|linked"]'
      assert.equal((await all(page, fold))[0], '1 more session of the open items no work today')
      await page.click(fold)
      assert.ok((await all(page, '.tq.over')).includes('Retry policy') && (await all(page, '.tl-tail')).includes('for “Retry failed charges?”'))
    }))
})

describe('the work', () => {
  drawn('all bots by project, most work first, and at the end how it stands now', () =>
    see(proposal, {}, async (page) => {
      assert.equal(await workSaid(page), '9 h 54 min of work in 4 projects')
      assert.deepEqual(await all(page, '.tp b'), ['mobile-app', 'docs-site', 'payments-api', 'web-shop'])
      assert.deepEqual((await all(page, '.tn')).slice(0, 4), ['Test pilot', 'Designer', 'Translator', 'Docs writer'])
      assert.deepEqual((await all(page, '.tl-tail')).slice(5), ['Working', 'last 07:46', 'Working', 'last 10:07', 'last 16:06', 'last 11:12', 'Needs you Store rollout', 'no work today'])
    }))
  drawn('one bot by session: bursts as brackets with their length, and Working, Done, Failed, Watching, needs you', async () => {
    await see(proposal, { bot: 'release' }, async (page) => {
      assert.deepEqual(await all(page, '.burst'), ['1 h 13 min', '3 h 15 min'])
      assert.deepEqual(await all(page, '.job'), ['Store rollout', 'Checkout switch', 'Store badges', 'Email copy', 'Build preview'])
      assert.deepEqual((await all(page, '.tl-tail')).slice(4, 9), ['Needs you 3 d 4 h', 'Done 09:12 · 1 h 1 min', 'Done 14:30 · 1 h 30 min', 'Done 15:15 · 1 h 23 min', 'Working Since 15:58'])
      await page.click('.burst')
      assert.equal(await hours(page), T.fromTo('07:55', '09:16'))
    })
    await see(hard.states, { bot: 'kite' }, async (page) => {
      const tails = await all(page, '.tl-tail')
      for (const say of ['Watching 13:00', 'Failed 10:09', 'Needs you 3 h 10 min', 'Working Since 15:02', 'Done 09:30 · 30 min']) assert.ok(tails.includes(say), `${say}\n${tails.join('\n')}`)
    })
  })
  drawn('twelve sessions have a line each, more are a number; those that go on are never among it', async () => {
    const sessions = Array.from({ length: 20 }, (_, i) => ({ project: 'shoreline', bot: 'kite', name: `s${i}`, work: [[`${8 + (i % 6)}:00`, `${8 + (i % 6)}:${String(10 + i).padStart(2, '0')}`]] as [string, string][], ...(i === 0 ? { state: 'stop' as const } : {}) }))
    await see({ ...hard.none, sessions }, { bot: 'kite' }, async (page) => {
      const names = await all(page, '.job')
      assert.ok(names.length === 12 && names[0] === 's0' && names.includes('s19') && !names.includes('s1'), names.join())
      assert.ok((await all(page, '.tl-fold'))[0]!.startsWith('8 more sessions '))
      await page.click('.tl-fold')
      assert.equal((await all(page, '.job')).length, 20)
    })
  })
  drawn('pieces of two minutes are twenty thin ones, not one line', () =>
    see(hard.bits, { bot: 'kite' }, async (page) => {
      const found = await page.run(() => Array.from(document.querySelectorAll('.work')).map((one) => one.getBoundingClientRect().width))
      assert.ok(found.filter((width) => width >= 3 && width < 5).length >= 20, found.join())
    }))
  drawn('its own chat is one thin line; between bots and scheduled is folded; a bot that only talked is a number', async () => {
    await see(hard.onlyChat, { bot: 'kite' }, async (page) => {
      assert.ok((await all(page, '.tl-pj')).includes(T.ownChat) && (await all(page, '.tl-tail')).includes('Working 43 min'))
    })
    await see(hard.onlyChat, {}, async (page) => {
      assert.equal((await all(page, '.tl-fold'))[0], '1 bot without project work today Kite Workshop')
      await page.click('.tl-fold')
      assert.ok((await all(page, '.tl-tail')).includes('chat 43 min'))
    })
  })
  drawn('nothing is for the owner: the work begins right under it, with more room for each line', async () => {
    const high = (page: Page) => page.run(() => {
      const [a, b] = Array.from(document.querySelectorAll('.tn')).map((one) => one.getBoundingClientRect().top)
      return b! - a!
    })
    const at: number[] = []
    await see(proposal, {}, async (page) => void at.push(await high(page)))
    await see({ ...proposal, items: [] }, {}, async (page) => void at.push(await high(page)))
    assert.ok(at[1]! > at[0]!, at.join())
  })
})

describe('the hard cases', () => {
  drawn('nothing lies on another, nothing leaves the page and everything can be read, at 700 to 1440 px, light and dark', async () => {
    if (!kit) return
    const bad: string[] = []
    const decks = [...Object.entries(hard), ['proposal', proposal] as const] as [string, Deck][]
    const some = decks.flatMap(([name, deck], n) => [700, 1000, 1280, 1440].flatMap((width, i) => [undefined, name === 'loose' ? null : name === 'proposal' ? 'release' : 'kite'].map((bot) => ({ name, deck, width, bot, dark: (n + i) % 2 === 1, locale: (n + i) % 3 ? 'en' : 'zh-CN' }))))
    await inParallel(some, ({ name, deck, width, bot, dark, locale }) =>
      see(deck, { bot, dark, locale, size: [width, 860] }, async (page) => {
        const problems = await page.run(flaws)
        if (problems.length) bad.push(`${name} ${bot} ${width} ${locale}: ${problems.slice(0, 4).join('; ')}`)
        const text = await page.run(() => document.body.innerHTML)
        if (text.includes('MUST-NOT')) bad.push(`${name}: a session of a private project`)
      }), 6)
    assert.equal(bad.sort().join('\n'), '')
  })
  drawn('a private bot has no line, no item and no hours', () =>
    see(hard.secret, {}, async (page) => {
      assert.ok(!(await textOf(page)).includes('Moss'))
      assert.deepEqual(await all(page, '.secrets span'), ['vault 3'])
    }))
})

describe('what the review found', () => {
  /** The state each sign has, by the name beside it. */
  const signs = (page: Page) => page.run(() => Object.fromEntries(Array.from(document.querySelectorAll<HTMLElement>('.tq.job')).map((one) => [one.innerText.trim(), one.dataset.k!])))
  drawn('never “done” of what nobody said is done: old data keeps the last state, an earlier day only says what began on it', async () => {
    // One of them has been at work since the day before.
    const old = deckOf({ ...hard.states, sessions: [...hard.states.sessions, { project: 'shoreline', bot: 'kite', name: 'Overnight', state: 'run', since: '-1 23:00', work: [['-1 23:00']] }] })
    await on({ locale: 'en', view: 'one', settings: { view: 'timeline' }, more: { ...old, snapshot: { ...old.snapshot!, status: 'stale' as const, failure: 'timeout' }, lastViewed: { bot: 'kite' } } }, async (page) => {
      assert.deepEqual(await signs(page), { 'Home page': 'stop', Certificate: 'fail', 'Search ranking': 'watch', 'Offline cache': 'run', Proofreading: 'done', Overnight: 'run' })
      assert.ok(!(await all(page, '.tl-tail')).join().includes('Working'))
    })
    const deck: Deck = {
      ...hard.states,
      sessions: [
        { project: 'shoreline', bot: 'kite', name: 'Went on', state: 'run', work: [['-1 10:00', '-1 11:00'], ['15:02']] }, { project: 'shoreline', bot: 'kite', name: 'Stopped then', state: 'stop', since: '-1 18:00', work: [['-1 17:00', '-1 18:00']] },
        { project: 'shoreline', bot: 'kite', name: 'Failed then', state: 'fail', since: '-1 13:30', work: [['-1 13:00', '-1 13:30']] }, { project: 'shoreline', bot: 'kite', name: 'Handed in', gone: true, from: ['kite'], work: [['-1 09:00', '-1 09:30']] },
        { project: 'shoreline', bot: 'kite', name: 'Gone', gone: true, work: [['-1 09:00', '-1 09:30']] }
      ]
    }
    await see(deck, { bot: 'kite' }, async (page) => {
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, '17 Mar')
      assert.deepEqual(await signs(page), { 'Went on': 'unknown', 'Stopped then': 'stop', 'Failed then': 'fail', 'Handed in': 'done', Gone: 'unknown' })
    })
  })
  drawn('only such as have no row: the number, and one quiet line each; a private one with a lock, and no bot, title or time', async () => {
    const held = { ...hard.none, more: { withheld: [{ bot: 'kite', private: 1, unknown: 2 }] } }
    for (const bot of [undefined, 'kite']) {
      await see(held, { bot }, async (page) => {
        assert.equal(await titleOf(page), '3 for you.')
        assert.deepEqual(await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('[data-held]')).map((one) => [one.innerText.trim(), one.title, one.querySelector('svg') !== null])), [[G.onlyPrivate(1, false), G.onlyPrivateHint, true], [G.cannotShow(2, true), G.cannotShowHint, false]])
        await page.click('.tl-pick')
        assert.ok((await textOf(page, '#who')).includes(G.forYou(3)))
      })
    }
    // Beside one that has a row, the sentence is of that one.
    await see({ ...hard.item1, more: held.more }, {}, async (page) => assert.deepEqual([(await titleOf(page)).startsWith('Kite Workshop has waited 9 d 7 h'), await textOf(page, '.th-you b')], [true, '4 for you']))
  })
  drawn('everything is ignored: nothing for you, and the number of those ignored under it, though Orca still counts them', () =>
    see({ ...hard.items5, bots: [{ id: 'kite', name: 'Kite Workshop', needsYou: 5 }], items: hard.items5.items!.map((item) => ({ ...item, ignored: true as const })) }, {}, async (page) => {
      assert.deepEqual([await titleOf(page), await all(page, '.tl-fold')], [G.nothing, [T.ignoredSome(5)]])
      await page.click('[data-old="tl|ignored"]')
      assert.equal((await all(page, '.tq.gone')).length, 5)
      // What is ignored can still be read.
      assert.deepEqual((await page.run(flaws)).filter((one) => /contrast/.test(one)), [])
    }))
  drawn('only a bot for private projects has items: nothing of them, also when the items cannot be read', async () => {
    const deck: Deck = { ...hard.none, bots: [{ id: 'kite', name: 'Kite Workshop', needsYou: 0 }, { id: 'moss', name: 'Moss', needsYou: 2 }], locked: { vault: 3 }, duty: [['vault', 'moss']], more: {} }
    await see(deck, {}, async (page) => assert.equal(await titleOf(page), G.nothing))
    await see({ ...deck, more: { off: ['items'] } }, {}, async (page) => assert.equal(await titleOf(page), T.itemsUnread('?')))
  })
  drawn('a linked session is at work since a moment: nothing says that it stands still; once it is over, that is said', async () => {
    const deck: Deck = { ...hard.none, now: '15:29', items: [{ title: 'Which way?', bot: 'kite', since: '15:20' }] }
    const now = at(hard.none.day, 15, 29)
    for (const [until, says] of [[now, false], [now - 5_000, true]] as const) {
      const links = new Map([[1, [{ session: 'other', project: 'shoreline', spans: [[now - 30_000, until]] as [number, number][] }]]])
      await see({ ...deck, more: { links } }, { bot: 'kite' }, async (page) => assert.equal((await all(page, '.tl-tail')).join().includes('no work since'), says))
    }
  })
  drawn('a long name of a bot is whole in the sentence and in the hints, and cut by the page alone', () => {
    const name = 'A bot with quite a long name for the top line'
    return see({ ...hard.item1, bots: [{ id: 'kite', name }] }, { size: [1700, 860] }, async (page) => {
      assert.ok((await titleOf(page)).startsWith(`${name} has waited`))
      assert.ok((await page.run(() => document.querySelector<HTMLElement>('.tq[data-link]')!.title)).includes(name))
      await page.click('.tl-pick')
      assert.ok((await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tl-pop button')).map((one) => one.title))).includes(name))
    })
  })
  drawn('as many sessions beside a project as have a line or are in the number under them', async () => {
    for (const [deck, bot] of [[proposal, 'release'], [hard.sessions12, 'kite'], [hard.states, 'kite']] as const) {
      await see(deck, { bot }, async (page) => {
        const said = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tl-pj[data-p] small')).reduce((sum, one) => sum + parseInt(one.innerText), 0))
        const rest = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('[data-old^="tl|rest-"]')).reduce((sum, one) => sum + parseInt(one.innerText), 0))
        assert.equal(said, (await all(page, '.tq.job')).length + rest)
      })
    }
  })
  drawn('the length of a short burst never lies over the bracket beside it', async () => {
    const close: Deck = { ...hard.none, sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', work: [['10:00', '10:30'], ['11:00', '11:30'], ['13:00', '14:30']] }] }
    const closer: Deck = { ...close, sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', work: [['10:00', '10:08'], ['10:24', '10:32'], ['13:00', '14:30']] }] }
    for (const [deck, size] of [[close, [1280, 860]], [close, [820, 860]], [closer, [1280, 860]], [closer, [820, 860]], [hard.sessions12, [1000, 860]]] as const) {
      await see(deck, { bot: 'kite', size: [...size] }, async (page) => {
        // All day, a burst of eight minutes is hardly wider than a line.
        if (deck === closer) {
          await page.click('[data-tl="range:day"]')
          await settle(page)
        }
        const over = await page.run(() => {
          const braces = Array.from(document.querySelectorAll('path.brace')).map((one) => one.getBoundingClientRect())
          return Array.from(document.querySelectorAll<HTMLElement>('.burst')).filter((one) => one.innerText).flatMap((one) => {
            const text = document.createRange()
            text.selectNodeContents(one)
            const { left, right, top, bottom } = text.getBoundingClientRect()
            const near = braces.filter((brace) => brace.top < bottom + 14 && brace.bottom > top && brace.right > left && brace.left < right)
            return near.length > 1 ? [`${one.innerText} ${near.length}`] : []
          })
        })
        assert.deepEqual(over, [])
      })
    }
  })
  drawn('the time of the data and the picker stay together at the right end, whatever the width; the way back to today moves nothing', async () => {
    for (const [locale, view] of [['en', 'one'], ['zh-CN', 'one'], ['en', 'all']] as const) {
      await see(proposal, { locale, ...(view === 'one' ? { bot: 'release' } : {}), size: [1280, 860] }, async (page) => {
        for (const width of [700, 790, 830, 850, 870, 890, 910, 950, 1000]) {
          await page.resize(width, 860)
          await settle(page)
          const { right, apart } = await page.run(() => {
            const [who, read] = ['who', 'read'].map((id) => document.getElementById(id)!.getBoundingClientRect())
            return { right: innerWidth - read!.right, apart: Math.abs(who!.top + who!.height / 2 - read!.top - read!.height / 2) }
          })
          assert.ok(right < 40 && apart < 4, `${locale} ${view} ${width}: ${right} ${apart}`)
        }
      })
    }
    await see(proposal, { size: [1280, 860] }, async (page) => {
      const place = () => page.run(() => document.querySelector('[data-tl="range:day"]')!.getBoundingClientRect().left)
      const before = await place()
      for (const day of ['13 Jan', '12 Jan']) {
        await page.click('[data-tl="day:-1"]')
        await waitFor(page, day)
      }
      assert.ok((await textOf(page, '#bar')).includes(T.toToday) && Math.abs((await place()) - before) < 12)
    })
  })
  drawn('“Ignore” covers no word of its row, from 640 to 1700 px, in both languages; nor does “Bring back”', async () => {
    const wrong: string[] = []
    let rows = 0
    const ignored: Deck = { ...hard.items5, items: hard.items5.items!.map((item, i) => (i < 2 ? { ...item, ignored: true as const } : item)) }
    const decks: [string, Deck, string | undefined][] = [['proposal', proposal, undefined], ['one bot', proposal, 'release'], ['long titles', hard.items5, undefined], ['long names', hard.names, 'kite'], ['ignored', ignored, undefined]]
    const looks = decks.flatMap(([name, deck, bot]) => [640, 700, 860, 900, 1024, 1280, 1700].flatMap((width) => (['en', 'zh-CN'] as const).map((locale) => ({ name, deck, bot, width, locale }))))
    await inParallel(looks, ({ name, deck, bot, width, locale }) =>
      see(deck, { bot, locale, size: [width, 860] }, async (page) => {
        if (name === 'ignored') await page.click('[data-old="tl|ignored"]')
        for (const key of await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tq-x')).map((one) => one.dataset.key!))) {
          // The pointer on the row, as when somebody is about to press it.
          await page.hover(`[data-key="i-${key.slice(2)}"]`)
          await settle(page)
          const over = await page.run((one) => {
            const button = document.querySelector<HTMLElement>(`[data-key="${one}"]`)!
            const at = button.getBoundingClientRect()
            if (getComputedStyle(button).opacity !== '1' || at.left < 0) return ['not there']
            const row = button.previousElementSibling as HTMLElement
            const tail = button.nextElementSibling?.classList.contains('tl-tail') ? [button.nextElementSibling as HTMLElement] : []
            return [row, ...tail].flatMap((part) => {
              const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
              const found: string[] = []
              while (walker.nextNode()) {
                const range = document.createRange()
                range.selectNodeContents(walker.currentNode)
                // Only what is to be seen of it: the end of a long one is cut, and room is kept inside.
                let end = Infinity
                for (let up = walker.currentNode.parentElement; up && up !== part.parentElement; up = up.parentElement) {
                  const style = getComputedStyle(up)
                  if (style.overflowX !== 'visible' || up.matches('.tq-t')) end = Math.min(end, up.getBoundingClientRect().right - parseFloat(style.paddingRight))
                }
                for (const box of Array.from(range.getClientRects() as unknown as ArrayLike<DOMRect>)) {
                  if (Math.min(box.right, end) > at.left + 0.5 && box.left < at.right - 0.5 && box.bottom > at.top + 1.5 && box.top < at.bottom - 1.5) found.push(walker.currentNode.textContent!)
                }
              }
              return found
            })
          }, key)
          rows++
          if (over.length) wrong.push(`${name} ${width} ${locale} ${key}: ${over.join(' | ')}`)
        }
      }), 5)
    if (kit) assert.ok(rows > 200, String(rows))
    assert.equal(wrong.sort().slice(0, 12).join('\n'), '')
  })
  drawn('hours that have not begun: what is said is of now, with everything that waits now; never of a time still to come', async () => {
    const early: Deck = { ...hard.none, now: '07:00', sessions: [], items: [{ title: 'Which way?', bot: 'kite', since: '-1 10:00' }], more: { withheld: [{ bot: 'kite', private: 2, unknown: 0 }], unsure: true } }
    const looks: [Deck, string, string][] = [[early, 'Kite Workshop has waited 21 h for you on “Which way?”.', '3 for you'], [{ ...early, items: [] }, '2 for you.', ''], [{ ...early, items: [], more: {} }, G.nothing, '']]
    for (const [deck, title, head] of looks) {
      await see(deck, {}, async (page) => {
        for (const range of ['busy', 'work']) {
          await page.click(`[data-tl="range:${range}"]`)
          await settle(page)
          assert.deepEqual([await titleOf(page), await textOf(page, '.th-you b'), await all(page, '[data-held]')], [title, head, deck.more && 'withheld' in deck.more ? [G.onlyPrivate(2, head !== '')] : []], range)
        }
      })
    }
  })
  drawn('a moment that is over: only of items with a title can be spoken, when there may have been others; else as before', async () => {
    const evening: Deck = { ...hard.none, now: '20:40', items: [], more: { withheld: [{ bot: 'kite', private: 1, unknown: 0 }], unsure: true } }
    const titled = [{ title: 'Which way?', bot: 'kite', since: '-1 10:00' as const }]
    const toWork = (page: Page) => page.click('[data-tl="range:work"]').then(() => settle(page))
    const toYesterday = (page: Page) => page.click('[data-tl="day:-1"]').then(() => waitFor(page, '17 Mar'))
    for (const [go, when] of [[toWork, T.atTime('20:00')], [toYesterday, T.dayOver]] as const) {
      const said = async (deck: Deck, bot?: string) => {
        let found: unknown[] = []
        await see(deck, { bot }, async (page) => {
          await go(page)
          found = [await titleOf(page), await textOf(page, '.th-you b'), await all(page, '[data-held]')]
        })
        return found
      }
      if (!kit) return
      assert.deepEqual(await said(evening), [T.noneNamedThen(when), '', []])
      assert.deepEqual(await said(evening, 'kite'), [T.noneNamedThen(when), '', []])
      // One with a title is named, and the number says of what it is.
      const [title, head] = await said({ ...evening, items: titled })
      assert.ok(String(title).startsWith(`${when}, Kite Workshop had waited `) && head === T.named(1), `${title} ${head}`)
      assert.deepEqual(await said({ ...evening, items: [{ ...titled[0]!, title: null }] }), [T.onlyCountThen(when, '1', true), '', [G.cannotShow(1, false)]])
      // Nobody else can have waited: the plain sentence.
      assert.deepEqual(await said({ ...evening, more: {} }), [T.nothingThen(when), '', []])
      // The same words on every page: a difference would say whose the private ones are.
      const other: Deck = { ...evening, bots: [...evening.bots, { id: 'owl', name: 'Owl' }], more: { unsure: true } }
      assert.deepEqual([(await said(other, 'kite'))[0], (await said(other, 'owl'))[0], (await said(other))[0]], [1, 2, 3].map(() => T.noneNamedThen(when)))
      // Who has the most, and whether all are from before, nobody can say then.
      const three: Deck = { ...other, items: [...titled, { ...titled[0]!, title: 'And this?' }, { ...titled[0]!, bot: 'owl', title: 'Or that?' }] }
      for (const [deck, most] of [[three, false], [{ ...three, more: {} }, true]] as const) {
        await see(deck, {}, async (page) => {
          await go(page)
          assert.equal((await textOf(page, '#sub')).includes(T.hasMost('Kite Workshop', 2)), most)
        })
      }
    }
  })
  drawn('under a minute in a project: said with the project, and not as without work, in the whole day and in a part of it', () => {
    const deck: Deck = { ...hard.none, now: '11:40', bots: [{ id: 'kite', name: 'Kite Workshop' }, { id: 'owl', name: 'Owl' }, { id: 'moss', name: 'Moss' }] }
    const start = at(deck.day, 10, 10)
    const lines: Line[] = [
      { v: 1, kind: 'turn', session: 's-1', bot: 'kite', project: 'shoreline', agent: 'claude', start: at(deck.day, 9), end: at(deck.day, 10), exact: true, by: 'mail' },
      { v: 1, kind: 'turn', session: 's-2', bot: 'owl', project: 'almanac', agent: 'claude', start, end: start + 40_000, exact: true, by: 'mail' },
      { v: 1, kind: 'turn', session: 's-3', bot: null, project: 'lighthouse', agent: 'claude', start: start + 10 * 60_000, end: start + 10 * 60_000 + 40_000, exact: true, by: 'mail' }
    ]
    return see({ ...deck, sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table' }, { project: 'almanac', bot: 'owl', name: 'Season data' }, { project: 'lighthouse', name: 'Lamp' }], more: { lines } }, {}, async (page) => {
      const folds = async (range: string) => {
        await page.click(`[data-tl="range:${range}"]`)
        await settle(page)
        return all(page, '.tl-fold')
      }
      for (const range of ['busy', 'day', 'work']) {
        const isPart = range === 'work'
        assert.equal((await folds(range)).filter((say) => say.includes('under 1 min') || say.includes('Under 1 min')).every((say) => say.includes(' in these hours') === isPart), true)
        assert.deepEqual(await folds(range), [`${T.scantBots(1, isPart)} ${T.inProject('Owl', 'almanac')}`, `${T.scantLoose(isPart)} lighthouse`, `${T.restBots(1, true, true)} Moss`], range)
      }
      await page.click('[data-old="tl|scant"]')
      assert.ok((await textOf(page)).includes(T.last('10:10')))
      // Work of nobody is no bot: its project stands there.
      assert.ok(!(await textOf(page)).includes(T.last('10:20')))
      await page.click('[data-old="tl|loose"]')
      assert.ok((await textOf(page)).includes(T.last('10:20')) && (await page.run(() => document.querySelector('[data-proj="lighthouse"]') !== null)))
    })
  })
})

test('ends', () => kit?.close())
