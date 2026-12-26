// The sidebar at a glance: the order of what it says, how much, and what it says when something is not known.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { FocusAnswer, Theme } from '../../src/protocol.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { deckOf, hard, inBot, inSession, keyOf, proposalSide, type Deck } from './decks.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'
import type { Fixture } from './worlds.ts'

const kit = await Kit.start()
const THEMES = Object.keys(words.themes) as Theme[]
const { glance: G, time: T } = wordsIn('en')

interface Seen extends Partial<Look> {
  deck: Deck
  focus?: { focus: FocusAnswer }
  change?: (fixture: Fixture) => void
}
async function on({ deck, focus = inBot('kite'), change, ...look }: Seen, work: (page: Page) => Promise<void>): Promise<void> {
  if (!kit) return
  const more = { ...deckOf(deck), ...focus }
  change?.(more as Fixture)
  const { page } = await kit.open({ fixture: 'busy', view: 'side', locale: 'en', size: [340, 860], more, ...look })
  try {
    await page.until(() => document.querySelector('.sc') !== null && (fake.fixture!.settings.times === 'off' || fake.asked.some(({ name }) => name === 'timeline')))
    await new Promise((resolve) => setTimeout(resolve, 60))
    await work(page)
    assert.deepEqual(page.errors, [])
  } finally {
    await page.close()
  }
}
/** What stands in a part, a line for each row: its words with a bar between them. */
const rows = (page: Page, part: string) =>
  page.run((query) => Array.from(document.querySelectorAll<HTMLElement>(`${query} .sc-row`)).map((row) => Array.from(row.children as unknown as ArrayLike<HTMLElement>).filter((one) => one.checkVisibility()).map((one) => one.innerText.trim()).filter(Boolean).join('|')), part)
const text = (page: Page, query: string) => page.run((q) => document.querySelector<HTMLElement>(q)?.innerText.replace(/\s+/g, ' ').trim() ?? '', query)

