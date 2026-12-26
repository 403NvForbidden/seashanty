// The sidebar follows the owner: the old highlight goes at once, late answers are dropped, nothing
// is guessed, and nobody else's names are in it. What the one at a glance says is in glance.test.ts.
import './zone.ts'
import { assert, describe, test } from 'orca/testing'
import { words, wordsIn } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import type { FocusAnswer, Layout, Side, Theme } from '../../src/protocol.ts'
import { dayOf as dayBy } from '../../src/timeline/lines.ts'
import { dayOf, key, timeline } from './days.ts'
import { inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'

import { fixtures, ROWS } from './worlds.ts'

/** Those that draw a tree without words: names, colours and shapes. The one at a glance has rows. */
const TREES = MAP_SIDES.filter((side) => side !== 'tree')
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const kit = await Kit.start()
const tide = 'p-shore:0:潮汐表 改版'
const inside = (session: string | null, bot: string | null = 'kite', project = 'p-shore'): FocusAnswer => ({ kind: 'project', project, bot, session })

function following(name: string, focus: FocusAnswer, work: (page: Page) => Promise<void>, look: Partial<Look> = {}): void {
  drawn(name, async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'side', more: { focus }, ...look })
    await page.until(() => fake.asked.some((one) => one.name === 'focus') && !document.querySelector('.ov-state h2'))
    await work(page)
    assert.deepEqual(page.errors, [])
    await page.close()
  })
}
const here = (page: Page) => page.run(() => {
    const at = document.querySelector<HTMLElement>('#stage [aria-current="true"]')
    return at && { sid: at.dataset.sid, p: at.dataset.p }
  })
const stage = (page: Page) => page.run(() => document.getElementById('stage')!.innerText)

