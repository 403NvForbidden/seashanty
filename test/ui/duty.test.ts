// A bot that is responsible for a project without a session of its own there. Drawn in
// every theme, layout and sidebar, chosen by the menu, and taken back.
import { assert, describe, test } from 'orca/testing'
import type { Layout, Side, Theme } from '../../src/protocol.ts'
import type { Change } from '../../src/types.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'
import { busy, fixtureOf, overviewOf } from './worlds.ts'

const THEMES = Object.keys(words.themes) as Theme[]
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const SIDES = MAP_SIDES
const kit = await Kit.start()
type Named = { name: string; look: Look }

/**
 * The hub draws the line of a bot with a session along the top edge of a folder with one workspace,
 * when two bots share it. It did so before there were thin lines.
 */
const known = (look: Look, problem: string) =>
  look.settings?.layout === 'hub' && look.settings.theme === 'folder' && problem.startsWith('line through a picture: p-compass')

async function good(looks: Named[], wait = 0): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  await inParallel(looks, async ({ name, look }) => {
    const problems = (await kit.check(look, wait).catch((error: Error) => [error.message])).filter((problem) => !known(look, problem))
    if (problems.length) bad.push(`${name}\n    ${problems.slice(0, 5).join('\n    ')}`)
  })
  assert.equal(bad.sort().join('\n'), '')
}
const PAGES = ['duty', 'dutyPrivate'] as const
const one = (theme: Theme, fixture: Look['fixture'], more: Partial<Look> = {}): Named => ({
  name: `${theme} ${fixture} ${more.size?.[0] ?? ''}`,
  look: { fixture, view: 'one', ...more, settings: { theme, ...more.settings } }
})
const side = (id: Side, theme: Theme, bot: string, more: Partial<Look> = {}): Named => ({
  name: `${theme} ${id} ${bot} ${more.size?.[0] ?? ''}`,
  look: { fixture: 'duty', view: 'side', more: { focus: { kind: 'bot', bot } }, ...more, settings: { side: id, theme, ...more.settings } }
})

describe('every look, with 0 sessions', () => {
  drawn('each theme from 300 to 1600 px', () =>
    good(THEMES.flatMap((theme) => PAGES.flatMap((fixture) => [300, 390, 680, 1060, 1600].map((width) => one(theme, fixture, { size: [width, 760] }))))))
  drawn('dark, with motion on: it comes in, and then nothing moves', () =>
    good(
      [
        ...THEMES.flatMap((theme) => PAGES.map((fixture) => one(theme, fixture, { dark: true, settings: { motion: 'on' } }))),
        ...THEMES.flatMap((theme) => SIDES.map((id) => side(id, theme, 'ember', { dark: true, settings: { motion: 'on' } })))
      ],
      1700
    ))
  drawn('beside projects with sessions', () => good(THEMES.flatMap((theme) => [390, 680, 1060].map((width) => one(theme, 'dutyMixed', { size: [width, 760] })))))
  drawn('each layout in each theme, wide and narrow', () =>
    good(
      THEMES.flatMap((theme) =>
        LAYOUTS.flatMap((layout) =>
          [390, 1060, 1440].map((width) => ({
            name: `${theme} ${layout} ${width}`,
            look: { fixture: 'duty' as const, view: 'all' as const, dark: width === 1060, settings: { theme, layout }, size: [width, 900] as [number, number] }
          }))
        )
      )
    ))
  drawn('each sidebar in each theme, at 300 and 460 px', () =>
    good(THEMES.flatMap((theme) => SIDES.flatMap((id) => ['ember', 'quill', 'kite'].flatMap((bot) => [300, 460].map((width) => side(id, theme, bot, { size: [width, 800] })))))))
})