describe('from top to bottom', () => {
  drawn('the bot, what is for you with the red ones above, what goes on, the last finished, private, today', () =>
    on({ deck: proposalSide, focus: inBot('release'), size: [340, 900] }, async (page) => {
      assert.deepEqual(await page.run(() => Array.from(document.querySelector('.sc')!.children as unknown as ArrayLike<HTMLElement>).map((one) => one.className || one.tagName)), ['HEADER', 'sc-you', 'sc-now', 'sc-last', 'sc-locks', 'FOOTER'])
      assert.equal(await text(page, '.sc>header'), 'Release bot Bot chat · quiet · 15:59')
      assert.equal(await text(page, '.sc-count'), '4 for you 1 needs you')
      assert.deepEqual(await rows(page, '.sc-you'), ['Signing key|needs you · 2 h 12 min', 'Pick a release window|3 d 4 h', 'Use the new icon?|8 h 15 min', 'Keep trial pricing?|3 h 32 min', 'Round fees up?|45 min'])
      assert.deepEqual(await rows(page, '.sc-now'), [
        'web-shop', 'Verify coupons|Since 15:35', 'Build release notes|Since 14:20', 'mobile-app', 'Check dark mode|Since 14:55', 'Watch rollout|Watching', 'payments-api', 'Export receipts|Failed', 'Compare fees|Since 15:42'
      ])
      assert.ok((await text(page, '.sc-now h2')).endsWith('4 working'))
      assert.deepEqual((await rows(page, '.sc-last')).slice(0, 3), ['Update prices|15:28', 'Fix tab order|14:15', 'Check refunds|12:30'])
      assert.deepEqual(await rows(page, '.sc-locks'), ['client-work|2 sessions'])
      assert.ok((await text(page, '.sc>footer')).startsWith('Today · 6 h 9 min at work Timeline ↗ 00:00'))
      assert.ok(!(await page.run(() => document.body.innerHTML)).includes('MUST-NOT'))
    }))
  drawn('of two that need somebody, the one that has waited longer is first, in whatever project it is', () =>
    on({
      deck: {
        ...proposalSide,
        items: [],
        sessions: [
          { project: 'web-shop', bot: 'release', name: 'Later one', state: 'stop', since: '15:00' },
          { project: 'web-shop', bot: 'release', name: 'Middle one', state: 'stop', since: '12:00' },
          { project: 'mobile-app', bot: 'release', name: 'First one', state: 'stop', since: '09:00' }
        ]
      },
      focus: inBot('release')
    }, async (page) => assert.deepEqual((await rows(page, '.sc-you')).map((row) => row.split('|')[0]), ['First one', 'Middle one', 'Later one'])))
  drawn('with 400 px and more also the project, since when, and what was done since', () =>
    on({ deck: proposalSide, focus: inBot('release'), size: [520, 900] }, async (page) => {
      const found = [...(await rows(page, '.sc-you')), ...(await rows(page, '.sc-now')), ...(await rows(page, '.sc-last'))]
      for (const row of ['Signing key|mobile-app|needs you · 2 h 12 min', 'Pick a release window|2 h 42 min work since|3 d 4 h', 'Keep trial pricing?|2 min work since|3 h 32 min', 'Round fees up?|45 min', 'Watch rollout|Watching since 10:20', 'Export receipts|Failed 11:00', 'Update prices|web-shop|15:28']) assert.ok(found.includes(row), `${row}\n${found.join('\n')}`)
    }))
  drawn('in a session: its name on top, its project first, and it is marked, also when it is over or needs you', async () => {
    for (const [name, project, state] of [['Check dark mode', 'mobile-app', 'Since 14:55'], ['Update prices', 'web-shop', '15:28'], ['Signing key', 'mobile-app', '2 h 12 min']] as const) {
      await on({ deck: proposalSide, focus: inSession(proposalSide, name, project, 'release') }, async (page) => {
        assert.equal(await text(page, '.sc>header'), `${name} Release bot · 15:59`)
        const now = await rows(page, '.sc-now')
        assert.equal(now[0], project)
        assert.ok(now.includes(`${name}|Here|${state}`), now.join('\n'))
        assert.equal(await page.run(() => document.querySelector<HTMLElement>('[aria-current=true]')!.dataset.sid), keyOf(proposalSide, name))
        assert.ok(!(await rows(page, '.sc-last')).some((row) => row.startsWith(name)))
        // Whoever needs somebody comes first among them.
        if (name === 'Signing key') assert.ok(now[1]!.startsWith(name))
      })
    }
  })
  drawn('nobody can say which session: its project is marked; a session of no bot has those of its project that have none', async () => {
    await on({ deck: proposalSide, focus: inSession(proposalSide, null, 'mobile-app', 'release') }, async (page) => {
      assert.equal(await text(page, '.sc>header'), 'Release bot mobile-app · 15:59')
      assert.equal((await rows(page, '.sc-now'))[0], 'mobile-app|Here')
    })
    await on({ deck: hard.loose, focus: inSession(hard.loose, 'By hand', 'shoreline', null) }, async (page) => {
      assert.equal(await text(page, '.sc>header'), 'By hand No bot · 15:29')
      assert.deepEqual([await rows(page, '.sc-now'), await rows(page, '.sc-last')], [['shoreline', 'By hand|Here|Since 15:10'], ['Older one|09:30']])
      assert.ok((await text(page, '.sc>footer')).startsWith('Today · 1 h 20 min'))
      assert.ok(!(await text(page, '#stage')).includes('Tide table'))
    })
  })
})

