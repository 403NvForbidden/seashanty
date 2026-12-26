// The full page in a place that only shows it (host.ts): the same picture, and nothing to change.
import { assert, describe } from 'orca/testing'
import type { Layout, Theme } from '../../src/protocol.ts'
import { words } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { inParallel, Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'

const kit = await Kit.start()
function looking(name: string, look: Partial<Look>, work: (page: Page) => Promise<void>): void {
  drawn(name, async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'one', lookOnly: true, ...look })
    await work(page)
    assert.deepEqual(page.errors, [])
    await page.close()
  })
}
const count = (page: Page, query: string) => page.run((q) => document.querySelectorAll(q).length, query)
const names = (page: Page) => page.run(() => fake.asked.map((one) => one.name))
const stopped = '#stage [data-sid="p-shore:1:首页 加载慢"]'
const toast = (page: Page) => page.run(() => document.getElementById('ov-toast')!.innerText)

describe('a place that only shows the page', () => {
  drawn('the drawing is the same, but for the hints and 「挂项目」', async () => {
    if (!kit) return
    const looks: Look[] = [
      ...(Object.keys(words.themes) as Theme[]).map((theme) => ({ fixture: 'busy' as const, view: 'one' as const, settings: { theme } })),
      ...(Object.keys(words.layouts) as Layout[]).map((layout) => ({ fixture: 'busy' as const, view: 'all' as const, settings: { layout } }))
    ]
    await inParallel(looks, async (look) => {
      const [here, there] = await Promise.all(
        [false, true].map(async (lookOnly) => {
          // Wide enough for the title on one line in both: here it has one more button.
          const { page } = await kit.open({ ...look, lookOnly, size: [1240, 800] })
          const html = await page.run(() => {
            const stage = document.getElementById('stage')!.cloneNode(true) as HTMLElement
            for (const one of Array.from(stage.querySelectorAll('.ov-hang,.ov-mote'))) one.remove()
            // It comes two frames after the drawing, which one of the two pages may not have had yet.
            for (const one of Array.from(stage.querySelectorAll('.ready'))) one.classList.remove('ready')
            for (const one of Array.from(stage.querySelectorAll('*'))) for (const name of ['title', 'aria-label']) one.removeAttribute(name)
            return stage.innerHTML
          })
          assert.deepEqual(page.errors, [])
          await page.close()
          return html
        })
      )
      assert.equal(there, here, JSON.stringify(look.settings))
    })
  })
  looking('a press on a session says where it is, and opens nothing', {}, async (page) => {
    const hint = await page.run((q) => document.querySelector<HTMLElement>(q)!.title || document.querySelector<HTMLElement>(`${q} [title]`)!.title, stopped)
    assert.match(hint, /在 workspace「.+」$/)
    await page.click(stopped)
    assert.match(await toast(page), /^「首页 加载慢」在 .+ 的 workspace「.+」$/)
    assert.ok(!(await names(page)).includes('open'))
  })
  looking('those words go when the session is not on the picture any more', {}, async (page) => {
    await page.click(stopped)
    assert.ok((await toast(page)).includes('首页 加载慢'))
    await page.run(() => {
      const { projects } = fake.fixture!.snapshot
      for (const [at, project] of projects.entries()) {
        if (!project.private && project.active.some((one) => one.key === 'p-shore:1:首页 加载慢')) {
          const { key, name, sessions } = project
          projects[at] = { private: true, key, name, pinned: false, hidden: false, sessions, responsible: [] }
        }
      }
      fake.push(['snapshot'])
    })
    await page.until(() => !document.body.innerText.includes('首页 加载慢'))
  })
  looking('no menu by right click, key or 「⋯」, and no button that opens something', {}, async (page) => {
    await page.hover(stopped)
    await page.click(stopped, { right: true })
    await page.run((q) => document.querySelector<HTMLElement>(q)!.focus(), stopped)
    await page.press('F10', { shift: true })
    assert.equal(await count(page, '#ov-menu:not([hidden]),#ov-more:not([hidden]),[data-open-bot],[data-hang]'), 0)
  })
  looking('the gear has the theme, the layout, motion, light or dark and the language, and changes them', {}, async (page) => {
    await page.click('[data-set="open"]')
    const groups = await page.run(() => Array.from(document.querySelectorAll('#ov-pop .ov-g')).map((one) => one.getAttribute('aria-label')))
    assert.deepEqual(groups, [words.theme, words.layout, words.motion, words.mode, words.language])
    assert.equal(await count(page, '#ov-pop details,#ov-pop [data-show],#ov-pop [data-private],#ov-pop [data-main]'), 0)
    assert.ok((await page.run(() => document.getElementById('ov-pop')!.innerText)).includes(words.followPlace))
    await page.click('[data-set="theme:sea"]')
    await page.until(() => document.body.classList.contains('th-sea'))
  })
  looking('settings that cannot be read: nothing is drawn or named, and nothing can be emptied', {}, async (page) => {
    await page.run(() => {
      fake.unreadable = true
      fake.push(['snapshot'])
    })
    await page.until((text) => document.getElementById('stage')!.innerText.includes(text), words.notRead)
    assert.equal(await count(page, '[data-reset],[data-sid],[data-proj],[data-bot]'), 0)
  })
  looking('a private project whose key is gone: says to choose it in Orca', {}, async (page) => {
    await page.run(() => {
      fake.fixture!.snapshot.privateNotFound = true
      fake.push(['snapshot'])
    })
    await page.until((text) => document.getElementById('key')!.innerText.includes(text), words.chooseInOrca)
    assert.equal(await count(page, '[data-private-again]'), 0)
  })
})
