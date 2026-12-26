// English is longer than Chinese: every theme, layout and sidebar from 300 to 1600 px, with short and
// long names. The same rules as for the Chinese pictures, and no word of the page is cut.
import { assert, test } from 'orca/testing'
import type { Layout, Side, Theme } from '../../src/protocol.ts'
import { words } from '../../src/ui/words.ts'
import { expectedOf, inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'
import { probe } from './probe.ts'

const THEMES = Object.keys(words.themes) as Theme[]
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const SIDES = MAP_SIDES
const kit = await Kit.start()

/** Words that leave their card, their clipped box or the page. A name may be cut, and then ends in "…". */
const cut = (names: string[]) => {
  const found: string[] = []
  const { scrollWidth, clientWidth } = document.documentElement
  if (scrollWidth > clientWidth) found.push(`${scrollWidth - clientWidth} px wider than the page`)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const element = walker.currentNode.parentElement!
    const text = walker.currentNode.textContent!.trim()
    if (!text || element.closest('script,style,.ov-sr') || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    const at = range.getBoundingClientRect()
    if (!at.width) continue
    for (let up = element; ; up = up.parentElement!) {
      if (up === document.body) {
        if (at.right > innerWidth + 1 || at.left < -1) found.push(`outside the page: ${text}`)
        break
      }
      const style = getComputedStyle(up)
      if (/auto|scroll/.test(style.overflowX)) break
      const box = up.getBoundingClientRect()
      if (style.display === 'contents') continue
      const clips = /hidden|clip/.test(style.overflowX)
      const isCard = parseFloat(style.borderRightWidth) > 0 || style.backgroundColor !== 'rgba(0, 0, 0, 0)'
      if ((!clips && !isCard) || (at.right <= box.right + 1.5 && at.left >= box.left - 1.5)) continue
      if (!clips || style.textOverflow !== 'ellipsis' || !names.some((name) => text === name || (text.endsWith('…') && name.startsWith(text.slice(0, -1).trimEnd())))) {
        found.push(`${clips ? 'cut' : 'out of its card'}: ${text}`)
      }
      break
    }
  }
  return [...new Set(found)]
}

async function good(looks: Look[]): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  await inParallel(looks, async (look) => {
    const { page, fixture } = await kit.open({ englishNames: true, locale: 'en-US', ...look })
    const { snapshot } = fixture
    const names = [...snapshot.bots, ...snapshot.projects, ...snapshot.projects.flatMap((one) => (one.private ? [] : [...one.active, ...one.done, ...one.unknown]))].map(({ name }) => name)
    const expected = { ...expectedOf(fixture, look.view), ...(look.fixture === 'started' ? { started: true } : {}) }
    const problems = [...page.errors, ...(await page.run(probe, expected)), ...(await page.run(cut, names))]
    if (problems.length) bad.push(`${look.fixture} ${look.view} ${JSON.stringify(look.settings)} ${look.size}\n    ${problems.slice(0, 5).join('\n    ')}`)
    await page.close()
  })
  assert.equal(bad.sort().join('\n'), '')
}
const at = (fixture: Look['fixture'], widths: number[], more: Partial<Look> = {}): Look[] =>
  widths.flatMap((width, n) => [
    ...THEMES.map((theme) => ({ fixture, view: 'one' as const, settings: { theme }, size: [width, 900] as [number, number], ...more })),
    ...LAYOUTS.map((layout, i) => ({ fixture, view: 'all' as const, settings: { layout, theme: THEMES[(i + n) % 6]! }, size: [width, 900] as [number, number], ...more }))
  ])

drawn('the page from 300 to 600 px', () => good(at('busy', [300, 340, 390, 480, 560, 600])))
drawn('the page from 680 to 1060 px', () => good(at('busy', [680, 760, 860, 900, 940, 1000, 1060])))
drawn('the page from 1200 to 1600 px', () => good(at('busy', [1200, 1440, 1600])))
drawn('a bot that is only responsible for a project, on a narrow page', () => good([...at('duty', [300, 340, 390, 430]), ...at('dutyMixed', [300, 340, 390, 430])]))
drawn('long names at every kind of width', () => good(at('long', [300, 390, 600, 760, 940, 1060, 1440])))
drawn('Chinese names, just started ones, rows left out', () =>
  good([...at('busy', [390, 1060], { englishNames: false }), ...at('started', [680, 940, 1060]), ...at('partial', [390, 940, 1440])]))
