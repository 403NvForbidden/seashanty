// The timeline on the page: every state it can be in, what may never show, what it asks for and when, and
// the ways through it by pointer, wheel, finger and keys.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { Theme } from '../../src/protocol.ts'
import { boundsOf, moveDay } from '../../src/timeline/lines.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import { crowd, dayOf, key, NOW, reads, timeline, today, TODAY, turns, at, yesterday } from './days.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'
import { pages, type More } from './times-kit.ts'
import { busy, fixtureOf, overviewOf, type Fixture } from './worlds.ts'
import type { Page } from './browser.ts'

const kit = await Kit.start()
const T = words.time
const THEMES = Object.keys(words.themes) as Theme[]

const { on, textOf, titleOf, asked, settle, hours, minutes, with_, waitFor } = pages(kit)

describe('what is on it', () => {
  drawn('all bots: rows, sums, bursts, chats, the rest, idle ones, the private one', () =>
    on({}, async (page) => {
      const text = await textOf(page)
      const day = today()
      assert.equal(await titleOf(page), T.titleAll(T.day(new Date(NOW)), 4, T.len(day.all.work)))
      for (const said of ['shoreline', 'almanac', 'sunken-wreck', T.withYou, T.youSaid(4), T.restOf(3), T.idle(3), T.privateSay(3), T.nowAt('15:30'), T.len(day.all.bursts[0]!.work)]) assert.ok(text.includes(said), said)
      assert.ok(text.includes(words.state.run))
    }))
  drawn('one bot: a named line for each session, the short ones together, one with work but without hours', () =>
    on({ view: 'one' }, async (page) => {
      const text = await textOf(page)
      for (const said of ['潮汐表 改版', '旧接口 清理', '搬家的会话', T.tiny(2), T.noTimes(1), T.otherBots, T.goneBot]) assert.ok(text.includes(said), said)
      assert.ok(!text.includes('一下就好'))
      assert.equal(await titleOf(page), T.titleBot(T.day(new Date(NOW)), '纸鸢工坊', 3, T.len(today().bots.find(({ id }) => id === 'kite')!.work)))
    }))
  drawn('one session: handed out, asked, handed in, failed, working; and the same one in another project', () =>
    on({ view: 'one' }, async (page) => {
      await page.click(`.hit[data-tl="session:${key('p-shore', 0)} p-shore"]`)
      const text = await textOf(page)
      for (const said of [T.out, T.asked(T.len(60_000)), T.back, T.again, T.failedOne, T.goTo, T.askedTimes(1)]) assert.ok(text.includes(said), said)
      await page.click('[data-tl="open:' + key('p-shore', 0) + '"][data-key="tl-open"]')
      assert.deepEqual(await page.run(() => fake.asked.filter(({ name }) => name === 'open').map(({ input }) => input)), [{ kind: 'session', key: key('p-shore', 0) }])
      await page.press('Escape')
      await page.click('.hit[data-tl="session:moved p-shore"]')
      const gone = await textOf(page)
      assert.ok(gone.includes(T.goneSession) && !gone.includes(T.goTo))
      await page.click('[data-key="tl-twin"]')
      assert.ok((await textOf(page)).includes(T.alsoIn('shoreline')))
    }))
  drawn('a session that was closed says when, unless something came after', () => {
    const closed = new Map([[`first-${yesterday}`, at(yesterday, 9, 50)]])
    const only = turns(yesterday, key('p-shore', 0), 'kite', 'p-shore', '潮汐表 改版', [[[9, 5], 38]])
    const handed = { v: 1 as const, kind: 'dispatch' as const, id: `first-${yesterday}`, session: key('p-shore', 0), project: 'p-shore', bot: 'kite', start: at(yesterday, 9, 5), end: at(yesterday, 9, 43), ok: true, again: false }
    return inParallel([only, [...only, ...turns(yesterday, key('p-shore', 0), 'kite', 'p-shore', '潮汐表 改版', [[[13, 0], 10]])]].map((lines, n) => ({ lines, n })), ({ n, lines }) =>
      on({ view: 'one', more: timeline({ [yesterday]: dayOf(yesterday, { lines: [...lines, handed], closed }) }) }, async (page) => {
        await page.click('[data-tl="day:-1"]')
        await page.until(() => document.querySelectorAll('.hit[data-tl^="session:"]').length === 1)
        await page.click('.hit[data-tl^="session:"]')
        assert.equal((await textOf(page)).includes(T.saysClosed('09:50')), n === 0)
      }))
  })
})

