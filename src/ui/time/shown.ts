// From a day as the worker counted it to what is drawn: names instead of ids, without hidden and private
// projects, cut to the hours in view. The worker's own numbers are used as long as the whole day is shown;
// what is left out or zoomed is counted again with the same code.
import type { OpenSpan, Span, TimelineBurst, TimelineDay, TimelineDispatch, TimelineLink, TimelinePiece, TimelineScope, TimelineSession, TurnBy, WaitEnd } from '../../protocol.ts'
import type { Snapshot } from '../../types.ts'
import { botName, labels, type Graph } from '../graph.ts'
import { LOOSE, words, type Kind } from '../words.ts'
import { hm, NEAR, windowOf, type Range, type Window } from './clock.ts'
import { clip, lengthOf, merge, MINUTE, scopeOf, spansOf } from './scope.ts'

export interface Zoom {
  a: number
  b: number
  /**
   * The hours whose rows are there: where the zoom began, and all it has reached since. They stay while
   * somebody zooms, or the rows would come and go with every step.
   */
  rows: Span
}

/** One session in one project, or in a bot's chat. */
export interface Work {
  /** A session that moved to another project is there twice. */
  id: string
  key: string
  botId: string | null
  /** As it is written: see graph.ts. */
  bot: string
  projectId: string | null
  project: string | null
  name: string
  agent: string
  kind: Kind
  pieces: TimelinePiece[]
  /** Overlaps once. */
  work: number
  asks: OpenSpan[]
  dispatches: TimelineDispatch[]
}
/** One that worked for several bots on a day is there once for each: the last one has the plain id. */
export const idOf = ({ key, project, bot, earlier }: Pick<TimelineSession, 'key' | 'project' | 'bot' | 'earlier'>): string => `${key} ${project ?? ''}${earlier ? ` ${bot ?? ''}` : ''}`

export interface Row {
  project: string
  projectId: string
  work: number
  sessions: Work[]
  lines: { bot: string; botId: string | null; work: number; sessions: Work[] }[]
}

export interface Item {
  item: number
  bot: string
  title: string
  hasTitle: boolean
  /** When the wait began that is shown. */
  since: number
  isOpen: boolean
  /** How long it has waited, or waited in the end. */
  long: number
  spans: Span[]
  /** The start to ignore it by. */
  mark: number
  links: readonly TimelineLink[]
  /** What its sessions worked since, or `null` when nobody can say. */
  worked: number | null
  /** One of them is at work at the end of these hours. */
  isAtWork: boolean
}
/** A wait that ended on this day, whatever hours are in view. */
export interface Ended {
  item: number
  bot: string
  title: string
  since: number
  end: number
  by: WaitEnd | null
}
export interface Waiting {
  items: Item[]
  ignored: Item[]
  steps: { a: number; b: number; count: number }[]
  most: number
  last: number
}

export interface Secret {
  of: 'project' | 'bot'
  key: string
  name: string
  sessions: number
}

export interface Shown {
  day: TimelineDay
  range: Range
  window: Window
  zoom: Zoom | null
  /** What the picture reaches from and to, before pauses are cut. Everything drawn or summed is cut to it, and only then. */
  view: Span
  /** When this day began, also with the one before joined to it. */
  start: number
  /** The day as it is, whatever is in view: for the page of one session, and for names. */
  whole: Work[]
  /** The same from midnight on, also with the day before joined to it: for everything that says "today". */
  today: Work[]
  /** Not all of the day is in view: what is counted from the view has to say so. */
  isPart: boolean
  /** Cut to the hours whose rows are there: which rows and lines there are. Never for a number. */
  all: Work[]
  scope: TimelineScope
  /** Work handed out, also to a session nobody knows. */
  given: { bot: string | null; out: number; back: number | null; ok: boolean }[]
  /** Only the whole day has the worker's counts of messages. */
  isWhole: boolean
  secrets: Secret[]
  /** Orca was not read then. */
  unknown: Span[]
  /** The bot of an id, as it is written: a long name is cut. */
  botLabel(id: string | null): string
  /** Its full name, from the way it is written. */
  nameOf(bot: string): string
  /** The project of a key. `null`: hidden, or private by now. */
  projectLabel(key: string): string | null
  isGone(bot: string): boolean
  /** Bots that are only for private projects: no times, and no mark either. */
  isSecret(bot: string): boolean
  scopeFor(bot: string | null): TimelineScope
}