describe('where the owner is', () => {
  for (const side of TREES) following(`${side}, in a session: it is marked, one that needs the owner by name, the others are dots`, inside(tide), async (page) => {
    assert.equal((await here(page))?.sid, tide)
    const text = await stage(page)
    assert.ok(text.includes('潮汐表 改版') && text.includes('首页 加载慢') && !text.includes('旧接口 清理') && !text.includes('lantern-notes'), text)
    assert.ok(await page.run(() => document.querySelector('#stage .sdx-d[data-k="stop"]') !== null))
  }, { settings: { side } })
  following('asked for again with each new picture, not with each hello', inside(tide), async (page) => {
    const asked = () => page.run(() => fake.asked.filter((one) => one.name === 'focus').length)
    const hello = async () => {
      const from = await page.run(() => fake.asked.filter((one) => one.name === 'hello').length)
      // With this word a page says hello at once, whatever it has.
      await page.run(() => fake.emit('changed', { run: fake.run, version: fake.fixture!.snapshot.version, what: ['show'] }))
      await page.until((before) => fake.asked.filter((one) => one.name === 'hello').length > before, from)
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    const before = await asked()
    await hello()
    await hello()
    assert.equal(await asked(), before)
    await page.run(() => fake.push(['snapshot']))
    await page.until((count) => fake.asked.filter((one) => one.name === 'focus').length === count + 1, before)
  })
  following('not certain which one: only the project', inside(null), async (page) => {
    const at = await here(page)
    assert.equal(at?.p, 'shoreline')
    assert.equal(at?.sid, undefined)
  })
  following('nobody owns it: no bot is drawn', inside(null, null, 'p-orchard'), async (page) => {
    const text = await stage(page)
    assert.ok(text.includes('orchard-cms') && !/灯塔|纸鸢|Night Owl|青苔/.test(text), text)
  })
  drawn('nobody owns it, with several sessions: those of the project without a bot, the one that needs the owner by name', async () => {
    if (!kit) return
    for (const side of MAP_SIDES) {
      const { page } = await kit.open({ fixture: 'byHand', view: 'side', settings: { side }, more: { focus: inside(null, null) } })
      assert.ok((await stage(page)).includes('首页 加载慢'), side)
      const shown = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).map((one) => one.dataset.sid!))
      assert.ok(shown.length > 1 && shown.every((id) => id.startsWith('p-shore:')), `${side} ${shown}`)
      assert.deepEqual([page.errors, new Set(shown).size], [[], shown.length])
      await page.close()
    }
    // The sessions of the bots there are on their own pages.
    const { page } = await kit.open({ fixture: 'broken', view: 'side', more: { focus: inside(null, null) } })
    const shown = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).map((one) => one.getAttribute('aria-label')))
    assert.ok(shown.some((label) => label!.includes('没人管的')) && !shown.some((label) => label!.includes('潮汐表')), shown.join('\n'))
    await page.close()
  })
  drawn('a session starts where there is no bot: no error, and a line to each', async () => {
    if (!kit) return
    const worlds = [['looseFirst', 'p1'], ['looseNext', 'p1'], ['looseShared', 'p-shore']] as const
    const today = dayBy(Date.now())
    const some = worlds.flatMap(([fixture, project]) => (['tree', 'icons', 'line', 'timeline'] as const).flatMap((side) => [false, true].map((isInIt) => ({ fixture, project, side, isInIt }))))
    await inParallel(some, async ({ fixture, project, side, isInIt }) => {
      const { snapshot } = kit.fixtureOf({ fixture, view: 'side' })
      const fresh = snapshot.projects.flatMap((one) => (one.private ? [] : one.active)).find((one) => one.justStarted)!
      const { page } = await kit.open({ fixture, view: 'side', settings: { side }, more: { ...(side === 'timeline' ? { days: { [today]: dayOf(today, { now: Date.now(), lines: [] }) } } : {}), focus: inside(isInIt ? fresh.key : null, null, project) } })
      const name = `${fixture} ${side} ${isInIt ? 'in it' : 'beside it'}`
      const { dots, lines } = await page.run(() => ({
        dots: document.querySelectorAll('#stage [data-sid]').length,
        lines: Array.from(document.querySelectorAll<SVGPathElement>('#stage svg[aria-hidden] path')).filter((path) => !path.closest('button,[data-sid],[data-p]') && path.getTotalLength() > 12).length
      }))
      assert.deepEqual(page.errors, [], name)
      if (side === 'timeline') await page.until(() => document.querySelector('.tl-sheet') !== null)
      else assert.ok(dots > 0 && lines >= dots, `${name}: ${dots} sessions, ${lines} lines`)
      await page.close()
    })
  })
  drawn('a project without any session: what to do, and the button for the page', async () => {
    if (!kit) return
    for (const language of ['zh', 'en'] as const) for (const side of MAP_SIDES) {
      const { page } = await kit.open({ fixture: 'fresh', view: 'side', settings: { language, side }, more: { focus: { kind: 'project', project: 'home', bot: null, session: null } } })
      const { noSessions, emptyAllHint, fullPage } = wordsIn(language)
      const text = await stage(page)
      for (const each of [noSessions, emptyAllHint, fullPage]) assert.ok(text.includes(each), text)
      await page.close()
    }
  })
  following('a private project: a lock, and nothing about it', { kind: 'private', project: 'p-vault' }, async (page) => {
    assert.equal((await stage(page)).trim(), '')
    assert.equal(await page.run(() => document.querySelector('#stage [role="img"]')?.getAttribute('aria-label')), words.privateProject)
  })
  following('neither: a bot can be picked by hand', { kind: 'none' }, async (page) => {
    await page.click('[data-choose="moss"]')
    assert.ok((await stage(page)).includes('离线缓存'))
  })
  for (const side of TREES) following(`${side}, in a bot’s chat: only its tree, without words for states`, { kind: 'bot', bot: 'kite' }, async (page) => {
    const text = await stage(page)
    assert.ok(text.includes('首页 加载慢') && !/Night Owl|青苔|停下等你|在跑|监视中|做完/.test(text), text)
    assert.ok((await page.run(() => document.querySelector('#stage [data-sid]')!.getAttribute('aria-label')))!.includes(words.state.stop))
  }, { settings: { side } })
})

const SIDES = MAP_SIDES
const THEMES = Object.keys(words.themes) as Theme[]
/** Every sidebar in every theme, at both ends of its width. */
const looks = (fixture: Look['fixture'], focus: FocusAnswer, settings: Look['settings'] = {}): Look[] =>
  SIDES.flatMap((side) =>
    THEMES.flatMap((theme) =>
      [300, 460].map((width) => ({ fixture, view: 'side' as const, dark: width === 460, more: { focus }, settings: { side, theme, ...settings }, size: [width, 800] as [number, number] }))
    )
  )