drawn('every sidebar in every theme, light and dark', () =>
  good(
    SIDES.flatMap((side) =>
      THEMES.flatMap((theme) =>
        [300, 460].flatMap((width) =>
          (['busy', 'long', 'resting'] as const).map((fixture) => ({
            fixture, view: 'side' as const, dark: width === 460, settings: { side, theme }, more: { focus: { kind: 'bot' as const, bot: 'kite' } }, size: [width, 800] as [number, number]
          }))
        )
      )
    )
  ))


/** Of the words in these elements: how far the widest leaves the box it is in. */
const leaves = (names: string, box: string) => {
  let most = 0
  for (const name of Array.from(document.querySelectorAll(names))) {
    const range = document.createRange()
    range.selectNodeContents(name)
    const at = range.getBoundingClientRect()
    const within = (name.closest('svg')?.querySelector(box) ?? name.parentElement!.querySelector(box) ?? name).getBoundingClientRect()
    if (getComputedStyle(name).textOverflow !== 'ellipsis') most = Math.max(most, at.right - within.right, within.left - at.left)
  }
  return Math.round(most)
}
drawn('in both languages: a long project name stays on its plate, a bot’s name off its numbers', async () => {
  if (!kit) return
  for (const locale of ['zh-CN', 'en']) {
    for (const width of [600, 680, 760, 1060]) {
      const { page } = await kit.open({ fixture: 'long', view: 'one', englishNames: true, locale, settings: { theme: 'workshop' }, size: [width, 900] })
      const plates = await page.run(() => Array.from(document.querySelectorAll('.dk-nm')).map((one) => one.textContent!))
      assert.ok(plates.length === 3 && plates.every((name) => name.endsWith('…')), plates.join())
      assert.ok((await page.run(leaves, '.dk-nm', 'rect[x="15"]')) <= 0, `${locale} ${width}`)
      await page.close()
    }
    for (const [theme, name] of [['folder', '.fo-rb .n'], ['footprint', '.pr-rail .pr-n']] as const) {
      for (const fixture of ['started', 'busy'] as const) {
        const { page } = await kit.open({ fixture, view: 'one', englishNames: true, locale, settings: { theme } })
        assert.ok((await page.run(leaves, name, 'no-box')) <= 0, `${locale} ${theme} ${fixture}`)
        await page.close()
      }
    }
  }
})
drawn('at 300 px a session still has a name to read, and no word is broken', async () => {
  if (!kit) return
  for (const theme of THEMES) {
    const { page } = await kit.open({ fixture: 'busy', view: 'one', englishNames: true, locale: 'en', settings: { theme }, size: [300, 900] })
    const narrow = await page.run(() =>
      Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).map((one) => {
        const name = Array.from(one.querySelectorAll<HTMLElement>('*')).find((each) => /^(Home page|Tide table)/.test(each.textContent!) && !each.children.length) ?? one
        return Math.round(name.getBoundingClientRect().width)
      })
    )
    assert.ok(narrow.length > 0 && narrow.every((width) => width >= 90), `${theme} ${narrow}`)
    await page.close()
  }
  const { page } = await kit.open({ fixture: 'busy', view: 'all', englishNames: true, locale: 'en', settings: { layout: 'hub' }, size: [300, 900] })
  const broken = await page.run(() =>
    Array.from(document.querySelectorAll('.ah-nm')).flatMap((name) => {
      const node = name.firstChild!
      return Array.from(name.textContent!.matchAll(/\S+/g)).filter((word) => {
        const range = document.createRange()
        range.setStart(node, word.index)
        range.setEnd(node, word.index + word[0].length)
        return range.getClientRects().length > 1 && !word[0].includes('-')
      }).map((word) => word[0])
    })
  )
  assert.deepEqual(broken, [])
  await page.close()
})

test('ends', () => kit?.close())
