// Two languages: no Chinese character on an English page and no English word on a Chinese one, but for
// names from the data; and a page that changes language is the page that was opened in it.
import { assert, describe, test } from 'orca/testing'
import type { Layout, Settings, Side, Theme } from '../../src/protocol.ts'
import { en } from '../../src/ui/words-en.ts'
import { zh } from '../../src/ui/words-zh.ts'
import { setAtLeast, spokenIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'
import { inEnglish, type Fixture, type FixtureName } from './worlds.ts'

const THEMES = Object.keys(zh.themes) as Theme[]
const LAYOUTS = Object.keys(zh.layouts) as Layout[]
const SIDES = MAP_SIDES
const kit = await Kit.start()
type Spoken = 'zh' | 'en'
const LOCALE: Record<Spoken, string> = { zh: 'zh-Hans-CN', en: 'en-US' }

/** Everything a person sees or a screen reader says. */
const said = (page: Page) =>
  page.run(() => {
    const found = [document.title]
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) if (!walker.currentNode.parentElement!.closest('script,style')) found.push(walker.currentNode.textContent!)
    for (const one of Array.from(document.querySelectorAll('body, body *'))) {
      for (const name of ['title', 'aria-label', 'aria-description', 'alt', 'placeholder']) found.push(one.getAttribute(name) ?? '')
      for (const side of ['::before', '::after']) found.push(getComputedStyle(one, side).content.replace(/^(none|normal|"")$/, ''))
    }
    return found.map((text) => text.trim()).filter(Boolean)
  })

/** Takes the names of the data out, also where they are cut. */
function without(text: string, { snapshot, settings }: Fixture): string {
  const names = [
    ...snapshot.bots.map((one) => one.name),
    ...settings.privateProjects.map((one) => one.name),
    ...snapshot.projects.flatMap((one) =>
      one.private ? [one.name] : [one.name, ...one.workspaces.map((space) => space.name), ...[...one.active, ...one.done, ...one.unknown].map((session) => session.name)]
    )
  ].sort((a, b) => b.length - a.length)
  let rest = text
  for (const name of names) if (name.length > 2 || /[^a-z]/i.test(name)) rest = rest.replaceAll(name, '')
  if (rest.includes('…')) {
    const starts = [...new Set(names.flatMap((name) => Array.from(name, (_, n) => name.slice(0, n + 1).trimEnd())))]
    for (const start of starts.sort((a, b) => b.length - a.length)) rest = rest.replaceAll(`${start}…`, '')
  }
  // The letter that stands for a bot without a picture.
  return names.some((name) => name.slice(0, 1).toUpperCase() === rest) ? '' : rest
}
/** The other language, and in Chinese the words that are the same there; a language has its own name. */
const FOREIGN: Record<Spoken, (text: string) => boolean> = {
  en: (text) => /[\u2e80-\u9fff\uff00-\uffef]/.test(text.replace(/^中文$/, '')),
  zh: (text) => /[a-z]{2,}/i.test(text.replace(/\b(workspace|agent|Orca|Mac|Claude|Codex|Antigravity|Shift\+F10|English)\b/g, ''))
}
async function foreign(page: Page, fixture: Fixture, language: Spoken): Promise<string[]> {
  return [...new Set((await said(page)).map((text) => without(text, fixture)).filter(FOREIGN[language]))]
}

