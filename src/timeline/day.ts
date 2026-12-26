// One day of the timeline, ready to draw, from the lines of its files and what goes on right now. Pure: no
// clock, no files, no Orca. Another program can call it with the lines it read itself.
import type {
  OpenSpan,
  SourceName,
  Span,
  TimelineBot,
  TimelineDay,
  TimelineSession,
  TurnBy
} from '../protocol.ts'
import { clip, lengthOf, merge, minus, MINUTE, scopeOf, spansOf } from '../ui/time/scope.ts'
import { boundsOf, isSpan, keyOf, secretOf, type DispatchLine, type Line, type TurnLine, type WaitLine } from './lines.ts'

export { BURST_GAP, BURST_LEAST, clip, lengthOf, merge, minus, PAUSE_LEAST } from '../ui/time/scope.ts'
/** Two planned waits without a reading: nobody looked. */
export const UNREAD_AFTER = 2 * MINUTE

// ---- What goes in ----

/** Of what is not over yet there is no line: `end` is `null`, and so may the end of its last question be. */
export type RunningTurn = Omit<TurnLine, 'end' | 'waits'> & { waits?: OpenSpan[] }
export type OpenDispatch = Omit<DispatchLine, 'end' | 'asks'> & { asks?: OpenSpan[] }
export type OpenWait = Omit<WaitLine, 'end'>

export interface DayInput {
  day: string
  /** From when to when it goes; without it, from midnight to midnight by the clock of now. */
  bounds?: Span
  now: number
  keptSince: number | null
  /** Of this day's file. */
  lines: readonly Line[]
  /** Of the files before and after, for when this Mac's time zone changed since. */
  near?: readonly Line[]
  running?: readonly RunningTurn[]
  open?: { dispatches: readonly OpenDispatch[]; waits: readonly OpenWait[] }
  /** Missing right now. */
  off?: readonly SourceName[]
  /** Names Orca has now. They go before the ones in the lines. */
  bots?: ReadonlyMap<string, string>
  projects?: ReadonlyMap<string, string>
  sessions?: ReadonlyMap<string, string>
  /** Private projects by key. Of these only a number comes out, whatever the lines have. */
  locked?: ReadonlyMap<string, string>
  /** Bots that are only for private projects, by id: the same for their own chats and items. */
  lockedBots?: ReadonlyMap<string, string>
  /** `false`: switched off. */
  keeping?: boolean
  /** The first day there is anything of. */
  first?: string | null
  /** By dispatch: when the terminal of the one that got it was closed. */
  closed?: ReadonlyMap<string, number>
  /** Items the owner does not want to see waiting, with the start of that wait. */
  ignored?: ReadonlyMap<number, number>
  /** The bot of a session, from what a line says. */
  ownerOf?: (session: string, recorded: string | null) => string | null
}

const noMessages = (): Record<TurnBy, number> => ({ owner: 0, mail: 0, schedule: 0, command: 0, other: 0 })

