// The window gets wider and narrower. Whatever happened before, the picture is the one that a page
// opened at this size shows: nothing blank, nothing left over from another width.
import { assert, describe, test } from 'orca/testing'
import type { Layout, Theme } from '../../src/protocol.ts'
import { words } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'

const LAYOUTS = Object.keys(words.layouts) as Layout[]
const THEMES = Object.keys(words.themes) as Theme[]
const HEIGHT = 1000
/** The page is at most 1440 px wide, so above that the window changes and the drawing's width does not. */
const WAYS: number[][] = [
  [1500, 1600],
  [1600, 1500],
  [1200, 1700],
  [1500, 1600, 1520, 1700, 1480, 1600],
  [1700, 1200, 1600, 1100, 1500]
]
const kit = await Kit.start()
const still = (page: Page) => page.run(() => new Promise<void>((done) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => done())), 250)))

/** Where everything in the drawing is, to the pixel, and which buttons can be seen there. */
async function picture(page: Page): Promise<string> {
  await still(page)
  return page.run(() => {
    const stage = document.getElementById('stage')!
    const places = [stage, ...Array.from(stage.querySelectorAll('*'))].filter((each) => !each.closest('defs,style,title')).map((each) => {
      const { left, top, width, height } = each.getBoundingClientRect()
      return `${each.tagName} ${[left, top, width, height].map(Math.round).join(' ')}`
    })
    const seen = Array.from(stage.querySelectorAll<HTMLElement>('button')).filter((button) => {
      const { left, top, width, height } = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    })
    return [`${seen.length} buttons seen`, ...seen.map((button) => button.dataset.key), ...places].join('\n')
  })
}

async function same(looks: { name: string; look: Look }[]): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  const jobs = looks.flatMap((each) => WAYS.map((widths) => ({ ...each, widths })))
  await inParallel(jobs, async ({ name, look, widths }) => {
    const last = widths.at(-1)!
    const { page: fresh } = await kit.open({ ...look, size: [last, HEIGHT] })
    const wanted = await picture(fresh)
    assert.ok(!wanted.startsWith('0 '), name)
    await fresh.close()
    // Quickly one after the other, and with a read that changes nothing after each.
    for (const read of [false, true]) {
      const { page } = await kit.open({ ...look, size: [widths[0]!, HEIGHT] })
      await still(page)
      for (const width of widths.slice(1)) {
        await page.resize(width, HEIGHT)
        if (!read) continue
        await page.run(() => fake.push(['snapshot']))
        await still(page)
      }
      const got = await picture(page)
      if (got !== wanted) bad.push(`${name}: ${widths.join(' to ')}${read ? ', with reads' : ''}: ${got.split('\n')[0]}, not ${wanted.split('\n')[0]}`)
      assert.deepEqual(page.errors, [])
      await page.close()
    }
  })
  assert.equal(bad.sort().join('\n'), '')
}

describe('after the window changed its width', () => {
  for (const layout of LAYOUTS) {
    drawn(`all bots, ${layout}`, () => same([{ name: layout, look: { fixture: 'busy', view: 'all', settings: { layout } } }]))
  }
  drawn('one bot, every theme', () => same(THEMES.map((theme) => ({ name: theme, look: { fixture: 'busy', view: 'one', settings: { theme } } }))))
})

test('ends', () => kit?.close())
