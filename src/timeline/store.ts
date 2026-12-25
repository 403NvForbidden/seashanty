// The timeline's own folder. It is not Orca's folder for the plugin: that one goes when the plugin does,
// and has another name when the plugin has another id.
//
//   YYYY-MM-DD.jsonl   the lines of one day (lines.ts), only ever added to
//   about.json         since when, which projects and bots are private, and the last days it ran
//   writer.lock        held by the one plugin that writes; empty
//
// Everything is only for the owner of the account. A file is replaced as a whole only when a project
// becomes private and when a day gets too old for its detail.
import { chmod, mkdir, open, readdir, readFile, rename, rm, rmdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { sumsOf } from './day.ts'
import { keyOf, parseDay, parseLine, secretOf, VERSION, type Line, type SumLine, type TurnLine, type WaitLine } from './lines.ts'
import type { Database, Sqlite } from './sqlite.ts'

const FILE = /^(\d{4}-\d\d-\d\d)\.jsonl$/
/** So many days of use since then, or the clock may only be wrong: see `fold`. */
const PROOF_DAYS = 7
/** Days kept in memory: the one looked at, its neighbours, and today's. */
const KEPT_DAYS = 8

interface Day {
  /** Size and time of the file it was read from. */
  stamp: string
  lines: Line[]
  keys: Set<string>
  turns: Map<string, TurnLine>
  waits: Map<string, WaitLine>
  /** The last name of each session in it, by session and project. */
  names: Map<string, string>
  /** The highest number of each private project and bot. */
  privates: Map<string, number>
  /** The file does not end with a line break: the last write was cut off. */
  isCut: boolean
}
export interface About {
  since: number | null
  /** By key. Every copy of the plugin that uses this folder adds its own, and takes off only its own. */
  private: string[]
  /** Those of them that may still have lines from before. The writer takes them out. */
  toHide: string[]
  /** Projects and bots that are open again, until a look has taken their sessions out of `sessions`. */
  opened: string[]
  /**
   * Every session that was seen in a private project or bot, only by a hash of its random id: `null` as long
   * as it is there, else since when it was seen in an open one. Nothing from before that is written.
   */
  sessions: Record<string, number | null>
  /** The last days on which it ran, no more than `fold` needs: switched off, a day leaves no file. */
  used: string[]
}
/** With today. What a wrong clock left of days to come goes, or no day of now would have a place. */
export const usedOn = (used: readonly string[], today: string): string[] => [...new Set([...used.filter((day) => day < today), today])].sort().slice(-PROOF_DAYS - 1)

export type Append = (path: string, text: string) => Promise<void>
/** One write, so that a crash cuts at most the last line. */
const append: Append = async (path, text) => {
  const file = await open(path, 'a', 0o600)
  try {
    await file.writeFile(text)
  } finally {
    await file.close()
  }
}

/** Beside the data of the other apps. The name never changes. */
export const timelineFolder = (env: Record<string, string | undefined>): string | null =>
  env.HOME ? join(env.HOME, 'Library/Application Support/Sea Shanty/timeline') : null

export class Store {
  readonly folder: string
  private readonly write: Append
  private readonly days = new Map<string, Day>()
  private lock: { db: Database; ino: number } | null = null
  private isLost = false

  constructor(folder: string, write: Append = append) {
    this.folder = folder
    this.write = write
  }
  private pathOf = (day: string) => join(this.folder, `${day}.jsonl`)

  // ---- One writer ----

  /**
   * Whether this is the one that writes. The lock is one of SQLite's: the system takes it back when the
   * process ends, however it ends, so that none is ever left over. Never open that file any other way:
   * closing it would give the lock back.
   */
  async hold(sqlite: Sqlite): Promise<boolean> {
    const path = join(this.folder, 'writer.lock')
    const ino = await stat(path).then((file) => file.ino, () => null)
    if (this.lock) {
      if (this.lock.ino === ino) return true
      // The owner deleted the folder meanwhile: whoever comes next would hold another file.
      this.release()
      this.days.clear()
      this.isLost = true
    }
    await mkdir(this.folder, { recursive: true, mode: 0o700 })
    await chmod(this.folder, 0o700)
    if (ino === null) await open(path, 'wx', 0o600).then((file) => file.close(), () => undefined)
    let db: Database | null = null
    try {
      db = new sqlite.DatabaseSync(path)
      db.exec('BEGIN EXCLUSIVE')
      this.lock = { db, ino: (await stat(path)).ino }
      return true
    } catch {
      db?.close()
      return false
    }
  }
  release(): void {
    this.lock?.db.close()
    this.lock = null
  }
  /** Once after the files were deleted while this one wrote: what was read before has to be read again. */
  wasLost(): boolean {
    const { isLost } = this
    this.isLost = false
    return isLost
  }
  exists = (): Promise<boolean> => stat(this.folder).then(() => true, () => false)

  /** Deletes all of it, and nothing else that somebody may have put there. */
  async clear(): Promise<void> {
    const own = (await readdir(this.folder).catch(missing)) ?? []
    for (const name of own.filter((each) => /^(\d{4}-\d\d-\d\d\.jsonl|about\.json)(\.new)?$/.test(each))) await rm(join(this.folder, name), { recursive: true, force: true })
    this.release()
    this.days.clear()
    await rm(join(this.folder, 'writer.lock'), { recursive: true, force: true })
    // These two only when they are empty.
    await rmdir(this.folder).then(() => rmdir(join(this.folder, '..'))).catch(() => undefined)
  }

  // ---- Reading ----

  private async day(day: string): Promise<Day> {
    const path = this.pathOf(day)
    const info = await stat(path).catch(missing)
    const stamp = info ? `${info.size} ${info.mtimeMs}` : 'none'
    const known = this.days.get(day)
    // The newest last, so that the first one is the one to forget.
    this.days.delete(day)
    if (known?.stamp === stamp) {
      this.days.set(day, known)
      return known
    }
    const text = info ? await readFile(path, 'utf8') : ''
    const read: Day = { stamp, lines: [], keys: new Set(), turns: new Map(), waits: new Map(), names: new Map(), privates: new Map(), isCut: text !== '' && !text.endsWith('\n') }
    for (const each of text.split('\n')) {
      const line = each === '' ? null : parseLine(each)
      if (line && (line.kind === 'wait' || !read.keys.has(keyOf(line)))) note(read, line)
    }
    this.days.set(day, read)
    for (const old of this.days.keys()) if (this.days.size > KEPT_DAYS) this.days.delete(old)
    return read
  }
  /** Each line once. Empty when there is no such day. */
  lines = async (day: string): Promise<readonly Line[]> => (await this.day(day)).lines

  async listed(): Promise<string[]> {
    const names = await readdir(this.folder).catch(missing)
    return (names ?? []).flatMap((name) => parseDay(FILE.exec(name)?.[1]) ?? []).sort()
  }

  // ---- Writing: only while `hold` says so ----

  /**
   * Those the file does not have yet. A turn that is there under another name leaves a line with the new
   * one, unless its session moved to another project: what was written before stays as it was. An estimate
   * that became longer leaves the rest of it.
   */
  async missing(day: string, lines: readonly Line[]): Promise<Line[]> {
    const { keys, turns, waits, names, privates, lines: there } = await this.day(day)
    // Its detail went already.
    if (there.some((line) => line.kind === 'sum')) return lines.filter((line) => line.kind === 'sum' && !keys.has(keyOf(line)))
    const fresh = new Map<string, Line>()
    const nameNow = new Map(names)
    const turnAt = (key: string) => (fresh.get(key) as TurnLine | undefined) ?? turns.get(key)
    for (let line of lines) {
      if (line.kind === 'private' && line.sessions <= (privates.get(secretOf(line)) ?? 0)) continue
      if (line.kind === 'wait') {
        const known = (fresh.get(keyOf(line)) as WaitLine | undefined) ?? waits.get(keyOf(line))
        if (!known || line.from?.some((key) => !known.from?.includes(key))) fresh.set(keyOf(line), line)
        continue
      }
      if (line.kind !== 'turn') {
        if (!keys.has(keyOf(line))) fresh.set(keyOf(line), line)
        continue
      }
      let known = turnAt(keyOf(line))
      const id = nameKey(line)
      if (known && line.name && known.project === line.project && nameNow.get(id) !== line.name) {
        const named: Line = { v: VERSION, kind: 'name', session: line.session, project: line.project!, name: line.name }
        // Also when an earlier line has this very name: the last one counts.
        fresh.delete(keyOf(named))
        fresh.set(keyOf(named), named)
        nameNow.set(id, line.name)
      }
      while (known && !line.exact && line.end > known.end) {
        line = { ...line, start: Math.max(known.end, line.start + 1) }
        known = turnAt(keyOf(line))
      }
      if (known) continue
      fresh.set(keyOf(line), line)
      if (line.name) nameNow.set(id, line.name)
    }
    return [...fresh.values()]
  }

  /** Adds what is missing. When it throws, what the disk still took is found by the next call. */
  async add(day: string, lines: readonly Line[]): Promise<void> {
    const fresh = await this.missing(day, lines)
    if (fresh.length === 0) return
    const { isCut } = await this.day(day)
    await this.write(this.pathOf(day), `${isCut ? '\n' : ''}${fresh.map((line) => `${JSON.stringify(line)}\n`).join('')}`)
    const read = this.days.get(day)!
    for (const line of fresh) note(read, line)
    read.isCut = false
    const info = await stat(this.pathOf(day))
    read.stamp = `${info.size} ${info.mtimeMs}`
  }

  private async replace(path: string, text: string): Promise<void> {
    // A leftover of a crash is simply written over; its name is no day's.
    const next = `${path}.new`
    await rm(next, { recursive: true, force: true })
    await this.write(next, text)
    await rename(next, path)
  }

  /**
   * Makes these projects and bots private in every file: of each day only the number of sessions stays.
   * Of a bot that is its own chats and its items; its sessions in an open project stay there without it.
   */
  async hide(secrets: ReadonlySet<string>): Promise<void> {
    for (const day of await this.listed()) {
      const text = await readFile(this.pathOf(day), 'utf8')
      const found = new Map<string, { of: 'project' | 'bot'; sessions: Set<string>; sum: number }>()
      const isIn = (value: unknown): value is string => typeof value === 'string' && secrets.has(value)
      // An item can have two lines, and only the later one say where its work was.
      const items = new Set(text.split('\n').flatMap((each) => {
        const line = parseLine(each)
        return line?.kind === 'wait' && line.from?.some(isIn) ? [line.item] : []
      }))
      const nameless = new Map<unknown, Record<string, unknown>>()
      let changed = 0
      const kept = text.split('\n').flatMap((each): string[] => {
        let line: Record<string, unknown> | null
        try {
          line = JSON.parse(each) as Record<string, unknown> | null
        } catch {
          // A line that was cut off says nothing, but it may still name one of them.
          if ([...secrets].some((secret) => each.includes(secret))) changed += 1
          return []
        }
        if (line?.kind === 'wait' && items.has(line.item as number)) {
          changed += 1
          return []
        }
        if (line?.kind === 'dispatch' && isIn(line.home)) {
          changed += 1
          return []
        }
        // Also in lines of a version nobody here knows.
        const of = isIn(line?.project) ? 'project' : isIn(line?.bot) && line?.project == null && line?.kind !== 'dispatch' ? 'bot' : null
        if (!line || line.kind === 'private') return [each]
        if (of === null) {
          const isSum = line.kind === 'sum' && (line.bot === null || isIn(line.bot))
          if (!isIn(line.bot) && !isSum) return [each]
          if (isIn(line.bot)) changed += 1
          if (!isSum) return [JSON.stringify({ ...line, bot: null })]
          // Two of them would be one and the same line now.
          const sum = nameless.get(line.project)
          nameless.set(line.project, sum ? { ...sum, work: (sum.work as number) + (line.work as number), sessions: (sum.sessions as number) + (line.sessions as number) } : { ...line, bot: null })
          return []
        }
        changed += 1
        const secret = line[of] as string
        const count = found.get(secret) ?? { of, sessions: new Set(), sum: 0 }
        if (line.kind === 'turn') count.sessions.add(String(line.session))
        if (line.kind === 'sum' && typeof line.sessions === 'number') count.sum += line.sessions
        found.set(secret, count)
        return []
      })
      if (changed === 0) continue
      kept.push(...[...nameless.values()].map((line) => JSON.stringify(line)))
      for (const [secret, { of, sessions, sum }] of found) {
        if (sessions.size + sum > 0) kept.push(JSON.stringify({ v: VERSION, kind: 'private', [of]: secret, sessions: sessions.size + sum }))
      }
      await this.replace(this.pathOf(day), kept.map((each) => `${each}\n`).join(''))
      this.days.delete(day)
    }
  }

  /** Takes out what these items waited: they turned out to come from a private project. */
  async dropWaits(day: string, items: ReadonlySet<number>): Promise<void> {
    if (!(await this.day(day)).lines.some((line) => line.kind === 'wait' && items.has(line.item))) return
    const text = await readFile(this.pathOf(day), 'utf8')
    const kept = text.split('\n').filter((each) => {
      try {
        const line = JSON.parse(each) as { kind?: unknown; item?: unknown }
        return line.kind !== 'wait' || !items.has(line.item as number)
      } catch {
        return false
      }
    })
    await this.replace(this.pathOf(day), kept.map((each) => `${each}\n`).join(''))
    this.days.delete(day)
  }

  /**
   * Of the days before `first` only sums stay. Not before it ran on several days since then, by their files or by
   * `used`: the clock may be a year ahead, also for a few days, and what is gone here is gone.
   */
  async fold(first: string, today: string, used: readonly string[], ownerOf: (session: string, recorded: string | null) => string | null): Promise<void> {
    const days = await this.listed()
    if (new Set([...days, ...used].filter((day) => day >= first && day < today)).size < PROOF_DAYS) return
    for (const day of days) {
      if (day >= first) break
      const text = await readFile(this.pathOf(day), 'utf8')
      const { lines } = await this.day(day)
      if (lines.every((line) => line.kind === 'sum' || line.kind === 'private')) continue
      // A newer version of the plugin wrote here: it knows better what to do with it.
      if (text.split('\n').some(isNewer)) continue
      const sums = sumsOf(day, lines, ownerOf).map((sum): SumLine => ({ v: VERSION, kind: 'sum', ...sum }))
      const left = lines.filter((line) => line.kind === 'private' || line.kind === 'sum')
      // Without any work the day still says that it was summed up.
      if (sums.length + left.filter((line) => line.kind === 'sum').length === 0) sums.push({ v: VERSION, kind: 'sum', bot: null, project: null, work: 0, sessions: 0 })
      await this.replace(this.pathOf(day), [...left, ...sums].map((line) => `${JSON.stringify(line)}\n`).join(''))
      this.days.delete(day)
    }
  }

  // ---- about.json ----

  async about(): Promise<About> {
    const keys = (value: unknown) => (Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : [])
    try {
      const found = JSON.parse(await readFile(join(this.folder, 'about.json'), 'utf8')) as Record<string, unknown> | null
      return { since: typeof found?.since === 'number' ? found.since : null, private: keys(found?.private), toHide: keys(found?.toHide), opened: keys(found?.opened), sessions: sessionsIn(found?.sessions), used: keys(found?.used).filter(parseDay) }
    } catch {
      return { since: null, private: [], toHide: [], opened: [], sessions: {}, used: [] }
    }
  }
  async setAbout(about: About): Promise<void> {
    await this.replace(join(this.folder, 'about.json'), `${JSON.stringify({ v: VERSION, ...about })}\n`)
  }
}

const nameKey = ({ session, project }: { session: string; project: string | null }) => `${session} ${project}`
const sessionsIn = (value: unknown): About['sessions'] =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number | null] => entry[1] === null || typeof entry[1] === 'number'))
    : {}
function note(day: Day, line: Line): void {
  if (line.kind === 'wait') {
    const before = day.waits.get(keyOf(line))
    if (before) day.lines.splice(day.lines.indexOf(before), 1)
    day.waits.set(keyOf(line), line)
  }
  day.lines.push(line)
  day.keys.add(keyOf(line))
  if (line.kind === 'turn') day.turns.set(keyOf(line), line)
  if ((line.kind === 'turn' || line.kind === 'name') && line.name) day.names.set(nameKey(line), line.name)
  if (line.kind === 'private') day.privates.set(secretOf(line), Math.max(line.sessions, day.privates.get(secretOf(line)) ?? 0))
}
function isNewer(text: string): boolean {
  try {
    const line = JSON.parse(text) as { v?: unknown } | null
    return typeof line?.v === 'number' && line.v > VERSION
  } catch {
    return false
  }
}
/** Not there is an answer; not readable is not. */
function missing(error: unknown): null {
  if ((error as { code?: string } | null)?.code === 'ENOENT') return null
  throw error
}