describe('how much of it', () => {
  drawn('four items and then a number; the rest is only made when it is opened, and closed for the next visit', () =>
    on({ deck: hard.items25 }, async (page) => {
      const items = () => page.run(() => document.querySelectorAll('.sc-item').length)
      assert.deepEqual([await items(), await text(page, '.sc-fold')], [4, '21 more for you'])
      const place = () => page.run(() => document.querySelector('.sc-fold')!.getBoundingClientRect().top)
      const before = await place()
      await page.click('.sc-fold')
      assert.deepEqual([await items(), await place()], [25, before])
      // Open over another drawing.
      await page.run(() => fake.push(['snapshot']))
      await new Promise((resolve) => setTimeout(resolve, 60))
      assert.equal(await items(), 25)
      await page.press('Escape')
      assert.equal(await items(), 4)
      await page.click('.sc-fold')
      await page.run(() => {
        fake.places = { there: { ms: 0, answer: { kind: 'project', project: 'shoreline', bot: 'kite', session: null } }, back: { ms: 0, answer: { kind: 'bot', bot: 'kite' } } }
        fake.move('there')
      })
      await page.until(() => document.querySelector('[aria-current=true]') !== null)
      await page.run(() => fake.move('back'))
      await page.until(() => document.querySelector('[aria-current=true]') === null && document.querySelector('.sc') !== null)
      assert.equal(await items(), 4)
    }))
  drawn('finished: at least three, as many as the height leaves, then a number; the line that opens the rest stays in its place', async () => {
    const some = (high: number, work: (page: Page) => Promise<void>) => on({ deck: hard.sessions12, size: [340, high] }, work)
    const count = (page: Page) => page.run(() => document.querySelectorAll('.sc-list>.sc-row').length)
    await some(400, async (page) => assert.deepEqual([await count(page), await text(page, '.sc-list .sc-fold')], [3, '3 more finished']))
    await some(1200, async (page) => assert.deepEqual([await count(page), await text(page, '.sc-list .sc-fold')], [6, '']))
    await some(835, async (page) => {
      assert.equal(await count(page), 4)
      const { free, place } = await page.run(() => ({ free: document.querySelector('.sc>footer')!.getBoundingClientRect().top - document.querySelector('.sc-last')!.getBoundingClientRect().bottom, place: document.querySelector('.sc-list .sc-fold')!.getBoundingClientRect().top }))
      assert.ok(free >= -1 && free < 28, `${free} px are left`)
      await page.click('.sc-list .sc-fold')
      assert.deepEqual([await count(page), await page.run(() => document.querySelector('.sc-list .sc-fold')!.getBoundingClientRect().top)], [6, place])
      // Lower or higher: another number of them, without another width.
      await page.press('Escape')
      await page.resize(340, 1200)
      await page.until(() => document.querySelectorAll('.sc-list>.sc-row').length === 6)
    })
  })
  drawn('rows are 28 px high, two-line titles 46, and nothing lies on another, at 300 to 560 px, in every theme and both languages', async () => {
    if (!kit) return
    const bad: string[] = []
    const decks = [['states', hard.states], ['names', hard.names], ['items25', hard.items25], ['wordy', hard.wordy], ['wordyMixed', hard.wordyMixed], ['sessions12', hard.sessions12], ['here', proposalSide]] as const
    const some = THEMES.flatMap((theme) => decks.flatMap(([name, deck]) => [300, 340, 399, 400, 480, 560].map((width, i) => ({ theme, name, deck, width, dark: i % 2 === 0, locale: (i + THEMES.indexOf(theme)) % 2 ? 'zh-CN' : 'en' }))))
    await inParallel(some, async ({ theme, name, deck, width, dark, locale }) => {
      const look: Look = { fixture: 'busy', view: 'side', locale, dark, size: [width, 860], settings: { theme }, more: { ...deckOf(deck), ...(name === 'here' ? inSession(deck, 'Check dark mode', 'mobile-app', 'release') : inBot('kite')) } }
      const where = `${name} ${theme} ${width} ${locale}`
      const problems = await kit.check(look, 60)
      if (problems.length) bad.push(`${where}: ${problems.slice(0, 3).join('; ')}`)
      const { page } = await kit.open(look)
      await new Promise((resolve) => setTimeout(resolve, 60))
      const odd = await page.run(() => {
        const all = <E extends HTMLElement>(query: string) => Array.from(document.querySelectorAll<E>(query))
        return [
          ...all('.sc-row').filter((row) => ![28, 46].includes(Math.round(row.getBoundingClientRect().height))).map((row) => `${row.getBoundingClientRect().height} px: ${row.innerText}`),
          ...all('.sc-row em,.sc-row strong,.sc-row u').filter((one) => one.checkVisibility() && (one.scrollWidth > one.clientWidth + 1 || one.getBoundingClientRect().right > innerWidth - 8)).map((one) => `cut: ${one.innerText}`),
          ...all('.sc-t').filter((one) => one.getBoundingClientRect().width < 60).map((one) => `no room: ${one.innerText}`)
        ]
      })
      if (odd.length) bad.push(`${where}: ${odd.slice(0, 3).join('; ')}`)
      await page.close()
    }, 6)
    assert.equal(bad.sort().join('\n'), '')
  })
})

