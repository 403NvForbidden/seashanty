// The one adapter between the worker's Snapshot and the drawings: names in, groups, order and
// counts out. Pure functions, no DOM.
//
// The drawings use names as keys (`data-bot`, `data-p`), so every bot and project gets a label here
// that is unique in the snapshot. Ids stay on this side and in what is asked of the worker.
import type { FocusAnswer } from '../protocol.ts'
import type { BotView, PrivateProjectView, ProjectView, SessionState, SessionView, Snapshot } from '../types.ts'
import { words, type Count, type Kind } from './words.ts'

export type Surface = 'one' | 'all' | 'side'

/** What the owner is looking at. */
export interface View {
  surface: Surface
  /** `null`: "No bot". */
  bot: string | null
  /** The sidebar, when the owner is inside a project. */
  focus: Extract<FocusAnswer, { kind: 'project' | 'private' }> | null
  /** Sessions to show as just started now. */
  lit: ReadonlySet<string>
  /** The data is old: what changes by itself is not known, so it reads "?" and nothing is lit. */
  old: boolean
  now: number
}

export interface Session {
  id: string
  name: string
  agent: string
  project: string
  bot: string | null
  source: 'orca' | 'manual' | null
  ws: string
  kind: Kind
  fresh: boolean
  /** Since its state began. */
  hours: number
  /** When that was, in ms. */
  since: number
}

export interface Project {
  key: string
  name: string
  /** As Orca has it; `name` may be cut or numbered. */
  full: string
  private: boolean
  workspaces: number
  sessions: number
  pinned: boolean
  /** Hidden by the owner, and shown for now because something in it needs them. */
  peek: boolean
  /** Those with a line to it: by its sessions, or because the owner made them responsible. */
  bots: string[]
  /** The ids of those the owner made responsible. */
  responsible: readonly string[]
  /** Private and without any line: it stands outside the tree. */
  apart: boolean
}

export interface Bot {
  id: string
  name: string
  full: string
  /** The main bot: stands beside the owner. */
  chief: boolean
  needs_you: Count
  projects: string[]
  /** What it is responsible for and Orca does not have any more. */
  gone: BotView['gone']
}

/** One line: the sessions of `b` in project `p`. */
export interface Edge {
  b: string
  p: string
  /** Stopped, just started, failed, working, watching, in this order. */
  list: Session[]
  done: Session[]
  unknown: Session[]
  n: number
  hot: boolean
  /** The owner made `b` responsible for `p`. */
  responsible: boolean
  /** Only that, and no session: a thin line. The only kind a private project has. */
  thin: boolean
}

export interface Tally {
  needs: Count
  waiting: Count
  running: Count
  /** Working and just started. */
  busy: Count
  fresh: number
  watching: number
  failed: number
  unknown: number
  /** Started and not looked at yet, whether or not it is still there. */
  unseen: number
  total: number
}

export interface Here {
  project: string
  /** Then the sidebar shows a lock and nothing else. */
  private: boolean
  /** Only when it is certain which one the owner is in. */
  ses: Session | null
  bot: string | null
  list: Session[]
}

export interface Graph {
  /** `stopped`: how many sessions need the owner, of all bots and of none. `needs_you_total`: items. */
  RAW: { owner: { name: string; needs_you_total: Count; stopped: Count }; bots: Bot[]; projects: Project[]; sessions: Session[] }
  D: {
    ses: Session[]
    edges: Edge[]
    loose: Edge[]
    /** Private projects without a line: a name and a total, in no other list here. */
    locked: { p: string; n: number }[]
    /** The bots and projects with lines, in the order with the fewest crossings. */
    best: { B: string[]; S: string[]; T: string[] }
    chief: string[]
    idle: string[]
    order: string[]
    pOrder: string[]
    view: Edge[]
    /** What the sidebar shows of a bot while nothing of it goes on: its last finished sessions, newest first. */
    recent: Session[]
  }
  here: Here | null
  /** The label of the bot in view. */
  bot: string
  botLabel: (id: string | null) => string
  botId: (label: string) => string | null
  projectLabel: (key: string) => string | undefined
}

