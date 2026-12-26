// Pictures the owner uploaded: drawn well in every place, small on the page, and a broken one is a letter.
import { assert, describe, test } from 'orca/testing'
import type { AvatarAnswer, FocusAnswer, Layout, Side, Theme } from '../../src/protocol.ts'
import { words } from '../../src/ui/words.ts'
import { base64, codeOf, png } from '../png.ts'
import type { Page } from './browser.ts'
import { timeline } from './days.ts'
import { inParallel, Kit, type Look, MAP_SIDES } from './kit.ts'
import { drawn } from './only.ts'
import { picture } from './worlds.ts'

const kit = await Kit.start()
const THEMES = Object.keys(words.themes) as Theme[]
const LAYOUTS = Object.keys(words.layouts) as Layout[]
const SIDES = MAP_SIDES
const KITE: FocusAnswer = { kind: 'bot', bot: 'kite' }

const upload = (bytes: Uint8Array) => ({ answer: { upload: codeOf(bytes) } as AvatarAnswer, entry: [codeOf(bytes), base64(bytes)] as const })
const plain = upload(png())
const clear = upload(png({ ground: [0, 0, 0, 0], disc: [230, 120, 40, 255] }))
const moving = upload(png({ ground: [20, 160, 60, 255], then: [200, 30, 30, 255] }))
const heavy = upload(png({ noise: 7 }))
const cut = upload(png({ noise: 9 }).subarray(0, 60))
const empty = upload(png({ ground: [0, 0, 0, 0] }))
const more = (avatars: Record<string, AvatarAnswer>, focus: FocusAnswer = KITE): NonNullable<Look['more']> => ({
  avatars, focus, lastViewed: { bot: 'kite' },
  uploads: Object.fromEntries([plain, clear, moving, heavy, cut, empty].map(({ entry }) => entry))
})
const CREW = more({ harbor: plain.answer, kite: clear.answer, owl: moving.answer, moss: heavy.answer, quill: picture('#e2a05f'), ember: plain.answer })
/** The addresses of all pictures drawn, uploads only. */
const uploads = (page: Page) =>
  page.run(() =>
    Array.from(document.querySelectorAll('#stage img, #stage image'))
      .map((one) => one.getAttribute('src') ?? one.getAttribute('href') ?? '')
      .filter((src) => src.startsWith('data:image/webp'))
  )