/** What the picture says, the hints included, and how wide its lines are. */
const read = (page: Page) =>
  page.run(() => {
    const stage = document.getElementById('stage')!
    const tree = stage.cloneNode(true) as HTMLElement
    for (const rail of Array.from(tree.querySelectorAll('nav'))) rail.remove()
    const hints = Array.from(tree.querySelectorAll('[title],[aria-label]')).map((each) => `${each.getAttribute('title')} ${each.getAttribute('aria-label')}`)
    const svg = Array.from(stage.querySelectorAll<SVGSVGElement>('svg')).filter((each) => !each.closest('nav,button') && each.getBoundingClientRect().height > 200)
    const ground = getComputedStyle(document.body).backgroundColor
    // Not the plug at the end of a line, nor what wipes a line out behind a faded picture.
    const isLine = (path: Element) => !path.closest('.soft') && getComputedStyle(path).fill === 'none' && getComputedStyle(path).stroke !== ground
    const widths = svg.flatMap((each) => Array.from(each.querySelectorAll('path')).filter(isLine).map((path) => parseFloat(getComputedStyle(path).strokeWidth)))
    return { text: `${tree.textContent}`, hints: hints.join(' '), widths, title: document.getElementById('title')!.innerText }
  })

describe('what it says', () => {
  drawn('one bot: one thin line, the name, the sentence, no 做完 0 个', async () => {
    if (!kit) return
    await inParallel(THEMES, async (theme) => {
      const { page } = await kit.open(one(theme, 'duty').look)
      const { text, hints, widths, title } = await read(page)
      assert.ok(text.includes('orchard-cms') && text.includes('还没有它的会话，项目共 2 个'), `${theme}: ${text}`)
      assert.ok(!/做完|未知|0 个/.test(text), `${theme}: ${text}`)
      assert.ok(hints.includes('你选的负责'), theme)
      assert.deepEqual(widths, [1.5], theme)
      assert.equal(title, '小火负责 1 个项目')
      await page.close()
    })
  })
  drawn('private: the lock, the name and the total', async () => {
    if (!kit) return
    await inParallel(THEMES, async (theme) => {
      const { page } = await kit.open(one(theme, 'dutyPrivate').look)
      const { widths } = await read(page)
      const said = await page.run(() => {
        const project = document.querySelector<HTMLElement>('#stage [data-p="vault"]')!
        const hints = [project, ...Array.from(project.querySelectorAll('[title],[aria-label]'))].map((each) => `${each.getAttribute('title') ?? ''} ${each.getAttribute('aria-label') ?? ''}`)
        return `${project.textContent} ${hints.join(' ')}`
      })
      assert.ok(said.includes('vault') && said.includes('3 个会话'), `${theme}: ${said}`)
      assert.ok(!/还没有它的会话|workspace|停下|在跑|没挂|归|做完|Claude/.test(said), `${theme}: ${said}`)
      assert.deepEqual(widths, [1.5], theme)
      await page.close()
    })
  })
  drawn('the sidebar: the bot, the line and the project; the rest is in the hint', async () => {
    if (!kit) return
    await inParallel(SIDES.filter((id) => id !== 'tree').flatMap((id) => [[id, 'ember', 'orchard-cms', '还没有它的会话，项目共 2 个'], [id, 'quill', 'vault', '3 个会话']] as const), async ([id, bot, project, hint]) => {
      const { page } = await kit.open(side(id, 'console', bot).look)
      const { text, hints, widths } = await read(page)
      assert.ok(text.includes(project) && !text.includes('会话'), `${id}: ${text}`)
      assert.ok(hints.includes(`${project}：你选的负责，${hint}`), `${id}: ${hints}`)
      assert.deepEqual(widths, [1.5], id)
      await page.close()
    })
  })
  drawn('the sidebar at a glance: the project and that it is responsible, or the lock with its total', async () => {
    if (!kit) return
    await inParallel([['ember', 'orchard-cms', words.glance.duty], ['quill', 'vault', words.sessions(3)]] as const, async ([bot, project, says]) => {
      const { page } = await kit.open(side('tree', 'console', bot).look)
      const { text, hints } = await read(page)
      assert.ok(text.includes(`${project}${says}`), text)
      if (bot === 'ember') assert.ok(hints.includes(`${project}：你选的负责，还没有它的会话，项目共 2 个`), hints)
      await page.close()
    })
  })
  drawn('all bots: a line for each, the bot counts, and nobody is said to have 0 sessions', async () => {
    if (!kit) return
    await inParallel(LAYOUTS, async (layout) => {
      const { page } = await kit.open({ fixture: 'duty', view: 'all', settings: { layout } })
      const { text, hints, title } = await read(page)
      assert.ok(/compass[^]*2 个机器人/.test(text) && title.includes('3 个项目是共用的'), layout)
      assert.ok(!/(^|\D)0 个/.test(text + hints), `${layout}: ${/.{12}(^|\D)0 个.{8}/.exec(text + hints)?.[0]}`)
      assert.ok(await page.run(() => !document.getElementById('stage')!.innerText.includes('还没挂项目的机器人')), layout)
      await page.close()
    })
  })
  drawn('a responsible bot that has sessions there looks as before, pixel for pixel', async () => {
    if (!kit) return
    const looks: Look[] = [
      ...THEMES.map((theme) => ({ fixture: 'busy' as const, view: 'one' as const, settings: { theme } })),
      ...LAYOUTS.map((layout, i) => ({ fixture: 'busy' as const, view: 'all' as const, settings: { layout, theme: THEMES[i]! } })),
      ...SIDES.map((id) => ({ fixture: 'busy' as const, view: 'side' as const, settings: { side: id }, more: { focus: { kind: 'bot' as const, bot: 'kite' } } }))
    ]
    const shot = async (look: Look) => {
      const { page } = await kit.open(look)
      // The minute in the foot may change in between.
      await page.run(() => (document.getElementById('key')!.style.visibility = 'hidden'))
      const picture = await page.shot()
      await page.close()
      return Array.from(picture).join()
    }
    await inParallel(looks, async (look) => {
      const [before, after] = await Promise.all([shot(look), shot({ ...look, fixture: 'dutyWithSessions' })])
      assert.ok(before === after, JSON.stringify(look))
    }, 4)
  })
})