const bot = (id: string) => ({ focus: { kind: 'bot' as const, bot: id } })
const inside = { focus: { kind: 'project' as const, project: 'p-shore', bot: 'kite', session: null } }
const everywhere = (fixture: FixtureName): Look[] => [
  ...THEMES.map((theme) => ({ fixture, view: 'one' as const, settings: { theme } })),
  ...LAYOUTS.map((layout, i) => ({ fixture, view: 'all' as const, settings: { layout, theme: THEMES[i]! } })),
  ...SIDES.map((side) => ({ fixture, view: 'side' as const, settings: { side }, more: bot('kite') }))
]
const looks: Look[] = [
  ...(['busy', 'started', 'old', 'partial', 'loose', 'dutyMixed', 'long'] as const).flatMap(everywhere),
  ...(['duty', 'dutyPrivate', 'needsUnknown', 'noBots', 'noProjects', 'quiet', 'unnamed'] as const).flatMap((fixture) => everywhere(fixture).filter((_, i) => i % 3 === 0 || i < 6)),
  ...(['empty', 'failed', 'loading', 'unreadable', 'privateLost'] as const).flatMap((fixture) => (['one', 'all'] as const).map((view) => ({ fixture, view }))),
  ...SIDES.map((side) => ({ fixture: 'busy' as const, view: 'side' as const, settings: { side }, more: inside })),
  { fixture: 'busy', view: 'side', more: { focus: { kind: 'none' } } },
  { fixture: 'busy', view: 'side', more: { focus: { kind: 'private', project: 'p-vault' } } },
  { fixture: 'busy', view: 'one', lookOnly: true },
  { fixture: 'privateLost', view: 'all', lookOnly: true }
]

