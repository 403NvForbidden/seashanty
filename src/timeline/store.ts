// The timeline's own folder. It is not Orca's folder for the plugin: that one goes when the plugin does,
// and has another name when the plugin has another id.
//
//   YYYY-MM-DD.jsonl   the lines of one day (lines.ts), only ever added to
//   about.json         since when, which projects and bots are private, and the last days it ran
//   about.json.damaged the last one that made no sense; nothing reads it
//   folding.json       only while old days become sums: those of all of them
//   writer.lock        held by the one plugin that writes; empty
//   about.lock         held for a moment by whoever changes about.json: every copy of the plugin may; empty
//
// Everything is only for the owner of the account. A file is replaced as a whole only when a project
// becomes private and when a day gets too old for its detail.
import { randomUUID } from 'node:crypto'
import { chmod, copyFile, link, mkdir, open, readdir, readFile, rename, rm, rmdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { sumsOf, type GiversOf, type OwnerOf } from './day.ts'
import { isId } from '../read.ts'
import type { Span } from '../protocol.ts'
import { boundsOf, daysOf, isGood, isSpan, keyOf, moveDay, parseDay, parseLine, secretOf, VERSION, type DispatchLine, type Line, type SumLine, type TurnLine, type WaitLine } from './lines.ts'
import type { Database, Sqlite } from './sqlite.ts'

/** What `clear` may delete, with what a crash left of a file that was being replaced. */
const OWN = /^(\d{4}-\d\d-\d\d\.jsonl|about\.json|folding\.json)(\.[\w-]*\.?new)?$|^about\.json\.damaged$/
const FOLDING = 'folding.json'
const FILE = /^(\d{4}-\d\d-\d\d)\.jsonl$/
/** So many days of use since then, or the clock may only be wrong: see `fold`. */
const PROOF_DAYS = 7
/** How often another copy is waited for that changes about.json, and how long each time. */
const LOCK_TRIES = 150
const LOCK_WAIT_MS = 20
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
  /**
   * By private project: the bots that have, or had, a session or a workspace in it. What such a bot asks the owner
   * may be about it, so the title is not shown when nothing says otherwise.
   */
  near: Record<string, string[]>
  /** The last days on which it ran, no more than `fold` needs: switched off, a day leaves no file. */
  used: string[]
}
const NOTHING: About = { since: null, private: [], toHide: [], opened: [], sessions: {}, near: {}, used: [] }
/** With today. What a wrong clock left of days to come goes, or no day of now would have a place. */
export const usedOn = (used: readonly string[], today: string): string[] => [...new Set([...used.filter((day) => day < today), today])].sort().slice(-PROOF_DAYS - 1)

