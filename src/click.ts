// Everything that changes what Orca shows, and only after a press: a session, a workspace, a bot's
// home, the full page. It never starts a session and never looks anything up by name.
import { lstat, mkdir, open, readdir, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { OLD_PAGE_FOLDER } from './earlier.ts'
import type { OpenAnswer } from './protocol.ts'
import { envFor, isId, workspaceKeyOf, type Run } from './read.ts'
import { COMMAND, type Where } from './where.ts'
import { PAGE_EXTENSION, PLUGIN_ID, PLUGIN_LABEL } from './self.ts'

// ---- Where things are ----

/** Orca's own ids of one workspace. They can hold a path, so they stay in the worker's memory. */
export interface Place {
  /** The id the plugin API takes. */
  id: string
  botHome: boolean
  /** Terminal or chat address by session key. */
  addresses: Map<string, string>
}
export interface Places {
  byKey: Map<string, Place>
  /** From every form of id Orca uses for a workspace to its key. */
  keys: Map<string, string>
}

export const noPlaces = (): Places => ({ byKey: new Map(), keys: new Map() })

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const rowsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : [])
const textOf = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)
const ADDRESS = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,255}$/

/**
 * The ids in one `worktree ps` answer. read.ts drops them, because it hands its rows on. Nothing
 * here is required: what is missing can only not be opened.
 */
export function parsePlaces(stdout: string): Places {
  const places = noPlaces()
  let answer: unknown
  try {
    answer = JSON.parse(stdout)
  } catch {
    return places
  }
  const result = isObject(answer) && isObject(answer.result) ? answer.result : {}
  for (const row of rowsOf(result.worktrees)) {
    const worktreeId = textOf(row.worktreeId)
    if (row.hostId !== 'local' || !worktreeId) continue
    const key = workspaceKeyOf(worktreeId)
    // The plugin API names a workspace `identity:<key>` when it has one, not by the CLI's id.
    // The docs do not say so; seen in Orca 1.4.318.
    const identity = isObject(row.identity) ? textOf(row.identity.key) : null
    const id = identity ? `identity:${identity}` : worktreeId
    const address = isObject(row.address) ? textOf(row.address.worktree) : null
    const addresses = new Map<string, string>()
    for (const agent of rowsOf(row.agents)) {
      const at = textOf(agent.address)
      if (isId(agent.orcaSessionId) && at && ADDRESS.test(at)) addresses.set(agent.orcaSessionId, at)
    }
    places.byKey.set(key, { id, botHome: row.botHome === true, addresses })
    for (const form of [worktreeId, id, address]) if (form) places.keys.set(form, key)
  }
  return places
}

// ---- Opening ----

type Host = OrcaWorkerApi['host']

const openWorkspace = (host: Host, workspaceId: string): Promise<boolean> =>
  host.call('workspace.open', { workspaceId }).then(
    () => true,
    () => false
  )

export async function openPlace(host: Host, workspaceId: string): Promise<OpenAnswer> {
  return (await openWorkspace(host, workspaceId)) ? { ok: true } : { ok: false, why: 'failed' }
}

/**
 * Goes to the session's pane, and when Orca cannot, to its workspace. Orca also says it did not
 * focus when a newer request won: with a newer press of our own, `isOld` stops the older one here.
 */
export async function openSession(
  host: Host,
  place: Place,
  sessionKey: string,
  isOld: () => boolean
): Promise<OpenAnswer> {
  const terminalId = place.addresses.get(sessionKey)
  if (terminalId) {
    const focused = await host.call('terminal.focus', { terminalId }).then(
      (answer) => answer.focused,
      () => false
    )
    if (focused || isOld()) return { ok: true }
  }
  return { ok: false, why: (await openWorkspace(host, place.id)) ? 'only-workspace' : 'failed' }
}

export interface FolderWorkspace {
  id: string
  path: string
  projectId?: string | null
}