/** Open at midnight, and going on after it: one stretch, not two. */
const isOver = (old: readonly OpenSpan[], next: readonly OpenSpan[], midnight: number): boolean =>
  old.length > 0 && next.length > 0 && (old.at(-1)![1] ?? midnight) === midnight && next[0]![0] === midnight
function over(old: readonly OpenSpan[], next: readonly OpenSpan[], midnight: number): OpenSpan[] {
  const before = old.map(([a, b]): OpenSpan => [a, b ?? midnight])
  return isOver(old, next, midnight) ? [...before.slice(0, -1), [before.at(-1)![0], next[0]![1]], ...next.slice(1)] : [...before, ...next]
}
type DayItem = TimelineDay['waiting']['items'][number]
/** The waits of one item on two days. A stretch over midnight has the start of its first half and the end of its second. */
function joinItem(old: DayItem, item: DayItem, midnight: number): DayItem {
  const cut = isOver(old.spans, item.spans, midnight) ? 1 : 0
  const beganOf = (one: DayItem) => one.began ?? one.spans.map(([a]) => a)
  const byOf = (one: DayItem) => one.by ?? one.spans.map(() => null)
  return {
    ...item, spans: over(old.spans, item.spans, midnight), began: [...beganOf(old), ...beganOf(item).slice(cut)],
    by: [...byOf(old).slice(0, old.spans.length - cut), ...byOf(item)]
  }
}

/** One session in one project for one bot, on two days. */
function joinSession(old: TimelineSession, session: TimelineSession, midnight: number): TimelineSession {
  // Cut at midnight, a piece is there in two halves that touch.
  const [last, first] = [old.pieces.at(-1), session.pieces[0]]
  const isOne = last !== undefined && first !== undefined && last.b === midnight && first.a === midnight
  const pieces = isOne ? [...old.pieces.slice(0, -1), { ...first, a: last.a }, ...session.pieces.slice(1)] : [...old.pieces, ...session.pieces]
  return {
    ...session, name: session.name || old.name, agent: session.agent || old.agent, pieces, work: lengthOf(spansOf([{ pieces }])),
    asks: over(old.asks, session.asks, midnight), dispatches: [...old.dispatches, ...session.dispatches].sort((x, y) => x.out - y.out)
  }
}
/** Two days as one, for hours that reach over midnight. */
export function join(before: TimelineDay, day: TimelineDay): TimelineDay {
  const places = new Map<string, { old: TimelineSession[]; now: TimelineSession[] }>()
  const placeOf = ({ key, project }: TimelineSession) => {
    const id = `${key} ${project ?? ''}`
    return places.get(id) ?? places.set(id, { old: [], now: [] }).get(id)!
  }
  for (const session of before.sessions) placeOf(session).old.push(session)
  for (const session of day.sessions) placeOf(session).now.push(session)
  const sessions = [...places.values()].flatMap(({ old, now }) => {
    // A hand-out that went on over midnight is on both days: as the later one has it.
    const isLater = (given: TimelineDispatch) => now.some(({ dispatches }) => dispatches.some(({ out, bot }) => out === given.out && bot === given.bot))
    const earlier = old.map((session) => ({ ...session, dispatches: session.dispatches.filter((given) => !isLater(given)) }))
    // Whoever it worked for, also nobody, keeps the work of that day: only two halves of one bot are put together.
    const parts = now.map((session) => {
      const same = earlier.find(({ bot }) => bot === session.bot)
      return same ? joinSession(same, session, before.to) : session
    })
    const left = earlier.filter(({ bot }) => !now.some((session) => session.bot === bot))
    return [...parts, ...left.map((session): TimelineSession => (now.length > 0 ? { ...session, earlier: true } : session))]
  })
  const items = new Map(before.waiting.items.map((item) => [item.item, { ...item, spans: over(item.spans, [], before.to) }]))
  for (const item of day.waiting.items) {
    const old = items.get(item.item)
    items.set(item.item, old ? joinItem(old, item, before.to) : item)
  }
  const names = new Map([...before.projects, ...day.projects].map((project) => [project.key, project]))
  return {
    ...day, from: before.from, sessions, projects: [...names.values()],
    bots: [...day.bots, ...before.bots.filter(({ id }) => !day.bots.some((bot) => bot.id === id))],
    unknown: merge([...before.unknown, ...day.unknown]), off: [...new Set([...before.off, ...day.off])],
    waiting: { ...day.waiting, ...(before.waiting.unsure ? { unsure: true } : {}), items: [...items.values()], steps: [] },
    handed: [...before.handed, ...day.handed.filter(({ out }) => !before.handed.some((one) => one.out === out))]
  }
}

