// What the tests of the timeline share: a page on the made-up days, and what it says.
import { assert } from 'orca/testing'
import type { Page } from './browser.ts'
import { timeline, today, TODAY } from './days.ts'
import type { Kit, Look } from './kit.ts'

export type More = Partial<Look>
export function pages(kit: Kit | null) {
  async function on(look: More, work: (page: Page) => Promise<void>): Promise<void> {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'all', size: [1280, 860], more: timeline(), ...look })
    try {
      await page.until(() => (document.querySelector('.tl-sheet')?.childElementCount ?? 0) > 1 || document.querySelector('.ov-state p') !== null)
      await work(page)
      assert.deepEqual(page.errors, [])
    } finally {
      await page.close()
    }
  }
  const textOf = (page: Page, query = '#stage') => page.run((q) => document.querySelector<HTMLElement>(q)?.innerText ?? '', query)
  const titleOf = (page: Page) => textOf(page, '#title')
  const asked = (page: Page) => page.run(() => fake.asked.filter(({ name }) => name === 'timeline').map(({ input }) => (input as { day: string }).day))
  const settle = (page: Page) => page.run(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  /** The hours on the scale: `08:00 到 09:00`. */
  const hours = (page: Page) => page.run(() => document.querySelector('.scale')?.getAttribute('aria-valuetext') ?? '')
  const minutes = (text: string) => (text.match(/\d\d:\d\d/g) ?? []).map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)))
  const with_ = (day: ReturnType<typeof today>, more: Record<string, unknown> = {}) => ({ ...timeline({ [TODAY]: day }), ...more })
  const waitFor = (page: Page, title: string) => page.until((wanted) => document.getElementById('title')?.textContent?.includes(wanted), title)
  return { on, textOf, titleOf, asked, settle, hours, minutes, with_, waitFor }
}