describe('states', () => {
  const says: [string, () => Look['more'], string[]][] = [
    ['no data yet', () => with_(dayOf(TODAY, { lines: [], first: null, keptSince: null })), [T.empty]],
    ['nothing kept and switched off', () => with_(dayOf(TODAY, { lines: [], first: null, keptSince: null, keeping: false })), [T.emptyOff]],
    ['switched off, with a day from before', () => with_(today({ keeping: false })), [T.notKept, 'shoreline']],
    ['a source is missing', () => with_(today({ off: ['turns', 'items'] })), [T.off([T.sources.turns, T.sources.items].join(words.and))]],
    ['read from Orca afterwards', () => with_(today({ keptSince: null })), [T.before]],
    ['nothing on this day', () => with_(dayOf(TODAY, { lines: [], near: reads(TODAY, [0, 0], [15, 30]) })), [T.none]]
  ]
  drawn('each says what it is', () =>
    inParallel(says, ([name, more, wanted]) =>
      on({ more: more()! }, async (page) => {
        const text = await textOf(page)
        for (const said of wanted) assert.ok(text.includes(said), `${name}: ${said}`)
      })))

  drawn('hours in which nobody looked are dotted on every line, named, and never read as no work', () =>
    on({ more: with_(today({ keptSince: at(TODAY, 0), near: [...reads(TODAY, [0, 0], [9, 0]), ...reads(TODAY, [13, 0], [15, 30])] })) }, async (page) => {
      const found = await page.run(() => ({
        lines: document.querySelectorAll('g.x').length, dotted: document.querySelectorAll('g.x path.lost').length,
        dash: getComputedStyle(document.querySelector('g.x path.lost')!).strokeDasharray, cut: document.querySelector<HTMLElement>('.cutsay')!.innerText, key: document.querySelector<HTMLElement>('.tl-key')!.innerText
      }))
      assert.ok(found.lines > 5 && found.dotted === found.lines && found.dash !== 'none', JSON.stringify(found))
      assert.ok(found.cut.includes(T.notSeenFor('').trim()) && found.key.includes(T.notSeen))
      await page.hover('.scale')
      const said = await page.run(() => {
        const hit = document.querySelector<HTMLElement>('.hit')!
        const box = hit.getBoundingClientRect()
        const cut = document.querySelector('.cutsay')!.getBoundingClientRect()
        hit.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: (cut.left + cut.right) / 2, clientY: box.top + 20 }))
        return document.getElementById('tl-tip')!.innerText
      })
      assert.ok(said.includes(T.notSeen) && !said.includes(T.atOnce(0)), said)
    }))
  drawn('estimates are hollow, and that is explained once', () =>
    on({}, async (page) => {
      assert.deepEqual(await page.run((say) => [document.querySelectorAll('path.hollow').length, document.body.innerText.split(say).length - 1], T.keyAbout), [1, 1])
    }))
  drawn('the first day with data: the arrow stops there, and long ago only sums are left', () =>
    on({}, async (page) => {
      for (let i = 1; i <= 4; i++) {
        await page.click('[data-tl="day:-1"]')
        await waitFor(page, T.day(new Date(boundsOf(moveDay(TODAY, -i))[0])))
      }
      const text = await textOf(page)
      for (const said of [T.sumsHint, T.len(3 * 3_600_000), T.goneBot, 'sunken-wreck', T.privateSay(2)]) assert.ok(text.includes(said), said)
      const before = (await asked(page)).length
      await page.click('[data-tl="day:-1"]')
      assert.equal(await page.run(() => document.querySelector('[data-tl="day:-1"]')!.getAttribute('aria-disabled')), 'true')
      assert.equal((await asked(page)).length, before)
      await page.click('[data-tl="day:today"]')
      await waitFor(page, T.day(new Date(NOW)))
    }))
  drawn('a bot that is gone has its own page, and leaves it as it came', () =>
    on({}, async (page) => {
      await page.click('.hit[data-tl="bot:gone-bot"]')
      assert.ok((await titleOf(page)).includes(T.goneBot))
      assert.ok((await textOf(page)).includes('旧地图'))
      await page.press('Escape')
      assert.ok((await titleOf(page)).includes(T.len(today().all.work)))
    }))
  drawn('a hidden project is left out, and the sums with it', () => {
    const world = { ...busy, changes: [{ kind: 'hidden' as const, key: 'p-almanac', on: true }] }
    return on({ more: timeline({}, world) }, async (page) => {
      const text = await page.run(() => document.body.innerText)
      assert.ok(!text.includes('almanac'))
      const left = today().sessions.filter(({ project }) => project !== null && project !== 'p-almanac')
      const all = await titleOf(page)
      assert.ok(left.length && all.includes(T.titleAll('', 3, '').replace(/ $/, '').slice(0, 8)), all)
    })
  })
  drawn('one bot, twenty bots', () =>
    inParallel([1, 20], (bots) =>
      on({ more: crowd(bots, bots * 25) }, async (page) => {
        assert.equal(await page.run(() => document.querySelectorAll('.hit').length), bots)
      })))
  drawn('days with 23 and 25 hours have their true length, and hours by the clock', async () => {
    const days = Array.from({ length: 365 }, (_, i) => moveDay('2026-01-01', i)).filter((day) => boundsOf(day)[1] - boundsOf(day)[0] !== 86_400_000)
    assert.deepEqual(days, ['2026-03-08', '2026-11-01'])
    await inParallel(days, async (day) => {
      const long = boundsOf(day)[1] - boundsOf(day)[0]
      const now = at(day, 23, 30)
      const fixture = { ...timeline(), now, days: { [day]: dayOf(day, { now, lines: turns(day, key('p-shore', 0), 'kite', 'p-shore', '潮汐表 改版', [[[0, 30], 20], [[22, 0], 30]]), near: reads(day, [0, 0], [23, 30]) }) } }
      await on({ more: { ...fixture, ...fixtureOf(busy, { settings: fixture.settings!, now, days: fixture.days }, overviewOf(busy, now)) } }, async (page) => {
        await page.click('[data-tl="range:day"]')
        const marks = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tl time.h')).map((one) => ({ say: one.textContent!, x: parseFloat(one.style.left) })))
        const [six, twelve, eighteen] = ['06:00', '12:00', '18:00'].map((say) => marks.find((one) => one.say === say)!)
        assert.ok(Math.abs(twelve!.x - six!.x - (eighteen!.x - twelve!.x)) < 1)
        // From midnight to six there is an hour more or less.
        const px = (twelve!.x - six!.x) / 6
        const width = await page.run(() => parseFloat(document.querySelector<HTMLElement>('.scale')!.style.width))
        assert.ok(Math.abs(width / px - long / 3_600_000) < 0.1, `${day}: ${width / px} hours`)
      })
    })
  })
  drawn('just after midnight the last six hours reach into the day before', () => {
    const now = at(TODAY, 1, 0)
    const late = turns(yesterday, key('p-shore', 0), 'kite', 'p-shore', '潮汐表 改版', [[[22, 0], 30], [[23, 40], 20]])
    const early = turns(TODAY, key('p-shore', 0), 'kite', 'p-shore', '潮汐表 改版', [[[0, 0], 15]])
    const fixture = timeline({ [yesterday]: dayOf(yesterday, { now, lines: late }), [TODAY]: dayOf(TODAY, { now, lines: early }) })
    return on({ more: { ...fixture, ...fixtureOf(busy, { settings: fixture.settings!, days: fixture.days!, now }, overviewOf(busy, now)) } }, async (page) => {
      await page.click('[data-tl="range:h6"]')
      await waitFor(page, T.ranges.h6)
      assert.equal(await titleOf(page), T.titleAll(T.ranges.h6, 1, T.len(65 * 60_000)))
      assert.equal(await hours(page), T.fromTo('19:00', '01:00'))
    })
  })
  drawn('the worker does not answer: the picture stays with its time, then goes on', () =>
    on({}, async (page) => {
      const before = await titleOf(page)
      await page.run(() => {
        fake.failing.timeline = 'unavailable'
        const { now } = Date
        Date.now = () => now() + 5 * 60_000
        fake.push(['snapshot'])
      })
      await page.until((say) => document.getElementById('sub')!.innerText.includes(say), words.old(5))
      assert.equal(await titleOf(page), before)
      assert.ok((await textOf(page)).includes('shoreline'))
    }))
  drawn('it never answered: says so, and draws when it does', () =>
    on({ more: { ...timeline(), days: {} } }, async (page) => {
      assert.ok((await textOf(page)).includes(T.failed))
      await page.run((days) => {
        fake.fixture!.days = days
        fake.push(['snapshot'])
      }, timeline().days!)
      await page.until(() => document.querySelectorAll('.hit').length > 5)
    }))
})