async function good(some: Look[], wait = 0): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  await inParallel(some, async (look) => {
    const problems = await kit.check(look, wait).catch((error: Error) => [error.message])
    if (problems.length) bad.push(`${look.fixture} ${look.settings!.side} ${look.settings!.theme} ${look.size![0]}\n    ${problems.slice(0, 5).join('\n    ')}`)
  })
  assert.equal(bad.sort().join('\n'), '')
}
const KITE: FocusAnswer = { kind: 'bot', bot: 'kite' }

describe('sessions on more than one row', () => {
  drawn('no line runs through a name, whatever the state of those beside it; a failed one has its name', async () => {
    if (!kit) return
    const some = ROWS.flatMap((kinds) => TREES.flatMap((side) => [300, 350, 390, 460].map((width) => ({ kinds, side, width }))))
    const bad: string[] = []
    await inParallel(some, async ({ kinds, side, width }) => {
      const { page } = await kit.open({ fixture: `rows ${kinds}`, view: 'side', settings: { side }, more: { focus: KITE }, size: [width, 800], englishNames: width === 390 })
      const found = await page.run(() => {
        const names = Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).filter((one) => one.lastElementChild!.checkVisibility({ opacityProperty: true })).map((one) => {
          const range = document.createRange()
          range.selectNodeContents(one.lastElementChild!)
          return { text: one.innerText.trim(), boxes: Array.from(range.getClientRects() as unknown as ArrayLike<DOMRect>) }
        })
        const crossed = new Set<string>()
        for (const path of Array.from(document.querySelectorAll<SVGPathElement>('#stage svg[aria-hidden] path:not(#stage [data-sid] path,#stage [data-p] button path)'))) {
          if (path.closest('[data-sid],button,.t3-box,.t2-pic')) continue
          const to = path.getScreenCTM()!
          for (let at = 0; at <= path.getTotalLength(); at += 2) {
            const { x, y } = path.getPointAtLength(at).matrixTransform(to)
            for (const { text, boxes } of names) if (boxes.some((box) => x > box.left && x < box.right && y > box.top + 2 && y < box.bottom - 2)) crossed.add(text)
          }
        }
        const outside = names.filter(({ boxes }) => boxes.some((box) => box.left < 0 || box.right > innerWidth)).map(({ text }) => text)
        const icons = Array.from(document.querySelectorAll('#stage [data-sid] svg')).map((one) => one.getBoundingClientRect()).filter((box) => box.left < 0 || box.right > innerWidth).length
        return { crossed: [...crossed], names: names.map(({ text }) => text), outside, icons }
      })
      if (found.outside.length + found.icons) bad.push(`${kinds} ${side} ${width}: outside ${found.outside.join()} ${found.icons} icons`)
      if (found.crossed.length) bad.push(`${kinds} ${side} ${width}: ${found.crossed.join()}`)
      if (kinds.includes('fail') && found.names.filter(Boolean).length < kinds.split(' ').filter((kind) => kind !== 'watch').length) bad.push(`${kinds} ${side} ${width}: only ${found.names.join()}`)
      await page.close()
    })
    assert.equal(bad.sort().join('\n'), '')
  })
})

