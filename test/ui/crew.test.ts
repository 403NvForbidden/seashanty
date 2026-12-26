// The other bots of a project, on the page of one bot: a line with their number, and their faces only when somebody asks.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { Theme } from '../../src/protocol.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { expectedOf, inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'
import { probe } from './probe.ts'

const THEMES = Object.keys(words.themes) as Theme[]
const LANGUAGES = ['zh', 'en'] as const
const kit = await Kit.start()

const LINE = '#stage .ov-crew>button'
/** What the page has of them. `faces`: buttons and pictures of other bots at a project. */
const crewIn = (page: Page) =>
  page.run((query) => {
    const line = document.querySelector<HTMLElement>(query)
    const others = Array.from(document.querySelectorAll<HTMLElement>('#stage section[data-p] [data-bot]'))
    return {
      lines: document.querySelectorAll(query).length, text: line?.innerText.trim(), hint: line?.title, isOpen: line?.getAttribute('aria-expanded'),
      y: Math.round(line?.getBoundingClientRect().top ?? -1), top: Math.round(document.querySelector('#stage nav')!.getBoundingClientRect().top), names: others.map((one) => (one.lastElementChild as HTMLElement | null)?.innerText.trim() ?? ''), faces: others.filter((one) => one.querySelector('svg,img') !== null).length,
      focus: (document.activeElement as HTMLElement).dataset.key ?? ''
    }
  }, LINE)
/** To the pixel, as far as a drawing rounds. */
const isAt = (y: number, was: number) => Math.abs(y - was) <= 1
/** As the worker does it every few seconds. */
const redraw = async (page: Page) => {
  await page.run(() => {
    ;(document.querySelector('#stage')!.firstElementChild as HTMLElement).dataset.before = '1'
    // Something else on the page is new: with the same data nothing is drawn again.
    const [, other] = fake.fixture!.snapshot.projects
    if (other && !other.private) other.active[0]!.name += '!'
    fake.push(['snapshot'])
  })
  await page.until(() => document.querySelector('#stage [data-before]') === null)
}
const looks = (count: 1 | 7, size: [number, number] = [700, 760]): Look[] =>
  THEMES.flatMap((theme, i) => LANGUAGES.map((language) => ({ fixture: `crew${count}` as const, view: 'one' as const, size, dark: i % 2 === 1, settings: { theme, language } })))
const nameOf = ({ fixture, settings }: Look) => `${fixture} ${settings!.theme} ${settings!.language}`
const over = async (some: Look[], work: (page: Page, look: Look, name: string) => Promise<void>) => {
  if (!kit) return
  await inParallel(some, async (look) => {
    const { page } = await kit.open(look)
    await work(page, look, nameOf(look))
    assert.deepEqual(page.errors, [], nameOf(look))
    await page.close()
  }, 4)
}

describe('the other bots of a project', () => {
  for (const count of [1, 7] as const) {
    drawn(`${count}: closed at first, with no face and no name in the page; a press opens the list, and it is drawn well`, () =>
      over(looks(count), async (page, look, name) => {
        const { alsoHere, moreBots, and } = wordsIn(look.settings!.language as 'zh')
        const first = await crewIn(page)
        // The project that only this bot works in says nothing.
        assert.deepEqual([first.lines, first.text, first.isOpen, first.names, first.faces], [1, moreBots(count), 'false', [], 0], name)
        const others = kit!.fixtureOf(look).snapshot.bots.map((bot) => bot.name).filter((bot) => bot !== '纸鸢工坊')
        assert.equal(others.length, count)
        for (const other of others) assert.ok(first.hint!.includes(other), `${name}: ${first.hint}`)
        assert.equal(first.hint!.split(and).length, count)
        assert.ok(first.hint!.startsWith(alsoHere('')), name)
        const problems = async () => page.run(probe, expectedOf(kit!.fixtureOf(look), 'one'))
        assert.deepEqual(await problems(), [], `${name}, closed`)

        await page.click(LINE)
        const open = await crewIn(page)
        // Neither the line nor the row of bots moves.
        assert.deepEqual([open.isOpen, open.faces, isAt(open.y, first.y), open.top], ['true', count, true, first.top], name)
        // A long name is cut here, and whole in the hint.
        assert.ok(open.names.every((one, i) => others[i]!.startsWith(one.replace('…', ''))), `${name}: ${open.names}`)
        assert.deepEqual(await problems(), [], `${name}, open`)
        // It is still open when new data comes, and the line is where it was.
        await redraw(page)
        const again = await crewIn(page)
        assert.deepEqual([again.isOpen, again.faces, isAt(again.y, first.y)], ['true', count, true], `${name}, drawn again`)
        // The pointer has not moved: the same place closes it.
        await page.click(LINE)
        const closed = await crewIn(page)
        assert.deepEqual([closed.isOpen, closed.faces, closed.y], ['false', 0, first.y], name)
      }))
  }

  drawn('by keyboard: Enter opens it, Tab goes on to the first bot, Escape closes it and goes back to the line', () =>
    over(looks(7).filter((look) => look.settings!.language === 'en'), async (page, _look, name) => {
      await page.run((query) => document.querySelector<HTMLElement>(query)!.focus(), LINE)
      const { focus } = await crewIn(page)
      await page.press('Enter')
      assert.deepEqual([(await crewIn(page)).isOpen, (await crewIn(page)).focus], ['true', focus], name)
      await page.press('Tab')
      assert.equal(await page.run(() => (document.activeElement as HTMLElement).dataset.bot), 'Night Owl', name)
      await page.press('Escape')
      const closed = await crewIn(page)
      assert.deepEqual([closed.isOpen, closed.faces, closed.focus], ['false', 0, focus], name)
    }))

  drawn('a press on one goes to its page; whoever comes back finds the list closed', () =>
    over(looks(7, [1100, 760]).filter((look) => look.settings!.language === 'zh'), async (page, _look, name) => {
      const current = () => page.run(() => document.querySelector<HTMLElement>('#stage [data-bot][aria-current="true"]')!.dataset.bot)
      await page.click(LINE)
      await page.click('#stage section[data-p] [data-bot="青苔"]')
      assert.equal(await current(), '青苔', name)
      assert.equal((await crewIn(page)).isOpen, 'false', `${name}: at the other bot`)
      await page.click('#stage nav [data-bot="纸鸢工坊"]')
      const back = await crewIn(page)
      assert.deepEqual([back.isOpen, back.faces], ['false', 0], name)
      // The same after the picture of all bots, and the timeline.
      for (const away of [['[data-go="all"]', '[data-go="one"]'], ['[data-set="view:timeline"]', '[data-set="view:map"]']] as const) {
        await page.click(LINE)
        assert.equal((await crewIn(page)).isOpen, 'true')
        await page.click(away[0])
        await page.until((query) => document.querySelector(query) === null, LINE)
        await page.click(away[1])
        await page.until((query) => document.querySelector(query) !== null, LINE)
        assert.equal((await crewIn(page)).isOpen, 'false', `${name}: ${away[0]}`)
      }
    }))
})

test('ends', () => kit?.close())