describe('what is private', () => {
  drawn('a lock, a name and a number: nothing else anywhere on the page', async () => {
    const world = { ...busy, changes: [{ kind: 'duty' as const, key: 'p-vault', botId: 'quill', on: true }] }
    const lines = [...turns(TODAY, 'secret-1', 'moss', 'p-vault', 'MUST-NOT-SHOW', [[[9, 0], 40]]), ...turns(TODAY, 'secret-chat', 'quill', null, '', [[[10, 0], 25]])]
    // As if the page still had a day from before both were made private.
    const day = today()
    const leaky = dayOf(TODAY, { lines, projects: new Map([['p-vault', 'vault']]), locked: new Map() })
    const both = { ...day, sessions: [...day.sessions, ...leaky.sessions], bots: [...day.bots, ...leaky.bots], waiting: { items: [...day.waiting.items, { item: 99, bot: 'quill', title: 'MUST-NOT-SHOW', spans: [[at(TODAY, 9), null]] as [number, null][], since: at(TODAY, 9) }], steps: [] }, private: [...day.private, { of: 'bot' as const, key: 'quill', name: 'Quill & Ink', sessions: 2 }] }
    const fixture = timeline({ [TODAY]: both }, world)
    for (const bot of fixture.snapshot!.bots) bot.unread = true
    await on({ more: fixture }, async (page) => {
      const look = () => page.run(() => {
        const html = document.body.innerHTML.replace(/<script[^]*?<\/script>/g, '')
        const vault = Array.from(document.querySelectorAll<HTMLElement>('.secrets .fold')).map((one) => one.innerText.replace(/\s+/g, ' '))
        return { html, vault, lines: Array.from(document.querySelectorAll('[data-p="vault"],[data-b="Quill & Ink"],[data-tl*="quill"],[data-tl*="p-vault"],[aria-label*="vault"],[title*="vault"]')).filter((one) => !one.closest('.secrets')).length }
      })
      await page.click('[data-tl="waits"]')
      const { html, vault, lines: found } = await look()
      assert.ok(!html.includes('MUST-NOT-SHOW') && !html.includes('secret-'))
      assert.deepEqual([vault, found], [[`vault ${T.privateSay(3)}`, `Quill & Ink ${T.privateSay(2)}`], 0])
      await page.click('[data-tl="news"]')
      assert.ok(!(await textOf(page, '#news')).includes('Quill'))
      // Its own page says a number, and no hours.
      await page.run(() => void (fake.fixture!.show = { bot: 'quill' }))
      await page.run(() => fake.push(['show']))
      await waitFor(page, T.titleSecret('Quill & Ink', 2))
      const own = await look()
      // A lock, the name, the number, and the way to the other bots.
      assert.equal((await textOf(page, '.tl-sheet .fold')).replace(/\s+/g, ' '), `Quill & Ink ${T.privateSay(2)}`)
      assert.ok(!own.html.includes('MUST-NOT-SHOW') && !(await textOf(page)).includes(':') && (await page.run(() => document.querySelectorAll('.hit,.scale,.old,.who').length)) === 0)
    })
  })
  drawn('a project made private a moment ago: its day goes at once, before the next answer', () =>
    on({}, async (page) => {
      await page.run(() => {
        fake.failing.timeline = 'unavailable'
        fake.fixture!.settings.privateProjects = [{ key: 'p-shore', name: 'shoreline' }]
        fake.push(['settings', 'snapshot'])
      })
      await page.until(() => !document.body.innerHTML.replace(/<script[^]*?<\/script>/g, '').includes('潮汐表'))
    }))
})