/** Private as a whole: the worker says which. */
export const secretBots = ({ bots }: Snapshot): Set<string> => new Set(bots.flatMap((bot) => (bot.private ? [bot.id] : [])))

export interface Asked {
  day: TimelineDay
  snapshot: Snapshot
  graph: Graph
  /** The snapshot is old: nothing in it says what goes on now. */
  old: boolean
  range: Range
  zoom: Zoom | null
  /** The one whose page is open: it may be gone from Orca, and unknown to this day. */
  bot?: string | null
}

export function show({ day, snapshot, graph, old, range, zoom, bot: asked = null }: Asked): Shown {
  // ---- Names ----
  const known = new Map(snapshot.bots.map(({ id }) => [id, graph.botLabel(id)]))
  const goneBots = [...new Set([...day.bots.map(({ id }) => id), ...day.sessions.map(({ bot }) => bot), ...day.sums.map(({ bot }) => bot), asked])].filter((id): id is string => id !== null && !known.has(id))
  const gone = labels(goneBots.map((id) => ({ id, name: words.time.goneBot })), 24, [...known.values(), words.you, LOOSE])
  const botLabel = (id: string | null) => (id === null ? LOOSE : (known.get(id) ?? gone.get(id) ?? LOOSE))
  const goneNames = new Set(gone.values())
  const fullNames = new Map(snapshot.bots.map((bot) => [graph.botLabel(bot.id), botName(bot)]))

  const now = new Map(snapshot.projects.map((project) => [project.key, project]))
  const projectNames = new Map(graph.RAW.projects.map(({ key, name }) => [key, name]))
  const lost = day.projects.filter(({ key }) => !now.has(key))
  for (const [key, name] of labels(lost.map(({ key, name }) => ({ id: key, name: name || words.time.goneProject })), 24, [...projectNames.values()])) projectNames.set(key, name)
  const secretIds = secretBots(snapshot)
  const secretNames = new Set([...secretIds].map(botLabel))
  /** Private ones never come this far. If one was chosen a moment ago, the day on screen may still have it. */
  const isOpen = ({ project, bot }: { project: string | null; bot: string | null }) =>
    (project === null || (projectNames.has(project) && now.get(project)?.private !== true)) && !(project === null && bot !== null && secretIds.has(bot))

  // ---- Hours ----
  const window = windowOf(day, range)
  const rows: Span = zoom ? [Math.min(zoom.rows[0], zoom.a), Math.max(zoom.rows[1], zoom.b)] : [window.a, window.end]
  const view: Span = zoom ? [zoom.a, zoom.b] : [window.a, window.b]
  const start = new Date(day.to - 1).setHours(0, 0, 0, 0)
  const isToday = day.now < day.to
  const onMap = new Map(graph.D.ses.map((session) => [session.id, session]))
  /** Never "done" unless somebody said so: Orca, in a state that began on this day, or the session, when it handed its work in. */
  const kindOf = ({ key, pieces, dispatches }: TimelineSession): Kind => {
    const session = onMap.get(key)
    if (session && (isToday || (session.since >= start && session.since < day.to))) return session.kind
    if (isToday && !old && pieces.some(({ running }) => running)) return 'run'
    const last = dispatches.at(-1)
    return last && last.ok && last.back !== null && last.back < day.to && !pieces.some(({ a }) => a > last.back!) ? 'done' : 'unknown'
  }
  /** A bot that is only for private projects is nobody here, as in what the worker says. */
  const openBot = (id: string | null) => (id !== null && secretIds.has(id) ? null : id)
  const open = day.sessions.filter(isOpen).map((session): TimelineSession => {
    if (openBot(session.bot) === session.bot && session.dispatches.every(({ bot }) => openBot(bot) === bot)) return session
    return { ...session, bot: openBot(session.bot), dispatches: session.dispatches.map((one) => ({ ...one, bot: openBot(one.bot) })) }
  })
  const whole = open.map((session): Work => {
    const began = session.pieces[0]?.a ?? session.dispatches[0]?.out ?? day.from
    const agent = session.agent in Object.prototype ? '' : session.agent
    return {
      id: idOf(session), key: session.key, botId: session.bot, bot: botLabel(session.bot),
      projectId: session.project, project: session.project === null ? null : projectNames.get(session.project)!,
      name: session.name || words.time.startedAt(agent ? words.agent(agent) : '', hm(began)), agent,
      kind: kindOf(session),
      pieces: session.pieces, work: session.work, asks: session.asks, dispatches: session.dispatches
    }
  })
  const all = whole.flatMap((work) => {
    const [part] = within([work], rows)
    if (part) return [part]
    // Without hours of its own it is there for the work it was handed.
    return work.pieces.length === 0 && work.dispatches.some(({ out, back }) => out < rows[1] && (back ?? day.now) > rows[0]) ? [work] : []
  })

  // ---- Numbers ----
  const handed = day.handed.filter(({ project }) => isOpen({ project, bot: null }))
  // The worker's numbers hold as long as nothing is left out here, sessions and work handed out alike.
  const isAll = handed.length === day.handed.length && handed.every(({ bot }) => openBot(bot) === bot)
  const isWhole = isAll && zoom === null && (range === 'busy' || range === 'day') && open.length === day.sessions.length && open.every((session, i) => session === day.sessions[i])
  const until = day.now < day.to && (!zoom || zoom.b >= day.now) ? Math.min(day.now, view[1]) : null
  const visible = open.map((session) => ({ ...session, pieces: cut(session.pieces, view) }))
  const given = [...open.flatMap((session) => session.dispatches), ...handed.map((one) => ({ ...one, bot: openBot(one.bot) }))]
  const again = new Map<string | null | undefined, TimelineScope>()
  const count = (bot?: string | null) => {
    let found = again.get(bot)
    if (!found) again.set(bot, (found = scopeOf(bot === undefined ? visible : visible.filter((session) => session.bot === bot), given.filter((one) => (bot === undefined ? one.bot !== null : one.bot === bot)), until)))
    return found
  }
  const none: TimelineScope = { work: 0, chat: 0, bursts: [], pauses: [] }
  return {
    day, range, window, zoom, view, start, whole, today: within(whole, [start, day.to]), isPart: zoom !== null || (range !== 'busy' && range !== 'day'), all, given, isWhole, botLabel, nameOf: (bot) => fullNames.get(bot) ?? bot,
    scope: isWhole ? day.all : count(),
    scopeFor: (bot) => (isWhole ? (day.bots.find(({ id }) => id === bot) ?? none) : count(bot)),
    // Hidden ones stay out, as on the map.
    secrets: day.private.filter(({ key }) => !now.get(key)?.hidden),
    unknown: clip(day.unknown, view[0], view[1]),
    projectLabel: (key) => (isOpen({ project: key, bot: null }) ? projectNames.get(key)! : null),
    isGone: (bot) => goneNames.has(bot),
    isSecret: (bot) => secretNames.has(bot)
  }
}

