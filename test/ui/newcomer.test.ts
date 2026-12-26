// What somebody sees who has just installed the plugin: nothing yet, or one or two bots and projects.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import type { Layout, Theme } from '../../src/protocol.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import { dayOf, timeline, TODAY } from './days.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'
import { fixtureOf, type FixtureName, type World } from './worlds.ts'

const LAYOUTS = Object.keys(words.layouts) as Layout[]
const THEMES = Object.keys(words.themes) as Theme[]
const kit = await Kit.start()
const LANGUAGES = ['zh', 'en'] as const

const textOf = async (look: Look, query: string): Promise<string> => {
  const { page } = await kit!.open(look)
  const text = await page.run((q) => document.querySelector<HTMLElement>(q)!.innerText, query)
  assert.deepEqual(page.errors, [])
  await page.close()
  return text
}

describe('one or two of everything, in the picture of all bots', () => {
  const few: FixtureName[] = ['new01', 'new02', 'new11', 'new12', 'new21', 'new22', 'apart', 'apart2']
  for (const size of [[700, 760], [1280, 720], [1440, 900]] as [number, number][]) {
    drawn(`at ${size[0]} px all of it is in view at once, near the top, and nothing lies on anything else`, async () => {
      if (!kit) return
      const bad: string[] = []
      const looks = few.flatMap((fixture) => LAYOUTS.flatMap((layout, i) => LANGUAGES.map((language, k) => ({ fixture, view: 'all' as const, size, englishNames: language === 'en', dark: k === 1, settings: { layout, language, theme: THEMES[(i + k) % 6]! } }))))
      await inParallel(looks, async (look) => {
        const name = `${look.fixture} ${look.settings.layout} ${look.settings.theme} ${look.settings.language}`
        const problems = await kit.check(look)
        const { page } = await kit.open(look)
        const out = await page.run(() =>
          Array.from(document.querySelectorAll<HTMLElement>('#stage :is([data-bot],[data-proj],[data-sid])')).flatMap((one) => {
            const { left, right, bottom, width } = one.getBoundingClientRect()
            return width && (left < 0 || right > innerWidth || bottom > innerHeight * 0.88) ? [`${one.dataset.key ?? one.className}: ${Math.round(left)} to ${Math.round(right)}, down to ${Math.round(bottom)}`] : []
          })
        )
        if (!(await page.run(() => document.getElementById('ov-right')!.hidden))) out.push('says that there is more to the right')
        await page.close()
        if (problems.length + out.length) bad.push(`${name}\n    ${[...problems, ...out].slice(0, 4).join('\n    ')}`)
      })
      assert.equal(bad.sort().join('\n'), '')
    })
  }
})

describe('without a bot, or with a short name', () => {
  drawn('all bots, from left to right: no heading lies on another, whatever stands below it', async () => {
    if (!kit) return
    const bad: string[] = []
    const looks = (['short11', 'short12', 'short21', 'short22'] as const).flatMap((fixture) => [681, 1024, 1280].flatMap((width) => LANGUAGES.flatMap((language) => THEMES.map((theme, i): Look => ({ fixture, view: 'all', size: [width, 720], dark: i % 2 === 1, settings: { layout: 'wires', language, theme } })))))
    await inParallel(looks, async (look) => {
      const problems = await kit.check(look)
      if (problems.length) bad.push(`${look.fixture} ${look.size![0]} ${look.settings!.language} ${look.settings!.theme}\n    ${problems.slice(0, 3).join('\n    ')}`)
    })
    assert.equal(bad.sort().join('\n'), '')
  })
  drawn('a session of no bot starts: every picture is drawn, and nothing breaks', async () => {
    if (!kit) return
    const looks = (['looseFirst', 'looseNext', 'looseShared'] as const).flatMap((fixture) => [...LAYOUTS.map((layout): Look => ({ fixture, view: 'all', settings: { layout } })), ...THEMES.map((theme): Look => ({ fixture, view: 'one', settings: { theme }, more: { lastViewed: { bot: null } } }))])
    await inParallel(looks, async (look) => {
      const { page } = await kit.open(look)
      const name = `${look.fixture} ${look.view} ${look.settings!.layout ?? look.settings!.theme}`
      assert.deepEqual(page.errors, [], name)
      assert.ok(await page.run(() => document.querySelectorAll('#stage [data-sid]').length > 0 && document.querySelectorAll('#stage svg path').length > 3), name)
      await page.close()
    })
  })
})