/** The folders of this Mac that Orca lists as workspaces: bot homes are among them. */
export async function listFolders(host: Host): Promise<FolderWorkspace[]> {
  const { workspaces } = await host.call('workspace.list')
  return workspaces.filter((row) => row.kind === 'folder' && (row.hostId === 'local' || row.hostId === null))
}

// ---- The full page ----

/** The page's folder; its file has the same name and `PAGE_EXTENSION`. An installation keeps the one it has: Orca knows it by its path. */
export const PAGE_FOLDER = PLUGIN_LABEL
const PAGE_FOLDERS = OLD_PAGE_FOLDER === null ? [PAGE_FOLDER] : [OLD_PAGE_FOLDER, PAGE_FOLDER]
const plainly = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const OWN_PAGE = new RegExp(`/plugins-data/[^/]+\\.${PLUGIN_ID}/(${PAGE_FOLDERS.map(plainly).join('|')})$`)

/**
 * Whether this workspace is the page's own folder, which must not show up in the picture. `earlier`: the
 * same of a plugin whose settings this one took over, as `<its folder in plugins-data>/<its page's folder>`.
 * Nothing else is left out: another plugin may keep somebody's work in its data.
 */
export function isPageFolder(worktreeId: string, earlier: readonly string[] = []): boolean {
  const id = worktreeId.normalize('NFC')
  return OWN_PAGE.test(id) || earlier.some((folder) => id.endsWith(`/plugins-data/${folder}`))
}

/**
 * The plugin's key and data folder. No API gives them: the folder is `<publisher>.<id>`,
 * and the publisher depends on where the plugin was installed from. With two copies installed, the
 * running one wrote last: it stores after every read.
 */
export async function findDataFolder(userData: string): Promise<{ pluginKey: string; folder: string } | null> {
  const root = join(userData, 'plugins-data')
  const names = (await readdir(root).catch((): string[] => [])).filter((name) =>
    new RegExp(`^[A-Za-z0-9][A-Za-z0-9_-]*\\.${PLUGIN_ID}$`).test(name)
  )
  let best: { pluginKey: string; folder: string; at: number } | null = null
  for (const pluginKey of names) {
    const folder = join(root, pluginKey)
    const files = await readdir(folder).catch((): string[] => [])
    const times = await Promise.all(files.map((file) => stat(join(folder, file)).then((info) => (info.isFile() ? info.mtimeMs : 0), () => 0)))
    const at = Math.max(0, ...times)
    if (!best || at > best.at) best = { pluginKey, folder, at }
  }
  return best
}

export type Stored = 'none' | 'there' | 'unsure'

/**
 * Whether a storage file is there, or was: the page's folder is only made after a first write. Orca answers `null` for every key both when nothing was ever
 * stored and when the file is damaged or may not be read (seen in Orca 1.4.318, not in the docs),
 * so on a first install this must say `none`. A second copy of the plugin counts as well: better
 * asked once too often than a private project shown.
 */
export async function storageFile(env: PageDeps['env']): Promise<Stored> {
  const isMissing = (error: unknown) => (error as { code?: string } | null)?.code === 'ENOENT'
  const root = join(userDataOf(env), 'plugins-data')
  try {
    for (const name of await readdir(root)) {
      if (!name.endsWith(`.${PLUGIN_ID}`)) continue
      for (const left of ['storage.json', ...PAGE_FOLDERS]) {
        const there = await lstat(join(root, name, left)).then(
          () => true,
          (error: unknown) => {
            if (isMissing(error)) return false
            throw error
          }
        )
        if (there) return 'there'
      }
    }
    return 'none'
  } catch (error) {
    return isMissing(error) ? 'none' : 'unsure'
  }
}

export interface PageDeps {
  host: Host
  run: Run
  where: () => Promise<Where>
  env: Record<string, string | undefined>
  /** The id of our folder's project once it was hidden: from then on that is up to the owner. */
  hiddenProject: string | null
  /** A newer press came: this one opens nothing more. */
  isOld: () => boolean
  timeoutMs?: number
}

export interface PageResult {
  opened: boolean
  hiddenProject: string | null
}

const PAGE_TIMEOUT_MS = 10_000

