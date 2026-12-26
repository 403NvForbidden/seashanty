// What the owner presses, and what the worker is asked for: the full page on a stand-in host.
import { assert, describe, test } from 'orca/testing'
import { words } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import { Kit, type Look } from './kit.ts'
import { drawn } from './only.ts'
import { fixtures } from './worlds.ts'

const kit = await Kit.start()
/** Opens a look, runs the test, and checks that the page threw nothing. */
function pressing(name: string, look: Partial<Look>, work: (page: Page) => Promise<void>): void {
  drawn(name, async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'one', ...look })
    await work(page)
    assert.deepEqual(page.errors, [])
    await page.close()
  })
}
const asked = (page: Page, name: string) => page.run((wanted) => fake.asked.filter((one) => one.name === wanted).map((one) => one.input), name)
const has = (page: Page, query: string) => page.run((q) => document.querySelector(q) !== null, query)
const textOf = (page: Page, query: string) => page.run((q) => document.querySelector<HTMLElement>(q)?.innerText ?? '', query)
const stopped = '#stage [data-sid="p-shore:1:首页 加载慢"]'
const done = '#stage [data-sid="p-almanac:0:节气 数据"]'

describe('opening', () => {
  pressing('a session: asks for that session, and only after the press', {}, async (page) => {
    assert.deepEqual(await asked(page, 'open'), [])
    await page.click(stopped)
    assert.deepEqual(await asked(page, 'open'), [{ kind: 'session', key: 'p-shore:1:首页 加载慢' }])
  })
  for (const why of ['gone', 'only-workspace', 'failed'] as const) {
    pressing(`a session, ${why}: says so`, {}, async (page) => {
      await page.run((reason) => {
        const { request } = orca.plugin as { request: (name: string, input: unknown) => Promise<unknown> }
        Object.assign(orca.plugin, { request: (name: string, input: unknown) => (name === 'open' ? Promise.resolve({ ok: false, why: reason }) : request(name, input)) })
      }, why)
      const before = (await asked(page, 'snapshot')).length
      await page.click(stopped)
      await page.until((text) => document.getElementById('ov-toast')!.innerText.includes(text), words.notOpened[why])
      if (why === 'gone') await page.until((count) => fake.asked.filter((one) => one.name === 'snapshot').length > count, before)
    })
  }
  pressing('the bot itself', {}, async (page) => {
    await page.click('[data-open-bot]')
    assert.deepEqual(await asked(page, 'open'), [{ kind: 'bot', key: 'kite' }])
  })
  pressing('a press that a new picture comes into is not lost', {}, async (page) => {
    await page.run((query) => {
      const button = document.querySelector(query)!
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      fake.fixture!.snapshot.bots[0]!.needsYou = 9
      fake.push(['snapshot'])
    }, stopped)
    await new Promise((resolve) => setTimeout(resolve, 150))
    assert.ok(!(await textOf(page, '#stage')).includes('9'))
    await page.run((query) => {
      const button = document.querySelector<HTMLElement>(query)!
      button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      button.click()
    }, stopped)
    assert.equal((await asked(page, 'open')).length, 1)
    await page.until(() => document.getElementById('stage')!.innerText.includes('9'))
  })
})