describe('what is not known, and what is not there', () => {
  drawn('names of 20 to 30 Chinese characters at 340, 420 and 520 px: whatever else stands in a row goes before a name is cut', async () => {
    /** Every row: its name, whether that is cut, what stands beside it, and the hint. */
    const seen = (page: Page, part: string) =>
      page.run((query) => Array.from(document.querySelectorAll<HTMLElement>(`${query} .sc-row:not(.sc-p)`)).map((row) => {
        const name = row.querySelector<HTMLElement>('.sc-t')!
        const beside = Array.from(row.children as unknown as ArrayLike<HTMLElement>).filter((one) => one !== name && one.checkVisibility() && one.innerText.trim()).map((one) => one.innerText.trim())
        return { name: name.innerText, isCut: name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight + 1, beside, hint: row.title }
      }), part)
    const heading = (page: Page) => text(page, '.sc-last h2')
    for (const width of [340, 420, 520]) {
      await on({ deck: hard.wordy, size: [width, 1000], locale: 'zh-CN' }, async (page) => {
        // One project: said once.
        const last = await seen(page, '.sc-last')
        assert.deepEqual([await heading(page), last.length, last.flatMap(({ beside }) => beside)], ['最近做完 · shoreline', 4, ['12:02', '11:00', '09:55', '08:20']])
        assert.ok(last.every(({ hint }) => hint.includes('shoreline')))
        if (width >= 420) assert.deepEqual(last.filter(({ isCut }) => isCut).map(({ name }) => name), width === 420 ? ['搜索结果按距离和更新时间重新排序再补上五个边界测试'] : [])
        const you = await seen(page, '.sc-you')
        const [stop, ...items] = you as [typeof you[number], ...typeof you]
        // Below 480 px what its work did is only in the hint; from there on only beside a name that is whole.
        assert.deepEqual(items.map(({ isCut }) => isCut), [false, false, false], String(width))
        assert.deepEqual(items.map(({ beside }) => beside.length), width < 480 ? [1, 1, 1] : [2, 2, 2], JSON.stringify(items))
        assert.ok(items.every(({ hint }) => hint.includes('干了') || hint.includes('没干活')), JSON.stringify(items.map(({ hint }) => hint)))
        // Its red says that it needs somebody, and so does the hint; how long stays.
        assert.deepEqual([stop.beside, stop.hint.includes('shoreline')], [width === 520 ? ['停下等你 · 2 小时 12 分'] : ['2 小时 12 分'], true])
        for (const { name, isCut, beside } of [...you, ...(await seen(page, '.sc-now')), ...last]) assert.ok(!isCut || beside.length === 1, `${width}: ${name} | ${beside}`)
        const [, watch] = await seen(page, '.sc-now')
        assert.deepEqual([watch!.beside.at(-1), watch!.hint.includes('10:40')], [width === 520 ? '10:40 起在监视' : '监视中', true])
      })
      await on({ deck: hard.wordyMixed, size: [width, 1000], locale: 'zh-CN' }, async (page) => {
        const last = await seen(page, '.sc-last')
        assert.equal(await heading(page), '最近做完')
        // The short name has its project from 400 px on; no long one is cut for it.
        assert.equal(last.find(({ name }) => name === '改配色')!.beside.length, width < 400 ? 1 : 2)
        for (const { name, isCut, beside, hint } of last) assert.ok((!isCut || beside.length === 1) && /shoreline|lantern-notes|almanac/.test(hint), `${width}: ${name} | ${beside} | ${hint}`)
      })
    }
  })
  drawn('a screen reader hears the name, the state with its time, and the project; whose it is stands in the hint', () =>
    on({ deck: proposalSide, focus: inBot('release'), size: [340, 900] }, async (page) => {
      const names = await page.run(() => Object.fromEntries(Array.from(document.querySelectorAll<HTMLElement>('.sc-row[data-sid]')).map((one) => [one.querySelector('.sc-t')!.textContent!, [one.getAttribute('aria-label')!, one.title]])))
      const said = { 'Signing key': 'Needs you, 2 h 12 min, mobile-app', 'Verify coupons': 'Working, Since 15:35, web-shop', 'Watch rollout': 'Watching since 10:20, mobile-app', 'Export receipts': 'Failed 11:00, payments-api', 'Update prices': 'Done, 15:28, web-shop' }
      for (const [name, rest] of Object.entries(said)) assert.equal(names[name]![0], `${name}, ${rest}`)
      assert.ok(names['Signing key']![1]!.includes('Release bot') && Object.values(names).every(([label]) => !label!.includes('Release bot')))
    }))
  drawn('the hint of one that failed says when, and not since when; nothing twice', async () => {
    for (const [locale, fail, watch] of [['en', 'Failed 10:09', 'Watching since 13:00'], ['zh-CN', '10:09 失败', '13:00 起在监视']] as const) {
      await on({ deck: hard.states, locale }, async (page) => {
        const hints = await page.run(() => Object.fromEntries(Array.from(document.querySelectorAll<HTMLElement>('.sc-row[data-sid]')).map((one) => [one.querySelector('.sc-t')!.textContent!, one.title])))
        const parts = (name: string) => hints[name]!.split(/, |，/)
        assert.deepEqual([parts('Certificate')[1], parts('Search ranking')[1]], [fail, watch])
        assert.ok(['Certificate', 'Search ranking'].every((name) => parts(name).length === 3), JSON.stringify(hints))
      })
    }
  })
  drawn('another width, and back: what gave way is there again', () =>
    // Both on one side of 520 px, where the page draws anew by itself.
    on({ deck: hard.wordy, size: [510, 900], locale: 'zh-CN' }, async (page) => {
      const first = await rows(page, '.sc')
      assert.ok(first.some((row) => row.includes('停下等你 ·')))
      await page.resize(420, 900)
      await page.until(() => !document.querySelector<HTMLElement>('.sc-you')!.innerText.includes('停下等你 ·'))
      await page.resize(510, 900)
      await page.until(() => document.querySelector<HTMLElement>('.sc-you')!.innerText.includes('停下等你 ·'))
      assert.deepEqual(await rows(page, '.sc'), first)
    }))
  drawn('a project beside a finished one leaves its name 16 letters or 8 Chinese characters, from the first width that has it', () =>
    on({ deck: hard.wordyMixed, size: [400, 1000], locale: 'zh-CN' }, async (page) => {
      const room = await page.run(() => Math.min(...Array.from(document.querySelectorAll<HTMLElement>('.sc-last .sc-row')).filter((row) => row.querySelector('small')!.checkVisibility()).map((row) => row.querySelector('.sc-t')!.getBoundingClientRect().width)))
      assert.ok(room >= 8 * 13 && room < 200, String(room))
    }))
  drawn('nothing for you is one quiet line, and never said when Orca counts something', async () => {
    await on({ deck: hard.none }, async (page) => {
      assert.equal(await text(page, '.sc-you'), G.nothing)
      assert.ok((await text(page, '.sc-now')).endsWith('nothing working The last session ended 14:25.'))
    })
    await on({ deck: hard.notRead }, async (page) => assert.equal(await text(page, '.sc-you'), `3 for you ${G.itemsNotRead}`))
    // The count itself is not known either.
    await on({ deck: { ...hard.notRead, bots: [{ id: 'kite', name: 'Kite Workshop', needsYou: null }] } }, async (page) => assert.ok((await text(page, '.sc-you')).startsWith('? for you')))
    // Only such as have no row: about a private project, or nobody can say about what.
    const held = (kinds: { private: number; unknown: number }) => ({ ...hard.none, more: { withheld: [{ bot: 'kite', ...kinds }, { bot: 'owl', private: 7, unknown: 7 }] } })
    await on({ deck: held({ private: 1, unknown: 0 }) }, async (page) => assert.equal(await text(page, '.sc-you'), `1 for you ${G.onlyPrivate(1, false)}`))
    await on({ deck: held({ private: 2, unknown: 1 }) }, async (page) => {
      assert.equal(await text(page, '.sc-you'), `3 for you ${G.onlyPrivate(2, false)} ${G.cannotShow(1, true)}`)
      assert.deepEqual(await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.sc-held')).map((one) => [one.title, one.querySelector('svg') !== null])), [[G.onlyPrivateHint, true], [G.cannotShowHint, false]])
    })
  })
  drawn('the times switched off: the count, one line that says why, and nothing is asked for', () =>
    on({ deck: hard.items5, settings: { times: 'off' } }, async (page) => {
      assert.equal(await text(page, '.sc-you'), `5 for you ${G.timesOff}`)
      assert.equal(await text(page, '.sc>footer'), `Today Timeline ↗ ${T.emptyOff}`)
      assert.equal(await page.run(() => fake.asked.filter(({ name }) => name === 'timeline').length), 0)
    }))
  drawn('the times could not be read: the count, the rest stands, and it says so', () =>
    on({ deck: hard.items5, change: (fixture) => (fixture.days = {}) }, async (page) => {
      assert.equal(await text(page, '.sc-you'), `5 for you ${G.itemsNotRead}`)
      assert.ok((await text(page, '.sc>footer')).includes(G.timesNotRead))
      assert.deepEqual(await rows(page, '.sc-last'), ['Tide table|14:25'])
    }))
  drawn('an item without a title is a number, not a row; one that is ignored is not counted, also when all are', async () => {
    await on({ deck: hard.todayOnly }, async (page) => {
      assert.deepEqual([await text(page, '.sc-count'), (await rows(page, '.sc-you')).length, await text(page, '.sc-held')], ['3 for you', 2, G.cannotShow(1, true)])
    })
    // Orca itself still counts them.
    const none = hard.items5.items!.map((item) => ({ ...item, ignored: true as const }))
    await on({ deck: { ...hard.items5, items: none } }, async (page) => assert.equal(await text(page, '.sc-you'), G.nothing))
    const items = hard.items5.items!.map((item, i) => (i ? item : { ...item, ignored: true as const }))
    await on({ deck: { ...hard.items5, items } }, async (page) => {
      assert.equal(await text(page, '.sc-count'), '4 for you')
      assert.ok(!(await text(page, '#stage')).includes('Pick three covers'))
    })
  })
  drawn('a bot only for private projects: its counts, and no title and no hour', () =>
    on({ deck: hard.secret, focus: inBot('moss') }, async (page) => {
      assert.equal(await text(page, '.sc-you'), `2 for you ${G.secret}`)
      assert.deepEqual(await rows(page, '.sc-locks'), ['vault|3 sessions'])
      assert.ok(!/at work|MUST-NOT/.test(await page.run(() => document.body.innerHTML)))
    }))
  drawn('old data stays, grey, with its age, and does not say what goes on now', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'old', view: 'side', locale: 'en', more: { focus: { kind: 'bot', bot: 'kite' } } })
    assert.match(await text(page, '.sc>header'), /Bot chat · Data from 5 min ago$/)
    assert.equal(await page.run(() => getComputedStyle(document.getElementById('stage')!).filter), 'grayscale(1)')
    assert.match(await page.run(() => document.getElementById('stage')!.title), /took too long/)
    assert.ok(/\? need you/.test(await text(page, '.sc-count')) && !/working/.test(await text(page, '.sc-now h2')))
    await page.close()
  })
  drawn('rows left out by Orca: “at least”, as everywhere', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'partial', view: 'side', locale: 'en', more: { focus: { kind: 'bot', bot: 'kite' } } })
    assert.match(await text(page, '.sc-count'), /1\+ need you/)
    assert.match(await text(page, '.sc-now h2'), /1\+ working/)
    await page.close()
  })
  drawn('a bot without a project: what to do; one that is only responsible: the project, and that it is', async () => {
    if (!kit) return
    const look = async (fixture: Look['fixture'], bot: string, work: (page: Page) => Promise<void>) => {
      const { page } = await kit.open({ fixture, view: 'side', locale: 'en', more: { focus: { kind: 'bot', bot } } })
      await work(page)
      assert.deepEqual(page.errors, [])
      await page.close()
    }
    await look('busy', 'ember', async (page) => assert.ok((await text(page, '.sc-now')).includes(`${wordsIn('en').noProjectYet} ${wordsIn('en').hang}`)))
    await look('duty', 'ember', async (page) => {
      assert.deepEqual(await rows(page, '.sc-now'), ['orchard-cms|responsible'])
      assert.ok(!(await text(page, '#stage')).includes('表单'))
    })
  })
})