describe('nothing yet', () => {
  drawn('the page and the sidebar say in one sentence what to do; the sidebar has a button for the page', async () => {
    if (!kit) return
    for (const language of LANGUAGES) {
      const { emptyHint, emptyAllHint, fullPage } = wordsIn(language)
      const settings = { language }
      for (const fixture of ['empty', 'new20'] as const) for (const view of ['one', 'all'] as const) assert.ok((await textOf({ fixture, view, settings }, '#stage')).includes(fixture === 'empty' ? emptyHint : emptyAllHint), `${fixture} ${view}`)
      for (const view of ['one', 'all'] as const) for (const lastViewed of [null, { bot: null }]) {
        const text = await textOf({ fixture: 'fresh', view, settings, more: { lastViewed } }, '.page')
        assert.ok(text.includes(wordsIn(language).noSessions) && text.includes(emptyAllHint) && !text.includes(wordsIn(language).titleLoose(0, 0, true)) && !text.includes(wordsIn(language).loose), text)
      }
      for (const [fixture, hint] of [['empty', emptyHint], ['fresh', emptyAllHint], ['new01', emptyAllHint]] as const) {
        const { page } = await kit.open({ fixture, view: 'side', settings, more: { focus: { kind: 'none' } } })
        assert.ok((await page.run(() => document.getElementById('stage')!.innerText)).includes(hint), fixture)
        assert.equal(await page.run(() => document.querySelector<HTMLElement>('.ov-full')!.innerText), fullPage)
        await page.click('.ov-full')
        await page.until(() => fake.asked.some(({ name }) => name === 'open'))
        assert.deepEqual(await page.run(() => fake.asked.find(({ name }) => name === 'open')!.input), { kind: 'page', bot: null })
        await page.close()
      }
    }
  })

  drawn('sessions of no bot: no sentence about a bot called “No bot”, and none with zeros', async () => {
    if (!kit) return
    const more = timeline({ [TODAY]: dayOf(TODAY, { lines: [], near: [] }) })
    for (const language of LANGUAGES) {
      const { time, titleLoose } = wordsIn(language)
      const title = await textOf({ fixture: 'busy', view: 'one', settings: { language, view: 'timeline' }, more: { ...more, lastViewed: { bot: null } } }, '#title')
      assert.ok(title.endsWith(time.titleLooseNone('')), title)
      assert.ok(!titleLoose(0, 0, true).includes('0'))
    }
    assert.equal(await textOf({ fixture: 'new01', view: 'all', settings: { language: 'en' } }, '#title'), '1 project')
    assert.equal(await textOf({ fixture: 'new11', view: 'all', settings: { language: 'en' } }, '#title'), '1 bot, 1 project')
  })

  drawn('“every session belongs to a bot” only when it is true: not with a private project, or a hidden one with a session of no bot', async () => {
    if (!kit) return
    const world = (more: Partial<World>, bot?: string): World => ({
      bots: [{ id: 'b0', name: '纸鸢工坊' }], ...more,
      projects: [{ key: 'p0', name: 'shoreline', sessions: [{ name: '潮汐表 改版', state: 'run', bot: 'b0' }] }, { key: 'p1', name: 'lantern-notes', sessions: [{ name: '首页 加载慢', state: 'run', ...(bot ? { bot } : {}) }] }]
    })
    const hidden = [{ kind: 'hidden' as const, key: 'p1', on: true }]
    const none = (world: World): World => ({ ...world, projects: world.projects.map((project) => ({ ...project, sessions: [], empty: 1 })) })
    for (const language of LANGUAGES) for (const made of [none(world({})), none(world({ changes: hidden })), none(world({ locked: ['p1'] }))]) {
      const title = await textOf({ fixture: 'new01', view: 'one', settings: { language }, more: { ...fixtureOf(made), settings: undefined, lastViewed: { bot: null } } as Look['more'] }, '#title')
      assert.equal(title, wordsIn(language).noSessions, 'there is none that could belong to anybody')
    }
    const cases: [World, boolean][] = [[world({}, 'b0'), true], [world({ changes: hidden }, 'b0'), true], [world({ changes: hidden }), false], [world({ locked: ['p1'] }), false]]
    for (const language of LANGUAGES) for (const [made, isTrue] of cases) {
      const title = await textOf({ fixture: 'new01', view: 'one', settings: { language }, more: { ...fixtureOf(made), settings: undefined, lastViewed: { bot: null } } as Look['more'] }, '#title')
      assert.equal(title, wordsIn(language).titleLoose(0, 0, isTrue))
    }
    assert.notEqual(words.titleLoose(0, 0, true), words.titleLoose(0, 0, false))
  })

  drawn('“no bots yet” only while the list of bots is sure', async () => {
    if (!kit) return
    for (const language of LANGUAGES) for (const botsStale of [false, true]) {
      const { snapshot } = kit.fixtureOf({ fixture: 'new01', view: 'one' })
      const text = await textOf({ fixture: 'new01', view: 'one', settings: { language }, more: { snapshot: { ...snapshot, botsStale } } }, '.page')
      assert.deepEqual([text.includes(wordsIn(language).noBots), text.includes(wordsIn(language).botsOld)], [!botsStale, botsStale])
    }
  })

  drawn('without any bot the timeline says nothing of bots without work', async () => {
    if (!kit) return
    const { settings: _settings, snapshot: _snapshot, ...days } = timeline({ [TODAY]: dayOf(TODAY, { lines: [] }) })
    for (const language of LANGUAGES) {
      const text = await textOf({ fixture: 'new01', view: 'all', settings: { language, view: 'timeline' }, more: days }, '#stage')
      assert.ok(![0, 1].some((n) => text.includes(wordsIn(language).time.restBots(n, true, n > 0))) && !text.includes('tl|idle'), text)
    }
  })
})

test('ends', () => kit?.close())
