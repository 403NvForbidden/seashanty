// One day of the timeline, ready to draw, from the lines of its files and what goes on right now. Pure: no
// clock, no files, no Orca. Another program can call it with the lines it read itself.
import type {
  OpenSpan,
  SourceName,
  Span,
  TimelineBot,
  TimelineDay,
  TimelineLink,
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

/** `spans`: `null` when its times are not known. */
export interface LinkedWork {
  session: string | null
  project: string | null
  name?: string
  spans: readonly Span[] | null
}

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
  /** Missing right now. An item that is still open stands in no file: without Orca nobody knows it on any day. */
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
  ownerOf?: OwnerOf
  /** What was handed to a session on any day, by whom and when. Without it only this day counts. */
  givers?: GiversOf
  /** By item: the sessions its work was handed to, and when each worked. See `TimelineLink`. */
  links?: ReadonlyMap<number, readonly LinkedWork[]>
  /** See `TimelineWaiting.withheld`. */
  withheld?: TimelineDay['waiting']['withheld']
  /** See `TimelineWaiting.unsure`. */
  unsure?: boolean
  /** See `TimelineDay.ended`. */
  ended?: Record<string, number>
}

/** The bot of a session, from what a line says. `undefined`: a private one's, so that it is nobody's here, whoever handed it work. */
export type OwnerOf = (session: string, recorded: string | null) => string | null | undefined

/** One hand-out. `bot`: `null` when this record does not say it, `undefined` for a private bot, which is nobody here. */
export interface Giver {
  id: string
  bot: string | null | undefined
  out: number
}
export type GiversOf = (session: string) => readonly Giver[]
/**
 * Each hand-out once, by its id: Orca loses which bot it was with that bot's chat, and then the file still says it. What
 * is private in one of them is private, and the earlier time is when it was handed out.
 */
export function oneEach(list: readonly Giver[]): Giver[] {
  const found = new Map<string, Giver>()
  for (const one of list) {
    const known = found.get(one.id)
    found.set(one.id, known ? { ...known, out: Math.min(known.out, one.out), bot: known.bot === undefined || one.bot === undefined ? undefined : (known.bot ?? one.bot) } : one)
  }
  return [...found.values()]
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
  /** Sessions of private bots. */
  const taken = new Set<string>()
  /** A private bot has no sessions in open projects either: they are nobody's. */
  const ownerOf = ({ session, bot }: { session: string; bot: string | null }) => {
    const owner = input.ownerOf ? input.ownerOf(session, bot) : bot
    if (owner !== undefined && !isLockedBot(owner)) return owner
    taken.add(session)
    return null
  }
  /** Whose number a session's work goes to, when nothing else of it may come out. */
  const secretFor = ({ project, bot }: { project: string | null; bot: string | null }) =>
    project === null ? (isLockedBot(bot) ? bot : null) : isLocked(project) ? project : null

  // Each line once. The day's own file goes first: a name in it is newer than one in the file before.
  const spans = new Map<string, Line>()
  for (const line of [...input.lines, ...(input.near ?? [])]) {
    if (!isSpan(line)) continue
    const known = spans.get(keyOf(line))
    if (!known) spans.set(keyOf(line), line)
    // Who ended a wait can be in a later line for it.
    else if (known.kind === 'wait' && line.kind === 'wait' && line.by && !known.by) spans.set(keyOf(line), { ...known, by: line.by })
  }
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
  /** By session: the hand-outs of these lines. */
  const own = new Map<string, Giver[]>()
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
    own.set(line.session, [...(own.get(line.session) ?? []), { id: line.id, bot: isLockedBot(line.bot) ? undefined : line.bot, out }])
    // Also when it has no turns: Orca deleted them before anybody read them, or its agent has no times.
    const session = sessionOf(line.session, ownerOf({ session: line.session, bot: null }), line.project)
    const closed = input.closed?.get(line.id)
    session.dispatches.push({ bot, out, back, ok, again, asks: [...asks], ...(closed === undefined ? {} : { closed }) })
  }

  // Orca loses whose a session was with its workspace, and some never had a bot. Then its work counts for who handed it out.
  for (const [id, session] of [...sessions]) {
    if (session.bot !== null || session.project === null || taken.has(session.key)) continue
    const known = (input.givers?.(session.key) ?? []).map((one) => (isLockedBot(one.bot ?? null) ? { ...one, bot: undefined } : one))
    const [last, ...earlier] = partsOf(session, oneEach([...known, ...(own.get(session.key) ?? [])]))
    sessions.set(id, last!)
    for (const part of earlier) sessions.set(`${id} ${part.bot}`, { ...part, earlier: true })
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
    const item = items.get(line.item) ?? { item: line.item, bot: line.bot, title: null, spans: [], since: 0, began: [], by: [] }
    // One that ended after this day was open all of it.
    item.spans.push([Math.max(from, line.start), over === null ? null : Math.min(over, end)])
    item.since = line.start
    item.began!.push(line.start)
    item.by!.push(over !== null && over <= end && 'by' in line ? (line.by ?? null) : null)
    // Given to another bot meanwhile, it is that one's.
    item.bot = line.bot
    items.set(line.item, item)
  }
  const waiting = [...items.values()].map((item) => {
    const ignored = input.ignored?.get(item.item)
    const isOpen = (item.spans.at(-1)![1] ?? end) >= end
    const links = isOpen ? linksOf(input.links?.get(item.item) ?? [], item.since, end) : []
    const worked = links.length > 0 ? lengthOf(clip(input.links!.get(item.item)!.flatMap(({ spans }) => spans ?? []), item.since, end)) : 0
    return { ...item, ...(ignored === undefined ? {} : { ignored }), ...(links.length > 0 ? { links, worked } : {}) }
  })
  const steps = stepsOf(waiting, end)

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
  const off = new Set([...inDay.flatMap((line) => line.off ?? []), ...(input.off ?? []).filter((name) => today || name === 'items')])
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
    waiting: { items: waiting, steps, ...(input.withheld && today ? { withheld: input.withheld } : {}), ...(input.unsure ? { unsure: true } : {}) },
    handed,
    ...(input.ended ? { ended: input.ended } : {}),
    private: [...locked].flatMap(([key, count]) => (count > 0
      ? [isLockedBot(key) ? { of: 'bot' as const, key, name: input.lockedBots!.get(key)!, sessions: count } : { of: 'project' as const, key, name: input.locked!.get(key)!, sessions: count }]
      : [])),
    sums
  }
}