describe('what it asks for', () => {
  drawn('nothing on the map, one day with each snapshot, nothing while hidden or for a zoom', () =>
    on({ more: { ...timeline(), settings: { ...timeline().settings!, view: 'timeline' } } }, async (page) => {
      const count = async () => (await asked(page)).length
      assert.equal(await count(), 1)
      await page.run(() => fake.push(['snapshot']))
      await page.until(() => fake.asked.filter(({ name }) => name === 'timeline').length === 2)
      for (let i = 0; i < 4; i++) await page.wheel('.scale', 300, { y: -100 })
      await settle(page)
      await page.click('[data-tl="range:day"]')
      assert.equal(await count(), 2)
      await page.click('[data-key="look-map"]')
      await page.until(() => document.body.dataset.look === 'map')
      await page.run(() => fake.push(['snapshot']))
      await settle(page)
      assert.equal(await count(), 2)
      assert.equal(await page.run(() => document.querySelector<HTMLElement>('#bar')!.hidden && document.querySelector<HTMLElement>('#news')!.hidden), true)
    }))
  drawn('the switch is kept, a new installation has the map, and the layouts are only offered with it', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'all' })
    assert.equal(await page.run(() => document.body.dataset.look), 'map')
    await page.click('[data-key="look-timeline"]')
    await page.until(() => fake.asked.some(({ name, input }) => name === 'setSettings' && JSON.stringify(input) === '{"patch":{"view":"timeline"}}'))
    await page.click('[data-key="gear"]')
    assert.equal(await page.run(() => document.querySelectorAll('#ov-pop .ov-layout').length), 0)
    await page.click('[data-key="look-map"]')
    await page.until(() => document.body.dataset.look === 'map')
    assert.equal(await page.run(() => document.querySelectorAll('#ov-pop .ov-layout').length), 1)
    await page.close()
  })
})