describe('finished at', () => {
  drawn('is the later of Orca’s state and the last turn, and that is the order', () => {
    const deck: Deck = { ...hard.none, sessions: [
      { project: 'shoreline', bot: 'kite', name: 'state is older', since: '08:00', work: [['09:00', '12:30']] },
      { project: 'shoreline', bot: 'kite', name: 'state is newer', since: '13:10', work: [['09:00', '10:00']] },
      { project: 'shoreline', bot: 'kite', name: 'days ago', since: '-3 08:00' }
    ] }
    const more = { ended: { [keyOf(deck, 'days ago')]: Date.parse('2026-03-16T18:00:00-04:00') } }
    return on({ deck: { ...deck, more } }, async (page) => assert.deepEqual(await rows(page, '.sc-last'), ['state is newer|13:10', 'state is older|12:30', 'days ago|16 Mar']))
  })
})

describe('presses', () => {
  const asked = (page: Page, name: string) => page.run((which) => fake.asked.filter((one) => one.name === which).map((one) => one.input), name)
  drawn('a session, an item and the name go to Orca; “Timeline” to the page, on the hours', () =>
    on({ deck: proposalSide, focus: inBot('release') }, async (page) => {
      await page.click('.sc-last [data-sid]')
      await page.click('.sc-item')
      await page.click('.sc-today')
      assert.deepEqual(await asked(page, 'open'), [{ kind: 'session', key: keyOf(proposalSide, 'Update prices') }, { kind: 'bot', key: 'release' }, { kind: 'page', bot: 'release' }])
      assert.deepEqual(await asked(page, 'setSettings'), [{ patch: { view: 'timeline' } }])
    }))
  drawn('“⋯” has its place: the full page, the settings, and the projects of the bot; by keyboard too, and Escape goes back', () =>
    on({ deck: proposalSide, focus: inBot('release') }, async (page) => {
      const menu = () => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#ov-menu button')).map((one) => one.innerText.trim()))
      await page.click('.sc-more')
      assert.deepEqual((await menu()).slice(0, 3), [wordsIn('en').fullPage, wordsIn('en').settings, 'web-shop'])
      await page.press('Escape')
      assert.equal(await page.run(() => (document.activeElement as HTMLElement).className), 'sc-more')
      await page.press('Enter')
      await page.click('[data-act=page]')
      assert.deepEqual(await asked(page, 'open'), [{ kind: 'page', bot: 'release' }])
      await page.click('.sc-more')
      await page.click('[data-act=gear]')
      await page.until(() => !document.getElementById('ov-pop')!.hidden)
      await page.press('Escape')
      assert.equal(await page.run(() => (document.activeElement as HTMLElement).className), 'sc-more')
      await page.click('.sc-more')
      await page.click('[data-act^="duty:mobile-app"]')
      assert.deepEqual(await asked(page, 'adjust'), [{ op: 'duty', key: 'mobile-app', bot: 'release' }])
    }))
  drawn('the menu of a session stands on its picture, and covers neither state nor time', () =>
    on({ deck: proposalSide, focus: inBot('release') }, async (page) => {
      await page.hover('.sc-now [data-sid]')
      await new Promise((resolve) => setTimeout(resolve, 50))
      const off = await page.run(() => {
        const middle = (one: Element) => one.getBoundingClientRect().left + one.getBoundingClientRect().width / 2
        return middle(document.getElementById('ov-more')!) - middle(document.querySelector('.sc-now [data-sid] .sc-i')!)
      })
      assert.ok(Math.abs(off) < 3, `${off} px beside it`)
      await page.press('m')
      assert.ok(await page.run(() => !document.getElementById('ov-menu')!.hidden))
    }))
})

