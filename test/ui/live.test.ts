// The pages on the real worker: its requests, pushes and storage, on the made-up Orca of the
// worker's own tests. What is checked here is that the two halves fit.
import { assert, describe } from 'orca/testing'
import { LEAK, projectId, type FakeSession, type FakeWorkspace } from '../orca.ts'
import { codeOf, png } from '../png.ts'
import { apiId, botId, fresh, homeId, sessionId, start } from '../world.ts'
import { words } from '../../src/ui/words.ts'
import { findBrowser, launch, type Page } from './browser.ts'
import { drawn as inBrowser } from './only.ts'
import { canServe, serve } from './site.ts'

const spaces = (): FakeWorkspace[] => [
  { n: 1, project: 1, owner: 1, sessions: [{ n: 1, name: 'tide tables', state: 'working' }, { n: 2, name: 'old one' }] },
  { n: 2, project: 1, owner: 2, sessions: [{ n: 3, name: 'waits here', state: 'blocked' }] },
  { n: 3, project: 2, owner: 1, sessions: [{ n: 4, name: 'alone here', state: 'working' }] },
  { n: 5, project: 5, projectName: 'locked', owner: 1, sessions: [{ n: 6, name: 'secret-name', state: 'working' }] }
]

async function stage() {
  const path = findBrowser()
  if (!path || !canServe) return null
  const world = await fresh()
  world.now = Date.now()
  world.spaces = spaces()
  for (const space of world.spaces) for (const session of space.sessions ?? []) session.at = world.now - 60_000
  world.needsYou = { [botId(1)]: 4 }
  world.storage.set('settings', { privateProjects: [{ key: projectId(5), name: 'locked' }], motion: 'off' })
  const orca = await start(world)
  const browser = launch(path)
  let from = 'page'
  const site = await serve({}, (name, input) => orca.worker.request(name as never, input as never, { panel: from } as never))
  const pages: Page[] = []
  let told = orca.worker.posts.length
  return {
    world,
    orca,
    async open(kind: 'page' | 'panel', where: string | null = null): Promise<Page> {
      from = kind
      const page = await browser.open(1060, 760)
      await page.goto(site.url(kind, 'none'))
      if (where) await page.run((id) => fake.move(id), where)
      pages.push(page)
      return page
    },
    /** What Orca does by itself: brings the worker's pushes to every open page. */
    async deliver(): Promise<void> {
      for (const post of orca.worker.posts.slice(told)) {
        for (const page of pages) await page.run((event, payload) => fake.emit(event, payload), post.event, post.payload)
      }
      told = orca.worker.posts.length
    },
    async close(): Promise<void> {
      for (const page of pages) assert.deepEqual(page.errors, [])
      browser.close()
      site.close()
    }
  }
}
const says = (page: Page, text: string) => page.until((wanted) => document.body.innerText.includes(wanted), text)

const FACE = '#stage :is(.ck-root .ck-av,.sc-face) img'
/** What the bot in view looks like: `svg`, `letter`, or the colour of an upload. */
const drawn = (each: Page) =>
  each.run(async (face) => {
    const src = document.querySelector<HTMLImageElement>(face)?.src
    if (!src) return 'nothing'
    if (src.startsWith('data:image/svg')) return decodeURIComponent(src).includes('<text') ? 'letter' : 'svg'
    const image = new Image()
    image.src = src
    await image.decode()
    const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!
    pen.drawImage(image, 0, 0, 1, 1)
    const [r, g, b] = pen.getImageData(0, 0, 1, 1).data
    return r! > 150 ? 'red' : g! > 150 ? 'green' : b! > 150 ? 'blue' : 'other'
  }, FACE)