/** What only a press brings, one after the other on one page. */
const STEPS: { name: string; look?: Partial<Look>; press: (page: Page, name: (text: string) => string) => Promise<void> }[] = [
  {
    name: 'the gear, with a hidden project',
    press: async (page) => {
      await page.run(() => {
        fake.fixture!.snapshot.projects.find((one) => one.key === 'p-almanac')!.hidden = true
        fake.push(['snapshot'])
      })
      await page.click('[data-key="gear"]')
      await page.click('#ov-pop summary')
      await page.until(() => document.querySelector('#ov-pop [data-show]'))
    }
  },
  { name: 'the gear in another place', look: { lookOnly: true }, press: (page) => page.click('[data-key="gear"]') },
  {
    name: 'the menu of a session, given by hand, and the line after it',
    press: async (page, name) => {
      const session = `#stage [data-sid="${name('p-shore:1:首页 加载慢')}"]`
      await page.click(session, { right: true })
      await page.click('[data-act="assign:owl"]')
      await page.until(() => !document.getElementById('ov-toast')!.hidden)
      await page.click(`[data-key="b-Night Owl"]`)
      await page.click(session, { right: true })
      await page.until(() => document.querySelector('[data-act="auto"]'))
    }
  },
  {
    name: 'the projects of a bot',
    press: async (page, name) => {
      await page.click(`[data-key="b-${name('纸鸢工坊')}"]`, { right: true })
      await page.click('[data-act="duty:p-vault"]')
      await page.until(() => !document.getElementById('ov-toast')!.hidden)
    }
  },
  ...(['hide', 'pin'] as const).map((act) => ({
    name: `the line after ${act}`,
    press: async (page: Page) => {
      await page.click('#stage [data-p="almanac"]', { right: true })
      await page.click(`[data-act="${act}"]`)
      await page.until(() => !document.getElementById('ov-toast')!.hidden)
    }
  })),
  ...(['adjust', 'undo'] as const).map((failing) => ({
    name: `${failing} not stored`,
    press: async (page: Page) => {
      await page.run((which) => (fake.failing[which] = 'unavailable'), failing)
      await page.click('#stage [data-p="almanac"]', { right: true })
      await page.click('[data-act="pin"]')
      await page.until(() => !document.getElementById('ov-toast')!.hidden)
      if (failing === 'undo') await page.click('#ov-toast button')
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  })),
  {
    name: 'one bot picked among all',
    look: { view: 'all' },
    press: (page, name) => page.click(`#stage button[data-bot="${name('纸鸢工坊')}"]`)
  },
  ...LAYOUTS.map((layout) => ({
    name: `a project picked, with a bot that is only responsible, ${layout}`,
    look: { view: 'all' as const, fixture: 'dutyMixed' as const, settings: { layout } },
    press: (page: Page) => page.click('#stage button[data-proj="orchard-cms"]')
  })),
  {
    name: 'where a session is',
    look: { lookOnly: true },
    press: (page, name) => page.click(`#stage [data-sid="${name('p-shore:1:首页 加载慢')}"]`)
  },
  {
    name: 'starting over',
    press: async (page) => {
      await page.run(() => {
        fake.unreadable = true
        fake.push(['snapshot'])
      })
      await page.click('[data-reset="ask"]')
    }
  },
  {
    name: 'starting over with the adjustments',
    press: async (page) => {
      await page.run(() => {
        Object.assign(fake.fixture!.snapshot, { adjustmentsMissing: true, botsStale: true })
        fake.fixture!.snapshot.starts.discovered = 2
        fake.push(['snapshot'])
      })
      await page.click('#key [data-reset="ask"]')
    }
  },
  {
    name: 'settings another place cannot read',
    look: { lookOnly: true },
    press: async (page) => {
      await page.run(() => {
        fake.unreadable = true
        fake.push(['snapshot'])
      })
      await page.until(() => document.querySelector('.ov-state'))
    }
  }
]

for (const language of ['en', 'zh'] as const) {
  describe(language === 'en' ? 'English: no Chinese character, but in names' : 'Chinese: no English word, but in names', () => {
    for (const englishNames of [language === 'en', language !== 'en']) {
      const mixed = englishNames !== (language === 'en')
      drawn(mixed ? 'names in the other language' : 'every look, names in the same language', async () => {
        if (!kit) return
        const bad: string[] = []
        await inParallel(mixed ? [...everywhere('busy'), ...everywhere('long')] : looks, async (look) => {
          const { page, fixture } = await kit.open({ ...look, englishNames, locale: LOCALE[language] })
          const found = await foreign(page, fixture, language)
          if (found.length || page.errors.length) bad.push(`${JSON.stringify(look)}\n    ${[...page.errors, ...found].slice(0, 5).join('\n    ')}`)
          await page.close()
        })
        assert.equal(bad.sort().join('\n'), '')
      })
    }
    drawn('what a press brings', async () => {
      if (!kit) return
      const bad: string[] = []
      await inParallel(STEPS, async ({ name, look, press }) => {
        const englishNames = language === 'zh'
        const { page, fixture } = await kit.open({ fixture: 'busy', view: 'one', ...look, englishNames, locale: LOCALE[language] })
        await press(page, englishNames ? inEnglish : (text) => text)
        const found = await foreign(page, fixture, language)
        if (found.length || page.errors.length) bad.push(`${name}\n    ${[...page.errors, ...found].join('\n    ')}`)
        await page.close()
      })
      assert.equal(bad.sort().join('\n'), '')
    })
  })
}

describe('changing the language', () => {
  drawn('without a reload: every word is the one of a page opened in it', async () => {
    if (!kit) return
    const bad: string[] = []
    const some: Look[] = [...everywhere('busy'), ...everywhere('loose').slice(0, 11), ...everywhere('dutyMixed').slice(6)]
    await inParallel(some, async (look) => {
      for (const [from, to] of [['zh', 'en'], ['en', 'zh']] as const) {
        const { page } = await kit.open({ ...look, locale: LOCALE[from] })
        await page.run((language) => {
          fake.fixture!.settings.language = language
          fake.push(['settings'])
        }, to)
        await page.until((lang) => document.documentElement.lang === lang, to === 'en' ? 'en' : 'zh-CN')
        const fresh = await kit.open({ ...look, locale: LOCALE[from], settings: { ...look.settings, language: to } })
        // The second page may open in the next minute.
        const [now, then] = [await said(page), await said(fresh.page)].map((texts) => texts.map((text) => text.replace(/\d\d:\d\d/, '00:00'))) as [string[], string[]]
        const extra = now.filter((text) => !then.includes(text))
        if (extra.length || now.length !== then.length) bad.push(`${JSON.stringify(look)} ${to}: ${now.length} and ${then.length}, ${extra.slice(0, 4).join(' | ')}`)
        await Promise.all([page.close(), fresh.page.close()])
      }
    })
    assert.equal(bad.sort().join('\n'), '')
  })
  drawn('what was unfolded stays, and so does the place on the page, also without a bot', async () => {
    if (!kit) return
    for (const look of [{ view: 'one' }, { view: 'one', settings: { theme: 'workshop' } }, { view: 'all', settings: { layout: 'metro' } }, { view: 'all', settings: { layout: 'wires' } }] as const) {
      const { page } = await kit.open({ fixture: 'loose', ...look, size: [680, 420] })
      const fold = await page.run((loose) => {
        const folds = Array.from(document.querySelectorAll<HTMLElement>('#stage [data-old]'))
        const found = folds.find((one) => one.dataset.old!.split('|').includes(loose)) ?? folds[0]!
        found.click()
        return found.dataset.old!
      }, zh.loose)
      await page.run(() => document.scrollingElement!.scrollTo(0, 90))
      const before = await page.run(() => document.scrollingElement!.scrollTop)
      await page.run(() => {
        fake.fixture!.settings.language = 'en'
        fake.push(['settings'])
      })
      await page.until(() => document.documentElement.lang === 'en')
      const now = await page.run((key) => ({
        open: document.querySelector(`#stage [data-old="${CSS.escape(key)}"]`)?.getAttribute('aria-expanded'),
        top: document.scrollingElement!.scrollTop
      }), fold.split('|').map((part) => (part === zh.loose ? en.loose : part)).join('|'))
      assert.deepEqual([now.open, now.top > 0], ['true', before > 0], `${JSON.stringify(look)} ${fold}`)
      assert.ok(before > 0)
      await page.close()
    }
  })
  drawn('in the gear: at once, the focus stays, the line at the bottom changes too, and it is stored', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'one' })
    await page.click('#stage [data-p="almanac"]', { right: true })
    await page.click('[data-act="hide"]')
    await page.until((text) => document.getElementById('ov-toast')!.innerText.includes(text), zh.undo)
    await page.click('[data-key="gear"]')
    await page.click('[data-set="language:en"]')
    await page.until(() => document.documentElement.lang === 'en')
    const now = await page.run(() => ({
      toast: document.getElementById('ov-toast')!.innerText.split('\n').map((one) => one.trim()).filter(Boolean),
      gear: document.getElementById('ov-pop')!.getAttribute('aria-label'),
      focus: (document.activeElement as HTMLElement).dataset.key,
      pressed: Array.from(document.querySelectorAll<HTMLElement>('.ov-language [aria-pressed="true"]')).map((one) => one.innerText),
      asked: fake.asked.filter((one) => one.name === 'setSettings').map((one) => one.input)
    }))
    assert.deepEqual(now, { toast: [en.adjusted('hide', 'almanac'), en.undo], gear: en.settings, focus: 'set-language-en', pressed: ['English'], asked: [{ patch: { language: 'en' } }] })
    await page.click('#ov-toast button')
    await page.until(() => document.querySelector('#stage [data-p="almanac"]'))
    await page.close()
  })
  drawn('the page tells the worker what Orca speaks, whatever was chosen', async () => {
    if (!kit) return
    for (const view of ['one', 'side'] as const) {
      const { page } = await kit.open({ fixture: 'busy', view, locale: 'zh-TW', settings: { language: 'en' }, more: bot('kite') })
      assert.equal(await page.run(() => (fake.asked.find((one) => one.name === 'hello')!.input as { locale: string }).locale), 'zh')
      assert.equal(await page.run(() => document.documentElement.lang), 'en')
      await page.close()
    }
  })
  drawn('settings from a worker that knows no language yet follow Orca', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'one', locale: 'de', settings: { language: undefined } as unknown as Partial<Settings> })
    assert.ok((await said(page)).includes(en.tabOne))
    await page.close()
  })
})