/** Orca gives its workers this variable; without it, where the Mac app keeps its data. */
export const userDataOf = (env: PageDeps['env']): string =>
  env.ORCA_USER_DATA_PATH ?? join(env.HOME ?? '/', 'Library/Application Support/orca')

/**
 * Shows the full page: a custom editor needs a file, and `editor.open` takes only a path inside a
 * workspace Orca lists (host-api.md: "Opens a file of a workspace"). So the page's empty file has a
 * folder of its own, which becomes a workspace on first use. `orca plugin open --editor` is the
 * documented way to add it, and hiding that one project right after keeps it out of the sidebar.
 */
export async function openPage(deps: PageDeps): Promise<PageResult> {
  const { host, hiddenProject, isOld } = deps
  const data = await findDataFolder(userDataOf(deps.env))
  if (!data) return { opened: false, hiddenProject }
  const root = await realpath(data.folder)
  const isThere = (name: string) => lstat(join(root, name)).then(() => true, () => false)
  const name = OLD_PAGE_FOLDER !== null && (await isThere(OLD_PAGE_FOLDER)) ? OLD_PAGE_FOLDER : PAGE_FOLDER
  const folder = join(root, name)
  const file = join(folder, `${name}${PAGE_EXTENSION}`)
  await mkdir(folder, { recursive: true })
  // A link would put the file, and the workspace, somewhere of the owner's.
  if ((await lstat(folder)).isSymbolicLink()) return { opened: false, hiddenProject }
  // `wx` never touches a file that is there already.
  const made = await open(file, 'wx').catch(() => null)
  await made?.close()
  if (!(await lstat(file)).isFile()) return { opened: false, hiddenProject }

  const known = await findFolder(host, folder)
  if (isOld()) return { opened: true, hiddenProject }
  let opened = false
  if (known) {
    // The editor first: an empty workspace shown on its own could get a new terminal.
    opened = await host.call('editor.open', { workspaceId: known.id, path: `${name}${PAGE_EXTENSION}` }).then(
      () => true,
      () => false
    )
    if (opened && !isOld()) opened = await openWorkspace(host, known.id)
  }
  if (!opened && !isOld()) opened = await openByCommand(deps, data.pluginKey, file)
  const done = known?.projectId != null && known.projectId === hiddenProject
  return {
    opened: opened || isOld(),
    hiddenProject: done ? hiddenProject : await hideOwnProject(host, folder, hiddenProject)
  }
}

async function openByCommand({ run, where, env, timeoutMs }: PageDeps, pluginKey: string, file: string): Promise<boolean> {
  const found = await where()
  if ('missing' in found) return false
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), timeoutMs ?? PAGE_TIMEOUT_MS)
  const outcome = await run({
    file: join(found.app, COMMAND),
    args: ['plugin', 'open', pluginKey, '--editor', file, '--json'],
    env: envFor(env),
    maxBuffer: 1024 * 1024,
    signal: stop.signal
  })
  clearTimeout(timer)
  return outcome.kind === 'ok'
}

async function findFolder(host: Host, folder: string): Promise<FolderWorkspace | null> {
  for (const row of await listFolders(host)) {
    if ((await realpath(row.path).catch(() => null)) === folder) return row
  }
  return null
}

/**
 * Hides the page's own project, found by its exact folder: never one of the owner's. Returns the id
 * of the hidden one. Without success the next press tries again; after it never, unless Orca has a
 * new project there because the owner removed the old one.
 */
async function hideOwnProject(host: Host, folder: string, before: string | null): Promise<string | null> {
  try {
    const { projects } = await host.call('project.list')
    for (const project of projects) {
      if (project.kind !== 'folder' || project.hostId !== 'local') continue
      if ((await realpath(project.path).catch(() => null)) !== folder) continue
      if (project.id === before) return before
      if (!project.hidden) await host.call('project.setHidden', { projectId: project.id, hostId: 'local', hidden: true })
      return project.id
    }
  } catch {
    // It shows in the sidebar until the next press. The page is open either way.
  }
  return before
}
