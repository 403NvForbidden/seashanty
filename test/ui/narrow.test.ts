// The picture of all bots can be wider than the page. Then the page says that there is more at the right,
// and how many wait there: a Mac shows no bar for it.
import { assert, test } from 'orca/testing'
import type { Layout } from '../../src/protocol.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { inParallel, Kit } from './kit.ts'
import { drawn } from './only.ts'

const kit = await Kit.start()
const still = (page: Page) => page.run(() => new Promise<void>((done) => setTimeout(() => requestAnimationFrame(() => done()), 150)))
/** What a person can see of it. */
const state = (page: Page) =>
  page.run(() => {
    const right = document.getElementById('ov-right')!
    const wide = [document.getElementById('stage')!, ...Array.from(document.querySelectorAll<HTMLElement>('.ol,.iv'))].find((one) => /auto|scroll/.test(getComputedStyle(one).overflowX) && one.scrollWidth > one.clientWidth + 1)
    const edge = Math.min(innerWidth, wide?.getBoundingClientRect().right ?? innerWidth)
    const cut = Array.from(document.querySelectorAll('#stage [data-sid]')).filter((one) => one.getBoundingClientRect().right > edge + 1)
    return {
      told: right.checkVisibility({ visibilityProperty: true }), faded: document.getElementById('frame')!.classList.contains('ov-more'),
      text: right.textContent, left: wide?.scrollLeft ?? 0, isWide: wide !== undefined, cut: cut.length,
      stopped: cut.filter((one) => (one as HTMLElement).dataset.kind === 'stop').length, height: document.getElementById('stage')!.clientHeight
    }
  })

/** Another theme: everything is drawn anew, in the same view. */
async function drawAgain(page: Page): Promise<void> {
  await page.click('.top [data-set="open"]')
  await page.click('[data-set="theme:grid"]')
  await page.until(() => document.body.classList.contains('th-grid'))
  await still(page)
}

drawn('all bots, 700 to 1440 px: whatever is cut at the right is announced, and one that fits is not', async () => {
  if (!kit) return
  const bad: string[] = []
  const jobs = (Object.keys(words.layouts) as Layout[]).flatMap((layout) => [700, 860, 1000, 1010, 1440].map((width) => ({ layout, width })))
  await inParallel(jobs, async ({ layout, width }) => {
    const { page } = await kit.open({ fixture: 'busy', view: 'all', settings: { layout, theme: 'sea' }, size: [width, 800] })
    await still(page)
    const now = await state(page)
    if (now.told !== (now.isWide || now.cut > 0) || now.told !== now.faded) bad.push(`${layout} ${width}: ${JSON.stringify(now)}`)
    if (layout === 'wires' && now.isWide !== width < 1008) bad.push(`${layout} ${width}: wide ${now.isWide}`)
    await page.close()
  })
  assert.equal(bad.join('\n'), '')
})
drawn('it says how many wait there, goes there, stays there when the picture is drawn again, and then is gone', async () => {
  if (!kit) return
  for (const locale of ['en', 'zh-CN'] as const) {
    const { page } = await kit.open({ fixture: 'busy', view: 'all', settings: { theme: 'sea' }, locale, size: [860, 760] })
    await still(page)
    const first = await state(page)
    assert.equal(first.stopped, 1)
    assert.equal(first.text, wordsIn(locale === 'en' ? 'en' : 'zh').moreRight(1))
    for (let n = 0; n < 3 && (await state(page)).told; n++) {
      await page.click('#ov-right')
      await still(page)
    }
    const end = await state(page)
    assert.deepEqual([end.told, end.faded, end.cut, end.left > 0], [false, false, 0, true])
    await drawAgain(page)
    assert.equal((await state(page)).left, end.left, 'jumped back')
    await page.click('[data-go="one"]')
    await still(page)
    assert.equal((await state(page)).told, false)
    assert.deepEqual(page.errors, [])
    await page.close()
  }
})
drawn('the button takes no height from the drawing', async () => {
  if (!kit) return
  const { page } = await kit.open({ fixture: 'busy', view: 'all', settings: { theme: 'sea' }, locale: 'en', size: [860, 760] })
  await still(page)
  const first = await state(page)
  assert.ok(first.told)
  // The first drawing was made before the button was there. The next one must not have less room.
  await drawAgain(page)
  assert.deepEqual(await state(page), first)
  await page.close()
  kit.close()
})