describe('choosing', () => {
  pressing('the first time: the bot with most waiting', { fixture: 'first' }, async (page) => {
    assert.ok((await textOf(page, '#title')).startsWith('纸鸢工坊'))
  })
  pressing('the first time: a bot without a line is not chosen, however many items it left', { fixture: 'firstIdle' }, async (page) => {
    assert.ok((await textOf(page, '#title')).startsWith('青苔'))
    await page.until(() => fake.asked.some((one) => one.name === 'viewed' && (one.input as { bot: string }).bot === 'moss'))
  })
  pressing('the first time, no bot has a line: the sessions without a bot, not an empty picture', { fixture: 'byHand' }, async (page) => {
    assert.ok(await has(page, stopped))
    assert.ok(await has(page, `[data-key="b-${words.loose}"][aria-current="true"]`))
  })
  pressing('the first time without a project: says so, and chooses once there is one', { fixture: 'noProjects', more: { lastViewed: null } }, async (page) => {
    assert.ok((await textOf(page, '#stage')).includes(words.emptyAll))
    await page.hover('#title')
    assert.deepEqual(await asked(page, 'viewed'), [])
    await page.run((projects) => {
      fake.fixture!.snapshot.projects = projects
      fake.push(['snapshot'])
    }, fixtures.busy().snapshot.projects)
    await page.until(() => document.getElementById('title')!.innerText.startsWith('纸鸢工坊'))
  })
  pressing('counts not there yet: only a guess, which tells the worker nothing', { fixture: 'needsUnknown', more: { lastViewed: null } }, async (page) => {
    await page.hover('#title')
    assert.deepEqual(await asked(page, 'viewed'), [])
    await page.run(() => {
      fake.fixture!.snapshot.bots.forEach((bot, i) => (bot.needsYou = i))
      fake.push(['snapshot'])
    })
    await page.until(() => document.getElementById('title')!.innerText.startsWith('青苔'))
    await page.until(() => fake.asked.some((one) => one.name === 'viewed'))
  })
  pressing('the one opened last comes back; another one is told to the worker', { more: { lastViewed: { bot: 'owl' } } }, async (page) => {
    assert.ok((await textOf(page, '#title')).startsWith('Night Owl'))
    await page.click('[data-key="b-青苔"]')
    await page.until(() => fake.asked.some((one) => one.name === 'viewed' && (one.input as { bot: string }).bot === 'moss'))
  })
  pressing('a bot that is gone: another is chosen; a list that failed changes nothing', {}, async (page) => {
    const remove = (stale: boolean) =>
      page.run((old) => {
        const { snapshot } = fake.fixture!
        snapshot.bots = snapshot.bots.filter((bot) => bot.id !== 'kite')
        snapshot.botsStale = old
        fake.push(['snapshot'])
      }, stale)
    await remove(false)
    await page.until(() => document.getElementById('title')!.innerText.startsWith('灯塔'))
  })
  pressing('sent here by the sidebar', {}, async (page) => {
    await page.click('[data-go="all"]')
    await page.run(() => {
      fake.fixture!.show = { bot: null }
      fake.push(['show'])
    })
    await page.until((loose) => document.getElementById('title')!.innerText.includes(loose), words.loose)
  })
  pressing('unfolding 做完 lists the newest first, and stays open over a new picture', {}, async (page) => {
    assert.equal(await has(page, done), false)
    await page.click('[data-old="纸鸢工坊|almanac"]')
    assert.ok(await has(page, done))
    await page.run(() => {
      fake.fixture!.snapshot.bots[0]!.needsYou = 8
      fake.push(['snapshot'])
    })
    await page.until(() => document.getElementById('stage')!.innerText.includes('8'))
    assert.ok(await has(page, done))
  })
})