describe('on the real worker', () => {
  inBrowser('the page: draws, opens, adjusts and remembers; nothing leaks', async () => {
    const on = await stage()
    if (!on) return
    const page = await on.open('page')
    await says(page, 'tide tables')
    await says(page, '4')
    assert.equal(await page.run(() => document.querySelector('#stage img')?.getAttribute('src')?.slice(0, 18)), 'data:image/svg+xml')

    await page.click(`#stage [data-sid="${sessionId(1)}"]`)
    for (let i = 0; i < 100 && on.orca.host.callsOf('terminal.focus').length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(on.orca.host.callsOf('terminal.focus').length, 1)

    await page.click(`#stage [data-sid="${sessionId(1)}"]`, { right: true })
    await page.click(`[data-act="assign:${botId(2)}"]`)
    await page.until((id) => !document.querySelector(`#stage [data-sid="${id}"]`), sessionId(1))
    await page.click('#ov-toast button')
    await page.until((id) => document.querySelector(`#stage [data-sid="${id}"]`), sessionId(1))

    await page.click('[data-key="gear"]')
    await page.click('[data-set="theme:sea"]')
    await page.until(() => document.body.classList.contains('th-sea'))
    for (let i = 0; i < 100 && !JSON.stringify(on.world.storage.get('settings')).includes('sea'); i++) await new Promise((resolve) => setTimeout(resolve, 20))

    const again = await on.open('page')
    await says(again, 'tide tables')
    await again.until(() => document.body.classList.contains('th-sea'))
    const html = await again.run(() => document.documentElement.outerHTML)
    assert.ok(!html.includes(LEAK) && !html.includes('secret-name'))
    await on.close()
  })

  inBrowser('a session that starts is lit within the next read, on the page that is open', async () => {
    const on = await stage()
    if (!on) return
    const page = await on.open('page')
    await says(page, 'tide tables')
    await on.orca.wait(11)
    on.world.spaces[2]!.sessions!.push({ n: 9, name: 'brand new', state: 'working', at: on.world.now })
    await on.orca.wait(11)
    await on.deliver()
    await says(page, 'brand new')
    await says(page, words.justStarted(1))
    await on.close()
  })

  inBrowser('a session that has no name yet is lit with its agent, then gets its name, and lights once', async () => {
    const on = await stage()
    if (!on) return
    const page = await on.open('page')
    await says(page, 'tide tables')
    await on.orca.wait(11)
    const session: FakeSession = { n: 9, name: 'brand new', state: 'working', at: on.world.now, lacks: ['conversationName'] }
    on.world.spaces[2]!.sessions!.push(session)
    await on.orca.wait(11)
    await on.deliver()
    const nameOf = (id: string) => document.querySelector<HTMLElement>(`#stage [data-sid="${id}"]`)?.innerText ?? ''
    await page.until((id) => document.querySelector(`#stage [data-sid="${id}"][data-kind="fresh"]`), sessionId(9))
    assert.ok((await page.run(nameOf, sessionId(9))).includes('Claude'))
    const from = Date.now()
    delete session.lacks
    await on.orca.wait(11)
    await on.deliver()
    await says(page, 'brand new')
    await page.until((id) => !document.querySelector(`#stage [data-sid="${id}"][data-kind="fresh"]`), sessionId(9))
    assert.ok(Date.now() - from < 9000, 'still the first 8 s')
    await on.close()
  })

  inBrowser('a new picture and a new name show by themselves, in the page and in the sidebar', async () => {
    const on = await stage()
    if (!on) return
    const page = await on.open('page')
    const side = await on.open('panel', homeId(1))
    const both = async (wanted: string) => {
      for (const each of [page, side]) {
        let seen = ''
        for (let i = 0; i < 200 && (seen = await drawn(each)) !== wanted; i++) await new Promise((resolve) => setTimeout(resolve, 20))
        assert.equal(seen, wanted)
      }
    }
    /** The homes are read once a minute while a page is open. */
    const minute = async () => {
      await on.orca.watch(61, 'page', 'panel')
      await on.deliver()
    }
    await both('svg')
    await on.world.upload(1, png({ ground: [200, 40, 40, 255] }))
    await minute()
    await both('red')
    await on.world.upload(1, png({ ground: [30, 180, 60, 255] }))
    await minute()
    await both('green')
    await on.world.writeBotFile(1, 'mascot:Z1')
    await minute()
    await both('svg')
    await on.world.upload(1, png({ ground: [30, 60, 200, 255] }))
    await minute()
    await both('blue')
    await on.world.upload(1, png({ side: 100 }))
    await minute()
    await both('letter')

    const letter = (each: Page) => each.run((face) => decodeURIComponent(document.querySelector<HTMLImageElement>(face)!.src).match(/>([^<]*)<\/text>/)?.[1], FACE)
    on.world.bots[0]!.name = 'Zebra'
    await minute()
    for (const each of [page, side]) {
      await each.until(() => document.getElementById('stage')!.innerText.includes('Zebra'))
      assert.equal(await letter(each), 'Z')
    }
    await on.close()
  })

  inBrowser('orders in which Orca can write: the code first, and two pictures in a row; never a letter between', async () => {
    const on = await stage()
    if (!on) return
    const [red, green, blue] = [png({ ground: [200, 40, 40, 255] }), png({ ground: [30, 180, 60, 255] }), png({ ground: [30, 60, 200, 255] })]
    await on.world.upload(1, red)
    const pages = [await on.open('page'), await on.open('panel', homeId(1))]
    /** Pushes go on arriving, as in Orca. */
    const all = async (wanted: string) => {
      for (let i = 0; i < 150; i++) {
        await on.deliver()
        if ((await Promise.all(pages.map(drawn))).every((seen) => seen === wanted)) return
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      assert.deepEqual(await Promise.all(pages.map(drawn)), pages.map(() => wanted))
    }
    await on.orca.watch(61, 'page', 'panel')
    await all('red')
    // Every letter that is ever drawn from here on.
    for (const page of pages) {
      await page.run((face) => {
        const letters: string[] = (Object.assign(window, { letters: [] as string[] }).letters)
        new MutationObserver(() => {
          const src = document.querySelector<HTMLImageElement>(face)?.src ?? ''
          if (src.includes('text')) letters.push(src)
        }).observe(document.getElementById('stage')!, { childList: true, subtree: true })
      }, FACE)
    }

    // bot.json has the new code, the file is still the old one.
    await on.world.writeBotFile(1, `upload:${codeOf(green)}`)
    await on.orca.watch(61, 'page', 'panel')
    await on.deliver()
    await new Promise((resolve) => setTimeout(resolve, 500))
    assert.deepEqual(await Promise.all(pages.map(drawn)), ['red', 'red'])
    await on.world.upload(1, green)
    for (const page of pages) {
      await page.run(() => {
        const now = performance.now.bind(performance)
        performance.now = () => now() + 61_000
      })
    }
    await on.orca.watch(11, 'page', 'panel')
    await all('green')

    // The page hears of one picture, and when it asks, the next one is there.
    await on.world.upload(1, red)
    await on.orca.watch(61, 'page', 'panel')
    await on.world.upload(1, blue)
    await all('blue')
    for (const page of pages) assert.deepEqual(await page.run(() => (window as unknown as { letters: string[] }).letters), [])
    await on.close()
  })

  inBrowser('the sidebar: in a bot’s chat, in a session, in the private project', async () => {
    const on = await stage()
    if (!on) return
    const page = await on.open('panel', homeId(1))
    await says(page, 'tide tables')
    await page.run((id) => fake.move(id), apiId(3))
    await page.until((id) => document.querySelector(`#stage [aria-current="true"][data-sid="${id}"]`), sessionId(4))
    await page.run((id) => fake.move(id), apiId(5))
    await page.until((label) => document.querySelector(`#stage [aria-label="${label}"]`), words.privateProject)
    assert.ok(!(await page.run(() => document.documentElement.outerHTML)).includes('locked'))
    await on.close()
  })
})