/** So much sooner than its hand-out a turn can begin by Orca's own clocks. */
const EARLY = MINUTE
/** Whose the work is that was done then: the latest hand-out before it decides. Two bots at once: nobody. */
function giverAt(givers: readonly Giver[], time: number): string | null {
  const before = givers.filter(({ out }) => out <= time)
  const list = before.length > 0 ? before : givers.filter(({ out }) => out <= time + EARLY)
  const latest = Math.max(...list.map(({ out }) => out))
  const bots = new Set(list.filter(({ out }) => out === latest).map(({ bot }) => bot ?? null))
  return bots.size === 1 ? [...bots][0]! : null
}
/** A session as often as the bots it worked for on this day, the last one first. */
function partsOf(session: TimelineSession, givers: readonly Giver[]): TimelineSession[] {
  const parts = new Map<string | null, TimelineSession>()
  const partOf = (time: number) => {
    const bot = giverAt(givers, time)
    const part = parts.get(bot) ?? { ...session, bot, pieces: [], asks: [], dispatches: [] }
    // The newest last.
    parts.delete(bot)
    parts.set(bot, part)
    return part
  }
  for (const piece of session.pieces) partOf(piece.a).pieces.push(piece)
  if (parts.size === 0) partOf(Math.max(session.asks[0]?.[0] ?? 0, ...session.dispatches.map(({ out }) => out)))
  const list = [...parts.values()].reverse()
  for (const ask of session.asks) (parts.get(giverAt(givers, ask[0])) ?? list[0]!).asks.push(ask)
  for (const given of session.dispatches) (parts.get(given.bot) ?? list[0]!).dispatches.push(given)
  for (const part of list) part.work = lengthOf(spansOf([part]))
  return list
}

/** What the linked sessions did up to `end`, and how much of it since `since`. */
function linksOf(work: readonly LinkedWork[], since: number, end: number): TimelineLink[] {
  return work.map(({ session, project, name, spans }) => {
    const before = clip(spans ?? [], 0, end)
    return { session, project, ...(name ? { name } : {}), last: before.length > 0 ? Math.max(...before.map(([, b]) => b)) : null, since: lengthOf(clip(before, since, end)) }
  })
}

/**
 * How many items waited, from each moment on which that may have changed to the next one. An item counts once, also
 * when two of its waits overlap. In one pass over the sorted moments: a busy day has hundreds of them.
 */
export function stepsOf(items: readonly { spans: readonly OpenSpan[] }[], end: number): TimelineDay['waiting']['steps'] {
  const moves = items.flatMap(({ spans }, item) => spans.flatMap(([a, b]) => {
    const till = b ?? end
    // One without length, or that ends before it begins, is a moment and no wait.
    const by = a < till ? 1 : 0
    return [{ at: a, item, by }, { at: till, item, by: -by }]
  })).sort((x, y) => x.at - y.at)
  const open = items.map(() => 0)
  const steps: TimelineDay['waiting']['steps'] = []
  let count = 0
  for (const [index, { at, item, by }] of moves.entries()) {
    const before = open[item]!
    open[item] = before + by
    count += Number(before + by > 0) - Number(before > 0)
    const next = moves[index + 1]
    if (next && next.at > at) steps.push({ a: at, b: next.at, count })
  }
  return steps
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
export function sumsOf(day: string, lines: readonly Line[], ownerOf: OwnerOf, bounds = boundsOf(day), givers?: GiversOf) {
  const { sessions, projects } = buildDay({ day, bounds, now: bounds[1], keptSince: null, lines, ownerOf, ...(givers ? { givers } : {}) })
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
