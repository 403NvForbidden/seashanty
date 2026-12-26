// The one switch for what goes on moving. It is off: this shows what it would do, in every theme.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { Settings, Theme } from '../../src/protocol.ts'
import { ONLY_WORK_MOVES, onlyWork, WORKING } from '../../src/ui/motion.ts'
import { words } from '../../src/ui/words.ts'
import { timeline } from './days.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'

const kit = await Kit.start()
describe('what goes on moving', () => {
  test('everything, as before: the switch is off', () => assert.equal(ONLY_WORK_MOVES, false))
  drawn('with it on only the mark of a working session, in every theme, view and sidebar', async () => {
    if (!kit) return
    const found: string[] = []
    const kite = { focus: { kind: 'bot' as const, bot: 'kite' } }
    const looks = (Object.keys(words.themes) as Theme[]).flatMap((theme): [string, Look][] => [
      [`${theme} one`, { fixture: 'busy', view: 'one', settings: { theme, motion: 'on' } }],
      ...(Object.keys(words.layouts) as Settings['layout'][]).map((layout): [string, Look] => [`${theme} ${layout}`, { fixture: 'busy', view: 'all', settings: { theme, layout, motion: 'on' } }]),
      ...(['one', 'all'] as const).map((view): [string, Look] => [`${theme} timeline ${view}`, { fixture: 'busy', view, settings: { theme, view: 'timeline', motion: 'on' }, more: timeline() }]),
      ...(['tree', 'icons', 'line', 'timeline'] as const).map((side): [string, Look] => [`${theme} ${side}`, { fixture: 'busy', view: 'side', settings: { theme, side, motion: 'on' }, more: { ...timeline(), ...kite } }])
    ])
    await inParallel(looks, async ([name, look]) => {
      const { page } = await kit.open(look)
      if (name.includes('timeline')) await page.until(() => (document.querySelector('.tl-sheet')?.childElementCount ?? 0) > 1)
      const loops = (css: string) => page.run((style, working) => {
        if (style) document.head.append(Object.assign(document.createElement('style'), { textContent: style }))
        const endless = document.getAnimations().filter((one) => one.effect!.getComputedTiming().iterations === Infinity)
        const isWorking = (one: Animation) => (one.effect as KeyframeEffect).pseudoElement === null && (one.effect as KeyframeEffect).target!.matches(working)
        return { all: endless.length, work: endless.filter(isWorking).length }
      }, css, WORKING)
      // The mark that only moves with it on is not there without: it would be a still arc.
      if (await page.run(() => Array.from(document.querySelectorAll('.ck-turn')).some((mark) => getComputedStyle(mark).display !== 'none'))) found.push(`${name}: seen while it is off`)
      const [before, after] = [await loops(''), await loops(onlyWork)]
      // Each of these shows a session at work: its mark moves then, also where it stands still now.
      if (after.all !== after.work || after.work < before.work || after.work === 0) found.push(`${name}: ${JSON.stringify([before, after])}`)
      await page.close()
    }, 5)
    assert.equal(found.join('\n'), '')
  })
})
test('ends', () => kit?.close())
