// Everything outside the worker, made up: the orca command, the plugin host, storage, bot homes, the
// Orca app, and a clock the test moves. No real command runs.
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, hostError, mockHost, mountWorker, type TestWorker } from 'orca/testing'
import type { OrcaWorkerApi } from 'orca/worker'
import type { Command, RunOutcome } from '../src/read.ts'
import { PLUGIN_ID, PLUGIN_LABEL } from '../src/self.ts'
import { begin, deactivate, type Backend } from '../src/worker.ts'
import type { Hello, SnapshotAnswer, Unreadable } from '../src/protocol.ts'
import { codeOf } from './png.ts'
import { answer, botId, bots, LEAK, projectId, sessionId, worktreeAnswer, type FakeWorkspace } from './orca.ts'

export const START = 1_800_000_000_000
export const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>'
const PICTURES = 'Contents/Resources/app.asar.unpacked/out/renderer/assets'

export const homeId = (n: number) => `folder:home-${n}`
/** As the plugin API names workspace `n`. */
export const apiId = (n: number) => `identity:key-${n}`
export const address = (n: number) => `term_${n}`

interface Row {
  id: string
  kind: 'worktree' | 'folder'
  name: string
  path: string
  branch: null
  hostId: string | null
  projectId: string | null
}

const folders: string[] = []
const workers: TestWorker[] = []
afterEach(async () => {
  for (const worker of workers.splice(0)) await worker.deactivate()
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

export async function tempFolder(): Promise<string> {
  const folder = await realpath(await mkdtemp(join(tmpdir(), 'orca-plugin-test-')))
  folders.push(folder)
  return folder
}

export class World {
  now = START
  /** What `elapsed` gives: moves with `pass`, not when a test sets the clock. */
  up = 0
  spaces: FakeWorkspace[] = []
  bots = bots(3)
  needsYou: Record<string, number> = {}
  /** When each `worktree ps` started, on this clock. */
  reads: number[] = []
  commands: string[] = []
  running = 0
  mostRunning = 0
  /** How long `worktree ps` takes, on this clock. */
  takes = 0
  /** The same for `bot list`. */
  listTakes = 0
  failing: 'worktree' | 'bot' | 'plugin' | null = null
  /** Orca is not where the plugin looks. */
  missing: 'not-mac' | 'no-orca' | null = null
  storage = new Map<string, unknown>()
  /**
   * Orca's storage.json, as its 1.4.318 code treats it: cut off, it reads as `null` and the next
   * write replaces it; without permission it reads as `null` and refuses writes.
   */
  damaged: 'cut-off' | 'no-permission' | null = null
  storageFails: 'get' | 'set' | null = null
  /** Only this key fails, when given. */
  failingKey: string | null = null
  rows: Row[] = []
  projects: { id: string; name: string; kind: 'git' | 'folder'; hostId: string; path: string; hidden?: boolean }[] = []
  root = ''
  /** Whether the timeline is kept, in this world's own folder. */
  timeline = false
  /** Orca does not say which folders there are. */
  homesFail = false
  /** How often the page's folder was added to Orca. */
  added = 0
  private waiting: { until: number; go: () => void }[] = []

  async prepare(): Promise<this> {
    this.root = await tempFolder()
    const pictures = join(this.root, 'Orca.app', PICTURES)
    await mkdir(pictures, { recursive: true })
    await writeFile(join(pictures, 'Z1-abc_9.svg'), SVG)
    await this.addHomes(this.bots.map(({ id }) => Number(id.slice(-2))))
    return this
  }
  private async addHomes(numbers: readonly number[]): Promise<void> {
    for (const n of numbers) {
      const home = join(this.root, `home-${n}`)
      await mkdir(home, { recursive: true })
      await this.writeBotFile(n, 'mascot:Z1')
      this.rows.push(this.row(homeId(n), 'folder', home))
    }
  }
  async addBots(numbers: readonly number[]): Promise<void> {
    this.bots = [...this.bots, ...numbers.map((n) => ({ id: botId(n), name: `bot ${n}` }))]
    await this.addHomes(numbers)
  }
  addPicture = (code: string, svg: string) => writeFile(join(this.root, 'Orca.app', PICTURES, `${code}-x.svg`), svg)
  writeBotFile = (n: number, avatar: string) =>
    writeFile(join(this.root, `home-${n}`, 'bot.json'), JSON.stringify({ id: botId(n), name: `${LEAK}-bot-json`, avatar }))
  /** As Orca does it: first the file, then its code. */
  async upload(n: number, bytes: Uint8Array, code = codeOf(bytes)): Promise<void> {
    await writeFile(join(this.root, `home-${n}`, 'avatar.png'), bytes)
    await this.writeBotFile(n, `upload:${code}`)
  }
  row = (id: string, kind: Row['kind'], path: string): Row => ({
    id, kind, name: `${LEAK}-row`, path, branch: null, hostId: 'local', projectId: null
  })
  /** Orca makes it with the first write. */
  get dataFolder() {
    return join(this.root, `data/plugins-data/local.${PLUGIN_ID}`)
  }
  get pageFolder() {
    return join(this.dataFolder, PLUGIN_LABEL)
  }

  pass(ms: number): void {
    this.now += ms
    this.up += ms
    const due = this.waiting.filter((each) => each.until <= this.now)
    this.waiting = this.waiting.filter((each) => each.until > this.now)
    for (const each of due) each.go()
  }

  private worktrees(): string {
    // The bots' own homes are in every answer.
    const known = new Set(this.spaces.flatMap((space) => (space.botHome ? [space.n] : [])))
    const homes = this.rows.flatMap((row): FakeWorkspace[] => {
      const n = Number(/^folder:home-(\d+)$/.exec(row.id)?.[1])
      return n && !known.has(n) ? [{ n, project: 90, kind: 'folder-workspace', botHome: true }] : []
    })
    const spaces = [...this.spaces, ...homes]
    const fake = worktreeAnswer(spaces) as { result: { worktrees: Record<string, unknown>[] } }
    fake.result.worktrees.forEach((row, index) => {
      const space = spaces[index]!
      // The same path in every answer, as in Orca: the workspace keys come from it.
      row.worktreeId = `${projectId(space.project)}::/Users/${LEAK}/w${space.n}`
      row.identity = { key: `key-${space.n}` }
      if (space.botHome) Object.assign(row, { worktreeId: homeId(space.n), identity: undefined })
      const agents = row.agents as Record<string, unknown>[]
      agents.forEach((agent, at) => (agent.address = address(space.sessions![at]!.n)))
    })
    return JSON.stringify(fake)
  }

  run = async ({ args, signal }: Command): Promise<RunOutcome> => {
    this.commands.push(args.join(' '))
    const ok = (result: object): RunOutcome => ({ kind: 'ok', stdout: JSON.stringify(answer(result)) })
    if (args[0] === this.failing) return { kind: 'exit' }
    if (args[0] === 'worktree') {
      this.reads.push(this.now)
      this.mostRunning = Math.max(this.mostRunning, ++this.running)
      const stdout = this.worktrees()
      if (this.takes) {
        await new Promise<void>((go) => {
          this.waiting.push({ until: this.now + this.takes, go })
          signal.addEventListener('abort', () => go())
        })
      }
      this.running -= 1
      return { kind: 'ok', stdout }
    }
    if (args[0] === 'bot' && args[1] === 'list' && this.listTakes) await new Promise<void>((go) => void this.waiting.push({ until: this.now + this.listTakes, go }))
    if (args[0] === 'bot' && args[1] === 'list') return ok({ bots: this.bots, unreachable: [] })
    if (args[0] === 'bot') {
      const id = args[4]!
      const items = Array.from({ length: this.needsYou[id] ?? 0 }, () => ({ status: 'needs_you', title: `${LEAK}-item` }))
      return ok({ botId: id, items, nextCursor: null })
    }
    if (args[0] === 'plugin') {
      const path = args[4]!.slice(0, args[4]!.lastIndexOf('/'))
      const known = this.projects.some((each) => each.path === path && each.kind === 'folder' && each.hostId === 'local')
      if (known) return ok({})
      const id = this.added++ ? `page-project-${this.added}` : 'page-project'
      this.rows.push({ ...this.row('identity:page', 'folder', path), projectId: id })
      this.projects.push({ id, name: PLUGIN_LABEL, kind: 'folder', hostId: 'local', path })
      return ok({})
    }
    throw new Error(`${LEAK}-unexpected command`)
  }

  private storageCall(kind: 'get' | 'set', key: string): void {
    if (this.storageFails === kind && (this.failingKey ?? key) === key) throw hostError('action_failed', `${LEAK}-storage`)
  }
  results = (): Record<string, unknown> => ({
    'workspace.list': () => {
      if (this.homesFail) throw hostError('action_failed', `${LEAK}-workspaces`)
      return { workspaces: this.rows, truncated: false }
    },
    'project.list': () => ({ projects: this.projects, truncated: false }),
    'project.setHidden': ({ projectId, hidden }: { projectId: string; hidden: boolean }) => {
      this.projects.find((project) => project.id === projectId)!.hidden = hidden
      return { hostId: 'local', hidden }
    },
    'workspace.open': { opened: true },
    'editor.open': { opened: true },
    'terminal.focus': { focused: true },
    'statusBar.update': { ok: true },
    'storage.get': ({ key }: { key: string }) => {
      this.storageCall('get', key)
      return { value: this.damaged ? null : (this.storage.get(key) ?? null) }
    },
    'storage.set': async ({ key, value }: { key: string; value: unknown }) => {
      this.storageCall('set', key)
      if (this.damaged === 'no-permission') throw hostError('action_failed', `${LEAK}-storage`)
      if (this.damaged) this.storage.clear()
      this.damaged = null
      this.storage.set(key, structuredClone(value))
      await mkdir(this.dataFolder, { recursive: true })
      await writeFile(join(this.dataFolder, 'storage.json'), JSON.stringify(Object.fromEntries(this.storage)))
      return { ok: true }
    }
  })
}

const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** Starts the worker on this world. Again on the same world: Orca restarted it. */
export async function start(world: World, results: Record<string, unknown> = {}) {
  let backend!: Backend
  const host = mockHost({ results: { ...world.results(), ...results } })
  const module = {
    default: async (orca: OrcaWorkerApi) => {
      backend = await begin(orca, {
        run: (command) => world.run(command),
        env: { HOME: '/fake', ORCA_USER_DATA_PATH: join(world.root, 'data'), ORCA_REMOTE_PAIRING: 'x' },
        now: () => world.now,
        elapsed: () => world.up,
        where: async () => (world.missing ? { missing: world.missing } : { app: join(world.root, 'Orca.app') }),
        timer: false,
        timeline: world.timeline ? { folder: join(world.root, 'timeline') } : null
      })
    },
    deactivate
  }
  const worker = await mountWorker(module, { host })
  workers.push(worker)
  const settle = async () => {
    if (world.takes || world.listTakes) await turn()
    else await backend.settled()
    await turn()
  }
  /** Lets `seconds` go by, with a tick in each, and `each` before it. */
  const wait = async (seconds: number, each: () => unknown = () => {}) => {
    for (let n = 0; n < seconds; n++) {
      world.pass(1000)
      await each()
      backend.tick()
      await settle()
    }
  }
  /** Lets time go by until this is answered. */
  const during = async <T>(work: Promise<T>): Promise<T> => {
    let done = false
    void work.then(() => (done = true), () => (done = true))
    for (let n = 0; n < 60 && !done; n++) await wait(1)
    return work
  }
  backend.tick()
  await settle()
  const readable = <T extends object>(answer: T | Unreadable): T => {
    if ('unreadable' in answer) throw new Error('unreadable')
    return answer
  }
  const hello = async (surface: 'page' | 'panel' = 'page', visible = true, locale?: 'zh' | 'en') =>
    readable<Hello>(await worker.request('hello', { surface, visible, ...(locale ? { locale } : {}) }, { panel: surface }))
  const answer = async () => readable<SnapshotAnswer>(await worker.request('snapshot'))
  return {
    worker,
    backend,
    host,
    settle,
    wait,
    during,
    hello,
    answer,
    /** Like `wait`, with these pages open. */
    watch: (seconds: number, ...surfaces: ('page' | 'panel')[]) =>
      wait(seconds, async () => {
        for (const surface of surfaces.length ? surfaces : (['page'] as const)) await hello(surface)
      }),
    snapshot: async () => (await answer()).snapshot,
    statusBar: () => (host.callsOf('statusBar.update').at(-1) as { text?: string } | undefined)?.text,
    pushes: () => worker.posts.map((post) => post.payload as { run: string; version: number; what: string[] })
  }
}

export const fresh = async () => new World().prepare()
export { botId, sessionId }