/** What lies between two times. What goes on now only does when now is among them. */
function cut(pieces: readonly TimelinePiece[], [a, b]: Span): TimelinePiece[] {
  return pieces.flatMap((piece) => {
    if (piece.b <= a || piece.a >= b) return []
    if (piece.a >= a && piece.b <= b) return [piece]
    const { running, ...rest } = piece
    return [{ ...rest, a: Math.max(a, piece.a), b: Math.min(b, piece.b), ...(running && piece.b <= b ? { running } : {}) }]
  })
}
/** The sessions that worked between two times, with only that work. */
export function within(sessions: readonly Work[], span: Span): Work[] {
  return sessions.flatMap((work) => {
    const pieces = cut(work.pieces, span)
    if (!pieces.length) return []
    const isAll = pieces.length === work.pieces.length && pieces.every((piece, i) => piece === work.pieces[i])
    return [isAll ? work : { ...work, pieces, work: lengthOf(spansOf([{ pieces }])) }]
  })
}
/** Of `sessions` what is in view. */
export const inView = ({ view }: Shown, sessions: readonly Work[]): Work[] => within(sessions, view)
/** When any of them last worked on this day, whatever is in view. 0: not at all. */
export const lastOf = ({ today }: Shown, test: (work: Work) => boolean): number =>
  today.reduce((last, work) => (test(work) ? Math.max(last, ...work.pieces.map(({ b }) => b)) : last), 0)