const KIND: Record<SessionState, Kind> = {
  stopped: 'stop',
  working: 'run',
  watching: 'watch',
  failed: 'fail',
  done: 'done',
  unknown: 'unknown'
}
const LIVE: readonly Kind[] = ['stop', 'fresh', 'fail', 'run', 'watch']
export const isLive = (session: Session): boolean => LIVE.includes(session.kind)
/** Only these three may keep an animation going. */
const LOOPING: readonly Kind[] = ['stop', 'run', 'watch']

/** The worker has no name for a bot that is not in Orca's list. */
export const botName = (bot: { name: string }): string => bot.name || words.unknownBot

const sum = <T>(list: readonly T[], of: (item: T) => number): number => list.reduce((n, item) => n + of(item), 0)

/** What a drawing has room for, counted in half-width letters. The whole name is in the hints. */
const ROOM = { bot: 18, project: 24 }
function shorten(name: string, room: number): string {
  let width = 0
  const letters = [...name]
  const cut = letters.findIndex((letter) => (width += letter > '\u2e80' ? 2 : 1) > room)
  return cut < 0 ? name : `${letters.slice(0, cut - 1).join('').trimEnd()}…`
}

/** `reserved` words stand for something else in the drawings, and `|` splits their keys. */
export function labels(items: readonly { id: string; name: string }[], room: number, reserved: readonly string[] = []): Map<string, string> {
  const taken = new Set(reserved)
  const found = new Map<string, string>()
  for (const { id, name } of items) {
    const base = shorten(name.replace(/\p{Cs}/gu, '').replaceAll('|', '｜').trim(), room) || '?'
    let label = base
    for (let n = 2; taken.has(label); n++) label = `${base} (${n})`
    taken.add(label)
    found.set(id, label)
  }
  return found
}

/** A hidden project shows while something in it needs the owner, or the owner is in it. Never a private one. */
function isShown(project: ProjectView | PrivateProjectView, view: View): boolean {
  if (!project.hidden) return true
  if (project.private) return false
  if (view.focus?.project === project.key || project.surfacedBy.includes('stopped')) return true
  return [...project.active, ...project.done, ...project.unknown].some((session) => view.lit.has(session.key))
}