describe('zoom', () => {
  /** The time under a place on the scale, from the hours it says, in minutes. */
  const under = async (page: Page, x: number) => {
    const [a, b] = minutes(await hours(page)) as [number, number]
    const width = await page.run(() => document.querySelector('.scale')!.getBoundingClientRect().width)
    return a + ((b - a) * x) / width
  }
  drawn('the wheel keeps the time under the pointer, down to a quarter of an hour, and the scale stays where it is', () =>
    on({ more: with_(today()) }, async (page) => {
      await page.click('[data-tl="range:day"]')
      const place = () => page.run(() => document.querySelector('.scale')!.getBoundingClientRect().top)
      const top = await place()
      const before = await page.run(() => {
        const noon = Array.from(document.querySelectorAll<HTMLElement>('.tl time.h')).find((one) => one.textContent === '12:00')!.getBoundingClientRect()
        return (noon.left + noon.right) / 2 - document.querySelector('.scale')!.getBoundingClientRect().left
      })
      for (let i = 0; i < 6; i++) {
        await page.wheel('.scale', before, { y: -150 })
        await settle(page)
        assert.ok(Math.abs((await under(page, before)) - 720) < 2, `${i}: ${await hours(page)}`)
        assert.equal(await place(), top)
      }
      for (let i = 0; i < 15; i++) await page.wheel('.scale', before, { y: -300 })
      await settle(page)
      const [a, b] = minutes(await hours(page)) as [number, number]
      assert.ok(b - a >= 14 && b - a <= 16, `${a} ${b}`)
      for (let i = 0; i < 30; i++) await page.wheel('.scale', before, { y: 300 })
      await settle(page)
      assert.equal(await hours(page), T.fromTo('00:00', '00:00'))
    }))
  drawn('only on the hours: elsewhere the wheel scrolls the page', () =>
    on({ size: [1280, 500] }, async (page) => {
      const before = await hours(page)
      await page.wheel('.hit', 200, { y: 200 })
      await page.until(() => document.scrollingElement!.scrollTop > 0)
      assert.equal(await hours(page), before)
    }))
  drawn('shift moves it, a double click and Escape go back', () =>
    on({}, async (page) => {
      const start = await hours(page)
      await page.wheel('.scale', 200, { y: -200 })
      await settle(page)
      const near = await hours(page)
      await page.wheel('.scale', 200, { y: 120 }, { shift: true })
      await settle(page)
      const [a, b] = [minutes(near), minutes(await hours(page))]
      assert.ok(b[0]! > a[0]! && Math.abs(b[1]! - b[0]! - (a[1]! - a[0]!)) <= 1)
      await page.run(() => document.querySelector('.scale')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
      assert.equal(await hours(page), start)
      await page.wheel('.scale', 200, { y: -200 })
      await settle(page)
      await page.press('Escape')
      assert.equal(await hours(page), start)
    }))
  drawn('by keyboard: + and - in the middle, arrows move, 0 goes back, and the hours keep the focus', () =>
    on({}, async (page) => {
      const start = await hours(page)
      await page.run(() => document.querySelector<HTMLElement>('.scale')!.focus())
      const press = async (name: string) => {
        await page.press(name)
        await settle(page)
        assert.equal(await page.run(() => document.activeElement?.className), 'scale')
        return minutes(await hours(page)) as [number, number]
      }
      const one = await press('+')
      const two = await press('+')
      assert.ok(two[1] - two[0] < one[1] - one[0])
      assert.ok((await press('ArrowRight'))[0] > two[0])
      assert.ok(Math.abs((await press('ArrowLeft'))[0] - two[0]) <= 1)
      await press('-')
      await press('0')
      assert.equal(await hours(page), start)
    }))
  drawn('fingers: one moves the hours, two zoom, and the page does not', () =>
    on({ size: [390, 800] }, async (page) => {
      const box = await page.run(() => {
        document.querySelector('.scale')!.scrollIntoView({ block: 'center' })
        const { left, top } = document.querySelector('.scale')!.getBoundingClientRect()
        return { left, y: top + 10 }
      })
      const to = (...xs: number[]) => xs.map((x) => ({ x: box.left + x, y: box.y }))
      const width = async () => {
        await settle(page)
        const [a, b] = minutes(await hours(page)) as [number, number]
        return b - a
      }
      const before = await width()
      await page.touch([to(120, 160), to(100, 180), to(70, 220), []])
      const zoomed = await width()
      assert.ok(zoomed < before / 2, `${before} ${zoomed}`)
      const [a] = minutes(await hours(page))
      await page.touch([to(200), to(170), to(120), []])
      await settle(page)
      assert.ok(minutes(await hours(page))[0]! > a!)
      assert.ok(Math.abs((await width()) - zoomed) <= 1)
    }))
  drawn('pictures are kept, not made anew, and rows stay while it goes on', () =>
    on({}, async (page) => {
      const kept = await page.run(async () => {
        const before = Array.from(document.querySelectorAll('.tl-sheet>.pic'))
        const scale = document.querySelector('.scale')!
        const { left, top } = scale.getBoundingClientRect()
        for (let i = 0; i < 5; i++) {
          document.querySelector('.scale')!.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: left + 90, clientY: top + 5, bubbles: true, cancelable: true }))
          await new Promise((done) => requestAnimationFrame(done))
        }
        const after = new Set(Array.from(document.querySelectorAll('.tl-sheet>.pic')))
        return before.filter((one) => !after.has(one)).length
      })
      assert.equal(kept, 0)
    }))
  drawn('500 pieces: a drawing under 50 ms, a zoom step under 16 ms', () =>
    on({ size: [1440, 900], more: crowd(20, 500) }, async (page) => {
      const { draw, zoom } = await page.run(async () => {
        const draw: number[] = []
        const zoom: number[] = []
        for (let i = 0; i < 11; i++) {
          const from = performance.now()
          document.querySelector<HTMLElement>(`[data-tl="range:${i % 2 ? 'busy' : 'day'}"]`)!.click()
          void document.body.offsetHeight
          draw.push(performance.now() - from)
        }
        for (let i = 0; i < 40; i++) {
          await new Promise<void>((done) => {
            let from = 0
            requestAnimationFrame(() => (from = performance.now()))
            const { left, top, width } = document.querySelector('.scale')!.getBoundingClientRect()
            document.querySelector('.scale')!.dispatchEvent(new WheelEvent('wheel', { deltaY: i < 20 ? -40 : 40, clientX: left + width * 0.4, clientY: top + 5, bubbles: true, cancelable: true }))
            requestAnimationFrame(() => {
              void document.body.offsetHeight
              zoom.push(performance.now() - from)
              done()
            })
          })
        }
        const middle = (all: number[]) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)]!
        return { draw: middle(draw), zoom: middle(zoom) }
      })
      console.log(`500 pieces: a drawing ${draw.toFixed(1)} ms, a zoom step ${zoom.toFixed(1)} ms`)
      assert.ok(draw < 50 && zoom < 16, `${draw} ${zoom}`)
    }))
})