/** A session that moved to another project is still one. */
export const countOf = (sessions: readonly Work[]): number => new Set(sessions.map(({ key }) => key)).size
export const workOf = (sessions: readonly Work[]): number => lengthOf(spansOf(sessions))

function group<K>(sessions: readonly Work[], by: (work: Work) => K): { key: K; sessions: Work[]; work: number }[] {
  const found = new Map<K, Work[]>()
  for (const session of sessions) {
    const list = found.get(by(session))
    if (list) list.push(session)
    else found.set(by(session), [session])
  }
  return [...found].map(([key, list]) => ({ key, sessions: list, work: workOf(list) })).sort((x, y) => y.work - x.work)
}
/** One for each project, most work first, and in it a line for each bot, those of no bot last. */
export function rowsOf(sessions: readonly Work[]): Row[] {
  return group(sessions.filter((work) => work.projectId !== null), (work) => work.projectId!).map(({ key, sessions: mine, work }) => ({
    project: mine[0]!.project!, projectId: key, work, sessions: mine,
    lines: group(mine, (one) => one.botId)
      .map((line) => ({ bot: line.sessions[0]!.bot, botId: line.key, work: line.work, sessions: line.sessions }))
      .sort((x, y) => Number(x.botId === null) - Number(y.botId === null) || y.work - x.work)
  }))
}

// ---- Chats ----

const OTHERS: readonly TurnBy[] = ['mail', 'schedule', 'command', 'other']
export interface Chats {
  /** What answers the owner, a line for each bot. */
  mine: { bot: string; botId: string | null; sessions: Work[]; work: number }[]
  work: number
  /** `null`: only counted for the whole day. */
  asked: number | null
  rest: { sessions: Work[]; work: number; count: number | null; kinds: { by: TurnBy; sessions: Work[]; work: number; count: number | null }[] }
}
export function chatsOf(shown: Shown, sessions: readonly Work[], bot?: string | null): Chats {
  const chats = sessions.filter((work) => work.projectId === null)
  const part = (list: readonly TurnBy[]) => chats.flatMap((work) => {
    const pieces = work.pieces.filter(({ by }) => list.includes(by))
    return pieces.length ? [{ ...work, pieces, work: lengthOf(spansOf([{ pieces }])) }] : []
  })
  const bots = shown.day.bots.filter(({ id }) => id !== null && (bot === undefined || id === bot) && !shown.isSecret(shown.botLabel(id)))
  const count = (by: TurnBy) => (shown.isWhole ? bots.reduce((sum, { messages }) => sum + messages[by], 0) : null)
  const mine = part(['owner'])
  const rest = part(OTHERS)
  const kinds = OTHERS.map((by) => ({ by, sessions: part([by]), count: count(by) })).filter((kind) => kind.sessions.length > 0 || kind.count)
  return {
    mine: group(mine, (work) => work.botId).map((one) => ({ bot: one.sessions[0]!.bot, botId: one.key, sessions: one.sessions, work: one.work })),
    work: workOf(mine), asked: count('owner'),
    rest: {
      sessions: rest, work: workOf(rest), count: shown.isWhole ? OTHERS.reduce((sum, by) => sum + count(by)!, 0) : null,
      kinds: kinds.map((kind) => ({ ...kind, work: workOf(kind.sessions) }))
    }
  }
}

