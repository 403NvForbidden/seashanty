// A headless Chromium driven over its own debugging pipe, so that the tests need no package. It
// uses a browser that is already on this computer: PLUGIN_TEST_BROWSER, one that Playwright
// downloaded, or Google Chrome. Without any, the tests that draw say so and pass.
import { spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const home = process.env.HOME ?? ''

function newest(folder: string, prefix: string, inside: string[]): string[] {
  if (!existsSync(folder)) return []
  const versions = readdirSync(folder).filter((name) => name.startsWith(prefix)).sort().reverse()
  return versions.flatMap((version) => inside.map((path) => join(folder, version, path)))
}

/** `PLUGIN_TEST_BROWSER` when it is given, and then no other. */
export function findBrowser(): string | null {
  const given = process.env.PLUGIN_TEST_BROWSER
  if (given) return existsSync(given) ? given : null
  const cache = [join(home, 'Library/Caches/ms-playwright'), join(home, '.cache/ms-playwright')]
  const places = [
    ...cache.flatMap((folder) =>
      newest(folder, 'chromium_headless_shell-', [
        'chrome-headless-shell-mac-arm64/chrome-headless-shell',
        'chrome-headless-shell-mac-x64/chrome-headless-shell',
        'chrome-headless-shell-linux64/chrome-headless-shell'
      ])
    ),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ]
  return places.find((path) => path && existsSync(path)) ?? null
}

interface Answer {
  id?: number
  sessionId?: string
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { message: string }
}

export interface Page {
  /** What the page threw or wrote with `console.error`. */
  readonly errors: string[]
  goto(url: string): Promise<void>
  /** Runs in the page; arguments and result travel as JSON. */
  run<A extends readonly unknown[], R>(work: (...args: A) => R | Promise<R>, ...args: A): Promise<R>
  /** Until it is true in the page. */
  until<A extends readonly unknown[]>(ready: (...args: A) => unknown, ...args: A): Promise<void>
  resize(width: number, height: number): Promise<void>
  /** Real input at an element's middle. */
  click(selector: string, options?: { right?: boolean }): Promise<void>
  hover(selector: string): Promise<void>
  /** Turns the wheel at a place in an element, from its left edge. Down is positive. */
  wheel(selector: string, x: number, by: { x?: number; y?: number }, modifiers?: { shift?: boolean }): Promise<void>
  /** Fingers on the glass: each list is where they are at that moment, and an empty one lifts them. */
  touch(moments: readonly (readonly { x: number; y: number }[])[]): Promise<void>
  press(key: string, modifiers?: { shift?: boolean }): Promise<void>
  media(features: Record<string, string>): Promise<void>
  shot(): Promise<Uint8Array>
  /** Layouts the browser has done so far. */
  layouts(): Promise<number>
  close(): Promise<void>
}

export interface Browser {
  /** `scale`: screen pixels for each pixel of the page. */
  open(width: number, height: number, scale?: number): Promise<Page>
  close(): void
}

const KEYS: Record<string, number> = { '+': 187, '-': 189, '0': 48, ArrowLeft: 37, Escape: 27, Tab: 9, Enter: 13, F10: 121, m: 77, r: 82, ArrowDown: 40, ArrowRight: 39 }

export function launch(path: string): Browser {
  const child = spawn(
    path,
    ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
  )
  const [, , , toBrowser, fromBrowser] = child.stdio
  // Only a question under way keeps Node running: a test that fails halfway leaves no run hanging,
  // and the browser ends by itself when its pipe closes.
  child.unref()
  toBrowser.unref()
  fromBrowser.unref()
  const waiting = new Map<number, { resolve: (result: Record<string, unknown>) => void; reject: (error: Error) => void }>()
  const listeners = new Map<string, (answer: Answer) => void>()
  let last = 0
  let rest = ''
  const decoder = new TextDecoder()
  fromBrowser.on('data', (chunk) => {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split('\0')
    rest = parts.pop()!
    for (const part of parts) {
      const answer = JSON.parse(part) as Answer
      if (answer.id === undefined) listeners.get(answer.sessionId ?? '')?.(answer)
      else if (answer.error) waiting.get(answer.id)?.reject(new Error(answer.error.message))
      else waiting.get(answer.id)?.resolve(answer.result ?? {})
      if (answer.id !== undefined) waiting.delete(answer.id)
    }
    if (waiting.size === 0) fromBrowser.unref()
  })
  child.on('error', (error) => {
    for (const { reject } of waiting.values()) reject(error)
  })
  const send = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = ++last
      waiting.set(id, { resolve, reject })
      fromBrowser.ref()
      toBrowser.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`)
    })

  async function open(width: number, height: number, scale = 1): Promise<Page> {
    // Its own context: no page sees what another left behind.
    const { browserContextId } = await send('Target.createBrowserContext')
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
    const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })) as { sessionId: string }
    const ask = (method: string, params: object = {}) => send(method, params, sessionId)
    const errors: string[] = []
    let loaded = () => {}
    listeners.set(sessionId, ({ method, params = {} }) => {
      if (method === 'Page.loadEventFired') loaded()
      if (method === 'Runtime.exceptionThrown') {
        const { exceptionDetails: thrown } = params as { exceptionDetails: { text: string; exception?: { description?: string } } }
        errors.push(thrown.exception?.description ?? thrown.text)
      }
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        errors.push((params.args as { value?: unknown; description?: string }[]).map((arg) => arg.description ?? String(arg.value)).join(' '))
      }
      if (method === 'Log.entryAdded' && (params.entry as { level: string }).level === 'error') {
        errors.push((params.entry as { text: string }).text)
      }
    })
    const resize = (w: number, h: number) =>
      ask('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: false }).then(() => {})
    await Promise.all([ask('Page.enable'), ask('Runtime.enable'), ask('Log.enable'), ask('Performance.enable'), resize(width, height)])

    async function evaluate(expression: string): Promise<unknown> {
      const answer = await ask('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
      const { result, exceptionDetails } = answer as {
        result: { value?: unknown }
        exceptionDetails?: { text: string; exception?: { description?: string } }
      }
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value
    }
    // A test runner may wrap functions in a helper that the page does not have.
    const call = (work: unknown, args: readonly unknown[]) =>
      `(() => { const __name = (f) => f; return (${String(work)})(...${JSON.stringify(args)}) })()`

    async function middle(selector: string): Promise<{ x: number; y: number }> {
      const at = (await evaluate(
        call((query: string) => {
          const element = document.querySelector(query)
          element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          const box = element?.getBoundingClientRect()
          return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        }, [selector])
      )) as { x: number; y: number } | undefined
      if (!at) throw new Error(`nothing matches ${selector}`)
      return at
    }
    const mouse = (type: string, at: { x: number; y: number }, more: object = {}) => ask('Input.dispatchMouseEvent', { type, ...at, ...more })

    const page: Page = {
      errors,
      async goto(url) {
        const done = new Promise<void>((resolve) => (loaded = resolve))
        const hold = setInterval(() => {}, 1000)
        await ask('Page.navigate', { url })
        await done
        clearInterval(hold)
      },
      run: (work, ...args) => evaluate(call(work, args)) as never,
      async until(ready, ...args) {
        const end = Date.now() + 10_000
        while (!(await evaluate(call(ready, args)))) {
          if (Date.now() > end) throw new Error(`never became true: ${String(ready).slice(0, 200)}\n${errors.join('\n')}`)
          await new Promise((resolve) => setTimeout(resolve, 20))
        }
      },
      resize,
      async click(selector, { right = false } = {}) {
        const at = await middle(selector)
        const button = { button: right ? 'right' : 'left', clickCount: 1 }
        await mouse('mouseMoved', at)
        await mouse('mousePressed', at, button)
        await mouse('mouseReleased', at, button)
      },
      hover: async (selector) => void (await mouse('mouseMoved', await middle(selector))),
      async wheel(selector, x, { x: deltaX = 0, y: deltaY = 0 }, { shift = false } = {}) {
        const box = (await evaluate(call((query: string) => {
          const { left, top, height } = document.querySelector(query)!.getBoundingClientRect()
          return { left, middle: top + height / 2 }
        }, [selector]))) as { left: number; middle: number }
        await mouse('mouseWheel', { x: box.left + x, y: box.middle }, { deltaX, deltaY, modifiers: shift ? 8 : 0 })
      },
      async touch(moments) {
        for (const [i, points] of moments.entries()) {
          await ask('Input.dispatchTouchEvent', { type: points.length === 0 ? 'touchEnd' : i === 0 ? 'touchStart' : 'touchMove', touchPoints: points.map((point, id) => ({ ...point, id })) })
        }
      },
      async press(key, { shift = false } = {}) {
        const event = { key, code: key, windowsVirtualKeyCode: KEYS[key] ?? 0, modifiers: shift ? 8 : 0 }
        // Without its text, Enter does not press a button.
        await ask('Input.dispatchKeyEvent', { type: 'keyDown', ...event, ...(key === 'Enter' ? { text: '\r' } : {}) })
        await ask('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
      },
      media: async (features) =>
        void (await ask('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) })),
      async shot() {
        const { data } = (await ask('Page.captureScreenshot', { format: 'png' })) as { data: string }
        return Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      },
      async layouts() {
        const { metrics } = (await ask('Performance.getMetrics')) as { metrics: { name: string; value: number }[] }
        return metrics.find(({ name }) => name === 'LayoutCount')!.value
      },
      async close() {
        listeners.delete(sessionId)
        await send('Target.disposeBrowserContext', { browserContextId })
      }
    }
    return page
  }
  return { open, close: () => void child.kill('SIGKILL') }
}