export function buildGraph(snapshot: Snapshot, view: View): Graph {
  const botLabels = labels(snapshot.bots.map((bot) => ({ id: bot.id, name: botName(bot) })), ROOM.bot, [words.you, words.loose])
  const projectLabels = labels(snapshot.projects.map(({ key, name }) => ({ id: key, name })), ROOM.project)
  const botIds = new Map([...botLabels].map(([id, label]) => [label, id]))

  const shown = snapshot.projects.filter((project) => isShown(project, view))
  const sessions: Session[] = []
  const projects: Project[] = shown.map((project) => {
    const name = projectLabels.get(project.key)!
    const base = { key: project.key, name, full: project.name, pinned: project.pinned, peek: project.hidden, sessions: project.sessions, bots: [], apart: false }
    if (project.private) return { ...base, private: true, workspaces: 0, responsible: project.responsible }
    for (const session of [...project.active, ...project.done, ...project.unknown]) {
      sessions.push(toSession(session, name, botLabels, view))
    }
    const responsible = project.links.filter((link) => link.responsible).map((link) => link.botId)
    return { ...base, private: false, workspaces: project.workspaces.length, responsible }
  })

  const cells = new Map<string, Session[]>()
  for (const session of sessions) {
    const key = `${session.bot ?? ''}|${session.project}`
    const cell = cells.get(key)
    if (cell) cell.push(session)
    else cells.set(key, [session])
  }
  const names = snapshot.bots.map((bot) => botLabels.get(bot.id)!)
  const duty = new Map<string, Set<string>>()
  for (const { name, responsible } of projects) duty.set(name, new Set([...(duty.get(name) ?? []), ...responsible]))
  const isResponsible = (bot: string | undefined, project: string) => duty.get(project)?.has(botIds.get(bot ?? '') ?? '') ?? false
  for (const project of projects) {
    project.bots = names.filter((name) => cells.has(`${name}|${project.name}`) || isResponsible(name, project.name))
    project.apart = project.private && !project.bots.length
  }
  const bots: Bot[] = snapshot.bots.map((bot, i) => ({
    id: bot.id,
    name: names[i]!,
    full: botName(bot),
    chief: bot.main,
    needs_you: bot.needsYou ?? '?',
    projects: projects.filter((project) => project.bots.includes(names[i]!)).map((project) => project.name),
    gone: bot.gone
  }))

  const cell = (bot: string | null, project: string): Edge =>
    toEdge(bot ?? words.loose, project, cells.get(`${bot ?? ''}|${project}`) ?? [], bot !== null && isResponsible(bot, project))
  const open = projects.filter((project) => !project.apart)
  const locked = projects.filter((project) => project.apart).map((project) => ({ p: project.name, n: project.sessions }))
  const edges = bots.flatMap((bot) => bot.projects.map((project) => cell(bot.name, project)))
  const pinned = new Set(open.filter((project) => project.pinned).map((project) => project.name))
  const pinnedFirst = (list: readonly string[]) => [...list].sort((a, b) => Number(pinned.has(b)) - Number(pinned.has(a)))
  const loose = open
    .map((project) => cell(null, project.name))
    .filter((edge) => edge.n > 0)
    .sort((a, b) => Number(pinned.has(b.p)) - Number(pinned.has(a.p)) || b.n - a.n)

  const chief = bots.filter((bot) => bot.chief).map((bot) => bot.name)
  const idle = bots.filter((bot) => !bot.projects.length && !bot.chief).map((bot) => bot.name)
  const main = bots.filter((bot) => bot.projects.length && !bot.chief).map((bot) => bot.name)
  const mine = open.filter((project) => project.bots.some((bot) => main.includes(bot)))
  const sorted = arrange(
    edges.filter((edge) => main.includes(edge.b)).map((edge) => [edge.b, edge.p, edge.n]),
    main,
    mine.filter((project) => project.bots.length > 1).map((project) => project.name),
    mine.filter((project) => project.bots.length === 1).map((project) => project.name)
  )
  const best = { B: sorted.B, S: pinnedFirst(sorted.S), T: pinnedFirst(sorted.T) }
  const pOrder = [...best.S, ...best.T]
  pOrder.push(...pinnedFirst(open.map((project) => project.name).filter((name) => !pOrder.includes(name))))

  const here = whereIs(view, sessions, projectLabels, botLabels)
  const bot = here?.bot ?? (view.bot === null ? words.loose : (botLabels.get(view.bot) ?? words.loose))
  const inHere = here && !here.bot ? [cellOf(here, sessions)] : null
  const inView =
    inHere ??
    (bot === words.loose
      ? loose
      : edges.filter((edge) => edge.b === bot).sort((a, b) => pOrder.indexOf(a.p) - pOrder.indexOf(b.p)))
  // With rows left out, one that works may be among them.
  const rests = view.surface === 'side' && !here && bot !== words.loose && !snapshot.atLeast && !isBusy(snapshot, botIds.get(bot))
  const D: Graph['D'] = {
    ses: sessions,
    edges,
    loose,
    locked,
    best,
    chief,
    idle,
    order: [...chief, ...best.B, ...idle],
    pOrder,
    view: inView,
    recent: rests ? recentOf(inView) : []
  }

  const needs = bots.map((one) => one.needs_you)
  const total: Count = needs.includes('?') ? '?' : sum(needs, Number)
  return {
    RAW: { owner: { name: words.you, needs_you_total: total, stopped: view.old ? '?' : sessions.filter((session) => session.kind === 'stop').length }, bots, projects, sessions },
    D,
    here,
    bot,
    botLabel: (id) => (id === null ? words.loose : (botLabels.get(id) ?? words.loose)),
    botId: (label) => botIds.get(label) ?? null,
    projectLabel: (key) => projectLabels.get(key)
  }
}

const RECENT = 3
/** Also in a hidden project. Never in a private one: that would tell that something runs there. */
const isBusy = (snapshot: Snapshot, bot: string | undefined): boolean =>
  snapshot.projects.some(
    (project) => !project.private && project.active.some(({ owner, state }) => owner?.botId === bot && LIVE.includes(KIND[state]))
  )
function recentOf(tree: readonly Edge[]): Session[] {
  if (tree.some((edge) => edge.list.length)) return []
  return tree.flatMap((edge) => edge.done).sort((a, b) => a.hours - b.hours).slice(0, RECENT)
}