describe('the words themselves', () => {
  test('any Chinese is Chinese, everything else is English', () => {
    assert.deepEqual(['zh', 'zh-CN', 'zh-Hant-TW', 'ZH-hk', 'en-GB', 'ja', 'zha', '', undefined].map(spokenIn), ['zh', 'zh', 'zh', 'zh', 'en', 'en', 'en', 'en', 'en'])
  })
  test('one is singular; more, none, unknown and "at least" are plural', () => {
    assert.deepEqual([0, 1, 2, '?' as const].map((n) => en.sessions(n)), ['0 sessions', '1 session', '2 sessions', '? sessions'])
    assert.deepEqual([1, 2].map((n) => en.stopped(n)), ['1 needs you', '2 need you'])
    assert.equal(en.sessionsOf(1, 1), '1 of 1 session')
    assert.equal(en.titleBot('Moss', 1, 1), 'Moss: 1 session in 1 project')
    assert.equal(en.titleLoose(2, 3, true), '3 sessions with no bot, in 2 projects')
    assert.equal(en.titleAll(1, 2, 0), '1 bot, 2 projects')
    assert.deepEqual([1, 3].map((n) => en.decide(n)), ['1 item for you', '3 items for you'])
    assert.deepEqual([en.waiting(2), en.waitingAll(2), en.glance.forYou(2)], ['2 for you', '2 for you', '2 for you'])
    // In Orca an item that is "Waiting" waits for something else, such as a review.
    for (const { decide, waiting, waitingAll, glance, time } of [en, zh]) {
      const said = [decide(2), waiting(2), waitingAll(2), glance.forYou(2), glance.nothing, glance.moreItems(2), time.keyItem, time.onlyCount('2'), glance.onlyPrivate(1, true), glance.cannotShow(1, true), time.closedByYou(1), time.itemsUnread(2), time.since('9:00', '3 h', true), time.since('9:00', '3 h', false), time.sources.items]
      assert.ok(!said.some((each) => /wait|等待/i.test(each)), said.join('; '))
    }
    setAtLeast(true)
    assert.deepEqual([en.sessions(1), en.sessions('?'), en.folded(en.state.done, 3)], ['1+ sessions', '? sessions', '3+ done'])
    setAtLeast(false)
  })
  drawn('a bot picked is responsible for the project, not the other way round', async () => {
    if (!kit) return
    const say = async (pick: string) => {
      const { page } = await kit.open({ fixture: 'dutyMixed', view: 'all', englishNames: true, locale: 'en' })
      await page.click(`#stage button[${pick}]`)
      const text = await page.run(() => document.querySelector<HTMLElement>('.ol-k p')!.innerText)
      await page.close()
      return text
    }
    assert.match(await say('data-bot="Kite Workshop"'), /^Kite Workshop: .*responsible for compass/)
    assert.match(await say('data-proj="orchard-cms"'), /^orchard-cms: Ember \(responsible\), 2 with no bot$/)
  })
  test('joined to a sentence, it goes on in small letters', () => {
    assert.equal(en.why('compass', 0, 0, true, en.noneOfIt(1)), 'compass: responsible, by your choice, no sessions of this bot yet, 1 in the project')
    assert.equal(en.why('compass', 2, 0, false), 'compass: 2 by Orca’s record')
  })
  test('times', () => {
    const at = new Date(2027, 0, 5, 9, 4)
    assert.deepEqual([en.readAt(at), zh.readAt(at)], ['Data from 5 Jan, 09:04', '1 月 5 日 09:04 的数据'])
    assert.deepEqual([0.5, 1, 47.9, 48].map((hours) => en.ago(hours)), ['just now', '1 h ago', '47 h ago', '2 days ago'])
    assert.deepEqual([en.old(0), en.old(5), zh.old(5)], ['Data from 1 min ago', 'Data from 5 min ago', '5 分钟前的数据'])
  })
})

test('ends', () => kit?.close())