export function buildDay(input: DayInput): TimelineDay {
  const { day, now } = input
  const [from, to] = input.bounds ?? boundsOf(day)
  /** Nothing can be drawn past now. */
  const end = Math.max(from, Math.min(to, now))
  const cut = (spans: readonly Span[]) => clip(spans, from, end)
  const isLocked = (project: string | null) => project !== null && (input.locked?.has(project) ?? false)
  const isLockedBot = (bot: string | null) => bot !== null && (input.lockedBots?.has(bot) ?? false)
  /** A private bot has no sessions in open projects either: they are nobody's. */
  const ownerOf = ({ session, bot }: { session: string; bot: string | null }) => {
    const owner = input.ownerOf ? input.ownerOf(session, bot) : bot
    return isLockedBot(owner) ? null : owner
  }
  /** Whose number a session's work goes to, when nothing else of it may come out. */
  const secretFor = ({ project, bot }: { project: string | null; bot: string | null }) =>
    project === null ? (isLockedBot(bot) ? bot : null) : isLocked(project) ? project : null

  // Each line once. The day's own file goes first: a name in it is newer than one in the file before.
  const spans = new Map<string, Line>()
  for (const line of [...input.lines, ...(input.near ?? [])]) if (isSpan(line) && !spans.has(keyOf(line))) spans.set(keyOf(line), line)
  const names = new Map<string, string>()
  const projectNames = new Map<string, string>()
  for (const line of [...(input.near ?? []), ...input.lines]) {
    if ((line.kind === 'turn' || line.kind === 'name') && line.name) names.set(`${line.session} ${line.project}`, line.name)
    if ((line.kind === 'turn' || line.kind === 'sum') && line.project && line.projectName) projectNames.set(line.project, line.projectName)
  }

  // ---- Sessions ----

  const sessions = new Map<string, TimelineSession>()
  const messages = new Map<string, Record<TurnBy, number>>()
  /** Of private projects and bots, by key: for the number, should the files not have it yet. */
  const hidden = new Map<string, Set<string>>()
  const sessionOf = (key: string, bot: string | null, project: string | null, name = ''): TimelineSession => {
    // Moved to another project, it is there from then on, and here with what it did before.
    const id = `${key} ${project}`
    const known = sessions.get(id)
    if (known) return known
    const made: TimelineSession = {
      key, bot, project, name: project === null ? '' : (input.sessions?.get(key) ?? names.get(id) ?? name), agent: '', pieces: [], work: 0, asks: [], dispatches: []
    }
    sessions.set(id, made)
    return made
  }
  const addTurn = (line: TurnLine | RunningTurn) => {
    const over = 'end' in line ? line.end : null
    const whole: Span = [line.start, over ?? Math.max(line.start, now)]
    if (cut([whole]).length === 0) return
    const secret = secretFor(line)
    if (secret !== null) {
      hidden.set(secret, (hidden.get(secret) ?? new Set()).add(line.session))
      return
    }
    const bot = ownerOf(line)
    const session = sessionOf(line.session, bot, line.project, line.name)
    // Two turns may name two bots: the newer one is right.
    session.bot = bot
    if (line.agent) session.agent = line.agent
    const waits: OpenSpan[] = line.waits ?? []
    for (const [a, b] of waits) if ((b ?? now) > from && a < end) session.asks.push([Math.max(a, from), b === null ? null : Math.min(b, end)])
    for (const [a, b] of cut(minus(whole, waits.map(([x, y]): Span => [x, y ?? whole[1]])))) {
      const goesOn = over === null && b === now && waits.at(-1)?.[1] !== null
      session.pieces.push({ a, b, by: line.by, exact: line.exact, ...(goesOn ? { running: true } : {}) })
    }
    if (line.project === null && bot !== null && line.messages) {
      const sum = messages.get(bot) ?? noMessages()
      for (const [by, count] of Object.entries(line.messages)) sum[by as TurnBy] += count
      messages.set(bot, sum)
    }
  }
  for (const line of spans.values()) if (line.kind === 'turn') addTurn(line)
  for (const turn of input.running ?? []) if (!spans.has(`turn ${turn.session} ${turn.start}`)) addTurn(turn)
  for (const session of sessions.values()) {
    const exact = session.pieces.filter((piece) => piece.exact)
    // What the map saw while Orca's records could not be read, and the record itself, found afterwards.
    if (exact.length > 0) session.pieces = session.pieces.filter((piece) => piece.exact || !exact.some(({ a, b }) => a < piece.b && b > piece.a))
    session.pieces.sort((x, y) => x.a - y.a)
    session.work = lengthOf(spansOf([session]))
  }

  // ---- Work handed out ----

  const dispatches: (DispatchLine | OpenDispatch)[] = [...spans.values()].filter((line) => line.kind === 'dispatch')
  for (const line of input.open?.dispatches ?? []) if (!spans.has(`dispatch ${line.id}`)) dispatches.push(line)
  dispatches.sort((x, y) => x.start - y.start)
  const jobs: { bot: string | null; out: number; back: number | null; ok: boolean }[] = []
  const handed: TimelineDay['handed'] = []
  for (const line of dispatches) {
    if (isLocked(line.project)) continue
    const back = 'end' in line ? line.end : null
    if (line.start >= end || (back ?? now) < from) continue
    if (isLockedBot(line.home ?? null)) continue
    const { start: out, ok, again, asks = [] } = line
    const bot = isLockedBot(line.bot) ? null : line.bot
    jobs.push({ bot, out, back, ok })
    if (line.session === null) {
      handed.push({ bot, project: line.project, out, back, ok })
      continue
    }
    // Also when it has no turns: Orca deleted them before anybody read them, or its agent has no times.
    const session = sessionOf(line.session, ownerOf({ session: line.session, bot }), line.project)
    const closed = input.closed?.get(line.id)
    session.dispatches.push({ bot, out, back, ok, again, asks: [...asks], ...(closed === undefined ? {} : { closed }) })
  }

  // ---- Bursts and pauses ----

  const today = now < to
  const beganAt = ({ pieces, asks, dispatches: given }: TimelineSession) => pieces[0]?.a ?? asks[0]?.[0] ?? given[0]?.out ?? from
  const list = [...sessions.values()].sort((x, y) => beganAt(x) - beganAt(y))

  const until = today ? now : null
  const givenBy = (bot: string | null) => jobs.filter((job) => job.bot === bot)

  const byBot = new Map<string | null, TimelineSession[]>()
  for (const session of list) byBot.set(session.bot, [...(byBot.get(session.bot) ?? []), session])
  const bots = [...byBot].map(([id, mine]): TimelineBot => ({
    id,
    name: id === null ? null : (input.bots?.get(id) ?? null),
    ...scopeOf(mine, givenBy(id), until),
    mine: lengthOf(mine.flatMap((session) => (session.project === null ? session.pieces.filter((piece) => piece.by === 'owner').map(({ a, b }): Span => [a, b]) : []))),
    messages: messages.get(id ?? '') ?? noMessages()
  }))
  bots.sort((x, y) => y.work - x.work || y.chat - x.chat)

  // ---- What waited for the owner ----

  const items = new Map<number, TimelineDay['waiting']['items'][number]>()
  const waits: (WaitLine | OpenWait)[] = [...spans.values()].filter((line) => line.kind === 'wait')
  for (const line of input.open?.waits ?? []) if (!spans.has(`wait ${line.item} ${line.start}`)) waits.push(line)
  for (const line of waits.sort((x, y) => x.start - y.start)) {
    const over = 'end' in line ? line.end : null
    if (line.start >= end || (over ?? now) <= from || isLockedBot(line.bot) || line.from?.some((key) => isLocked(key) || isLockedBot(key))) continue
    const item = items.get(line.item) ?? { item: line.item, bot: line.bot, title: null, spans: [], since: 0 }
    // One that ended after this day was open all of it.
    item.spans.push([Math.max(from, line.start), over === null ? null : Math.min(over, end)])
    item.since = line.start
    items.set(line.item, item)
  }
  const waiting = [...items.values()].map((item) => {
    const ignored = input.ignored?.get(item.item)
    return ignored === undefined ? item : { ...item, ignored }
  })
  const edges = [...new Set(waiting.flatMap((item) => item.spans.flatMap(([a, b]) => [a, b ?? end])))].sort((x, y) => x - y)
  const steps = edges.slice(0, -1).map((a, index) => ({
    a,
    b: edges[index + 1]!,
    count: waiting.filter((item) => item.spans.some(([x, y]) => x <= a && (y ?? end) > a)).length
  }))

  // ---- What is not known, and what is only a number ----

  const reads = [...input.lines, ...(input.near ?? [])].flatMap((line) => (line.kind === 'read' ? [line] : []))
  const locked = new Map<string, number>([...hidden].map(([project, found]) => [project, found.size]))
  const sums: TimelineDay['sums'] = []
  for (const line of input.lines) {
    // Not of one that is open again: its sessions are there now, as far as Orca still has them.
    if (line.kind === 'private' && (isLocked(secretOf(line)) || isLockedBot(secretOf(line)))) locked.set(secretOf(line), Math.max(locked.get(secretOf(line)) ?? 0, line.sessions))
    // Locked after it was summed up: not even that is shown.
    if (line.kind === 'sum' && secretFor(line) === null) sums.push({ bot: isLockedBot(line.bot) ? null : line.bot, project: line.project, work: line.work, sessions: line.sessions })
  }
  const inDay = reads.filter((line) => line.at >= from && line.at < to)
  const off = new Set([...inDay.flatMap((line) => line.off ?? []), ...(today ? (input.off ?? []) : [])])
  const used = new Set([...list, ...sums].flatMap(({ project }) => project ?? []))
  return {
    day, from, to, now,
    detail: input.lines.some((line) => line.kind === 'sum') ? 'sums' : 'full',
    keptSince: input.keptSince,
    keeping: input.keeping ?? true,
    first: input.first ?? null,
    unknown: input.lines.some((line) => line.kind === 'sum') ? [] : unreadIn(reads.map((line) => line.at), Math.max(from, input.keptSince ?? Infinity), end),
    off: [...off],
    all: scopeOf(list, jobs.filter((job) => job.bot !== null), until),
    bots,
    projects: [...used].map((key) => ({ key, name: input.projects?.get(key) ?? projectNames.get(key) ?? '' })),
    sessions: list,
    waiting: { items: waiting, steps },
    handed,
    private: [...locked].flatMap(([key, count]) => (count > 0
      ? [isLockedBot(key) ? { of: 'bot' as const, key, name: input.lockedBots!.get(key)!, sessions: count } : { of: 'project' as const, key, name: input.locked!.get(key)!, sessions: count }]
      : [])),
    sums
  }
}