describe('choosing', () => {
  const EMPTY = { lastViewed: { bot: 'ember' } }
  const asked = (page: Page) => page.run(() => fake.asked.filter((each) => each.name === 'adjust').map((each) => each.input))
  const items = (page: Page) =>
    page.run(() => Array.from(document.querySelectorAll('#ov-menu [role=menuitemcheckbox]')).map((each) => `${each.getAttribute('aria-checked')} ${(each as HTMLElement).innerText}`))
  function pressing(name: string, look: Partial<Look>, work: (page: Page) => Promise<void>): void {
    drawn(name, async () => {
      if (!kit) return
      const { page } = await kit.open({ fixture: 'busy', view: 'one', ...look })
      await work(page)
      assert.deepEqual(page.errors, [])
      await page.close()
    })
  }

  for (const theme of THEMES) {
    pressing(`「挂项目」 in ${theme}, then undo`, { more: EMPTY, settings: { theme } }, async (page) => {
      await page.click('[data-hang]')
      assert.ok((await items(page)).includes('false vault') && (await items(page)).length === 6)
      await page.click('[data-act="duty:p-orchard"]')
      await page.until(() => document.querySelector('#stage [data-p="orchard-cms"]'))
      assert.deepEqual(await asked(page), [{ op: 'duty', key: 'p-orchard', bot: 'ember' }])
      assert.ok(await page.run(() => document.getElementById('ov-toast')!.innerText.includes('已让 小火 负责 orchard-cms')))
      await page.click('#ov-toast button')
      await page.until(() => document.querySelector('[data-hang]'))
    })
  }
  for (const id of SIDES) {
    pressing(`「挂项目」 in the sidebar ${id}, by keyboard, then off again`, { view: 'side', settings: { side: id }, more: { focus: { kind: 'bot', bot: 'ember' } } }, async (page) => {
      await page.run(() => document.querySelector<HTMLElement>('[data-hang]')!.focus())
      await page.press('F10', { shift: true })
      await page.run(() => document.querySelector<HTMLElement>('[data-act="duty:p-vault"]')!.click())
      await page.until(() => document.querySelector('#stage [data-p="vault"]'))
      await page.run(() => document.querySelector<HTMLElement>('#stage [data-bot]')!.focus())
      await page.press('F10', { shift: true })
      assert.deepEqual((await items(page)).filter((item) => item.startsWith('true')), ['true vault'])
      await page.click('[data-act="offDuty:p-vault"]')
      await page.until(() => document.querySelector('[data-hang]'))
      assert.ok(await page.run(() => document.getElementById('ov-toast')!.innerText.includes('小火 不再负责 vault')))
    })
  }
  pressing('right click and 「⋯」 on a bot in the list, and on its picture', {}, async (page) => {
    await page.click('[data-key="b-青苔"]', { right: true })
    assert.equal((await items(page)).length, 6)
    await page.press('Escape')
    await page.click('.ck-root', { right: true })
    assert.ok(await page.run(() => document.querySelector('#ov-menu h2')!.textContent === '纸鸢工坊 负责的项目'))
    await page.press('Escape')
    await page.hover('[data-key="b-青苔"]')
    await page.click('#ov-more')
    await page.click('[data-act="duty:p-shore"]')
    await page.until(() => fake.asked.some((each) => each.name === 'adjust'))
    assert.deepEqual(await asked(page), [{ op: 'duty', key: 'p-shore', bot: 'moss' }])
  })
  drawn('a project that is gone from Orca: the menu lists it, with its lock, and it can be taken away', async () => {
    if (!kit) return
    const gone = (key: string): Change => ({ kind: 'duty', key, botId: 'moss', on: true })
    const world = { ...busy, changes: [gone('p-lost'), gone('p-shut'), { ...gone('p-other'), botId: 'kite' } as Change] }
    const state = overviewOf(world)
    const more = fixtureOf(world, {}, { ...state, config: { ...state.config, privateProjects: [...state.config.privateProjects, { key: 'p-shut', name: 'shut' }] } })
    await inParallel(['zh-CN', 'en'], async (locale) => {
      const T = wordsIn(locale === 'en' ? 'en' : 'zh')
      const { page } = await kit.open({ fixture: 'busy', view: 'one', locale, more })
      await page.click('[data-key="b-青苔"]', { right: true })
      assert.deepEqual((await items(page)).filter((item) => item.startsWith('true')), Array(2).fill(`true ${T.time.goneProject}`))
      assert.deepEqual(await page.run(() => ['lost', 'shut'].map((one) => document.querySelector(`[data-act="offDuty:p-${one}"] svg`) !== null)), [false, true])
      await page.click('[data-act="offDuty:p-lost"]')
      await page.until(() => fake.asked.some((each) => each.name === 'adjust'))
      assert.deepEqual(await asked(page), [{ op: 'offDuty', key: 'p-lost', bot: 'moss' }])
      await page.until((text) => document.getElementById('ov-toast')!.innerText.includes(text), T.adjusted('offDuty', T.goneDuty, '青苔'))
      assert.deepEqual(page.errors, [])
      await page.close()
    })
  })
  pressing('sessions without a bot have no such menu', {}, async (page) => {
    await page.click(`[data-key="b-${words.loose}"]`, { right: true })
    assert.ok(await page.run(() => document.getElementById('ov-menu')!.hidden))
  })
  pressing('on the page of all bots, a bot with only a thin line can be picked', { fixture: 'duty', view: 'all' }, async (page) => {
    await page.click('[data-key="b-小火"]')
    assert.ok(await page.run(() => document.querySelector('.ol-k p')!.textContent === '小火：负责 orchard-cms'))
  })
  pressing('no projects: nothing to choose, so no button', { fixture: 'noProjects', more: EMPTY }, async (page) => {
    assert.ok(await page.run(() => !document.querySelector('[data-hang]') && document.getElementById('stage')!.innerText.includes('还没挂项目')))
  })
})

test('ends', () => kit?.close())
