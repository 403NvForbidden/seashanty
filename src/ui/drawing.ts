// What the app and the drawings (themes, layouts, sidebars) promise each other. A drawing gets a
// `Ctx` and returns or places HTML; it never talks to the worker and never keeps an id: names in
// `data-bot`, `data-proj`, `data-sid`, `data-old`, `data-set` say what a press means.
import type { Layout, Side, Theme } from '../protocol.ts'
import { esc, GEAR, LOCK, LOOSE, renewButton, THIN, botVar, faceOf, kindOf } from './parts.ts'
import { hm } from './time/clock.ts'
import { slotsOf, tally, type Edge, type Graph, type Here, type Project, type Session, type Slot, type Surface, type Tally } from './graph.ts'
import type { Snapshot } from '../types.ts'
import { words, type Count } from './words.ts'
import type { Today } from './today.ts'
import type { Travel } from './travel.ts'

/** A bot or a project, by its label. */
export type Pick = { bot: string; proj?: undefined } | { proj: string; bot?: undefined }

export interface Drawing {
  render(root: HTMLElement, ctx: Ctx): void
  /** Places what needs measured sizes, and draws the lines. Runs again when the width changes. */
  wires?(root: HTMLElement, ctx: Ctx): void
  /** Lights what belongs to `ctx.hover` or `ctx.pin`. */
  light?(root: HTMLElement, ctx: Ctx): void
}

export interface ThemeParts {
  id: Theme
  css: string
  icon(kind: 'bot' | 'workspace' | 'session', options?: { size?: number }): string
  avatar(bot: string, options?: { size?: number }): string
  box(
    project: Pick2<Project, 'name' | 'workspaces' | 'private'>,
    options?: { w?: number; live?: number; slots?: Slot[]; name?: boolean }
  ): string
  session(session: Session, options?: { size?: number }): string
  mark(agent: string, options?: { size?: number }): string
  mote(): string
  lines: { trunk: number; branch: number; twig: number; radius: number; ends?: ((x: number, y: number, dir: string) => string) | null }
  single: Drawing
}
type Pick2<T, K extends keyof T> = Partial<{ [P in K]: T[P] }>

export interface LayoutDrawing extends Drawing {
  id: Layout
}
export interface SideDrawing extends Drawing {
  id: Side
  css: string
}

export interface Box {
  x: number
  y: number
  r: number
  b: number
  m: number
  w: number
  h: number
}

export interface Ctx {
  RAW: Graph['RAW']
  D: Graph['D']
  P: { v: Surface; bot: string; focus: 'bot' | 'session' }
  here: Here | null
  theme: ThemeParts
  /** Only for the sidebar at a glance. */
  today: Today
  motion: boolean
  /** Another view than the last one drawn: things may come in. */
  enter: boolean
  pin: Pick | null
  hover: Pick | null
  travel(svg: SVGElement | null, d: string, options?: Travel): HTMLElement | null
  /** A timer that dies with this drawing. */
  later(run: () => void, ms: number): unknown
  h: Helpers
}

const element = (root: HTMLElement) => (target: Element, from: Element = root): Box => {
  const s = from.getBoundingClientRect()
  const q = target.getBoundingClientRect()
  return {
    x: q.left - s.left,
    y: q.top - s.top,
    r: q.right - s.left,
    b: q.bottom - s.top,
    m: (q.top + q.bottom) / 2 - s.top,
    w: q.width,
    h: q.height
  }
}

/** Across, down, across, with round corners. */
function elbow(x1: number, y1: number, tx: number, x2: number, y2: number, radius = 10): string {
  const dy = y2 - y1
  if (Math.abs(dy) < 1) return `M${x1} ${y1}H${x2}`
  const r = Math.max(0, Math.min(radius, Math.abs(dy) / 2, Math.abs(tx - x1), Math.abs(x2 - tx)))
  const s = Math.sign(dy)
  return `M${x1} ${y1}H${tx - r}Q${tx} ${y1} ${tx} ${y1 + s * r}V${y2 - s * r}Q${tx} ${y2} ${tx + r} ${y2}H${x2}`
}
const drop = (x: number, y1: number, x2: number, y2: number, r = 8): string =>
  `M${x} ${y1}V${y2 - r}Q${x} ${y2} ${x + r} ${y2}H${x2}`

/** The width of a line grows in three steps; the words are in `words.steps`. */
const WIDTHS = [3, 5, 8]

/**
 * Somebody who has just begun, with at most two bots and two projects: a layout then keeps everything together near
 * the top, instead of spreading it over the height of the page.
 */
export const isFew = ({ RAW, D }: { RAW: Graph['RAW']; D: Graph['D'] }): boolean => RAW.bots.length < 3 && RAW.projects.length < 3 && D.chief.length === 0

/** The key a drawing gives a fold, without the name for "no bot": that one changes with the language. */
export const foldKey = (key: string): string => key.split('|').map((part) => (part === LOOSE ? '' : part)).join('|')

