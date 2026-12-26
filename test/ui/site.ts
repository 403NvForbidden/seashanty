// Serves the pages to the test browser as Orca loads them: each .ts file on its own, with only its
// types taken out, in an empty page that has a global `orca`. That `orca` is fake-host.ts.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import * as nodeModule from 'node:module'
import type { Fixture } from './worlds.ts'

export const canServe = nodeModule.stripTypeScriptTypes !== undefined
export const OLD_NODE = 'this needs Node 22.13 or newer'
const plugin = new URL('../../', import.meta.url)
const built = new Map<string, string>()

/** The JavaScript of one file of the plugin, by its path in the plugin's folder. */
export function build(path: string): string {
  let code = built.get(path)
  if (code === undefined) {
    code = nodeModule.stripTypeScriptTypes!(readFileSync(new URL(path, plugin), 'utf8'))
    built.set(path, code)
  }
  return code
}

/** Every file a page loads, itself included. */
export function filesOf(entry: string): string[] {
  const found = new Set<string>()
  const visit = (path: string) => {
    if (found.has(path)) return
    found.add(path)
    for (const [, next] of build(path).matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*'(\.[^']+)'/gm)) {
      visit(new URL(next!, new URL(path, 'file:///')).pathname.slice(1))
    }
  }
  visit(entry)
  return [...found]
}

const ENTRIES: Record<string, string> = { '/page': '/src/page.ts', '/panel': '/src/panel.ts', '/look-only': '/test/ui/look-only.ts' }

export type Answerer = (name: string, input: unknown) => Promise<unknown>

export interface Site {
  /** Where to look at a fixture; `dark` is what Orca's own theme is. `look-only`: see look-only.ts. */
  url(kind: 'page' | 'panel' | 'look-only', fixture: string, options?: { dark?: boolean | undefined; locale?: string | undefined }): string
  close(): void
}

/** `live`: requests go to this instead, for a page on the real worker. */
export async function serve(fixtures: Record<string, () => Fixture>, live?: Answerer): Promise<Site> {
  const made = new Map<string, string>()
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://site')
    const send = (type: string, body: string, status = 200) => {
      response.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' })
      response.end(body)
    }
    if (url.pathname === '/live') {
      let body = ''
      const decoder = new TextDecoder()
      request.on('data', (chunk) => (body += decoder.decode(chunk, { stream: true })))
      request.on('end', () => {
        const { name, input } = JSON.parse(body) as { name: string; input: unknown }
        live!(name, input).then(
          (output) => send('application/json', JSON.stringify({ output: output ?? null })),
          (error: Error & { code?: string }) => send('application/json', JSON.stringify({ code: error.code ?? 'action_failed' }))
        )
      })
      return
    }
    if (url.pathname.endsWith('.ts')) {
      try {
        return send('text/javascript', build(url.pathname.slice(1)))
      } catch {
        return send('text/plain', 'no such file', 404)
      }
    }
    const entry = ENTRIES[url.pathname]
    if (!entry) return send('text/plain', '', url.pathname === '/favicon.ico' ? 200 : 404)
    const name = url.searchParams.get('fixture') ?? ''
    if (!made.has(name)) made.set(name, JSON.stringify(fixtures[name]?.() ?? null).replaceAll('<', '\\u003c'))
    send(
      'text/html',
      `<!doctype html><html class="${url.searchParams.has('dark') ? 'dark' : 'light'}"><head><meta charset="utf-8"></head><body>
<script id="fixture" type="application/json">${made.get(name)}</script>
<script type="module">import '/test/ui/fake-host.ts'; await import('${entry}')</script></body></html>`
    )
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  server.unref()
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    url: (kind, fixture, { dark = false, locale = '' } = {}) => `${base}/${kind}?fixture=${encodeURIComponent(fixture)}${dark ? '&dark' : ''}${locale ? `&locale=${encodeURIComponent(locale)}` : ''}`,
    close() {
      server.closeAllConnections()
      server.close()
    }
  }
}