// ---- Side by side ----

export type Tone = 'run' | 'exact' | 'about'
export interface Strand {
  a: number
  b: number
  tone: Tone
}
const TONES: readonly Tone[] = ['run', 'exact', 'about']
/** Strand 0 is where anybody works, strand 1 where two do, and so on. Of those at once the certain ones come first. */
export function strands(sessions: readonly Pick<Work, 'pieces'>[]): Strand[][] {
  const steps: { at: number; tone: number; by: 1 | -1 }[] = []
  for (const { pieces } of sessions) {
    // A session is one worker, also when two estimates of it overlap.
    let last = -Infinity
    for (const { a, b, exact, running } of pieces) {
      const from = Math.max(a, last)
      if (b <= from) continue
      const tone = running ? 0 : exact ? 1 : 2
      steps.push({ at: from, tone, by: 1 }, { at: b, tone, by: -1 })
      last = b
    }
  }
  steps.sort((x, y) => x.at - y.at)
  const rows: Strand[][] = []
  const on = [0, 0, 0]
  for (let i = 0; i < steps.length; ) {
    const { at } = steps[i]!
    while (i < steps.length && steps[i]!.at === at) {
      on[steps[i]!.tone]! += steps[i]!.by
      i++
    }
    const next = steps[i]?.at
    if (next === undefined) break
    let n = 0
    for (const [tone, count] of on.entries()) {
      for (let k = 0; k < count; k++, n++) {
        const row = (rows[n] ??= [])
        const last = row.at(-1)
        if (last && last.b === at && last.tone === TONES[tone]) last.b = next
        else row.push({ a: at, b: next, tone: TONES[tone]! })
      }
    }
  }
  return rows
}

// ---- What waits for the owner ----

export function waitingOf(shown: Shown, [from, to]: Span, bot?: string | null): Waiting {
  const { day } = shown
  const end = Math.min(to, day.now)
  // Hours that have not begun: what waits now is all there is to say.
  const a = Math.min(from, end - 1)
  const items: Item[] = []
  const ignored: Item[] = []
  for (const one of day.waiting.items) {
    const label = shown.botLabel(one.bot)
    if ((bot !== undefined && one.bot !== bot) || shown.isSecret(label)) continue
    // Only those of these hours: a later one says nothing about them.
    const waits = waitsOf(one).filter(({ x, y }) => x < end && y > a)
    const toItem = (list: typeof waits): Item | null => {
      const last = list.at(-1)
      if (!last) return null
      const spans = list.map(({ x, y }): Span => [Math.max(a, x), Math.min(end, y)])
      return { item: one.item, bot: label, title: one.title ?? words.time.noTitle, hasTitle: one.title !== null, since: last.since, isOpen: last.y >= end, long: Math.min(last.y, end) - last.since, spans, mark: one.since, links: one.links ?? [], worked: one.links ? (one.worked ?? 0) : null, isAtWork: (one.links ?? []).some(({ last: at }) => at !== null && at >= Math.min(day.now, day.to)) }
    }
    const left = toItem(waits.filter(({ since }) => one.ignored === undefined || since > one.ignored))
    if (left) items.push(left)
    else {
      const out = toItem(waits)
      if (out) ignored.push(out)
    }
  }
  // Those that still wait come first: the others are settled.
  items.sort((x, y) => Number(y.isOpen) - Number(x.isOpen) || y.long - x.long)
  const isAll = bot === undefined && ignored.length === 0 && a === day.from && end === Math.min(day.to, day.now) && items.length === day.waiting.items.length && day.waiting.steps.length > 0
  const steps = isAll ? day.waiting.steps : stepsOf(items, a, end)
  return { items, ignored, steps, most: steps.reduce((most, { count }) => Math.max(most, count), 0), last: items.filter(({ isOpen }) => isOpen).length }
}
/** Each wait with its true start and who ended it. */
const waitsOf = ({ spans, since, began, by }: DayItem) =>
  spans.map(([x, y], i) => ({ x, y: y ?? Infinity, since: i === spans.length - 1 ? since : (began?.[i] ?? x), by: by?.[i] ?? null }))
