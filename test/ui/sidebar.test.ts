// The sidebar follows the owner: the old highlight goes at once, late answers are dropped, nothing
// is guessed, and nobody else's names are in it.
import { assert, describe, test } from 'orca/testing'
import { words } from '../../src/ui/words.ts'
import type { Page } from './browser.ts'
import type { FocusAnswer, Side, Theme } from '../../src/protocol.ts'
import { inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'

const kit = await Kit.start()
const tide = 'p-shore:0:潮汐表 改版'
const inside = (session: string | null, bot: string | null = 'kite', project = 'p-shore'): FocusAnswer => ({ kind: 'project', project, bot, session })

function following(name: string, focus: FocusAnswer, work: (page: Page) => Promise<void>, look: Partial<Look> = {}): void {
  test(name, async () => {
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
  following('in a session: it is marked, the others are dots without a name', inside(tide), async (page) => {
    assert.equal((await here(page))?.sid, tide)
    const text = await stage(page)
    assert.ok(text.includes('潮汐表 改版') && !text.includes('首页 加载慢') && !text.includes('lantern-notes'), text)
    assert.ok(await page.run(() => document.querySelector('#stage .sdx-d[data-k="stop"]') !== null))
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
  following('a private project: a lock, and nothing about it', { kind: 'private', project: 'p-vault' }, async (page) => {
    assert.equal((await stage(page)).trim(), '')
    assert.equal(await page.run(() => document.querySelector('#stage [role="img"]')?.getAttribute('aria-label')), words.privateProject)
  })
  following('neither: a bot can be picked by hand', { kind: 'none' }, async (page) => {
    await page.click('[data-choose="moss"]')
    assert.ok((await stage(page)).includes('离线缓存'))
  })
  following('in a bot’s chat: only its tree, without words for states', { kind: 'bot', bot: 'kite' }, async (page) => {
    const text = await stage(page)
    assert.ok(text.includes('首页 加载慢') && !/Night Owl|青苔|停下等你|在跑|监视中|做完/.test(text), text)
    assert.ok((await page.run(() => document.querySelector('#stage [data-sid]')!.getAttribute('aria-label')))!.includes(words.state.stop))
  })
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

describe('a bot at rest: its last finished sessions', () => {
  test('drawn well in every sidebar and theme, long names too', () => good([...looks('resting', KITE), ...looks('restingLong', KITE)]))
  test('still, though motion is on', () => good(looks('resting', KITE, { motion: 'on' }).filter((look) => look.size![0] === 300), 1700))
  test('names on two lines: the two are closer together than two names are, also of watching ones', async () => {
    if (!kit) return
    const some = (['line', 'tree'] as const).flatMap((side) => [300, 380, 460].map((width) => ({ side, width })))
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
  test('paler where a session is a filled tile', async () => {
    if (!kit) return
    await inParallel(SIDES.flatMap((side) => THEMES.flatMap((theme) => [false, true].map((dark) => ({ side, theme, dark })))), async ({ side, theme, dark }) => {
      const { page } = await kit.open({ fixture: 'resting', view: 'side', dark, settings: { side, theme }, more: { focus: KITE } })
      const opacity = await page.run(() => getComputedStyle(document.querySelector('#stage [data-sid] svg')!).opacity)
      assert.equal(opacity, theme === 'grid' || (theme === 'workshop' && !dark) ? '0.35' : '0.6', `${side} ${theme} ${dark}`)
      await page.close()
    })
  })
  for (const side of SIDES) {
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
  test('drawn well in every sidebar and theme', () => good(places.flatMap((focus) => looks('busy', focus))))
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
    await page.click('#stage [data-set="open"]')
    for (const side of SIDES) {
      await page.click(`[data-set="side:${side}"]`)
      await page.until((id) => document.querySelector(`[data-set="side:${id}"]`)?.getAttribute('aria-pressed') === 'true', side)
      assert.equal((await here(page))?.sid, tide, side)
    }
  })
})

test('ends', () => kit?.close())
