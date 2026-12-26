// "Deep sea" in the gear: one press for three settings, and the way back.
import { assert, describe, test } from 'orca/testing'
import type { Settings } from '../../src/protocol.ts'
import { isDeepSea, patchFor } from '../../src/ui/deep-sea.ts'
import { wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { Kit } from './kit.ts'
import { drawn } from './only.ts'
import { settings } from './worlds.ts'

/** The settings after these presses, one after the other. */
const after = (start: Partial<Settings>, ...presses: string[]): Settings =>
  presses.reduce((now, press) => {
    const [setting, value] = press.split(':') as [keyof Settings, string]
    return { ...now, ...patchFor(now, setting, value) }
  }, { ...settings, ...start })
const look = ({ theme, mode, layout, beforeDeepSea }: Settings) => [theme, mode, layout, beforeDeepSea]
const HIS = { theme: 'grid', mode: 'light', layout: 'metro' } as const

describe('what a press sets', () => {
  test('there and back: theme, dark and layout at once, and the next theme brings the other two back', () => {
    const deep = after(HIS, 'theme:deep')
    assert.deepEqual(look(deep), ['sea', 'dark', 'topdown', { layout: 'metro', mode: 'light' }])
    assert.ok(isDeepSea(deep))
    assert.deepEqual(look(after(HIS, 'theme:deep', 'theme:folder')), ['folder', 'light', 'metro', null])
    // Sea itself is another theme too. A second press on Deep sea forgets nothing.
    assert.deepEqual(look(after(HIS, 'theme:deep', 'theme:deep', 'theme:sea')), ['sea', 'light', 'metro', null])
  })
  test('what he then chooses himself stays his, and Deep sea does not show as chosen any more', () => {
    const free = after(HIS, 'theme:deep', 'layout:hub')
    assert.deepEqual([isDeepSea(free), ...look(free)], [false, 'sea', 'dark', 'hub', { mode: 'light' }])
    assert.deepEqual(look(after(HIS, 'theme:deep', 'layout:hub', 'theme:folder')), ['folder', 'light', 'hub', null])
    assert.deepEqual(look(after(HIS, 'theme:deep', 'mode:follow', 'theme:folder')), ['folder', 'follow', 'metro', null])
    assert.deepEqual(look(after(HIS, 'theme:deep', 'layout:hub', 'mode:follow')), ['sea', 'follow', 'hub', null])
    // Pressed again: the layout to bring back is now his new one.
    assert.deepEqual(look(after(HIS, 'theme:deep', 'layout:hub', 'theme:deep', 'theme:folder')), ['folder', 'light', 'hub', null])
  })
  test('the same three chosen one by one are Deep sea too, with nothing to bring back', () => {
    const same = after(HIS, 'theme:sea', 'mode:dark', 'layout:topdown')
    assert.ok(isDeepSea(same))
    assert.deepEqual(look(after(HIS, 'theme:sea', 'mode:dark', 'layout:topdown', 'theme:folder')), ['folder', 'dark', 'topdown', null])
    assert.deepEqual(patchFor(same, 'theme', 'deep'), {})
  })
  drawn('nothing else is touched', () => {
    const deep = after(HIS, 'theme:deep')
    assert.deepEqual([patchFor(deep, 'side', 'line'), patchFor(deep, 'motion', 'on')], [{ side: 'line' }, { motion: 'on' }])
  })
})

const kit = await Kit.start()
const chosen = (page: Page) => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.ov-theme [aria-pressed=true], .ov-layout [aria-pressed=true], .ov-mode [aria-pressed=true]')).map((one) => one.dataset.set))
const row = (page: Page) => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('.ov-theme button')).map((one) => [one.innerText.trim(), one.getAttribute('aria-pressed'), one.scrollWidth <= one.clientWidth]))

drawn('in the gear, with the keyboard, in both languages: behind Sea, a button like the others', async () => {
  if (!kit) return
  for (const lang of ['zh', 'en'] as const) {
    const words = wordsIn(lang)
    const { page } = await kit.open({ fixture: 'busy', view: 'all', settings: { ...HIS }, locale: lang })
    await page.click('.top [data-set="open"]')
    const names = Object.entries(words.themes).flatMap(([id, name]) => (id === 'sea' ? [name, words.deepSea] : [name]))
    assert.deepEqual(await row(page), names.map((name) => [name, String(name === words.themes.grid), true]))
    await page.run(() => document.querySelector<HTMLElement>('[data-set="theme:sea"]')!.focus())
    await page.press('Tab')
    assert.equal(await page.run(() => (document.activeElement as HTMLElement).innerText.trim()), words.deepSea)
    await page.press('Enter')
    await page.until(() => document.body.dataset.mode === 'dark' && document.body.classList.contains('th-sea'))
    assert.deepEqual(await chosen(page), ['theme:deep', 'layout:topdown', 'mode:dark'])
    assert.equal(await page.run(() => (document.activeElement as HTMLElement).dataset.set), 'theme:deep', 'the keyboard lost its place')
    // Its small picture is dark, whatever the others are.
    const modes = await page.run(() => Array.from(document.querySelectorAll('.ov-theme .ov-pv')).map((one) => one.shadowRoot!.querySelector<HTMLElement>('.pv')!.dataset.mode))
    assert.equal(modes[2], 'dark')
    await page.click('[data-set="theme:folder"]')
    await page.until(() => document.body.classList.contains('th-folder'))
    assert.deepEqual(await chosen(page), ['theme:folder', 'layout:metro', 'mode:light'])
    assert.deepEqual(await page.run(() => fake.asked.filter(({ name }) => name === 'setSettings').length), 2)
    assert.deepEqual(page.errors, [])
    await page.close()
  }
  kit.close()
})
