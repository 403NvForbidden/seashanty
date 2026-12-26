import { assert, describe, test } from 'orca/testing'
import type { Mode } from '../../src/protocol.ts'
import { botColours, shellCss } from '../../src/ui/shell-css.ts'
import { themes } from '../../src/ui/themes/all.ts'

type Lab = readonly [number, number, number]
/** OKLab: the same distance looks about equally far apart for every colour. */
function lab(hex: string): Lab {
  const own = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(hex)?.slice(1).map(Number)
  if (own) return [own[0]! / 100, own[1]! * Math.cos((own[2]! * Math.PI) / 180), own[1]! * Math.sin((own[2]! * Math.PI) / 180)]
  const whole = hex.length === 4 ? [...hex.slice(1)].map((x) => x + x).join('') : hex.slice(1)
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(whole.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt) as [number, number, number]
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
const apart = (one: string, other: string) => Math.hypot(...lab(one).map((x, i) => x - lab(other)[i]!))
const MODES: Exclude<Mode, 'follow'>[] = ['light', 'dark']
/** The colours of one mode, from every rule for it. A theme writes light and dark one after the other. */
function coloursOf(css: string, mode: string): Record<string, string> {
  const rules = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(([, selector]) => selector!.includes(`data-mode=${mode}`))
  return Object.fromEntries(rules.flatMap(([, , body]) => [...body!.matchAll(/--([\w-]+): ?(#[0-9a-fA-F]{3,6}\b|oklch\([^)/]*\))/g)].map(([, name, value]) => [name!, value!])))
}

describe('the colours of the bots', () => {
  const NAMES = ['bot-main', ...Array.from({ length: 8 }, (_, i) => `bot-${i + 1}`)]
  test('nine of them, beside the one of no bot: no two are alike, and none is near red, amber or blue, in every theme, light and dark', () => {
    const bad: string[] = []
    for (const mode of MODES) {
      const bots = coloursOf(botColours, mode)
      assert.deepEqual(Object.keys(bots).sort(), [...NAMES].sort())
      for (const theme of themes) {
        const own = { ...coloursOf(shellCss, mode), ...coloursOf(theme.css, mode) }
        assert.ok(own.run && own.stop && own.wait && own['bot-none'], `${theme.id} ${mode}`)
        for (const [i, name] of NAMES.entries()) {
          for (const sign of ['run', 'stop', 'wait']) if (apart(bots[name]!, own[sign]!) < 0.065) bad.push(`${theme.id} ${mode}: ${name} is near ${sign}`)
          for (const other of [...NAMES.slice(i + 1), 'bot-none']) if (apart(bots[name]!, bots[other] ?? own[other]!) < 0.055) bad.push(`${theme.id} ${mode}: ${name} is near ${other}`)
        }
        assert.ok(!/--bot-(main|\d):/.test(theme.css), `${theme.id} has colours of its own`)
      }
    }
    assert.deepEqual(bad, [])
  })
})
