// The 108 pictures: 6 themes, light and dark, one bot, five layouts and three sidebars.
import { assert, describe, test } from 'orca/testing'
import type { Layout, Side, Theme } from '../../src/protocol.ts'
import { words } from '../../src/ui/words.ts'
import { inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'

const THEMES = Object.keys(words.themes) as Theme[]
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const SIDES = MAP_SIDES
const IN_BOT = { focus: { kind: 'bot', bot: 'kite' } } as const
const IN_SESSION = { focus: { kind: 'project', project: 'p-shore', bot: 'kite', session: 'p-shore:0:潮汐表 改版' } } as const

const views: { name: string; look: Omit<Look, 'fixture'> }[] = [
  { name: 'one', look: { view: 'one' } },
  ...LAYOUTS.map((layout) => ({ name: layout, look: { view: 'all' as const, settings: { layout } } })),
  ...SIDES.map((side) => ({ name: side, look: { view: 'side' as const, settings: { side }, more: IN_BOT } }))
]

const kit = await Kit.start()
/** Checks many looks and names the bad ones together. */
async function checkAll(looks: { name: string; look: Look; wait?: number }[]): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  await inParallel(looks, async ({ name, look, wait }) => {
    const problems = await kit.check(look, wait).catch((error: Error) => [error.message])
    if (problems.length) bad.push(`${name}\n    ${problems.slice(0, 6).join('\n    ')}`)
  })
  assert.equal(bad.sort().join('\n'), '')
}

const matrix = (dark: boolean, motion: 'on' | 'off') =>
  THEMES.flatMap((theme) =>
    views.map(({ name, look }) => ({
      name: `${theme} ${dark ? 'dark' : 'light'} ${name}`,
      look: { fixture: 'busy' as const, dark, ...look, settings: { theme, motion, ...look.settings } },
      ...(motion === 'on' ? { wait: 1500 } : {})
    }))
  )

describe('the 108 pictures', () => {
  drawn('54 light ones, motion off', () => checkAll(matrix(false, 'off')))
  drawn('54 dark ones, motion on', () => checkAll(matrix(true, 'on')))
  drawn('54 dark ones, motion off: nothing red is faded', () => checkAll(matrix(true, 'off')))
})

describe('other widths and places', () => {
  drawn('one bot at 680 and 390 px, all bots at 1060 and 680 px', () =>
    checkAll(
      THEMES.flatMap((theme) => [
        ...[680, 390].map((width) => ({ name: `${theme} one ${width}`, look: { fixture: 'busy' as const, view: 'one' as const, settings: { theme }, size: [width, 760] as [number, number] } })),
        ...LAYOUTS.flatMap((layout) =>
          [1060, 680].map((width) => ({ name: `${theme} ${layout} ${width}`, look: { fixture: 'busy' as const, view: 'all' as const, settings: { theme, layout }, size: [width, 760] as [number, number] } }))
        )
      ])
    ))
  drawn('the sidebar at 300 and 460 px, in a bot and in a session', () =>
    checkAll(
      THEMES.flatMap((theme) =>
        SIDES.flatMap((side) =>
          [300, 460].flatMap((width) =>
            [IN_BOT, IN_SESSION].map((more) => ({
              name: `${theme} ${side} ${width} ${more.focus.kind}`,
              look: { fixture: 'busy' as const, view: 'side' as const, more, settings: { theme, side }, size: [width, 800] as [number, number] }
            }))
          )
        )
      )
    ))
})

test('ends', () => kit?.close())
