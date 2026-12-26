// What the browser tests share: one browser and one site for a test file, and a page on a fixture.
import { buildGraph, isLive } from '../../src/ui/graph.ts'
import type { Settings } from '../../src/protocol.ts'
import { findBrowser, launch, type Browser, type Page } from './browser.ts'
import type { Fake } from './fake-host.ts'
import { spokenIn, wordsIn } from '../../src/ui/words.ts'
import { probe, type Expected } from './probe.ts'
import { canServe, OLD_NODE, serve, type Site } from './site.ts'
import { fixtures, withEnglishNames, type Fixture, type FixtureName } from './worlds.ts'

declare global {
  // In the test page only.
  // eslint-disable-next-line no-var
  var fake: Fake
}

/** The ways to draw the map in the sidebar. The timeline, which is the fourth choice there, has tests of its own. */
export const MAP_SIDES = (Object.keys(wordsIn('zh').sides) as Settings['side'][]).filter((side) => side !== 'timeline')

const browserPath = findBrowser()
/** Why nothing can be drawn here. This file does without `orca/testing`: the pictures of the README need it too. */
export const missing = !canServe ? OLD_NODE : browserPath ? null : 'no Chromium here, set PLUGIN_TEST_BROWSER to one'

export type Where = 'one' | 'all' | 'side'
export interface Look {
  fixture: FixtureName
  view: Where
  settings?: Partial<Settings>
  more?: Partial<Fixture>
  dark?: boolean
  /** Bots, projects and sessions with English names. */
  englishNames?: boolean
  /** What Orca speaks. */
  locale?: string
  size?: [width: number, height: number]
  /** For pictures: screen pixels for each pixel of the page. */
  scale?: number
  /** The full page as another place shows it, where nothing can be changed. */
  lookOnly?: boolean
}

/** A person's choice of size for each view: the page beside Orca's sidebar, the whole page, the sidebar. */
export const SIZES: Record<Where, [number, number]> = { one: [1060, 760], all: [1440, 900], side: [380, 800] }

export class Kit {
  private constructor(
    readonly browser: Browser,
    readonly site: Site,
    private readonly made: Record<string, () => Fixture>
  ) {}

  /** `null` on a computer without a browser: then nothing is drawn, and the test file says so once. */
  static async start(): Promise<Kit | null> {
    if (missing !== null || !browserPath) {
      console.log(`The drawings were NOT checked: ${missing}.`)
      return null
    }
    const made: Record<string, () => Fixture> = {}
    return new Kit(launch(browserPath), await serve(made), made)
  }

  close(): void {
    this.browser.close()
    this.site.close()
  }

  fixtureOf({ fixture, settings = {}, more = {}, englishNames = false }: Look): Fixture {
    const base = fixtures[fixture]() as Fixture
    const made = { ...base, ...more, settings: { ...base.settings, ...more.settings, ...settings } }
    return englishNames ? withEnglishNames(made) : made
  }

  /** The page before the worker has answered: it does so only after `helloMs` of the fixture. */
  async first(look: Look): Promise<Page> {
    const { page } = await this.load(look)
    await page.until(() => document.getElementById('stage') !== null)
    return page
  }
  async open(look: Look): Promise<{ page: Page; fixture: Fixture }> {
    const { page, fixture } = await this.load(look)
    return this.settled(look, page, fixture)
  }
  private async load(look: Look): Promise<{ page: Page; fixture: Fixture }> {
    const fixture = this.fixtureOf(look)
    const name = `look-${Object.keys(this.made).length}`
    this.made[name] = () => fixture
    const [width, height] = look.size ?? SIZES[look.view]
    const page = await this.browser.open(width, height, look.scale)
    await page.goto(this.site.url(look.view === 'side' ? 'panel' : look.lookOnly ? 'look-only' : 'page', name, { dark: look.dark, locale: look.locale }))
    return { page, fixture }
  }
  private async settled(look: Look, page: Page, fixture: Fixture): Promise<{ page: Page; fixture: Fixture }> {
    await page.until(() => (document.getElementById('stage')?.childElementCount ?? 0) > 0 && fake.asked.some(({ name }) => name === 'avatars' || name === 'starts'))
    if (look.view === 'all') await page.run(() => document.querySelector<HTMLElement>('[data-go="all"]')!.click())
    // Over what it says while it reads, unless that is all there is to say.
    const loading = fixture.snapshot.status === 'loading'
    await page.until(
      (view, waits, still) => document.body.dataset.view === view && (still || document.querySelector('.ov-state h2')?.textContent !== waits),
      look.view, wordsIn(spokenOf(look)).loading, loading
    )
    return { page, fixture }
  }

  /** Draws it, looks at it, and closes it. An empty list is a good page. */
  async check(look: Look, wait = 0): Promise<string[]> {
    const { page, fixture } = await this.open(look)
    try {
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
      return [...page.errors, ...(await page.run(probe, expectedOf(fixture, look.view)))]
    } finally {
      await page.close()
    }
  }
}

/** The language a look is drawn in. */
export const spokenOf = ({ settings: { language = 'follow' } = {}, locale = 'zh-CN' }: Look) => (language === 'follow' ? spokenIn(locale) : language)

export function expectedOf(fixture: Fixture, view: Where): Expected {
  const { snapshot, settings, focus, lastViewed } = fixture
  const bot = view === 'side' && focus.kind === 'bot' ? focus.bot : (lastViewed?.bot ?? null)
  const inside = focus.kind === 'project' || focus.kind === 'private' ? focus : null
  const graph = buildGraph(snapshot, { surface: view, bot, focus: view === 'side' ? inside : null, lit: new Set(), old: false, now: Date.now() })
  const live = (view === 'all' ? graph.D.ses : graph.D.view.flatMap((edge) => edge.list)).filter(isLive)
  return {
    view,
    motion: settings.motion === 'on' ? 'on' : 'off',
    live: live.map((session) => session.id),
    stopped: live.filter((session) => session.kind === 'stop').length,
    locked: graph.D.locked.map(({ p }) => p)
  }
}

/** Runs all of them, a few at a time. */
export async function inParallel<T>(jobs: readonly T[], work: (job: T) => Promise<void>, lanes = 8): Promise<void> {
  const rest = [...jobs]
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (let job = rest.shift(); job !== undefined; job = rest.shift()) await work(job)
    })
  )
}