describe('drawn cheaply', () => {
  drawn('nothing moves but what works, and an answer that says the same draws nothing', async () => {
    await on({ deck: proposalSide, focus: inBot('release'), settings: { motion: 'on' } }, async (page) => {
      const moving = await page.run(() => document.getAnimations().map((one) => (one.effect as KeyframeEffect).target!.closest<HTMLElement>('[data-k]')?.dataset.k ?? 'something'))
      assert.ok(moving.length > 0 && moving.every((kind) => kind === 'run'), moving.join())
      await page.run(() => (document.querySelector<HTMLElement>('.sc')!.dataset.same = 'yes'))
      const asked = () => page.run(() => fake.asked.filter(({ name }) => name === 'timeline').length)
      const before = await asked()
      await page.run(() => {
        fake.fixture!.snapshot.readAt! += 5000
        // What goes on ends two seconds later, and nothing else.
        const { now } = Object.values(fake.fixture!.days!)[0]!
        fake.fixture!.days = JSON.parse(JSON.stringify(fake.fixture!.days).replaceAll(String(now), String(now + 2000)))
        fake.push(['snapshot'])
      })
      await page.until((n) => fake.asked.filter(({ name }) => name === 'timeline').length > n, before)
      await new Promise((resolve) => setTimeout(resolve, 80))
      assert.deepEqual([await asked(), await page.run(() => document.querySelector<HTMLElement>('.sc')!.dataset.same)], [before + 1, 'yes'])
    })
  })
  drawn('twelve sessions and 25 items take few layouts', () =>
    on({ deck: { ...hard.sessions12, items: hard.items25.items!.map(({ to: _, ...item }) => item) } }, async (page) => {
      const before = await page.layouts()
      await page.click('.sc-fold')
      const took = (await page.layouts()) - before
      assert.ok(took <= 12, `${took} layouts`)
    }))
})

test('ends', () => kit?.close())
