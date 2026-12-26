// Beside the usual pictures: nothing to draw, old or incomplete data, a start that is
// lit, long and hostile names. And its size test: 15 bots, 20 projects, 40 sessions in one.
import { assert, describe, test } from 'orca/testing'
import type { Layout, Side, Theme } from '../../src/protocol.ts'
import type { FailureReason } from '../../src/types.ts'
import { mayPass, type Cause } from '../../src/ui/cause.ts'
import { words, wordsIn } from '../../src/ui/words.ts'
import { probe } from './probe.ts'
import { expectedOf, inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'
import { fixtures, type Fixture, type FixtureName } from './worlds.ts'

const THEMES = Object.keys(words.themes) as Theme[]
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const SIDES = MAP_SIDES
const kit = await Kit.start()

/** Every theme for one bot; every layout and sidebar, each in another theme. */
const everywhere = (fixture: FixtureName, bot = 'kite'): { name: string; look: Look }[] => [
  ...THEMES.map((theme) => ({ name: `${fixture} ${theme} one`, look: { fixture, view: 'one' as const, settings: { theme } } })),
  ...LAYOUTS.map((layout, i) => ({ name: `${fixture} ${layout}`, look: { fixture, view: 'all' as const, settings: { layout, theme: THEMES[i % 6]! } } })),
  ...SIDES.map((side, i) => ({
    name: `${fixture} ${side}`,
    look: { fixture, view: 'side' as const, settings: { side, theme: THEMES[i * 2]! }, more: { focus: { kind: 'bot' as const, bot } } }
  }))
]
async function good(looks: { name: string; look: Look }[]): Promise<void> {
  if (!kit) return
  const bad: string[] = []
  await inParallel(looks, async ({ name, look }) => {
    const problems = await kit.check(look).catch((error: Error) => [error.message])
    if (problems.length) bad.push(`${name}\n    ${problems.slice(0, 5).join('\n    ')}`)
  })
  assert.equal(bad.sort().join('\n'), '')
}
const textOf = async (look: Look, query = 'body'): Promise<string> => {
  if (!kit) return ''
  const { page } = await kit.open(look)
  const text = await page.run((q) => document.querySelector<HTMLElement>(q)!.innerText, query)
  assert.deepEqual(page.errors, [])
  await page.close()
  return text
}

describe('nothing to draw', () => {
  const said: [FixtureName, 'one' | 'all', string][] = [
    ['loading', 'one', words.loading],
    ['failed', 'one', words.cannot.late.hint],
    ['unreadable', 'one', words.cannot.changed.title],
    ['empty', 'one', words.empty],
    ['empty', 'all', words.empty],
    ['noProjects', 'all', words.emptyAll]
  ]
  for (const [fixture, view, sentence] of said) {
    drawn(`${fixture}, ${view}: says so`, async () => {
      if (kit) assert.ok((await textOf({ fixture, view }, '#stage')).includes(sentence))
    })
  }
  drawn('no projects, and nobody chose a bot yet: says so', async () => {
    if (kit) assert.ok((await textOf({ fixture: 'noProjects', view: 'one', more: { lastViewed: null } }, '#stage')).includes(words.emptyAll))
  })
  drawn('no bots, or no projects: the rest is still drawn', () =>
    good([...everywhere('noBots').filter(({ look }) => look.view !== 'side'), ...everywhere('noProjects').filter(({ look }) => look.view !== 'all')]))
})

describe('why Orca cannot be read', () => {
  const reasons: [FailureReason, Cause][] = [['not-mac', 'not-mac'], ['no-orca', 'no-orca'], ['timeout', 'late'], ['exit-code', 'error'], ['orca-error', 'error'], ['not-started', 'not-started'], ['not-json', 'changed'], ['missing-field', 'changed']]
  const withReason = (fixture: 'failed' | 'old', failure: FailureReason) => {
    const base = fixtures[fixture]() as Fixture
    return { snapshot: { ...base.snapshot, failure } }
  }
  drawn('on the page and in the sidebar, in both languages, and hope only where another try can help', () =>
    inParallel(reasons.flatMap(([failure, cause]) => (['zh', 'en'] as const).flatMap((language) => (['one', 'all', 'side'] as const).map((view) => ({ failure, cause, language, view })))), async ({ failure, cause, language, view }) => {
      if (!kit) return
      const { cannot, again } = wordsIn(language)
      const text = await textOf({ fixture: 'failed', view, settings: { language }, more: withReason('failed', failure) }, '#stage')
      const says = `${failure} ${language} ${view}: ${text}`
      assert.ok(text.includes(cannot[cause].title) && text.includes(cannot[cause].hint), says)
      assert.equal(text.includes(again), mayPass(cause), says)
    }))
  drawn('beside an old picture too: in the heading, and in the sidebar in its hint', async () => {
    if (!kit) return
    const more = withReason('old', 'timeout')
    for (const language of ['zh', 'en'] as const) {
      const why = wordsIn(language).cannot.late.short
      assert.ok((await textOf({ fixture: 'old', view: 'one', settings: { language }, more }, '#sub')).includes(why))
      const { page } = await kit.open({ fixture: 'old', view: 'side', settings: { language }, more: { ...more, focus: { kind: 'bot', bot: 'kite' } } })
      assert.ok((await page.run(() => document.getElementById('stage')!.title)).includes(why))
      await page.close()
    }
  })
})

describe('a session that failed', () => {
  drawn('is drawn in every look, by name, and says so in Orca’s word: neither done nor in need of anybody', async () => {
    await good(everywhere('broken'))
    if (!kit) return
    await inParallel(everywhere('broken').flatMap((each) => (['zh', 'en'] as const).map((language) => ({ ...each, language }))), async ({ name, look, language }) => {
      const { page } = await kit.open({ ...look, settings: { ...look.settings, language } })
      const { state } = wordsIn(language)
      const seen = await page.run(() => Array.from(document.querySelectorAll<HTMLElement>('#stage button[data-sid*="证书"]')).map((one) => `${one.title} ${one.getAttribute('aria-label') ?? ''} ${one.innerText}`))
      assert.ok(seen.length > 0 && seen.every((text) => text.includes(state.fail) && !text.includes(state.stop) && !text.includes(state.done)), `${name}: ${seen[0]}`)
      await page.close()
    })
  })
  drawn('the heading counts it, and does not say that all is done', async () => {
    for (const [language, says] of [['zh', '失败 1 个'], ['en', '1 failed']] as const) {
      const text = await textOf({ fixture: 'onlyBroken', view: 'one', settings: { language } }, '#sub')
      if (kit) assert.ok(text.includes(says) && !text.includes(wordsIn(language).allDone), text)
    }
  })
})

describe('bots that share a project', () => {
  for (const count of [1, 3, 4, 5, 6] as const) {
    drawn(`${count} shared projects: in every theme each names the others in the hint of its line, also on the page of no bot`, async () => {
      if (!kit) return
      for (const size of [[1060, 760], [680, 760]] as [number, number][]) for (const bot of ['kite', null]) await inParallel(THEMES, async (theme) => {
        const look: Look = { fixture: `sharing${count}`, view: 'one', size, settings: { theme }, more: { lastViewed: { bot } } }
        const others = ['Night Owl', '青苔', '灯塔', ...(bot ? [] : ['纸鸢工坊'])]
        if (size[0] > 1000) assert.deepEqual(await kit.check(look), [], `${theme} ${size} ${bot}`)
        const { page } = await kit.open(look)
        const missing = await page.run((names) =>
          Array.from(document.querySelectorAll<HTMLElement>('#stage section[data-p]')).flatMap((project) => {
            const seen = Array.from(project.querySelectorAll<HTMLElement>('.ov-crew>button')).filter((one) => one.getClientRects().length > 0 && getComputedStyle(one).visibility === 'visible')
            const said = seen.map((one) => one.title).join(' ')
            return names.filter((name) => !said.includes(name)).map((name) => `${project.dataset.p}: ${name}`)
          }), others)
        assert.deepEqual(missing, [], `${theme} ${size} ${bot}`)
        assert.equal(await page.run(() => document.querySelectorAll('#stage section[data-p]').length), count)
        await page.close()
      })
    })
  }
})

describe('every look with other data', () => {
  drawn('names as long as they can get', () => good(everywhere('long')))
  drawn('names that are HTML, two bots with one name, a bot called 没挂机器人', async () => {
    await good(everywhere('nasty', 'a'))
    if (!kit) return
    const { page } = await kit.open({ fixture: 'nasty', view: 'all' })
    assert.equal(await page.run(() => (window as { hacked?: number }).hacked ?? 0), 0)
    assert.equal(await page.run(() => document.querySelectorAll('#stage script, #stage b b, #stage img[src="x"]').length), 0)
    await page.close()
  })
  drawn('sessions without a name yet show their agent, in every look', async () => {
    await good(everywhere('unnamed'))
    if (!kit) return
    await inParallel(everywhere('unnamed'), async ({ name, look }) => {
      const { page } = await kit.open(look)
      const names = await page.run(() =>
        Array.from(document.querySelectorAll<HTMLElement>('#stage button[data-sid]')).map((one) => `${one.innerText} ${one.title} ${one.getAttribute('aria-label')}`)
      )
      assert.ok(names.length > 0 && names.every((text) => /Claude|Codex|Antigravity/.test(text)), `${name}: ${names[0]}`)
      await page.close()
    })
  })
  drawn('half an emoji in the bots’ names', () => good(everywhere('halfEmoji')))
  drawn('names that every object has: drawn, and no line is missing', async () => {
    await good(everywhere('builtIn', 'b0'))
    if (!kit) return
    await inParallel(LAYOUTS, async (layout) => {
      const { page } = await kit.open({ fixture: 'builtIn', view: 'all', settings: { layout } })
      const lines = await page.run(() => {
        const drawn = Array.from(document.querySelectorAll<SVGElement>('#stage svg [data-b][data-p]'))
        return [...new Set(drawn.filter((line) => /[MLHV]/.test(line.innerHTML)).map((line) => `${line.dataset.b}|${line.dataset.p}`))].length
      })
      assert.equal(lines, 15, layout)
      await page.close()
    })
  })
  drawn('counts not known, and rows left out', () => good([...everywhere('needsUnknown'), ...everywhere('partial')]))
  drawn('no bot at all in view', () => good(THEMES.map((theme) => ({ name: theme, look: { fixture: 'loose', view: 'one', settings: { theme } } }))))
})

describe('old data', () => {
  drawn('says how old, counts read 「?」, and red and blue are gone everywhere', async () => {
    if (!kit) return
    await inParallel(everywhere('old'), async ({ name, look }) => {
      const { page } = await kit.open({ ...look, settings: { ...look.settings, motion: 'on' } })
      const seen = await page.run((side) => {
        const sample = document.querySelector('#stage')!.appendChild(document.createElement('i'))
        const colour = (value: string) => ((sample.style.color = value), getComputedStyle(sample).color)
        return {
          text: document.querySelector<HTMLElement>(side ? '#stage' : '.page')!.innerText,
          hints: Array.from(document.querySelectorAll('[title],[aria-label]')).map((one) => `${one.getAttribute('title')} ${one.getAttribute('aria-label')}`).join(' '),
          grey: ['--stop', '--run', '--watch'].every((name) => colour(`var(${name})`) === colour('var(--muted)')),
          filter: getComputedStyle(document.getElementById('stage')!).filter,
          moving: document.getAnimations().filter((one) => one.effect!.getComputedTiming().iterations === Infinity).length
        }
      }, look.view === 'side')
      assert.ok((look.view === 'side' ? seen.hints : seen.text).includes('5 分钟前的数据'), name)
      if (look.view !== 'side') assert.ok(seen.text.includes('? 个停下等你'), name)
      assert.ok(seen.grey && seen.filter === 'grayscale(1)' && seen.moving === 0, `${name} ${JSON.stringify({ ...seen, text: '', hints: '' })}`)
      assert.deepEqual(page.errors, [])
      await page.close()
    })
  })
  drawn('rows left out: 至少, in words and beside the signs', async () => {
    if (!kit) return
    const text = await textOf({ fixture: 'partial', view: 'one' })
    assert.ok(text.includes('开了至少 7 个会话') && text.includes('≥1') && text.includes(words.partial), text.slice(0, 200))
  })
  drawn('what waits for the owner is not known', async () => {
    if (kit) assert.ok((await textOf({ fixture: 'needsUnknown', view: 'one', settings: { theme: 'workshop' } })).includes('? 件等你'))
  })
})

describe('刚启动', () => {
  drawn('is lit in every look, and nothing red is faded by it', async () => {
    if (!kit) return
    const bad: string[] = []
    await inParallel(everywhere('started'), async ({ name, look }) => {
      const { page, fixture } = await kit.open(look)
      await page.until(() => document.querySelector('#stage [data-sid*="新开的会话"]'))
      const expected = { ...expectedOf(fixture, look.view), started: true }
      const problems = [...page.errors, ...(await page.run(probe, expected))]
      if (!(await page.run(() => document.body.innerHTML.includes('刚启动')))) problems.push('says nothing')
      if (problems.length) bad.push(`${name}\n    ${problems.join('\n    ')}`)
      await page.close()
    })
    assert.equal(bad.sort().join('\n'), '')
  })
})

describe('everything done', () => {
  drawn('nothing moves, though motion is on', async () => {
    if (!kit) return
    const bad: string[] = []
    await inParallel(everywhere('quiet'), async ({ name, look }) => {
      const problems = await kit.check({ ...look, settings: { ...look.settings, motion: 'on' } }, 1700)
      if (problems.length) bad.push(`${name}: ${problems.join(', ')}`)
    })
    assert.equal(bad.join('\n'), '')
  })
})

test('ends', () => kit?.close())