/** Where nobody read for longer than two waits, between `a` and `b`. */
function unreadIn(times: readonly number[], a: number, b: number): Span[] {
  if (!(a < b)) return []
  const sorted = [...times].sort((x, y) => x - y)
  const before = sorted.filter((time) => time <= a).at(-1) ?? a
  const after = sorted.find((time) => time >= b) ?? b
  const marks = [before, ...sorted.filter((time) => time > a && time < b), after]
  return clip(marks.slice(1).flatMap((time, index): Span[] => (time - marks[index]! > UNREAD_AFTER ? [[marks[index]!, time]] : [])), a, b)
}

/** What a day comes to when its detail goes. */
export function sumsOf(day: string, lines: readonly Line[], ownerOf: (session: string, recorded: string | null) => string | null, bounds = boundsOf(day)) {
  const { sessions, projects } = buildDay({ day, bounds, now: bounds[1], keptSince: null, lines, ownerOf })
  const groups = new Map<string, TimelineSession[]>()
  for (const session of sessions) {
    if (session.pieces.length === 0) continue
    const key = `${session.bot} ${session.project}`
    groups.set(key, [...(groups.get(key) ?? []), session])
  }
  return [...groups.values()].map((group) => {
    const { bot, project } = group[0]!
    const projectName = projects.find((each) => each.key === project)?.name
    return { bot, project, ...(projectName ? { projectName } : {}), work: lengthOf(spansOf(group)), sessions: group.length }
  })
}