function toSession(session: SessionView, project: string, botLabels: Map<string, string>, view: View): Session {
  const fresh = !view.old && view.lit.has(session.key)
  const real = KIND[session.state]
  const bot = session.owner ? botLabels.get(session.owner.botId) : undefined
  return {
    id: session.key,
    name: session.name || words.agent(session.agent),
    // The drawings look its mark up in a plain table, where `constructor` is something else.
    agent: session.agent in Object.prototype ? '' : session.agent,
    project,
    bot: bot ?? null,
    source: bot ? session.owner!.source : null,
    ws: session.workspaceKey,
    kind: fresh && real !== 'stop' ? 'fresh' : real,
    fresh,
    hours: Math.max(0, view.now - session.stateStartedAt) / 3_600_000,
    since: session.stateStartedAt
  }
}

function toEdge(b: string, p: string, all: readonly Session[], responsible = false): Edge {
  const rank = (session: Session) => LIVE.indexOf(session.kind)
  const sorted = [...all].sort((x, y) => rank(x) - rank(y) || x.hours - y.hours)
  return {
    b,
    p,
    list: sorted.filter(isLive),
    done: sorted.filter((session) => session.kind === 'done'),
    unknown: sorted.filter((session) => session.kind === 'unknown'),
    n: all.length,
    hot: all.some((session) => session.fresh),
    responsible,
    thin: responsible && !all.length
  }
}

const cellOf = (here: Here, sessions: readonly Session[]): Edge =>
  toEdge(words.loose, here.project, sessions.filter((session) => session.project === here.project))

/** Names only what the worker is certain of: a session it does not name is not guessed. */
function whereIs(
  view: View,
  sessions: readonly Session[],
  projectLabels: Map<string, string>,
  botLabels: Map<string, string>
): Here | null {
  const { focus } = view
  const project = focus && projectLabels.get(focus.project)
  if (!focus || !project) return null
  if (focus.kind === 'private') return { project, private: true, ses: null, bot: null, list: [] }
  const ses = sessions.find((session) => session.id === focus.session && session.project === project) ?? null
  const bot = focus.bot === null ? null : (botLabels.get(focus.bot) ?? null)
  return { project, private: false, ses, bot, list: ses ? [ses] : [] }
}

// ---- Counts ----

const isOf = (bot: string | null) => (session: Session) =>
  bot === null || (bot === words.loose ? session.bot === null : session.bot === bot)

/** `bot`: a label, "No bot", or `null` for everything. `words.you`: only what waits for the owner, items and sessions. */
export function tally(graph: Graph, snapshot: Snapshot, old: boolean, bot: string | null): Tally {
  if (bot === words.you) return { ...EMPTY, needs: graph.RAW.owner.needs_you_total, waiting: graph.RAW.owner.stopped }
  const mine = graph.D.ses.filter(isOf(bot))
  const count = (kind: Kind) => mine.filter((session) => session.kind === kind).length
  const fresh = count('fresh')
  const known = (n: number): Count => (old ? '?' : n)
  const groups = bot === null ? [...snapshot.bots, snapshot.unassigned] : [groupOf(graph, snapshot, bot)]
  const one = graph.RAW.bots.find((item) => item.name === bot)
  return {
    needs: bot === null ? graph.RAW.owner.needs_you_total : (one?.needs_you ?? 0),
    waiting: known(count('stop')),
    running: known(count('run')),
    busy: known(count('run') + fresh),
    fresh,
    watching: count('watch'),
    failed: count('fail'),
    unknown: count('unknown'),
    unseen: sum(groups, (group) => group?.unseenStarts.length ?? 0),
    total: mine.length
  }
}
const EMPTY: Tally = { needs: 0, waiting: 0, running: 0, busy: 0, fresh: 0, watching: 0, failed: 0, unknown: 0, unseen: 0, total: 0 }

const groupOf = (graph: Graph, snapshot: Snapshot, bot: string) =>
  bot === words.loose ? snapshot.unassigned : snapshot.bots.find((one) => one.id === graph.botId(bot))

