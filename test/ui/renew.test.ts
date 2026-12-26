// "Refresh now" on the pages: where it stands, what a press and the key R do, and what one sees of it.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import { wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { deckOf, inBot, proposal, proposalSide } from './decks.ts'
import { Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'

const kit = await Kit.start()
const en = wordsIn('en')
const PLACES: Record<string, Partial<Look>> = {
  'the map of one bot': { view: 'one' }, 'the map of all bots': { view: 'all' }, 'the timeline': { view: 'all', settings: { view: 'timeline' } },
  'the sidebar': { view: 'side', size: [340, 860], more: { ...deckOf(proposalSide), ...inBot('release') } }
}
async function on(place: string, work: (page: Page) => Promise<void>, look: Partial<Look> = {}): Promise<void> {
  if (!kit) return
  const { page } = await kit.open({ fixture: 'busy', view: 'one', locale: 'en', size: [1280, 800], more: deckOf(proposal), ...PLACES[place], ...look })
  try {
    await page.until(() => Array.from(document.querySelectorAll('.ov-renew')).some((one) => one.checkVisibility()))
    await work(page)
    assert.deepEqual(page.errors, [])
  } finally {
    await page.close()
  }
}
const asked = (page: Page) => page.run(() => fake.asked.filter(({ name }) => name === 'refresh').length)
const isBusy = (page: Page) => page.run(() => document.querySelector('.ov-renew[aria-busy=true]') !== null)
/** The time beside the button. */
const time = (page: Page) => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.ov-renew')).find((one) => one.checkVisibility())!.parentElement!.innerText.match(/\d\d:\d\d/)?.[0])
/** The worker reads for so long, and then has the same with another time. */
const prepare = (page: Page, ms: number, isOk = true) =>
  page.run((wait, good) => {
    fake.slow.refresh = wait
    fake.refresh = () => {
      if (good) fake.fixture!.snapshot.readAt! += 3 * 60_000
      else Object.assign(fake.fixture!.snapshot, { status: 'stale', failure: 'timeout' })
      fake.push(['snapshot', 'avatars'])
      return { ok: good }
    }
  }, ms, isOk)

describe('refresh now', () => {
  for (const place of Object.keys(PLACES)) {
    drawn(`${place}: beside the time of the data; it turns while it reads, and then there is another time`, () =>
      on(place, async (page) => {
        const button = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.ov-renew')).filter((one) => one.checkVisibility()).map((one) => ({ hint: one.title, name: one.getAttribute('aria-label'), beside: one.getBoundingClientRect().left - one.previousElementSibling!.getBoundingClientRect().right })))
        assert.equal(button.length, 1)
        assert.ok(button[0]!.hint === en.refresh && button[0]!.name === en.refresh && button[0]!.beside < 8)
        const before = (await time(page))!
        await prepare(page, 300)
        await page.click('.ov-renew')
        assert.ok(await isBusy(page))
        // A second press joins the round that is under way.
        await page.click('.ov-renew')
        await page.until(() => document.querySelector('.ov-renew[aria-busy=true]') === null)
        const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3))
        assert.deepEqual([await asked(page), minutes((await time(page))!) - minutes(before)], [1, 3])
        assert.equal(await page.run(() => (document.activeElement as HTMLElement).dataset.key), 'renew')
      }))
  }
  drawn('the arrow stands in every state: nothing read yet, not understood, no bot chosen, a private project, and in every sidebar', async () => {
    const side: Partial<Look> = { view: 'side', size: [340, 860] }
    const bot = { focus: { kind: 'bot' as const, bot: 'kite' } }
    const states: [string, Partial<Look>][] = [
      ...(['failed', 'unreadable', 'empty'] as const).flatMap((fixture): [string, Partial<Look>][] => [[`page, ${fixture}`, { view: 'all', fixture, more: {} }], [`timeline, ${fixture}`, { view: 'all', fixture, more: {}, settings: { view: 'timeline' } }], [`sidebar, ${fixture}`, { ...side, fixture, more: bot }]]),
      ['choose a bot', { ...side, fixture: 'busy', more: { focus: { kind: 'none' } } }],
      ['private', { ...side, fixture: 'busy', more: { focus: { kind: 'private', name: 'vault' } as never } }],
      ...(['tree', 'icons', 'line', 'timeline'] as const).map((one): [string, Partial<Look>] => [one, { ...side, fixture: 'busy', settings: { side: one }, more: bot }])
    ]
    for (const [name, look] of states) {
      await on('the map of all bots', async (page) => {
        const arrows = () => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.ov-renew')).filter((one) => one.checkVisibility()).map((one) => {
          const at = one.getBoundingClientRect()
          return document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)?.closest('.ov-renew') === one && at.right <= innerWidth
        }))
        assert.deepEqual(await arrows(), [true], name)
        await page.click('.ov-renew')
        await page.until(() => fake.asked.some((one) => one.name === 'refresh'))
        await page.until(() => document.querySelector('.ov-renew[aria-busy=true]') === null)
        assert.deepEqual(await arrows(), [true], `${name}, after it`)
      }, look)
    }
  })
  drawn('Orca does not answer: the reason in the words of the page, and the old picture stays', async () => {
    for (const place of ['the map of one bot', 'the sidebar']) {
      await on(place, async (page) => {
        const sessions = () => page.run(() => document.querySelectorAll('#stage [data-sid]').length)
        const before = await sessions()
        await prepare(page, 0, false)
        await page.click('.ov-renew')
        await page.until(() => document.documentElement.hasAttribute('data-stale'))
        await page.until(() => document.querySelector('.ov-renew[aria-busy=true]') === null)
        assert.equal(await sessions(), before)
        const said = await page.run(() => `${document.getElementById('sub')!.innerText} ${document.getElementById('stage')!.title}`)
        assert.ok(said.includes(en.cannot.late.short), said)
      })
    }
  })
  drawn('the key R does the same, but in a text field, with another key or in no page it is a letter', () =>
    on('the map of one bot', async (page) => {
      await page.press('r')
      await page.until(() => fake.asked.some(({ name }) => name === 'refresh'))
      await page.until(() => document.querySelector('.ov-renew[aria-busy=true]') === null)
      await page.run(() => {
        const field = document.body.appendChild(document.createElement('input'))
        field.focus()
      })
      await page.press('r')
      await page.run(() => {
        ;(document.activeElement as HTMLElement).blur()
        for (const more of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { repeat: true }]) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true, ...more }))
      })
      await new Promise((resolve) => setTimeout(resolve, 60))
      assert.equal(await asked(page), 1)
    }))
  drawn('with motion off it is only paler', async () => {
    for (const motion of ['on', 'off'] as const) {
      await on('the map of one bot', async (page) => {
        await prepare(page, 400)
        await page.click('.ov-renew')
        const { opacity, turns } = await page.run(() => ({ opacity: Number(getComputedStyle(document.querySelector('.ov-renew')!).opacity), turns: document.querySelector('.ov-renew svg')!.getAnimations().length }))
        assert.deepEqual([opacity < 1, turns], motion === 'on' ? [false, 1] : [true, 0])
      }, { settings: { motion } })
    }
  })
  drawn('a page that was not pressed has the new time as well', () =>
    on('the map of all bots', async (page) => {
      const before = await time(page)
      // Another page pressed it: this one only hears that something changed.
      await page.run(() => {
        fake.fixture!.snapshot.readAt! += 5 * 60_000
        fake.push(['snapshot', 'avatars'])
      })
      await page.until((was) => !document.getElementById('read')!.innerText.includes(was!), before)
      assert.equal(await asked(page), 0)
    }))
  drawn('where the owner only looks there is the time, and no button', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'one', locale: 'en', lookOnly: true })
    assert.deepEqual(await page.run(() => [document.querySelectorAll('.ov-renew').length, /\d\d:\d\d/.test(document.getElementById('read')!.innerText)]), [0, true])
    await page.close()
  })
})

test('ends', () => kit?.close())