describe('uploaded pictures', () => {
  const looks: Look[] = THEMES.flatMap((theme) =>
    [false, true].flatMap((dark) => [
      { fixture: 'busy' as const, view: 'one' as const, dark, settings: { theme }, more: CREW },
      ...LAYOUTS.map((layout) => ({ fixture: 'busy' as const, view: 'all' as const, dark, settings: { theme, layout }, more: CREW })),
      ...SIDES.map((side) => ({ fixture: 'busy' as const, view: 'side' as const, dark, settings: { theme, side }, more: CREW }))
    ])
  )
  drawn('drawn well in every theme, layout and sidebar, light and dark', async () => {
    if (!kit) return
    const bad: string[] = []
    await inParallel(looks, async (look) => {
      const problems = await kit.check(look).catch((error: Error) => [error.message])
      if (problems.length) bad.push(`${look.view} ${JSON.stringify(look.settings)} ${look.dark}\n    ${problems.slice(0, 4).join('\n    ')}`)
    })
    assert.equal(bad.sort().join('\n'), '')
  })

  drawn('a picture fills a round or squared frame that has a ground, and is square itself', async () => {
    if (!kit) return
    await inParallel(looks.filter((look) => !look.dark), async (look) => {
      const { page } = await kit.open(look)
      const what = `${look.view} ${JSON.stringify(look.settings)}`
      await page.until(() => document.querySelector('#stage :is(img[src^="data:image/webp"],image[href^="data:image/webp"])'))
      const seen = await page.run(() =>
        Array.from(document.querySelectorAll('#stage :is(img[src^="data:image/webp"],image[href^="data:image/webp"])')).map((one) => {
          const { width, height } = one.getBoundingClientRect()
          const frame = one.closest('.sea-av') ? one.previousElementSibling! : one.closest('.sf-av') ?? (one.parentElement!.matches('.iv-s') ? one : one.parentElement!)
          const box = frame.getBoundingClientRect()
          const style = getComputedStyle(frame)
          return {
            square: Math.abs(width - height) < 0.6,
            fills: width >= box.width * 0.72 && width <= box.width + 1,
            ground: frame.matches('circle') ? style.fill : style.backgroundColor
          }
        })
      )
      assert.ok(seen.length > 0, what)
      for (const one of seen) assert.ok(one.square && one.fills && !/^(none|transparent|rgba\(0, 0, 0, 0\))$/.test(one.ground), `${what} ${JSON.stringify(one)}`)
      assert.deepEqual(page.errors, [], what)
      await page.close()
    })
  })

  drawn('sea: an upload is a porthole on the stand, not a figure', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'one', settings: { theme: 'sea' }, more: CREW })
    assert.equal(await page.run(() => document.querySelectorAll('.sea-statue .sea-fig > image[clip-path]').length), 1)
    await page.close()
  })

  drawn('the timeline has them on every page of it, and nothing of one that was replaced', async () => {
    if (!kit) return
    const looks = (['all', 'one', 'side'] as const).flatMap((view) => THEMES.map((theme): Look => ({ fixture: 'busy', view, settings: { theme, view: 'timeline', side: 'timeline' }, more: { ...timeline(), ...CREW, settings: { ...timeline().settings!, view: 'timeline', side: 'timeline' } } })))
    await inParallel(looks, async (look) => {
      const { page } = await kit.open(look)
      await page.until(() => document.querySelector('.tl-sheet :is(img[src^="data:image/webp"],image[href^="data:image/webp"])'))
      const kite = (text: string) => text.split('data:image/webp').length - 1
      const before = await uploads(page)
      assert.ok(before.length > 0 && kite(await page.run(() => document.querySelector('.tl')!.outerHTML)) >= before.length)
      await page.run((code) => {
        for (const id of Object.keys(fake.fixture!.avatars)) fake.fixture!.avatars[id] = { upload: code }
        fake.push(['avatars'])
      }, plain.entry[0])
      await page.until((old) => {
        const now = Array.from(document.querySelectorAll('.tl-sheet img,.tl-sheet image')).map((one) => one.getAttribute('src') ?? one.getAttribute('href') ?? '').filter((src) => src.startsWith('data:image/webp'))
        return now.length > 0 && new Set(now).size === 1 && !now.includes(old!)
      }, before.find((src) => src.length > 0 && src !== before.at(-1)) ?? before[0])
      assert.deepEqual(page.errors, [])
      await page.close()
    })
  })

  drawn('the list to pick a bot from has them too', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'side', more: more(CREW.avatars!, { kind: 'none' }) })
    await page.until(() => document.querySelectorAll('.ov-pick img[src^="data:image/webp"]').length === 5)
    await page.close()
  })

  drawn('the page keeps a small still one, whatever came', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'all', more: CREW })
    const all = await uploads(page)
    assert.ok(all.length >= 5)
    // 1.4 MB came, of noise, which nothing makes small. A picture of something has 5 to 40 KB.
    assert.ok(all.every((src) => src.length < 300_000), String(all.map((src) => src.length)))
    const { page: still } = await kit.open({ fixture: 'busy', view: 'one', more: more({ kite: moving.answer }) })
    const [src] = await uploads(still)
    const colour = await still.run(async (address) => {
      const image = new Image()
      image.src = address!
      await image.decode()
      const pen = document.createElement('canvas').getContext('2d')!
      pen.drawImage(image, 0, 0, 1, 1)
      return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3)
    }, src)
    assert.ok(colour[1]! > 120 && colour[0]! < 80, `the first picture, not the second: ${colour}`)
    await page.close()
    await still.close()
  })

  drawn('one that does not decode, one with nothing on it and one that is gone are letters; the others stay', async () => {
    if (!kit) return
    const avatars = { harbor: plain.answer, kite: cut.answer, owl: empty.answer, moss: { upload: 'aaaaaaaaaaaaaaaa' }, quill: { missing: 'broken' } }
    const { page } = await kit.open({ fixture: 'busy', view: 'side', more: more(avatars, { kind: 'none' }) })
    await page.until(() => document.querySelector('.ov-pick img[src^="data:image/webp"]'))
    const seen = await page.run(() =>
      Object.fromEntries(Array.from(document.querySelectorAll<HTMLElement>('[data-choose]')).map((one) => [one.dataset.choose, one.querySelector('img')!.src.includes('text') ? 'letter' : 'picture']))
    )
    assert.deepEqual(seen, { harbor: 'picture', kite: 'letter', owl: 'letter', moss: 'letter', quill: 'letter', ember: 'letter' })
    assert.deepEqual(page.errors, [])
    await page.close()
  })

  /** The clock the page asks again by. */
  const pass = (page: Page, ms: number) =>
    page.run((more) => {
      const now = performance.now.bind(performance)
      performance.now = () => now() + more
      fake.push(['snapshot'])
    }, ms)
  const face = (page: Page) => page.run(() => document.querySelector<HTMLImageElement>('[data-choose=kite] img')!.src)
  const askedFor = (page: Page, code: string) =>
    page.run((wanted) => fake.asked.filter((one) => one.name === 'upload' && (one.input as { code: string }).code === wanted).length, code)
  const soon = () => new Promise((resolve) => setTimeout(resolve, 400))
  const replaced = async (page: Page, why: string) => {
    await page.until(() => document.querySelector('[data-choose=kite] img[src^="data:image/webp"]'))
    await page.run((code, reason) => {
      fake.noUpload = reason
      fake.fixture!.uploads = {}
      fake.fixture!.avatars.kite = { upload: code }
      fake.push(['avatars'])
    }, clear.entry[0], why)
    await soon()
  }

  for (const why of ['changed', 'missing', 'no-home']) {
    drawn(`${why}: the picture that was there stays, and the new one comes within the next minute`, async () => {
      if (!kit) return
      const { page } = await kit.open({ fixture: 'busy', view: 'side', more: more({ kite: plain.answer }, { kind: 'none' }) })
      await page.until(() => document.querySelector('[data-choose=kite] img[src^="data:image/webp"]'))
      const old = await face(page)
      await replaced(page, why)
      assert.equal(await face(page), old)
      await page.run((code, data) => (fake.fixture!.uploads = { [code]: data }), ...clear.entry)
      await pass(page, 30_000)
      await soon()
      assert.equal(await askedFor(page, clear.entry[0]), 1, 'not before a minute is over')
      await pass(page, 31_000)
      await page.until((before) => {
        const { src } = document.querySelector<HTMLImageElement>('[data-choose=kite] img')!
        return src.startsWith('data:image/webp') && src !== before
      }, old)
      assert.equal(await askedFor(page, clear.entry[0]), 2)
      await page.close()
    })
  }

  drawn('a picture that never comes: the letter after two minutes, and requests that end', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'side', more: more({ kite: plain.answer }, { kind: 'none' }) })
    await replaced(page, 'changed')
    const isLetter = async () => (await face(page)).includes('text')
    const seen: boolean[] = [await isLetter()]
    for (let minute = 1; minute <= 12; minute++) {
      await pass(page, 61_000)
      await page.run(() => fake.push(['snapshot']))
      await soon()
      seen.push(await isLetter())
    }
    assert.deepEqual(seen.slice(0, 4), [false, false, true, true])
    assert.equal(await askedFor(page, clear.entry[0]), 6)
    // Seen again: another round, and this time it is there.
    await page.run((code, data) => {
      fake.fixture!.uploads = { [code]: data }
      document.dispatchEvent(new Event('visibilitychange'))
      fake.push(['snapshot'])
    }, ...clear.entry)
    await page.until(() => document.querySelector('[data-choose=kite] img[src^="data:image/webp"]'))
    assert.equal(await askedFor(page, clear.entry[0]), 7)
    await page.close()
  })

  drawn('a file that is no picture is not asked for again until the code changes', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'side', more: more({ kite: plain.answer }, { kind: 'none' }) })
    for (const why of ['unsafe-picture', 'too-big']) {
      await page.run((code) => ((fake.fixture!.uploads = { [code[0]]: code[1] }), (fake.fixture!.avatars.kite = { upload: code[0] }), fake.push(['avatars'])), plain.entry)
      await replaced(page, why)
      assert.ok((await face(page)).includes('text'), why)
      const count = await askedFor(page, clear.entry[0])
      await pass(page, 200_000)
      await page.run(() => fake.push(['snapshot', 'avatars']))
      await soon()
      assert.equal(await askedFor(page, clear.entry[0]), count, why)
    }
    await page.close()
  })

  drawn('the worker does not answer for a while: asked again, and each picture is asked for only once', async () => {
    if (!kit) return
    const { page } = await kit.open({ fixture: 'busy', view: 'side', more: more({ kite: plain.answer }, { kind: 'none' }) })
    const asked = () => page.run(() => fake.asked.filter((one) => one.name === 'upload').length)
    await page.until(() => document.querySelector('.ov-pick img[src^="data:image/webp"]'))
    assert.equal(await asked(), 1)
    await page.run((code) => {
      fake.failing.upload = 'unavailable'
      fake.fixture!.avatars.kite = { upload: code }
      fake.push(['avatars'])
    }, clear.entry[0])
    await page.until(() => fake.asked.filter((one) => one.name === 'upload').length === 2)
    const before = (await page.run(() => document.querySelector<HTMLImageElement>('[data-choose=kite] img')!.src))
    assert.ok(before.startsWith('data:image/webp'), 'the old one until the new one is there')
    await page.run(() => {
      fake.failing = {}
      fake.push(['snapshot'])
    })
    await page.until((old) => {
      const { src } = document.querySelector<HTMLImageElement>('[data-choose=kite] img')!
      return src.startsWith('data:image/webp') && src !== old
    }, before)
    const count = await asked()
    await page.run(() => fake.push(['snapshot', 'avatars']))
    await new Promise((resolve) => setTimeout(resolve, 200))
    assert.equal(await asked(), count)
    await page.close()
  })
})

test('ends', () => kit?.close())