/** What was over on this day, the newest first: from midnight on, whatever hours are in view. Not of what is ignored. */
export function endedOf(shown: Shown, bot?: string | null): Ended[] {
  const { day, start } = shown
  const end = Math.min(day.now, day.to)
  return day.waiting.items
    .filter((one) => (bot === undefined || one.bot === bot) && !shown.isSecret(shown.botLabel(one.bot)))
    .flatMap((one) => waitsOf(one)
      .filter(({ y, since }) => y > start && y < end && (one.ignored === undefined || since > one.ignored))
      .map(({ y, since, by }): Ended => ({ item: one.item, bot: shown.botLabel(one.bot), title: one.title ?? words.time.noTitle, since, end: y, by })))
    .sort((x, y) => y.end - x.end)
}
/** All that waits for the owner now and is not ignored, whatever hours are in view: with or without a row. */
export function waitsNow(shown: Shown, bot?: string | null): number {
  const { day } = shown
  const held = withheldOf(shown, bot)
  return waitingOf(shown, [day.from, day.now], bot).items.filter(({ isOpen }) => isOpen).length + held.private + held.unknown
}
/** Open items that have no row: only their number is known here, or may be. Of now. */
export function withheldOf({ day, botLabel, isSecret }: Pick<Shown, 'day' | 'botLabel' | 'isSecret'>, bot?: string | null): { private: number; unknown: number } {
  const list = (day.waiting.withheld ?? []).filter((one) => (bot === undefined || one.bot === bot) && !isSecret(botLabel(one.bot)))
  return { private: list.reduce((sum, one) => sum + one.private, 0), unknown: list.reduce((sum, one) => sum + one.unknown, 0) }
}
/**
 * Whether anything goes on for an item that waits: only from its sessions, and nothing when nobody can say. Never why:
 * that the one waits for the other is nowhere written.
 */
export function workSince({ links, worked, isAtWork }: Pick<Item, 'links' | 'worked' | 'isAtWork'>, say: (time: number) => string): string {
  if (worked === null || !links.length) return ''
  if (worked >= MINUTE) return words.time.workSince(words.time.len(worked))
  if (isAtWork || links.some(({ last }) => last === null)) return ''
  return words.time.noWorkSince(say(Math.max(...links.map(({ last }) => last!))))
}
function stepsOf(items: readonly Item[], a: number, end: number): Waiting['steps'] {
  const moves = items.flatMap(({ spans }) => spans.flatMap(([x, y]) => [{ at: x, by: 1 }, { at: y, by: -1 }])).sort((x, y) => x.at - y.at)
  const steps: Waiting['steps'] = []
  let [at, count] = [a, 0]
  for (const move of [...moves, { at: end, by: 0 }]) {
    if (move.at > at) steps.push({ a: at, b: (at = move.at), count })
    count += move.by
  }
  return steps
}

// ---- A burst in words ----

export function tell(burst: TimelineBurst, sessions: readonly Work[]) {
  const byKey = new Map(sessions.map((work) => [work.key, work]))
  const names = [...new Set(burst.sessions.flatMap((key) => byKey.get(key)?.name ?? []))]
  const project = sessions.find((work) => work.projectId === burst.projects[0])?.project ?? null
  return { count: burst.sessions.length, names: names.slice(0, 2), more: names.length > 2, project }
}
export const isWordy = (burst: TimelineBurst): boolean => burst.work >= 5 * MINUTE