/** How many sessions in view may keep an animation going. */
export function loopingCount(graph: Graph, surface: Surface, old: boolean): number {
  if (old) return 0
  const { here, D } = graph
  const list = here && !here.bot ? D.view.flatMap((edge) => edge.list) : D.ses.filter(isOf(surface === 'all' ? null : graph.bot))
  return list.filter((session) => LOOPING.includes(session.kind)).length
}

export type Slot = 'stop' | 'run' | ''
/** One per workspace: red when a session in it waits, else blue when one works. `bot` counts only its sessions. */
export function slotsOf(graph: Graph, project: string, bot: string | null): Slot[] {
  const found = graph.RAW.projects.find((one) => one.name === project)
  if (!found || found.private) return []
  const slots = new Map<string, Slot>()
  for (const session of graph.D.ses) {
    if (session.project !== project) continue
    const slot = isOf(bot)(session) ? SLOT[session.kind] : ''
    const before = slots.get(session.ws) ?? ''
    slots.set(session.ws, before === 'stop' ? before : slot || before)
  }
  const list = [...slots].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, slot]) => slot)
  while (list.length < found.workspaces) list.push('')
  return list
}
const SLOT: Record<Kind, Slot> = { stop: 'stop', fresh: 'run', run: 'run', fail: '', watch: '', unknown: '', done: '' }

// ---- Order ----

type Line = readonly [bot: string, project: string, weight: number]
interface Order {
  crossings: number
  cost: number
  B: string[]
  S: string[]
  T: string[]
}

const permutations = <T>(list: readonly T[]): T[][] =>
  list.length < 2
    ? [[...list]]
    : list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [item, ...rest]))
const factorial = (n: number): number => (n < 2 ? 1 : n * factorial(n - 1))

let lastKey = ''
let lastOrder: Order | null = null
/**
 * Shared projects on top, then the order with the fewest crossings. A few are tried in every order;
 * with 6 or more on a side they go back and forth to the mean place of what they are tied to, 4
 * times. The same ties give the same order, so nothing moves while they stay.
 */
export function arrange(lines: readonly Line[], bots: string[], shared: string[], solo: string[]): Order {
  const ties = [lines.map(([bot, project]) => [bot, project]), bots, shared, solo]
  const key = JSON.stringify(ties)
  if (lastOrder && key === lastKey) return lastOrder
  let best: Order | null = null
  const consider = (B: string[], S: string[], T: string[]) => {
    const row = new Map(B.map((name, i) => [name, i]))
    const place = new Map([...S, ...T].map((name, i) => [name, i]))
    const ends = lines.map(([bot, project, weight]) => [row.get(bot)!, place.get(project)!, weight] as const)
    let crossings = 0
    let cost = 0
    for (const [i, [x1, y1, w1]] of ends.entries()) {
      for (const [x2, y2, w2] of ends.slice(i + 1)) {
        if ((x1 - x2) * (y1 - y2) >= 0) continue
        crossings++
        cost += w1 * w2
      }
    }
    if (!best || crossings < best.crossings || (crossings === best.crossings && cost < best.cost)) {
      best = { crossings, cost, B, S, T }
    }
  }
  const few = Math.max(bots.length, shared.length, solo.length) < 6
  if (few && factorial(bots.length) * factorial(shared.length) * factorial(solo.length) <= 20_000) {
    for (const B of permutations(bots)) for (const S of permutations(shared)) for (const T of permutations(solo)) consider(B, S, T)
  } else {
    const byMean = (list: string[], against: string[], mine: 0 | 1, other: 0 | 1): string[] => {
      const place = new Map(against.map((name, i) => [name, i]))
      const mean = new Map(
        list.map((name, i) => {
          const tied = lines.filter((line) => line[mine] === name)
          return [name, tied.length ? sum(tied, (line) => place.get(line[other])!) / tied.length : i]
        })
      )
      return [...list].sort((a, b) => mean.get(a)! - mean.get(b)! || list.indexOf(a) - list.indexOf(b))
    }
    let [B, S, T] = [bots, shared, solo]
    consider(B, S, T)
    for (let round = 0; round < 4; round++) {
      S = byMean(shared, B, 1, 0)
      T = byMean(solo, B, 1, 0)
      B = byMean(bots, [...S, ...T], 0, 1)
      consider(B, S, T)
    }
  }
  lastKey = key
  return (lastOrder = best!)
}