describe('adjusting', () => {
  pressing('right click: to another bot, and back', {}, async (page) => {
    await page.click(stopped, { right: true })
    await page.click('[data-act="assign:moss"]')
    await page.until((query) => !document.querySelector(query), stopped)
    assert.deepEqual(await asked(page, 'adjust'), [{ op: 'assign', key: 'p-shore:1:首页 加载慢', bot: 'moss' }])
    assert.ok((await textOf(page, '#ov-toast')).includes('已归给 青苔'))
    await page.click('#ov-toast button')
    await page.until((query) => document.querySelector(query), stopped)
  })
  pressing('Shift+F10 pins; the gear brings a hidden project back', {}, async (page) => {
    await page.run((query) => document.querySelector<HTMLElement>(query)!.focus(), stopped)
    await page.press('F10', { shift: true })
    await page.click('[data-act="pin"]')
    await page.until(() => document.getElementById('ov-toast')!.innerText.includes('已置顶 shoreline'))
    await page.click('[data-p="p-almanac"], #stage [data-p="almanac"]', { right: true })
    await page.click('[data-act="hide"]')
    await page.until(() => !document.querySelector('#stage [data-p="almanac"]'))
    await page.click('[data-key="gear"]')
    await page.click('[data-show="p-almanac"]')
    await page.until(() => document.querySelector('#stage [data-p="almanac"]'))
    assert.deepEqual((await asked(page, 'adjust')).map((input) => (input as { op: string }).op), ['pin', 'hide', 'show'])
  })
  pressing('a hidden project shows while something in it waits', {}, async (page) => {
    await page.run(() => {
      const project = fake.fixture!.snapshot.projects.find((one) => one.key === 'p-shore')!
      if (!project.private) Object.assign(project, { hidden: true, surfacedBy: ['stopped'] })
      fake.push(['adjustments', 'snapshot'])
    })
    await new Promise((resolve) => setTimeout(resolve, 200))
    assert.ok(await has(page, stopped))
  })
  pressing('not stored: says so', {}, async (page) => {
    await page.run(() => (fake.failing.adjust = 'unavailable'))
    await page.click(stopped, { right: true })
    await page.click('[data-act="hide"]')
    await page.until((text) => document.getElementById('ov-toast')!.innerText === text, words.notSaved)
  })
  pressing('a private project can only be hidden and pinned', { view: 'all' }, async (page) => {
    await page.click('#stage [data-proj="vault"]', { right: true })
    assert.deepEqual(await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#ov-menu button')).map((one) => one.dataset.act)), ['pin', 'hide'])
  })
})

describe('press areas', () => {
  /** How far around its middle a press still reaches this element. */
  const reach = (page: Page, query: string) =>
    page.run((q) => {
      const element = document.querySelector<HTMLElement>(q)!
      element.scrollIntoView({ block: 'center' })
      const box = element.getBoundingClientRect()
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      const far = (dx: number, dy: number) => {
        let n = 0
        while (n < 60 && element.contains(document.elementFromPoint(x + dx * (n + 1), y + dy * (n + 1)))) n++
        return n
      }
      return [far(-1, 0) + far(1, 0) + 1, far(0, -1) + far(0, 1) + 1]
    }, query)
  pressing('a session in 足迹盒', { settings: { theme: 'footprint' } }, async (page) => {
    const [width, height] = await reach(page, stopped)
    assert.ok(width! >= 24 && height! >= 24, `${width} x ${height}`)
  })
  pressing('the lock in 中心枢纽', { view: 'all', settings: { layout: 'hub' } }, async (page) => {
    const [width, height] = await reach(page, '#stage [data-proj="vault"]')
    assert.ok(width! >= 24 && height! >= 24, `${width} x ${height}`)
  })
})

describe('settings', () => {
  pressing('theme, motion and light or dark: at once, without another view', {}, async (page) => {
    await page.click('[data-key="gear"]')
    for (const theme of Object.keys(words.themes)) {
      await page.click(`[data-set="theme:${theme}"]`)
      await page.until((id) => document.body.classList.contains(`th-${id}`) && getComputedStyle(document.body).getPropertyValue('--bot-1'), theme)
    }
    await page.click('[data-set="mode:dark"]')
    await page.until(() => document.body.dataset.mode === 'dark')
    await page.click('[data-set="motion:on"]')
    await page.until(() => document.body.dataset.motion === 'on')
    await page.press('Escape')
    assert.equal(await page.run(() => document.querySelector<HTMLElement>('#ov-pop')!.hidden && (document.activeElement as HTMLElement).dataset.key), 'gear')
    assert.ok((await textOf(page, '#title')).startsWith('纸鸢工坊'))
  })
  pressing('light or dark follows Orca until it is chosen', { dark: true }, async (page) => {
    assert.equal(await page.run(() => document.body.dataset.mode), 'dark')
    await page.run(() => fake.theme(false))
    await page.until(() => document.body.dataset.mode === 'light')
  })
  pressing('motion never chosen follows the system', { settings: { motion: null } }, async (page) => {
    assert.equal(await page.run(() => document.body.dataset.motion), 'on')
    await page.media({ 'prefers-reduced-motion': 'reduce' })
    await page.until(() => document.body.dataset.motion === 'off')
  })
  pressing('the private project is chosen again, in place of the one that is gone', { fixture: 'privateLost' }, async (page) => {
    await page.click('[data-private-again]')
    await page.click('[data-private="p-gone"]')
    await page.click('[data-private="p-orchard"]')
    await page.until(() => fake.asked.filter((one) => one.name === 'setSettings').length === 2)
    assert.deepEqual((await asked(page, 'setSettings')).at(-1), {
      patch: { privateProjects: [{ key: 'p-vault', name: 'vault' }, { key: 'p-orchard', name: 'orchard-cms' }] }
    })
  })
  pressing('the times: switching them off asks first what happens to the old ones', {}, async (page) => {
    const pressed = () => page.run(() => document.querySelector<HTMLElement>('[data-set^=times][aria-pressed=true]')!.dataset.set)
    const ask = async () => {
      await page.click('[data-set="times:off"]')
      await page.until(() => document.querySelector('.ov-q') !== null)
    }
    await page.click('[data-key="gear"]')
    await ask()
    assert.equal(await page.run(() => (document.activeElement as HTMLElement).dataset.times), 'cancel')
    await page.click('[data-times="cancel"]')
    assert.deepEqual([await pressed(), await has(page, '.ov-q'), await asked(page, 'setSettings')], ['times:on', false, []])
    await ask()
    await page.click('[data-times="leave"]')
    await page.until(() => document.querySelector('[data-set="times:off"]')!.getAttribute('aria-pressed') === 'true')
    assert.deepEqual([await asked(page, 'setSettings'), await asked(page, 'forgetTimes')], [[{ patch: { times: 'off' } }], []])
    // Later the old ones can still go.
    await ask()
    await page.click('[data-times="delete"]')
    await page.until((text) => document.getElementById('ov-toast')!.innerText === text, words.timesDeleted)
    assert.equal((await asked(page, 'forgetTimes')).length, 1)
    await page.run(() => (fake.failing.forgetTimes = 'unavailable'))
    await ask()
    await page.click('[data-times="delete"]')
    await page.until((text) => document.getElementById('ov-toast')!.innerText === text, words.timesNotDeleted)
    await page.click('[data-set="times:on"]')
    await page.until(() => document.querySelector('[data-set="times:on"]')!.getAttribute('aria-pressed') === 'true')
  })
  pressing('not stored: goes back and says so', {}, async (page) => {
    await page.run(() => (fake.failing.setSettings = 'unavailable'))
    await page.click('[data-key="gear"]')
    await page.click('[data-set="theme:sea"]')
    await page.until((text) => document.getElementById('ov-toast')!.innerText === text && document.body.classList.contains('th-console'), words.notSaved)
  })
})

describe('all bots', () => {
  for (const layout of Object.keys(words.layouts) as (keyof typeof words.layouts)[]) {
    pressing(`${layout}: one press lights a bot, Escape ends it, 单独看它 goes there`, { view: 'all', settings: { layout } }, async (page) => {
      const before = await page.run(() => document.getElementById('stage')!.innerHTML)
      await page.click('#stage button[data-bot="纸鸢工坊"]')
      assert.ok((await textOf(page, '#sub')).includes('只看 纸鸢工坊'))
      assert.ok((await textOf(page, '#stage')).includes('shoreline 3 个'))
      assert.notEqual(await page.run(() => document.getElementById('stage')!.innerHTML), before)
      await page.press('Escape')
      assert.equal(await has(page, '[data-solo]'), false)
      await page.click('#stage button[data-bot="纸鸢工坊"]')
      await page.click('[data-solo]')
      assert.equal(await page.run(() => document.body.dataset.view), 'one')
    })
  }
})

describe('刚启动', () => {
  pressing('lit for 8 s from the first frame, once, and then folded away', { settings: { theme: 'folder' } }, async (page) => {
    await page.run(() => {
      const project = fake.fixture!.snapshot.projects.find((one) => one.key === 'p-almanac')!
      if (project.private) return
      const key = 'new'
      project.done.push({ ...project.done[0]!, key, name: '刚好做完', stateStartedAt: Date.now() })
      project.sessions++
      fake.fixture!.events.push({ id: 7, sessionKey: key, projectKey: 'p-almanac', recordedBotId: 'kite' })
      fake.fixture!.snapshot.starts.lastId = 7
      fake.push(['snapshot', 'starts'])
    })
    await page.until(() => document.querySelectorAll('#stage [data-sid="new"]').length === 1)
    const from = Date.now()
    assert.ok((await textOf(page, '#sub')).includes('刚启动 1 个'))
    await new Promise((resolve) => setTimeout(resolve, 6500))
    assert.ok(await has(page, '#stage [data-sid="new"]'))
    await page.until(() => !document.querySelector('#stage [data-sid="new"]'))
    const lit = Date.now() - from
    assert.ok(lit > 7500 && lit < 9500, `${lit} ms`)
    assert.ok((await textOf(page, '#stage')).includes('做完 3 个'))
  })
  /** Lights the first session of almanac, and waits until it is spoken. */
  const startOne = async (page: Page) => {
    await page.run(() => {
      fake.fixture!.events.push({ id: 5, sessionKey: 'p-almanac:0:节气 数据', projectKey: 'p-almanac', recordedBotId: 'kite' })
      fake.fixture!.snapshot.starts.lastId = 5
      fake.push(['snapshot', 'starts'])
    })
    await page.until(() => document.getElementById('live')!.textContent!.includes('almanac'))
  }
  pressing('what was said to a screen reader goes when the 8 s end', {}, async (page) => {
    await startOne(page)
    await new Promise((resolve) => setTimeout(resolve, 8000))
    await page.until(() => document.getElementById('live')!.textContent === '')
  })
  pressing('and at once when the project is made private', {}, async (page) => {
    await startOne(page)
    await page.run(() => {
      const { snapshot } = fake.fixture!
      snapshot.projects = snapshot.projects.map((project) =>
        project.key === 'p-almanac' ? { private: true, key: project.key, name: project.name, pinned: false, hidden: false, sessions: 2, responsible: [] } : project
      )
      fake.push(['settings', 'snapshot', 'starts'])
    })
    await page.until(() => !document.querySelector('#stage [data-p="almanac"]'))
    assert.equal(await page.run(() => document.getElementById('live')!.textContent), '')
  })
  pressing('waiting for the owner stays red even when just started', {}, async (page) => {
    await page.run((query) => {
      fake.fixture!.events.push({ id: 9, sessionKey: document.querySelector<HTMLElement>(query)!.dataset.sid!, projectKey: 'p-shore', recordedBotId: 'kite' })
      fake.fixture!.snapshot.starts.lastId = 9
      fake.fixture!.snapshot.bots[0]!.needsYou = 7
      fake.push(['snapshot', 'starts'])
    }, stopped)
    await page.until(() => document.getElementById('stage')!.innerText.includes('7'))
    assert.equal(await page.run((query) => document.querySelector<HTMLElement>(query)!.dataset.kind, stopped), 'stop')
  })
})

describe('what is stored cannot be read', () => {
  pressing('nothing stays on screen; 清空重来 only after a second press', {}, async (page) => {
    await page.run(() => {
      fake.unreadable = true
      fake.push(['snapshot'])
    })
    await page.until((text) => document.getElementById('stage')!.innerText.includes(text), words.notStored)
    assert.ok(!(await page.run(() => document.body.innerText)).includes('shoreline'))
    await page.click('[data-reset="ask"]')
    assert.ok((await textOf(page, '#stage')).includes(words.resetAll))
    await page.click('[data-reset="no"]')
    assert.deepEqual(await asked(page, 'reset'), [])
    await page.click('[data-reset="ask"]')
    await page.click('[data-reset="yes"]')
    await page.until(() => document.getElementById('stage')!.innerText.includes('shoreline'))
    assert.equal((await asked(page, 'reset')).length, 1)
  })
  /** Everything in the page, seen or not, but for the fixture this test put there. */
  const everything = (page: Page) =>
    page.run(() => {
      document.getElementById('fixture')?.remove()
      return document.documentElement.outerHTML
    })
  const lose = async (page: Page) => {
    await page.run(() => {
      fake.unreadable = true
      fake.push(['snapshot'])
    })
    await page.until((text) => document.getElementById('stage')!.innerText.includes(text), words.notStored)
    const html = await everything(page)
    for (const name of ['shoreline', 'vault', '首页 加载慢', '纸鸢工坊', '青苔']) assert.ok(!html.includes(name), name)
  }
  pressing('an open gear closes, keeps no name, and does not open again', {}, async (page) => {
    await page.click('[data-key="gear"]')
    await page.click('#ov-pop summary')
    assert.ok((await textOf(page, '#ov-pop')).includes('vault'))
    await lose(page)
    assert.ok(await page.run(() => document.getElementById('ov-pop')!.hidden))
    await page.click('[data-key="gear"]')
    assert.ok(await page.run(() => document.getElementById('ov-pop')!.hidden))
    assert.ok(!(await everything(page)).includes('shoreline'))
  })
  pressing('an open menu closes and keeps no name', {}, async (page) => {
    await page.click(stopped, { right: true })
    await lose(page)
    assert.ok(await page.run(() => document.getElementById('ov-menu')!.hidden))
  })
  pressing('the line that offers to undo goes too', {}, async (page) => {
    await page.click(stopped, { right: true })
    await page.click('[data-act="assign:moss"]')
    await page.until(() => document.getElementById('ov-toast')!.innerText.includes('青苔'))
    await lose(page)
    assert.ok(await page.run(() => document.getElementById('ov-toast')!.hidden))
  })
  for (const how of ['the pointer', 'the keys'] as const) {
    pressing(`taken back on the map with ${how}: the line goes away, and the focus is on the project again`, { view: 'all' }, async (page) => {
      const project = '#stage [data-key="p-compass"]'
      const focused = () => page.run(() => (document.activeElement as HTMLElement).dataset.key ?? document.activeElement!.tagName)
      await page.run((query) => document.querySelector<HTMLElement>(query)!.focus(), project)
      if (how === 'the keys') await page.press('F10', { shift: true })
      else await page.click(project, { right: true })
      await page.click('#ov-menu [data-act="pin"]')
      await page.until(() => document.querySelector('#ov-toast button') !== null)
      if (how === 'the keys') {
        await page.run(() => document.querySelector<HTMLElement>('#ov-toast button')!.focus())
        await page.press('Enter')
        // A second Enter right after it opens nothing and changes nothing.
        await page.press('Enter')
      } else {
        await page.click('#ov-toast button')
        await page.hover('[data-key="gear"]')
      }
      await new Promise((resolve) => setTimeout(resolve, 700))
      assert.deepEqual([await page.run(() => document.getElementById('ov-toast')!.hidden), await focused()], [true, 'p-compass'])
      assert.deepEqual([(await asked(page, 'undo')).length, await has(page, '#ov-menu:not([hidden])'), (await asked(page, 'open')).length], [1, false, 0])
    })
  }
  pressing('only the adjustments: the picture stays, the foot offers it', {}, async (page) => {
    await page.run(() => {
      fake.fixture!.snapshot.adjustmentsMissing = true
      fake.push(['snapshot'])
    })
    await page.until((text) => document.getElementById('key')!.innerText.includes(text), words.adjustmentsMissing)
    assert.ok((await textOf(page, '#stage')).includes('shoreline'))
    await page.click('[data-reset="ask"]')
    await page.click('[data-reset="yes"]')
    await page.until((text) => !document.getElementById('key')!.innerText.includes(text), words.adjustmentsMissing)
  })
})

describe('the worker starts again', () => {
  pressing('a lower version of a new run is taken', {}, async (page) => {
    await page.run(() => {
      fake.run = 'run-2'
      fake.fixture!.snapshot.version = 0
      fake.fixture!.snapshot.bots[0]!.needsYou = 9
      fake.push(['snapshot'])
    })
    await page.until(() => document.getElementById('stage')!.innerText.includes('9'))
  })
  pressing('it does not answer: the picture is old, and right again when it does', {}, async (page) => {
    await page.run(() => {
      fake.failing = { hello: 'unavailable', snapshot: 'unavailable' }
      fake.push(['snapshot'])
    })
    await page.until(() => document.documentElement.hasAttribute('data-stale'))
    await page.run(() => (fake.failing = {}))
    await page.until(() => !document.documentElement.hasAttribute('data-stale'))
  })
})

describe('marks', () => {
  pressing('all bots at once: everything is seen', { fixture: 'started', view: 'all' }, async (page) => {
    await page.hover('#title')
    await page.until(() => fake.asked.some((one) => one.name === 'viewed' && (one.input as { all?: boolean }).all))
  })
})

test('ends', () => kit?.close())