/** Everything here that ends in HTML is escaped, except `tip` and `why`, which are plain text. */
export function helpers(graph: Graph, snapshot: Snapshot, view: { old: string | null; open: ReadonlySet<string>; canChange: boolean; isRenewing: boolean }, root: HTMLElement) {
  const { RAW, D } = graph
  const STEP = words.steps.map(([from, text], i): [number, number, string] => [from, WIDTHS[i]!, text])
  const old = view.old !== null
  const tallies = new Map<string | null, Tally>()
  const counts = (bot: string | null): Tally => {
    let found = tallies.get(bot)
    if (!found) tallies.set(bot, (found = tally(graph, snapshot, old, bot)))
    return found
  }
  const project = (name: string) => RAW.projects.find((one) => one.name === name)
  const fullOf = (name: string) => project(name)?.full ?? name
  const botOf = (name: string) => RAW.bots.find((one) => one.name === name)?.full ?? name
  const totalOf = (name: string) => project(name)?.sessions ?? 0
  const why = (edge: Edge): string => {
    const found = project(edge.p)
    const name = found?.full ?? edge.p
    if (edge.b === LOOSE) return `${name}${words.colon}${words.source.none}`
    const all = [...edge.list, ...edge.done, ...edge.unknown]
    const manual = all.filter((session) => session.source === 'manual').length
    return words.why(name, all.length - manual, manual, edge.responsible, edge.thin ? under(edge) : '')
  }
  /** Under the name of a project that a thin line goes to. */
  const under = (edge: Pick2<Edge, 'p'>): string => {
    const found = project(edge.p!)
    return found?.private ? words.sessions(found.sessions) : words.noneOfIt(found?.sessions ?? 0)
  }
  const workspaces = new Map(snapshot.projects.flatMap((each) => (each.private ? [] : each.workspaces.map(({ key, name }) => [key, name] as const))))
  const workspaceOf = (session: Session) => workspaces.get(session.ws) ?? ''
  return {
    esc,
    /** The snapshot is old: nothing says what goes on now. */
    old,
    /** The time of the data, or how old it is, and the button that reads it anew. */
    /** The round arrow, for a drawing that has no line with the time. */
    canRenew: view.canChange,
    isRenewing: view.isRenewing,
    readAt: (): string => {
      const at = snapshot.readAt === null ? '' : hm(snapshot.readAt)
      return `${view.old === null ? `<span class="ov-at">${at}</span>` : `<b class="clip" title="${esc(view.old)}">${esc(view.old)}</b>`}${view.canChange ? renewButton(view.isRenewing) : ''}`
    },
    gear: GEAR,
    lock: LOCK,
    STEP,
    THIN,
    widthOf: (n: number): number => STEP.filter(([from]) => n >= from).at(-1)?.[1] ?? THIN,
    under,
    /** "Choose projects", for a bot with no project yet: opens the menu of its projects. */
    hang: (bot: string): string =>
      view.canChange && RAW.projects.length && RAW.bots.some((one) => one.name === bot)
        ? `<button class="ov-hang" data-hang="${esc(bot)}" data-key="hang" aria-haspopup="menu">${words.hang}</button>`
        : '',
    box: element(root),
    elbow,
    drop,
    by: <T extends { name: string }>(list: readonly T[], name: string) => list.find((one) => one.name === name),
    botVar,
    color: (bot: string | null): string => `--c:var(${botVar(bot)})`,
    src: (bot: string): string => faceOf(bot),
    counts,
    project,
    totalOf,
    slots: (name: string, bot: string | null): Slot[] => slotsOf(graph, name, bot),
    isOpen: (key: string): boolean => view.open.has(foldKey(key)),
    /** Name, state (or `state`, when more is known of it) and whose it is: for hints and screen readers, where a drawing writes no state. */
    tip: (session: Session, state = ''): string =>
      [
        session.name,
        view.old ?? (state || words.state[kindOf(session)]),
        session.bot ? words.ownedBy(botOf(session.bot), words.source[session.source ?? 'orca']) : words.source.none,
        // Where a press cannot go there, the hint says where it is.
        ...(view.canChange ? [] : [words.inWorkspace(workspaceOf(session))])
      ].join(words.comma),
    where: (session: Session): string => words.whereIs(session.name, fullOf(session.project), workspaceOf(session)),
    /** What a line rests on. */
    why,
    whyAll: (name: string): string =>
      D.edges
        .filter((edge) => edge.p === name)
        .map((edge) => `${botOf(edge.b)}${words.colon}${why(edge)}`)
        .join('\n') || fullOf(name),
    botsRunning: (): string => {
      const running = D.ses.filter((session) => session.bot && (session.kind === 'run' || session.kind === 'fresh')).length
      const known: Count = old ? '?' : running
      return words.botsRunning(known)
    },
    /** One line for the bot or project picked. */
    splitOf: (pick: Pick): string => {
      const found = pick.proj === undefined ? undefined : project(pick.proj)
      const name = found?.name ?? pick.bot ?? pick.proj ?? ''
      if (found?.private) return `${esc(name)}${words.colon}${words.sessions(found.sessions)}`
      const edges = D.edges.filter((edge) => (found ? edge.p === name : edge.b === name))
      const loose = found ? (D.loose.find((edge) => edge.p === name)?.n ?? 0) : 0
      const parts = edges.map((edge) => esc(edge.thin ? (found ? words.onDuty(edge.b) : words.dutyFor(edge.p)) : words.part(found ? edge.b : edge.p, edge.n)))
      if (loose) parts.push(edges.length ? words.looseSome(loose) : words.looseAll(loose))
      return `${esc(name)}${words.colon}${parts.join(words.comma) || (found ? words.noSessions : words.noProjectYet)}`
    }
  }
}
export type Helpers = ReturnType<typeof helpers>