/** about.json was read and is empty, cut or no object. Waiting does not help, as it may when it cannot be read. */
export class Damaged extends Error {}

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

  /** Whether this is the one that writes. */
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
    const db = await locked(sqlite, path).catch(() => null)
    if (!db) return false
    this.lock = { db, ino: (await stat(path)).ino }
    return true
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
    for (const name of own.filter((each) => OWN.test(each))) await rm(join(this.folder, name), { recursive: true, force: true })
    this.release()
    this.days.clear()
    for (const name of ['writer.lock', 'about.lock'].flatMap((lock) => [lock, `${lock}-journal`])) await rm(join(this.folder, name), { recursive: true, force: true })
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
      if (!isGood(line)) continue
      if (line.kind === 'private' && line.sessions <= (privates.get(secretOf(line)) ?? 0)) continue
      if (line.kind === 'wait') {
        const known = (fresh.get(keyOf(line)) as WaitLine | undefined) ?? waits.get(keyOf(line))
        // Where its work went, or who ended it, can come later than the line itself.
        const isMore = !known || line.from?.some((key) => !known.from?.includes(key)) || (line.by !== undefined && known.by === undefined)
        if (isMore) fresh.set(keyOf(line), { ...line, ...(known?.by && !line.by ? { by: known.by } : {}), ...(known?.from && !line.from ? { from: known.from } : {}) })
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

  /** `before`: what else has to happen, once the new one is safely there and the old one still in its place. */
  private async replace(path: string, text: string, before?: () => Promise<void>): Promise<void> {
    // A name nobody else has: another copy may be doing the same.
    const next = `${path}.${randomUUID()}.new`
    try {
      await this.write(next, text)
      // On the disk before it has the name: else a power cut could leave an empty file in place of the old one.
      const file = await open(next, 'r+')
      await file.sync().finally(() => file.close())
      await before?.()
      await rename(next, path)
    } catch (error) {
      await rm(next, { recursive: true, force: true }).catch(() => undefined)
      throw error
    }
  }
  /** What a crash left. Only the writer asks for it, and only for old ones: another copy may be at it. */
  async sweep(now: number): Promise<void> {
    for (const name of (await readdir(this.folder)).filter((each) => OWN.test(each) && each.endsWith('.new'))) {
      const path = join(this.folder, name)
      const info = await stat(path).catch(missing)
      if (info && now - info.mtimeMs > 3_600_000) await rm(path, { recursive: true, force: true })
    }
  }

  /**
   * Makes these projects and bots private in every file: of each day only the number of sessions stays.
   * Of a bot that is its own chats and its items; its sessions in an open project stay there without it. Gives back
   * the bots whose sessions were in one of the projects.
   */
  async hide(secrets: ReadonlySet<string>): Promise<About['near']> {
    const near = new Map<string, Set<string>>()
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
        if (of === 'project' && isId(line.bot)) near.set(secret, (near.get(secret) ?? new Set()).add(line.bot))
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
    return Object.fromEntries([...near].map(([key, bots]) => [key, [...bots]]))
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
   *
   * A file has the name of the day it was by the clock of then, and in another time zone its work is on other days now. So
   * all sums are worked out from all these files before the first one is replaced.
   */
  async fold(first: string, today: string, used: readonly string[], ownerOf: OwnerOf, giversWith?: (lines: readonly DispatchLine[]) => GiversOf): Promise<void> {
    await this.finishFold()
    const days = await this.listed()
    if (new Set([...days, ...used].filter((day) => day >= first && day < today)).size < PROOF_DAYS) return
    const old = new Map<string, readonly Line[]>()
    /** Those that stay as they are, with the time their sums are of. */
    const done = new Map<string, Span | null>()
    for (const day of days) {
      if (day >= first) break
      const text = await readFile(this.pathOf(day), 'utf8')
      const { lines } = await this.day(day)
      const sum = lines.find((line) => line.kind === 'sum')
      // A newer version of the plugin wrote here: it knows better what to do with it.
      if (text.split('\n').some(isNewer)) done.set(day, null)
      else if (lines.every((line) => line.kind === 'sum' || line.kind === 'private')) done.set(day, sum?.from === undefined || sum.to === undefined ? null : [sum.from, sum.to])
      else old.set(day, lines)
    }
    if (old.size === 0) return
    const [end] = boundsOf(first)
    const byDay = new Map<string, Line[]>()
    for (const day of [...old.keys(), first, moveDay(first, 1)]) {
      for (const line of old.get(day) ?? (await this.lines(day))) {
        if (!isSpan(line) || line.kind === 'wait') continue
        // Of a day that keeps its detail: it goes there, or its own file would be the last that had it.
        if (old.has(day) && line.end > end) for (const later of daysOf(Math.max(line.start, end), line.end)) await this.add(later, [line])
        for (const each of daysOf(line.start, Math.min(line.end, end))) for (const by of [-2, -1, 0, 1, 2]) byDay.set(moveDay(each, by), [...(byDay.get(moveDay(each, by)) ?? []), line])
      }
    }
    await this.carry([...old.values()].flat(), days.filter((day) => day >= first))
    // Work can have been handed out on another day than it was done.
    const givers = giversWith?.([...byDay.values()].flat().filter((line) => line.kind === 'dispatch'))
    const files: Record<string, string> = {}
    for (const day of new Set([...old.keys(), ...byDay.keys()])) {
      if (day >= first || done.has(day)) continue
      const [from, to] = boundsOf(day)
      const bounds: Span = [done.get(moveDay(day, -1))?.[1] ?? from, done.get(moveDay(day, 1))?.[0] ?? to]
      const range = { from: bounds[0], to: bounds[1] }
      const sums = bounds[0] < bounds[1] ? sumsOf(day, byDay.get(day) ?? [], ownerOf, bounds, givers).map((sum): SumLine => ({ v: VERSION, kind: 'sum', ...sum, ...range })) : []
      const left = (old.get(day) ?? []).filter((line) => line.kind === 'private' || line.kind === 'sum')
      if (sums.length === 0 && !old.has(day)) continue
      // Without any work the day still says that it was summed up.
      if (sums.length + left.filter((line) => line.kind === 'sum').length === 0) sums.push({ v: VERSION, kind: 'sum', bot: null, project: null, work: 0, sessions: 0, ...range })
      files[day] = [...left, ...sums].map((line) => `${JSON.stringify(line)}\n`).join('')
    }
    await this.replace(join(this.folder, FOLDING), JSON.stringify(files))
    await this.finishFold()
  }
  /**
   * Who handed out the work of a later day stands in a file that is about to go, and by then nobody else may know it. So
   * the last hand-out of each session goes on to the next file that has something of it, and from there to the one after.
   */
  private async carry(lines: readonly Line[], days: readonly string[]): Promise<void> {
    const last = new Map<string, DispatchLine[]>()
    for (const line of lines) {
      if (line.kind !== 'dispatch' || line.session === null) continue
      const known = last.get(line.session) ?? []
      // Two at the same moment stay two: then it is nobody's.
      if (!(known[0] && known[0].start > line.start)) last.set(line.session, [...known.filter(({ start }) => start === line.start), line])
    }
    for (const day of days) {
      if (last.size === 0) return
      // Only looked through: to take in all these files would cost more than all the rest.
      const text = await readFile(this.pathOf(day), 'utf8')
      const found = [...last].filter(([session]) => text.includes(JSON.stringify(session)))
      if (found.length > 0) await this.add(day, found.flatMap(([, given]) => given))
      for (const [session] of found) last.delete(session)
    }
  }
  /** Puts the sums in place of the files. Whoever is interrupted goes on here: some days are sums already, and their detail is gone. */
  async finishFold(): Promise<void> {
    const path = join(this.folder, FOLDING)
    const text = await readFile(path, 'utf8').catch(missing)
    if (text === null) return
    let files: Record<string, string> = {}
    try {
      files = JSON.parse(text) as Record<string, string>
    } catch {
      // Damaged: the days it did not get to still have their detail.
    }
    for (const [day, sums] of Object.entries(files)) {
      if (!parseDay(day)) continue
      await this.replace(this.pathOf(day), sums)
      this.days.delete(day)
    }
    await rm(path, { recursive: true, force: true })
  }

  // ---- about.json ----

  /**
   * Only when there is no such file it says nothing. One that cannot be read, or makes no sense (`Damaged`), throws:
   * it may say what is private, and whoever took it for a new one would write over it. See `mend`.
   */
  async about(): Promise<About> {
    const text = await readFile(join(this.folder, 'about.json'), 'utf8').catch(missing)
    if (text === null) return NOTHING
    // Version 0.1.0 could leave two in one file, when two copies of it wrote at once: each has what its own knew.
    const parts = text.split('\n').filter((each) => each !== '')
    if (parts.length === 0) throw new Damaged('about.json is empty')
    return parts.map(aboutIn).reduce(together)
  }
  /**
   * Sets a damaged about.json aside and begins a new one, with what the caller still knows. Everything private in it
   * has to be in `toHide`: nobody knows any more how far the files are. Gives back what is there afterwards.
   */
  async mend(sqlite: Sqlite, known: Partial<About>): Promise<About> {
    return this.alone(sqlite, async () => {
      try {
        // Another copy may have written it meanwhile.
        return await this.about()
      } catch (error) {
        if (!(error instanceof Damaged)) throw error
      }
      const path = join(this.folder, 'about.json')
      const next = { ...NOTHING, since: await this.firstRead(), ...known }
      // At every moment there is an about.json, the damaged one or the new one: whoever is interrupted, or has no
      // room for the new one, begins again with what is known now. With none it would be a first start.
      const aside = `${path}.damaged`
      await this.replace(path, `${JSON.stringify({ v: VERSION, ...next })}\n`, async () => {
        await rm(aside, { recursive: true, force: true })
        // A second name for the same file. Not every disk can do that.
        await link(path, aside).catch(() => copyFile(path, aside))
      })
      return next
    })
  }
  /** Since when somebody looked: the files say it as well. */
  private async firstRead(): Promise<number | null> {
    for (const day of await this.listed()) for (const line of await this.lines(day)) if (line.kind === 'read') return line.at
    return null
  }
  /**
   * The only way to change it: one copy of the plugin after the other, each on what the one before left. `edit` gives
   * back the new one, or `null` for no change. What it is afterwards comes out.
   */
  async changeAbout(sqlite: Sqlite, edit: (about: About) => About | null): Promise<About> {
    return this.alone(sqlite, async () => {
      const before = await this.about()
      const next = edit(before)
      if (next === null) return before
      await this.replace(join(this.folder, 'about.json'), `${JSON.stringify({ v: VERSION, ...next })}\n`)
      return next
    })
  }
  private async alone(sqlite: Sqlite, change: () => Promise<About>): Promise<About> {
    const path = join(this.folder, 'about.lock')
    let db = await locked(sqlite, path)
    for (let tries = 0; !db && tries < LOCK_TRIES; tries++) {
      await new Promise<void>((resolve) => setTimeout(resolve, LOCK_WAIT_MS))
      db = await locked(sqlite, path)
    }
    if (!db) throw new Error('about.json is in use')
    try {
      return await change()
    } finally {
      db.close()
    }
  }
}

/**
 * Holds this file until the connection is closed. `null`: somebody else has it. The lock is one of SQLite's: the
 * system takes it back when the process ends, however it ends, so that none is ever left over. Never open that file
 * any other way: closing it would give the lock back.
 */
async function locked(sqlite: Sqlite, path: string): Promise<Database | null> {
  if (!(await stat(path).catch(missing))) await open(path, 'wx', 0o600).then((file) => file.close(), () => undefined)
  let db: Database | null = null
  try {
    db = new sqlite.DatabaseSync(path)
    db.exec('BEGIN EXCLUSIVE')
    return db
  } catch (error) {
    db?.close()
    if (/locked|busy/i.test(String((error as { message?: unknown } | null)?.message))) return null
    throw error
  }
}

function aboutIn(text: string): About {
  let found: Record<string, unknown> | null = null
  try {
    found = JSON.parse(text) as Record<string, unknown> | null
  } catch {
    // Said below.
  }
  if (typeof found !== 'object' || found === null || Array.isArray(found)) throw new Damaged('about.json makes no sense')
  const keys = (value: unknown) => (Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : [])
  const near = typeof found.near === 'object' && found.near !== null ? Object.entries(found.near).map(([key, bots]) => [key, keys(bots)]) : []
  return {
    since: typeof found.since === 'number' ? found.since : null, private: keys(found.private), toHide: keys(found.toHide), opened: keys(found.opened),
    sessions: sessionsIn(found.sessions), near: Object.fromEntries(near), used: keys(found.used).filter(parseDay)
  }
}
const both = (one: readonly string[], other: readonly string[]): string[] => [...new Set([...one, ...other])]
/** Everything either of them says is private. */
function together(one: About, other: About): About {
  const sessions = { ...one.sessions }
  for (const [hash, since] of Object.entries(other.sessions)) {
    const known = sessions[hash]
    sessions[hash] = known === undefined ? since : known === null || since === null ? null : Math.max(known, since)
  }
  return {
    since: one.since === null || other.since === null ? (one.since ?? other.since) : Math.min(one.since, other.since),
    private: both(one.private, other.private), toHide: both(one.toHide, other.toHide), opened: one.opened.filter((key) => other.opened.includes(key)),
    sessions, near: nearTo(one.near, other.near), used: both(one.used, other.used).sort()
  }
}
export function nearTo(one: About['near'], other: About['near']): About['near'] {
  const near = { ...one }
  for (const [key, bots] of Object.entries(other)) near[key] = both(near[key] ?? [], bots)
  return near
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