describe('the way through', () => {
  drawn('burst, bot, session, and Escape one step at a time; the focus comes back', () =>
    on({}, async (page) => {
      const all = await titleOf(page)
      await page.click('.card')
      const burst = await titleOf(page)
      assert.notEqual(burst, all)
      await page.click('.hit[data-tl="bot:kite"]')
      const bot = await titleOf(page)
      await page.click('.hit[data-tl^="session:"]')
      const session = await titleOf(page)
      assert.equal(new Set([all, burst, bot, session]).size, 4)
      for (const before of [bot, burst, all]) {
        await page.press('Escape')
        assert.equal(await titleOf(page), before)
      }
      assert.equal(await page.run(() => document.activeElement?.className), 'card')
      await page.press('Escape')
      assert.equal(await titleOf(page), all)
    }))
  drawn('by keyboard to everything: every line, burst and name is a button or says what it is', () =>
    on({ view: 'one' }, async (page) => {
      const silent = await page.run(() =>
        Array.from(document.querySelectorAll<HTMLElement>('.tl button,.tl .hit,.tl .scale')).filter((one) => !(one.getAttribute('aria-label') || one.innerText.trim())).map((one) => one.outerHTML.slice(0, 80))
      )
      assert.deepEqual(silent, [])
      await page.run(() => document.querySelector<HTMLElement>('.hit[data-tl^="session:p-shore:0"]')!.focus())
      await page.press('ArrowRight')
      const first = await textOf(page, '#tl-tip')
      await page.press('ArrowRight')
      const second = await textOf(page, '#tl-tip')
      assert.ok(first.includes(T.atOnce(1)) && first !== second, first)
      await page.press('Escape')
      assert.equal(await page.run(() => document.getElementById('tl-tip')!.hidden), true)
      await page.press('Enter')
    }))
  drawn('a day that cannot be read leaves the picture and says so', () =>
    on({}, async (page) => {
      const before = await titleOf(page)
      await page.run(() => void (fake.failing.timeline = 'unavailable'))
      await page.click('[data-tl="day:-1"]')
      await page.until((say) => document.getElementById('ov-toast')!.innerText.includes(say), T.failedDay)
      assert.equal(await titleOf(page), before)
    }))
})

describe('what waits, and what was not seen', () => {
  drawn('the list, ignoring one and bringing it back: only the plugin is told', () =>
    on({}, async (page) => {
      // The one that still waits stands first, although another waited longer before it was settled.
      assert.ok((await textOf(page, '.old')).includes('批准发布'))
      await page.click('[data-tl="waits"]')
      assert.equal(await page.run(() => document.querySelectorAll('.list>div').length), 3)
      await page.click('[data-key="w-7"]')
      await page.until((say) => document.querySelector<HTMLElement>('.old')!.innerText.includes(say), T.ignoredSome(1))
      assert.ok((await textOf(page, '.list .gone')).includes('挑三张封面'))
      assert.deepEqual(await page.run(() => fake.asked.filter(({ name }) => name === 'ignore' || name === 'adjust').map(({ input }) => input)), [{ item: 7, since: at(moveDay(TODAY, -3), 10), on: true }])
      assert.equal(await page.run(() => Array.from(document.querySelectorAll('.wn')).map((one) => one.textContent).join()), '1,1')
      await page.click('.list .gone button')
      await page.until(() => !document.querySelector('.list .gone'))
    }))
  drawn('one that left and asks again later is there again', () => {
    const day = today()
    const [first] = day.waiting.items
    const again = { ...first!, spans: [[at(TODAY, 9), at(TODAY, 10)], [at(TODAY, 14), null]] as [number, number | null][], since: at(TODAY, 14), ignored: at(TODAY, 9) }
    return on({ more: with_({ ...day, waiting: { items: [again], steps: [] } }) }, async (page) => {
      const text = await textOf(page, '.old')
      assert.ok(text.includes(first!.title!) && text.includes('14:00') && !text.includes(T.ignoredSome(1)), text)
    })
  })
  drawn('it was not kept: the item is there again, and that is said', () =>
    on({}, async (page) => {
      await page.run(() => void (fake.failing.ignore = 'unavailable'))
      await page.click('[data-tl="waits"]')
      await page.click('[data-key="w-7"]')
      await page.until((say) => document.getElementById('ov-toast')!.innerText.includes(say), words.notSaved)
      assert.equal(await page.run(() => document.querySelectorAll('.list .gone').length), 0)
    }))
  drawn('answers not seen: a number, a dot at the bot, and a press goes to that chat', () => {
    const unread = (...ids: string[]) => {
      const fixture = timeline()
      for (const bot of fixture.snapshot!.bots) bot.unread = ids.includes(bot.id)
      return fixture
    }
    const opened = (page: Page) => page.run(() => fake.asked.filter(({ name }) => name === 'open').map(({ input }) => input))
    return inParallel(['one', 'two', 'none'], async (what) => {
      if (what === 'none') return on({ more: unread() }, async (page) => assert.equal(await textOf(page, '#news'), ''))
      if (what === 'one') return on({ more: unread('kite') }, async (page) => {
        assert.ok((await textOf(page, '#news')).includes(T.unread(1)) && (await page.run(() => document.querySelectorAll('.tl .tl-dot').length)) > 0)
        await page.click('[data-tl="news"]')
        assert.deepEqual(await opened(page), [{ kind: 'bot', key: 'kite' }])
      })
      return on({ more: unread('kite', 'owl') }, async (page) => {
        await page.click('[data-tl="news"]')
        await page.click('[data-tl="chat:owl"]')
        assert.deepEqual(await opened(page), [{ kind: 'bot', key: 'owl' }])
      })
    })
  })
  drawn('in a place that only looks: nothing opens and nothing is kept', () =>
    on({ lookOnly: true }, async (page) => {
      await page.click('[data-tl="waits"]')
      assert.equal(await page.run(() => document.querySelectorAll('[data-tl^="ignore"],[data-tl^="chat"],[data-key="tl-open"]').length), 0)
    }))
})

