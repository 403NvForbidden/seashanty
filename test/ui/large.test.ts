// The size test: 15 bots, 20 projects, 40 sessions in one of them. Drawn within 1 s,
// nothing over anything else. One page at a time, so that the times mean something.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { Layout, Side, Theme } from '../../src/protocol.ts'
import { buildDay } from '../../src/timeline/day.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import { at, NOW, reads, timeline, TODAY, turns } from './days.ts'
import type { World } from './worlds.ts'
import { Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'
import { build, canServe, filesOf, OLD_NODE } from './site.ts'
import { onlyIf } from './only.ts'

const served = onlyIf(canServe ? null : OLD_NODE)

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

drawn('the large sample is drawn within 1 s', async () => {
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

drawn('nothing of it is over anything else', async () => {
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

drawn('what runs along the lines does not lay the page out again', async () => {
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

served('how much a page loads', () => {
  const sizeOf = (entry: string) => filesOf(entry).reduce((sum, path) => sum + new TextEncoder().encode(build(path)).length, 0)
  const [page, panel] = [sizeOf('src/page.ts'), sizeOf('src/panel.ts')]
  console.log(`Loaded by the page: ${Math.round(page / 1024)} KB in ${filesOf('src/page.ts').length} files; by the sidebar: ${Math.round(panel / 1024)} KB in ${filesOf('src/panel.ts').length} files`)
  // Orca takes 1 MiB for one transpiled file.
  assert.ok(page < 1024 * 1024 && panel < 1024 * 1024)
})

describe('the timeline with a full day', () => {
  // Names as long as read.ts lets them get, and as wide as in either language.
  const LONG = ['Repair the login redirect', '把整个结算流程重新梳理一遍再写测试']
  /** `live`: how many of each line go on. Without any, only the bars make a line high. */
  const full = (language: 'zh' | 'en', atOnce: number, live = 2): Look['more'] => {
    const bots = Array.from({ length: 12 }, (_, i) => ({ id: `bot-${i}`, name: `${language === 'en' ? 'Bot' : '机器人'} ${i + 1}` }))
    const states = ['stop', 'run', 'watch', 'fail'] as const
    const world: World = {
      bots,
      projects: Array.from({ length: 6 }, (_, p) => ({
        key: `p-${p}`, name: `project-${p + 1}`,
        sessions: [0, 1].flatMap((b) => Array.from({ length: atOnce }, (_, n) => ({ name: LONG[language === 'en' ? 0 : 1]!.slice(0, 24), state: n < live ? states[(p + n + b) % 4]! : ('done' as const), bot: `bot-${p * 2 + b}` })))
      }))
    }
    const lines = world.projects.flatMap((project) => project.sessions.flatMap((session, n) => turns(TODAY, `${project.key}:${n}:${session.name}`, session.bot!, project.key, session.name, [[[9, n], 90], [[13, 30 + n], 60]])))
    const day = buildDay({
      day: TODAY, now: NOW, keptSince: at(TODAY, 0), first: TODAY, lines, near: reads(TODAY, [0, 0], [15, 30]),
      bots: new Map(bots.map(({ id, name }) => [id, name])), projects: new Map(world.projects.map(({ key, name }) => [key, name]))
    })
    return { ...timeline({ [TODAY]: day }, world), lastViewed: { bot: 'bot-0' } }
  }
  const open = async (language: 'zh' | 'en', view: 'one' | 'all', width: number, atOnce: number, live = 2) => {
    const { page } = await kit!.open({ fixture: 'busy', view, size: [width, 900], settings: { language, theme: 'sea', view: 'timeline' }, more: full(language, atOnce, live) })
    await page.until(() => document.querySelector('.tl .hit') !== null)
    return page
  }

  drawn('names beside now can be read whole, on two lines when they are long; the state is in the hint', async () => {
    for (const width of [1280, 1440]) for (const language of ['zh', 'en'] as const) for (const view of ['one', 'all'] as const) {
      const page = await open(language, view, width, 2)
      const chips = await page.run(() =>
        Array.from(document.querySelectorAll<HTMLElement>('.tl-sheet .chip')).map((chip) => {
          const name = chip.querySelector('b')!
          const range = document.createRange()
          const box = name.getBoundingClientRect()
          const letters = [...name.textContent!]
          let seen = 0
          for (let i = 0; i < letters.length; i++) {
            range.setStart(name.firstChild!, i)
            range.setEnd(name.firstChild!, i + 1)
            const letter = range.getBoundingClientRect()
            if (letter.bottom <= box.bottom + 1 && letter.right <= box.right + 1) seen++
          }
          return { name: name.textContent!, seen, says: chip.title, fits: name.getBoundingClientRect().height <= chip.clientHeight }
        })
      )
      assert.ok(chips.length >= (view === 'all' ? 12 : 2), `${width} ${language} ${view}: ${chips.length}`)
      for (const { name, seen, says, fits } of chips) {
        assert.ok(seen === [...name].length && fits, `${width} ${language} ${view}: ${seen} letters of ${name}`)
        assert.ok(says.includes(name) && Object.values(wordsIn(language).state).some((state) => says.includes(state)), says)
      }
      await page.close()
    }
  })

  drawn('up to four sessions at once, a line never reaches into the next one', async () => {
    for (const width of [700, 1280, 1440]) for (const [atOnce, live] of [[3, 0], [4, 0], [5, 0], [4, 1], [4, 3]] as const) {
      const page = await open('en', 'all', width, atOnce, live)
      const over = await page.run(() => {
        const rows = Array.from(document.querySelectorAll<SVGGElement>('.tl svg.w g.x[data-p]')).map((row) => {
          const boxes = Array.from(row.querySelectorAll<SVGPathElement>('path.busy')).map((path) => [path.getBBox(), Number(path.getAttribute('stroke-width')) / 2] as const)
          return { name: row.dataset.b, top: Math.min(...boxes.map(([box, half]) => box.y - half)), bottom: Math.max(...boxes.map(([box, half]) => box.y + box.height + half)) }
        }).filter(({ top }) => Number.isFinite(top)).sort((x, y) => x.top - y.top)
        return [rows.length, ...rows.slice(1).flatMap((row, i) => (row.top < rows[i]!.bottom + 2 ? [`${rows[i]!.name} ends at ${rows[i]!.bottom}, ${row.name} begins at ${row.top}`] : []))]
      })
      assert.deepEqual(over, [12], `${width} px, ${atOnce} at once`)
      const chips = await page.run(() => {
        const all = Array.from(document.querySelectorAll<HTMLElement>('.tl-sheet .chip')).map((chip) => chip.getBoundingClientRect())
        return all.some((one, i) => all.some((other, k) => k > i && one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom))
      })
      assert.equal(chips, false, `${width} px, ${atOnce} at once: chips lie on each other`)
      await page.close()
    }
  })
})

test('ends', () => kit?.close())