describe('a bot at rest: its last finished sessions', () => {
  drawn('drawn well in every sidebar and theme, long names too', () => good([...looks('resting', KITE), ...looks('restingLong', KITE)]))
  drawn('still, though motion is on', () => good(looks('resting', KITE, { motion: 'on' }).filter((look) => look.size![0] === 300), 1700))
  drawn('names on two lines: the two are closer together than two names are, also of watching ones', async () => {
    if (!kit) return
    const some = (['line'] as const).flatMap((side) => [300, 380, 460].map((width) => ({ side, width })))
    await inParallel(some, async ({ side, width }) => {
      const { page } = await kit.open({ fixture: 'restingLong', view: 'side', settings: { side }, more: { focus: KITE }, size: [width, 800] })
      const gaps = () =>
        page.run(() => {
          const tops = Array.from(document.querySelectorAll('#stage [data-p="shoreline"] [data-sid] > :last-child')).map((name) => {
            const range = document.createRange()
            range.selectNodeContents(name)
            return [...new Set(Array.from(range.getClientRects() as unknown as ArrayLike<DOMRect>).map((box) => Math.round(box.top)))].slice(0, 2)
          })
          return { lines: tops.map((each) => each.length), within: tops[0]![1]! - tops[0]![0]!, between: tops[1]![0]! - tops[0]![1]! }
        })
      const check = async (state: string) => {
        const { lines, within, between } = await gaps()
        assert.deepEqual(lines, [2, 2, 2], `${side} ${width} ${state}`)
        assert.ok(between >= within * 1.4, `${side} ${width} ${state}: ${within} px in a name, ${between} px to the next`)
      }
      await check('done')
      await page.run(() => {
        for (const project of fake.fixture!.snapshot.projects) {
          if (project.private || project.key !== 'p-shore') continue
          const mine = project.done.filter((session) => session.owner?.botId === 'kite')
          project.done = project.done.filter((session) => !mine.includes(session))
          project.active.push(...mine.map((session) => ({ ...session, state: 'watching' as const })))
        }
        fake.push(['snapshot'])
      })
      await page.until(() => document.querySelectorAll('#stage [data-sid][data-k="watch"]').length === 3)
      await check('watching')
      await page.close()
    })
  })
  drawn('paler where a session is a filled tile', async () => {
    if (!kit) return
    await inParallel(TREES.flatMap((side) => THEMES.flatMap((theme) => [false, true].map((dark) => ({ side, theme, dark })))), async ({ side, theme, dark }) => {
      const { page } = await kit.open({ fixture: 'resting', view: 'side', dark, settings: { side, theme }, more: { focus: KITE } })
      const opacity = await page.run(() => getComputedStyle(document.querySelector('#stage [data-sid] svg')!).opacity)
      assert.equal(opacity, theme === 'grid' || (theme === 'workshop' && !dark) ? '0.35' : '0.6', `${side} ${theme} ${dark}`)
      await page.close()
    })
  })
  for (const side of TREES) {
    const look = { fixture: 'resting' as const, settings: { side } }
    following(`${side}: three, grey, by name, the state only in the hint, and a press opens one`, KITE, async (page) => {
      const seen = await page.run(() =>
        Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).map((one) => ({
          sid: one.dataset.sid, text: one.innerText.trim(), hint: `${one.title}|${one.getAttribute('aria-label')}`,
          p: one.closest<HTMLElement>('[data-p]')!.dataset.p, filter: getComputedStyle(one.querySelector('svg')!).filter
        }))
      )
      assert.deepEqual(seen.map(({ p, text }) => [p, text]), [['shoreline', '潮汐表 改版'], ['shoreline', '首页 加载慢'], ['lantern-notes', '搜索 排序']])
      assert.ok(seen.every(({ hint, filter }) => hint.split('|').every((each) => each.includes('做完')) && filter === 'grayscale(1)'), JSON.stringify(seen))
      assert.ok(!(await stage(page)).includes('做完'))
      await page.click('#stage [data-sid="p-lantern:0:搜索 排序"]')
      assert.deepEqual(await page.run(() => fake.asked.filter((one) => one.name === 'open').map((one) => one.input)), [{ kind: 'session', key: 'p-lantern:0:搜索 排序' }])
    }, look)
    following(`${side}: gone as soon as one goes on, and back after it`, KITE, async (page) => {
      const drawn = () => page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).map((one) => one.dataset.sid))
      const move = (to: 'working' | 'done') =>
        page.run((state) => {
          const project = fake.fixture!.snapshot.projects.find((one) => one.key === 'p-almanac')!
          if (project.private) return
          const [from, into] = state === 'working' ? [project.done, project.active] : [project.active, project.done]
          into.push({ ...from.pop()!, state, stateStartedAt: Date.now() })
          fake.push(['snapshot'])
        }, to)
      await move('working')
      await page.until(() => document.querySelectorAll('#stage [data-sid]').length === 1)
      assert.deepEqual(await drawn(), ['p-almanac:1:节气 校对'])
      await move('done')
      await page.until(() => document.querySelectorAll('#stage [data-sid]').length === 3)
      assert.ok((await drawn()).includes('p-almanac:1:节气 校对'))
    }, look)
    following(`${side}: fewer than three, and none for a bot with only a private project`, { kind: 'bot', bot: 'moss' }, async (page) => {
      assert.equal(await page.run(() => document.querySelectorAll('#stage [data-sid]').length), 2)
      await page.run(() => {
        fake.fixture!.focus = { kind: 'bot', bot: 'quill' }
        fake.push(['snapshot'])
      })
      await page.until(() => document.getElementById('stage')!.innerHTML.includes('Quill'))
      assert.equal(await page.run(() => document.querySelectorAll('#stage [data-sid]').length), 0)
    }, { ...look, fixture: 'few' })
    following(`${side}: old data, and it says so`, KITE, async (page) => {
      const hints = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#stage [data-sid]')).map((one) => one.title))
      assert.ok(hints.length === 3 && hints.every((hint) => hint.includes('5 分钟前的数据')), hints.join())
      assert.equal(await page.run(() => getComputedStyle(document.getElementById('stage')!).filter), 'grayscale(1)')
    }, { ...look, fixture: 'restingOld' })
  }
})