/** Words over words, words out of the page, small ones, holes in the drawing. */
const flaws = () => {
  const found: string[] = []
  const wide = document.documentElement
  if (wide.scrollWidth > wide.clientWidth) found.push(`scrolls sideways by ${wide.scrollWidth - wide.clientWidth}`)
  if (/NaN|undefined|\[object|Infinity/.test(document.querySelector('#stage')!.innerHTML)) found.push('NaN or undefined')
  const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  const rgb = (colour: string) => {
    pen.clearRect(0, 0, 1, 1)
    pen.fillStyle = colour
    pen.fillRect(0, 0, 1, 1)
    return Array.from(pen.getImageData(0, 0, 1, 1).data)
  }
  const bright = (colour: number[]) => {
    const [r, g, b] = colour.slice(0, 3).map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const texts: { node: Node; text: string; at: DOMRect }[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent!.trim()
    const element = walker.currentNode.parentElement!
    if (!text || element.closest('script,style,.ov-sr,#ov-more') || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    if (element.closest('svg')) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    let clip = [-1e6, 1e6]
    for (let up: Element | null = element; up; up = up.parentElement) if (/hidden|auto/.test(getComputedStyle(up).overflowX)) clip = [Math.max(clip[0]!, up.getBoundingClientRect().left), Math.min(clip[1]!, up.getBoundingClientRect().right)]
    const style = getComputedStyle(element)
    let ground: Element | null = element
    while (ground && rgb(getComputedStyle(ground).backgroundColor)[3]! < 200) ground = ground.parentElement
    const [ink, under] = [rgb(style.color), rgb(getComputedStyle(ground ?? document.body).backgroundColor)]
    const least = parseFloat(style.fontSize) >= 24 ? 3 : 4.5
    const [light, dark] = [bright(ink), bright(under)].sort((a, b) => b - a) as [number, number]
    if ((light + 0.05) / (dark + 0.05) < least - 0.05) found.push(`contrast ${((light + 0.05) / (dark + 0.05)).toFixed(1)}: ${text.slice(0, 20)}`)
    if (parseFloat(style.fontSize) < 12) found.push(`small: ${text}`)
    for (const box of Array.from(range.getClientRects() as unknown as ArrayLike<DOMRect>)) {
      const at = new DOMRect(Math.max(box.left, clip[0]!), box.top + box.height * 0.15, Math.min(box.right, clip[1]!) - Math.max(box.left, clip[0]!), box.height * 0.7)
      if (at.width < 1) continue
      if (at.right > innerWidth + 1 || at.left < -1) found.push(`outside: ${text}`)
      texts.push({ node: walker.currentNode, text, at })
    }
  }
  texts.forEach((a, i) => {
    for (const b of texts.slice(i + 1)) {
      if (a.node === b.node) continue
      const [x, y] = [Math.min(a.at.right, b.at.right) - Math.max(a.at.left, b.at.left), Math.min(a.at.bottom, b.at.bottom) - Math.max(a.at.top, b.at.top)]
      if (x > 2 && y > 2) found.push(`over: ${a.text.slice(0, 16)} and ${b.text.slice(0, 16)}`)
    }
  })
  const moving = document.getAnimations().filter((one) => one.playState === 'running').length
  if (moving) found.push(`${moving} things move`)
  return [...new Set(found)]
}
async function good(looks: (More & { session?: boolean })[]): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  await inParallel(looks, ({ session, ...look }) =>
    on(look, async (page) => {
      if (session) await page.click('.hit[data-tl^="session:p-shore:0"]')
      const problems = await page.run(flaws)
      if (problems.length) bad.push(`${look.view ?? 'all'} ${session ? 'session' : ''} ${look.size?.[0]} ${JSON.stringify(look.settings ?? {})} ${look.locale ?? ''} ${look.dark ? 'dark' : ''}\n    ${problems.slice(0, 5).join('\n    ')}`)
    }))
  assert.equal(bad.sort().join('\n'), '')
}

describe('the sidebar', () => {
  const KITE = { kind: 'bot' as const, bot: 'kite' }
  const side = (focus: Fixture['focus'] = KITE, more: Partial<Fixture> = {}): More => ({ view: 'side', size: [300, 760], settings: { side: 'timeline' }, more: { ...timeline(), ...more, focus } })
  drawn('one bot, its hours from top to bottom, and no other name', () =>
    on(side(), async (page) => {
      const text = await textOf(page)
      const kite = today().bots.find(({ id }) => id === 'kite')!
      for (const said of [T.sideIn(T.today), T.len(kite.work), T.sideWaits(1, T.len(140 * 60_000)), T.len(kite.bursts[0]!.work), 'shoreline', T.sideRest(3), T.rangesShort.busy]) assert.ok(text.includes(said), said)
      const html = await page.run(() => document.body.innerHTML.replace(/<script[^]*?<\/script>/g, ''))
      for (const { id, name } of busy.bots) if (id !== 'kite') assert.ok(!html.includes(name), name)
      assert.deepEqual(await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.tl-end')).map((one) => one.dataset.k)), ['run', 'watch'])
      assert.deepEqual(await page.run(() => Array.from(document.querySelectorAll('.tl-stops .sdx-n')).map((one) => one.textContent)), ['首页 加载慢 shoreline'])
    }))
  drawn('chosen in the gear, as the fourth', () =>
    Promise.resolve().then(async () => {
      if (!kit) return
      const { page } = await kit.open({ fixture: 'busy', view: 'side', more: { ...timeline(), focus: KITE } })
      assert.equal(await page.run(() => fake.asked.filter(({ name }) => name === 'timeline').length), 0)
      await page.click('#stage [data-set="open"]')
      assert.deepEqual(await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.ov-side button')).map((one) => one.dataset.set)), ['side:tree', 'side:icons', 'side:line', 'side:timeline'])
      await page.click('[data-set="side:timeline"]')
      await page.until(() => document.querySelectorAll('.tl-block').length > 0)
      await page.close()
    }))
  drawn('days, hours and bursts by a press; the wheel on the hours; Escape goes back', () =>
    on(side(), async (page) => {
      const before = await textOf(page, '.tl-when')
      const start = await hours(page)
      await page.wheel('.scale', 20, { y: -300 })
      await settle(page)
      assert.notEqual(await hours(page), start)
      await page.press('Escape')
      assert.deepEqual([await hours(page), await textOf(page, '.tl-when')], [start, before])
      await page.click('.tl-block')
      assert.ok((await textOf(page, '.tl-when')).includes(T.fromTo('08:54', '10:22')))
      await page.press('Escape')
      await page.click('[data-tl="day:-1"]')
      await page.until((say) => document.querySelector<HTMLElement>('.tl-when')?.innerText.includes(say), T.day(new Date(boundsOf(yesterday)[0])))
      await page.click('[data-tl="range:h3"]')
      await page.until((say) => document.querySelector<HTMLElement>('.tl-when')?.innerText.includes(say), T.ranges.h3)
    }))
  drawn('in a session: its bot, and where the owner is; in a private project a lock and nothing else', async () => {
    await on(side({ kind: 'project', project: 'p-shore', bot: 'kite', session: key('p-shore', 0) }), async (page) => {
      assert.equal(await page.run(() => document.querySelector<HTMLElement>('.tl-end.me')?.dataset.sid), key('p-shore', 0))
    })
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', ...side({ kind: 'private', project: 'p-vault' }), view: 'side' })
    assert.deepEqual(await page.run(() => [document.getElementById('stage')!.innerText.trim(), document.querySelectorAll('.tl').length, fake.asked.filter(({ name }) => name === 'timeline').length]), ['', 0, 0])
    await page.close()
  })
  drawn('in the chat of a bot that is only for private projects: that, a number, and no hours', () => {
    const world = { ...busy, changes: [{ kind: 'duty' as const, key: 'p-vault', botId: 'quill', on: true }] }
    const day = { ...today(), private: [{ of: 'bot' as const, key: 'quill', name: 'Quill & Ink', sessions: 2 }] }
    return on(side({ kind: 'bot', bot: 'quill' }, timeline({ [TODAY]: day }, world)), async (page) => {
      assert.equal((await textOf(page)).trim().replace(/\s+/g, ' '), `Quill & Ink ${T.privateSay(2)}`)
      assert.equal(await page.run(() => document.querySelectorAll('.hit,.scale,.tl-block,.tl-waits').length), 0)
    })
  })
  drawn('it moves with the owner, and shows nothing of the bot before', () =>
    on(side(), async (page) => {
      await page.run(() => {
        fake.places = { other: { answer: { kind: 'bot', bot: 'owl' }, ms: 30 } }
        fake.move('other')
      })
      await page.until((say) => document.querySelector<HTMLElement>('.tl-when')?.innerText.includes(say), T.len(59 * 60_000))
      assert.ok(!(await page.run(() => document.getElementById('stage')!.innerHTML)).includes('纸鸢'))
    }))
  drawn('every theme, light and dark, 300 and 460 px, both languages, and a low panel', () =>
    good(THEMES.flatMap((theme, i) => [false, true].flatMap((dark) => [300, 460].map((width): More => ({ ...side(), dark, size: [width, dark ? 760 : 520], locale: (i + Number(dark)) % 2 ? 'en' : 'zh-CN', englishNames: true, settings: { side: 'timeline', theme } }))))))
})

describe('how it looks', () => {
  const views = [{}, { view: 'one' as const }, { view: 'one' as const, session: true }]
  drawn('six themes, light and dark', () => good(THEMES.flatMap((theme) => [false, true].flatMap((dark) => views.map((view) => ({ ...view, dark, settings: { theme } }))))))
  drawn('from 300 to 1920 px, in Chinese and English', () =>
    good([300, 340, 390, 480, 640, 768, 899, 900, 1024, 1280, 1440, 1920].flatMap((width, i) => views.flatMap((view) => ['zh-CN', 'en'].map((locale) => ({ ...view, locale, englishNames: locale === 'en', size: [width, 860] as [number, number], settings: { theme: THEMES[i % 6]! } }))))))
  drawn('one bot and twenty, narrow and wide', () => good([1, 20].flatMap((bots) => [390, 1280].flatMap((width) => [{}, { view: 'one' as const }].map((view) => ({ ...view, more: crowd(bots, bots * 25), size: [width, 860] as [number, number] }))))))
  drawn('with motion on, only what runs moves', () =>
    on({ settings: { motion: 'on' } }, async (page) => {
      assert.equal(await page.run(() => document.body.dataset.live), '1')
      await page.click('[data-tl="day:-1"]')
      await waitFor(page, T.day(new Date(boundsOf(yesterday)[0])))
      await new Promise((resolve) => setTimeout(resolve, 400))
      assert.deepEqual(await page.run(() => [document.body.dataset.live, document.getAnimations().filter((one) => one.playState === 'running').length]), ['0', 0])
    }))
  test('both languages have every word', () => assert.deepEqual(Object.keys(wordsIn('en').time).sort(), Object.keys(wordsIn('zh').time).sort()))
})
