// Runs in the test page: a stand-in for the `orca` that Orca gives a frame. It answers from the
// fixture in the page and keeps what it was asked in `fake.asked`; tests change `fake.fixture` and
// call `fake.push` or `fake.move`. With no fixture, the answers come from the real worker.
import type { AdjustInput, ChangedWhat, FocusAnswer, Settings } from '../../src/protocol.ts'
import type { Fixture } from './worlds.ts'

type Handler = (payload: never) => unknown
const handlers = new Map<string, Set<Handler>>()
const on = (event: string, handler: Handler) => {
  if (!handlers.has(event)) handlers.set(event, new Set())
  handlers.get(event)!.add(handler)
  return { dispose: () => handlers.get(event)!.delete(handler) }
}
const emit = (event: string, payload: unknown) => {
  for (const handler of handlers.get(event) ?? []) handler(payload as never)
}
const refuse = (code: string) => Object.assign(new Error(code), { code })
const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const fixture = JSON.parse(document.getElementById('fixture')!.textContent!) as Fixture | null
if (fixture?.now) {
  const { now } = Date
  const shift = fixture.now - now()
  Date.now = () => now() + shift
}
const undos = new Map<string, () => void>()

const fake = {
  fixture,
  asked: [] as { name: string; input: unknown }[],
  /** How long a request takes, by name. */
  slow: {} as Record<string, number>,
  /** Requests that fail, by name, with this code. */
  failing: {} as Record<string, string>,
  /** What `focus` says for each workspace, and how long it takes to. */
  places: {} as Record<string, { answer: FocusAnswer; ms: number }>,
  where: null as string | null,
  /** Another start of the worker counts its versions anew. */
  run: 'run-1',
  unreadable: false,
  /** What a round by hand finds. */
  refresh: () => ({ ok: true }),
  /** Why an upload that the fixture does not have is not there. */
  noUpload: 'changed',
  push(what: ChangedWhat[]) {
    if (fake.fixture) fake.fixture.snapshot.version++
    emit('changed', { run: fake.run, version: fake.fixture?.snapshot.version ?? Date.now(), what })
  },
  emit,
  move(workspaceId: string | null) {
    fake.where = workspaceId
    emit('workspace.changed', { context: workspaceId && { workspaceId, branch: '', displayName: '', terminals: [] } })
  },
  theme(dark: boolean) {
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.classList.toggle('light', !dark)
    emit('theme', { colorScheme: dark ? 'dark' : 'light' })
  }
}

function adjust({ op, key, bot }: AdjustInput): { undo: string } {
  const { snapshot } = fake.fixture!
  const before = structuredClone(snapshot.projects)
  for (const project of snapshot.projects) {
    if (project.key === key && (op === 'hide' || op === 'show')) project.hidden = op === 'hide'
    if (project.key === key && (op === 'pin' || op === 'unpin')) project.pinned = op === 'pin'
    if (op === 'duty' || op === 'offDuty') {
      if (project.key !== key) continue
      const on = op === 'duty'
      if (project.private) project.responsible = [...project.responsible.filter((id) => id !== bot), ...(on ? [bot!] : [])]
      else {
        const link = project.links.find(({ botId }) => botId === bot) ?? { botId: bot!, sessions: 0, sources: [], responsible: on }
        project.links = [...project.links.filter((one) => one !== link), ...(on || link.sessions ? [{ ...link, responsible: on }] : [])]
      }
      continue
    }
    if (project.private) continue
    for (const session of [...project.active, ...project.done, ...project.unknown]) {
      if (session.key === key) session.owner = op === 'assign' ? { botId: bot!, source: 'manual' } : null
    }
  }
  const token = `undo-${undos.size}`
  undos.set(token, () => (snapshot.projects = before))
  return { undo: token }
}

const answers: Record<string, (input: never) => unknown> = {
  hello: () => {
    if (fake.unreadable) return { unreadable: true }
    const { snapshot, settings, lastViewed, show } = fake.fixture!
    delete fake.fixture!.show
    return { pageId: 'page', run: fake.run, version: snapshot.version, settings, lastViewed, ...(show ? { show } : {}) }
  },
  snapshot: () => fake.unreadable ? { unreadable: true } : ({ run: fake.run, version: fake.fixture!.snapshot.version, snapshot: fake.fixture!.snapshot, starts: { lastId: fake.fixture!.snapshot.starts.lastId } }),
  starts: ({ after }: { after: number }) => ({
    events: fake.fixture!.events.filter((event) => event.id > after),
    lastId: fake.fixture!.snapshot.starts.lastId
  }),
  avatars: ({ botIds }: { botIds: string[] }) =>
    Object.fromEntries(botIds.map((id) => [id, fake.fixture!.avatars[id] ?? { missing: 'no-picture' }])),
  upload: ({ code }: { code: string }) => (fake.fixture!.uploads?.[code] ? { png: fake.fixture!.uploads[code], parts: 1 } : { missing: fake.noUpload }),
  viewed: () => ({ ok: true }),
  reset: () => {
    fake.unreadable = fake.fixture!.snapshot.adjustmentsMissing = false
    return { ok: true }
  },
  open: () => ({ ok: true }),
  adjust,
  forgetTimes: () => ({ ok: true }),
  timeline: ({ day }: { day: string }) => {
    const found = fake.fixture!.days?.[day]
    if (!found) throw refuse('unavailable')
    return found
  },
  ignore: ({ item, since, on }: { item: number; since: number; on: boolean }) => {
    for (const { waiting } of Object.values(fake.fixture!.days ?? {})) {
      for (const one of waiting.items) {
        if (one.item !== item) continue
        if (on) one.ignored = since
        else delete one.ignored
      }
    }
    fake.push(['snapshot'])
    return { ok: true }
  },
  refresh: () => fake.refresh(),
  undo: ({ token }: { token: string }) => {
    undos.get(token)?.()
    return { ok: undos.delete(token) }
  },
  settings: () => fake.fixture!.settings,
  setSettings: ({ patch }: { patch: Partial<Settings> }) => (fake.fixture!.settings = { ...fake.fixture!.settings, ...patch }),
  focus: async ({ workspaceId }: { workspaceId: string | null }) => {
    const place = fake.places[workspaceId ?? '']
    if (place) await later(place.ms)
    return place?.answer ?? fake.fixture!.focus
  }
}

async function request(name: string, input?: unknown): Promise<unknown> {
  fake.asked.push({ name, input: structuredClone(input) })
  const ms = fake.slow[name] ?? (name === 'hello' ? fake.fixture?.helloMs : 0)
  if (ms) await later(ms)
  if (fake.failing[name]) throw refuse(fake.failing[name])
  if (fake.fixture) return structuredClone(await answers[name]!(input as never))
  const answer = await fetch('/live', { method: 'POST', body: JSON.stringify({ name, input }) })
  const { output, code } = (await answer.json()) as { output?: unknown; code?: string }
  if (code) throw refuse(code)
  return output
}

Object.assign(window, {
  fake,
  orca: {
    locale: new URL(document.URL).searchParams.get('locale') ?? 'zh-CN',
    on,
    plugin: { request, on },
    host: { call: async () => (fake.where ? { workspaceId: fake.where } : null) },
    document: { get: async () => ({}) }
  }
})
export type Fake = typeof fake