describe('in a project where the bot has no session and is not responsible', () => {
  // The bot kite has other projects, ember has none at all.
  const places = [inside(null, 'kite', 'p-compass'), inside(null, 'ember', 'p-orchard')]
  drawn('drawn well in every sidebar and theme', () => good(places.flatMap((focus) => looks('busy', focus))))
  for (const side of SIDES) {
    for (const [focus, bot, project] of [[places[0]!, '纸鸢工坊', 'compass'], [places[1]!, '小火', 'orchard-cms']] as const) {
      following(`${side}: ${bot} and the project the owner is in`, focus, async (page) => {
        assert.deepEqual(await here(page), { p: project })
        assert.ok((await stage(page)).includes(project))
        assert.ok(await page.run((name) => document.querySelector(`#stage [data-bot="${name}"]`) !== null, bot))
      }, { settings: { side } })
    }
  }
})

describe('moving', () => {
  following('the old highlight goes at once, and a late answer is dropped', inside(tide), async (page) => {
    await page.run(() => {
      fake.places = {
        slow: { ms: 400, answer: { kind: 'project', project: 'p-orchard', bot: null, session: null } },
        quick: { ms: 60, answer: { kind: 'bot', bot: 'moss' } }
      }
      fake.move('slow')
    })
    assert.equal(await here(page), null)
    await page.run(() => fake.move('quick'))
    await page.until(() => document.getElementById('stage')!.innerText.includes('离线缓存'))
    await new Promise((resolve) => setTimeout(resolve, 500))
    const text = await stage(page)
    assert.ok(text.includes('离线缓存') && !text.includes('orchard-cms'), text)
  })
  following('terminals that open in the same workspace clear nothing', inside(tide), async (page) => {
    await page.run((answer) => {
      fake.places = { same: { ms: 150, answer } }
      fake.move('same')
    }, inside(tide))
    await page.until(() => document.querySelector('#stage [aria-current="true"]'))
    await page.run(() => fake.move('same'))
    assert.equal((await here(page))?.sid, tide)
  })
  following('asks again when the picture changes', { kind: 'none' }, async (page) => {
    await page.run(() => {
      fake.fixture!.focus = { kind: 'bot', bot: 'kite' }
      fake.push(['snapshot'])
    })
    await page.until(() => document.getElementById('stage')!.innerText.includes('shoreline'))
  })
})

