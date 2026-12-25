// The size test: 15 bots, 20 projects, 40 sessions in one of them. Drawn within 1 s,
// nothing over anything else. One page at a time, so that the times mean something.
import { assert, test } from 'orca/testing'
import type { Layout, Side, Theme } from '../../src/protocol.ts'
import { words } from '../../src/ui/words.ts'
import { Kit, type Look, MAP_SIDES } from './kit.ts'
import { build, canServe, filesOf } from './site.ts'

const THEMES = Object.keys(words.themes) as Theme[]
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const kit = await Kit.start()

const looks: { name: string; look: Look }[] = [
  ...THEMES.map((theme) => ({ name: `one ${theme}`, look: { fixture: 'large' as const, view: 'one' as const, size: [1440, 900] as [number, number], settings: { theme } } })),
  ...LAYOUTS.flatMap((layout, i) =>
    [THEMES[i % 6]!, THEMES[(i + 3) % 6]!].map((theme) => ({ name: `${layout} ${theme}`, look: { fixture: 'large' as const, view: 'all' as const, settings: { theme, layout } } }))
  ),
  ...MAP_SIDES.map((side) => ({
    name: `sidebar ${side}`,
    look: { fixture: 'large' as const, view: 'side' as const, settings: { side }, more: { focus: { kind: 'bot' as const, bot: 'bot-1' } } }
  }))
]

test('the large sample is drawn within 1 s', async () => {
  if (!kit) return
  const times: [string, number][] = []
  for (const { name, look } of looks) {
    const { page } = await kit.open(look)
    // Again from the start: another view, and then this one, laid out before the clock stops.
    const ms = await page.run((view) => {
      fake.theme(true)
      const from = performance.now()
      fake.theme(false)
      document.body.getBoundingClientRect()
      return view && performance.now() - from
    }, look.view)
    times.push([name, Math.round(Number(ms))])
    assert.deepEqual(page.errors, [])
    await page.close()
  }
  times.sort((a, b) => b[1] - a[1])
  console.log(`Large sample, slowest first: ${times.slice(0, 6).map(([name, ms]) => `${name} ${ms} ms`).join(', ')}`)
  assert.ok(times[0]![1] < 1000)
})

test('nothing of it is over anything else', async () => {
  if (!kit) return
  const bad: string[] = []
  await Promise.all(
    looks.map(async ({ name, look }) => {
      const problems = await kit.check(look)
      if (problems.length) bad.push(`${name}\n    ${problems.slice(0, 5).join('\n    ')}`)
    })
  )
  assert.equal(bad.sort().join('\n'), '')
})

test('what runs along the lines does not lay the page out again', async () => {
  if (!kit) return
  for (const layout of LAYOUTS) {
    const { page } = await kit.open({ fixture: 'busy', view: 'all', settings: { layout, motion: 'on' } })
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const before = await page.layouts()
    await new Promise((resolve) => setTimeout(resolve, 700))
    const each = Math.round(((await page.layouts()) - before) / 0.7)
    assert.ok(each <= 20, `${layout}: ${each} a second`)
    await page.close()
  }
})

test('how much a page loads', () => {
  if (!canServe) return
  const sizeOf = (entry: string) => filesOf(entry).reduce((sum, path) => sum + new TextEncoder().encode(build(path)).length, 0)
  const [page, panel] = [sizeOf('src/page.ts'), sizeOf('src/panel.ts')]
  console.log(`Loaded by the page: ${Math.round(page / 1024)} KB in ${filesOf('src/page.ts').length} files; by the sidebar: ${Math.round(panel / 1024)} KB in ${filesOf('src/panel.ts').length} files`)
  // Orca takes 1 MiB for one transpiled file.
  assert.ok(page < 1024 * 1024 && panel < 1024 * 1024)
})

test('ends', () => kit?.close())