describe('from the sidebar', () => {
  following('to the full page, on this bot', { kind: 'bot', bot: 'kite' }, async (page) => {
    await page.click('[data-full]')
    assert.deepEqual(await page.run(() => fake.asked.filter((one) => one.name === 'open').map((one) => one.input)), [{ kind: 'page', bot: 'kite' }])
  })
  following('another way of drawing, in the same place', inside(tide), async (page) => {
    const open = () => page.click('#stage [data-key="gear-side"]')
    // Behind the three dots, below the full page.
    await open()
    await page.click('[data-act="gear"]')
    await page.until(() => document.querySelector('[data-set^="side:"]') !== null)
    for (const side of SIDES) {
      await page.click(`[data-set="side:${side}"]`)
      await page.until((id) => document.querySelector(`[data-set="side:${id}"]`)?.getAttribute('aria-pressed') === 'true', side)
      assert.equal((await here(page))?.sid, tide, side)
    }
  })
})

describe('a session that needs the owner', () => {
  const inside = (session: string | null) => ({ focus: { kind: 'project' as const, project: 'p-shore', bot: 'kite', session } })
  drawn('has its name beside its mark in every sidebar, also in another project; the others stay without', async () => {
    if (!kit) return
    for (const side of [...TREES, 'timeline'] as const) for (const width of [300, 380]) for (const me of [null, key('p-shore', 0)]) {
      const { page } = await kit.open({ fixture: 'waiting', view: 'side', size: [width, 860], settings: { side }, more: { ...(side === 'timeline' ? { ...timeline(), snapshot: fixtures.waiting().snapshot } : {}), ...inside(me) } })
      const where = `${side} ${width} ${me}`
      if (side === 'timeline') await page.until(() => document.querySelector('.tl-stop') !== null)
      const found = await page.run(() => {
        const names = Array.from(document.querySelectorAll<HTMLElement>('.sdx-n,.tl-stop>b')).map((name) => ({ name, box: name.getBoundingClientRect(), mark: (name.parentElement!.matches('.tl-stop') ? name.previousElementSibling! : name.closest('button')!).getBoundingClientRect() }))
        const meet = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
        return {
          texts: names.map(({ name }) => name.textContent!),
          bare: Array.from(document.querySelectorAll<HTMLElement>('.sdx-d[data-k=stop]')).filter((one) => !one.querySelector('.sdx-n')).length,
          named: document.querySelectorAll('.sdx-d:not([data-k=stop]) .sdx-n').length,
          far: names.filter(({ box, mark }) => box.left - mark.right > 12 || Math.abs((box.top + box.bottom - mark.top - mark.bottom) / 2) > 6).length,
          out: names.filter(({ box }) => box.left < 0 || box.right > innerWidth).length,
          over: names.filter((one, i) => names.some((other, k) => k > i && meet(one.box, other.box))).length
        }
      })
      assert.ok(found.texts.some((text) => text.startsWith('发布说明')), `${where}: ${found.texts.join()}`)
      if (side !== 'timeline') assert.equal(found.texts.filter((text) => text.startsWith('发布说明')).length, 5, where)
      assert.deepEqual({ ...found, texts: [] }, { texts: [], bare: 0, named: 0, far: 0, out: 0, over: 0 }, where)
      assert.deepEqual(page.errors, [])
      await page.close()
    }
  })
  drawn('counts beside “You” too, in red, apart from the amber number of items', async () => {
    if (!kit) return
    const looks = [...THEMES.map((theme) => ({ view: 'one' as const, settings: { theme } })), ...LAYOUTS.map((layout) => ({ view: 'all' as const, settings: { layout } }))]
    for (const look of looks) {
      const { page } = await kit.open({ fixture: 'waiting', ...look })
      const said = await page.run(() => {
        const me = Array.from(document.querySelectorAll<HTMLElement>('#stage *')).find((one) => one.children.length === 0 && one.textContent === '你')!
        let around: HTMLElement = me
        while (!/12/.test(around.innerText) && around.id !== 'stage') around = around.parentElement!
        const at = (text: string) => Array.from(around.querySelectorAll<HTMLElement>('*')).filter((one) => one.innerText?.includes(text)).at(-1)!
        return { text: around.innerText, colours: [at('12'), at('10')].map((one) => getComputedStyle(one).color) }
      })
      const where = JSON.stringify(look.settings)
      assert.ok(said.text.length < 40, `${where}: ${said.text}`)
      assert.ok(said.colours[0] !== said.colours[1], `${where} ${said.colours}`)
      await page.close()
    }
  })
})

test('ends', () => kit?.close())
