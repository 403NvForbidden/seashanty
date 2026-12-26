// What the sidebar at a glance has to say, before it is drawn. Pure: no DOM.
import type { Span } from '../../protocol.ts'
import type { Ctx } from '../drawing.ts'
import { type Edge, type Session } from '../graph.ts'
import { LOOSE } from '../parts.ts'
import { MINUTE, merge } from '../time/scope.ts'
import { waitingOf, withheldOf, workOf, type Item, type Work } from '../time/shown.ts'
import type { Count } from '../words.ts'

export interface Group {
  project: string
  /** The owner is in this project, and nobody can say in which session. */
  isHere: boolean
  /** Only responsible, without a session there. */
  duty: Edge | null
  sessions: Session[]
  /** Unknown ones that are only counted. */
  more: number
}
export interface Finished {
  session: Session
  at: number
}
export interface Glance {
  /** `null`: no bot. */
  bot: string | null
  me: Session | null
  project: string | null
  /** Those that need the owner, the longest first. */
  stops: Session[]
  /** The longest first, of those that may be named. Empty when they were not read: then only the count is known. */
  items: Item[]
  /** Those that wait and have no row: about a private project, or nobody can say about what. */
  rest: { private: number; unknown: number }
  count: Count
  now: Group[]
  running: number
  finished: Finished[]
  locks: { project: string; sessions: number }[]
  work: { spans: Span[]; chat: Span[]; long: number; from: number; now: number } | null
  /** Only for private projects: its count, and nothing of its times or titles. */
  isSecret: boolean
  /** Its chat works right now. `null`: nobody knows. */
  isTalking: boolean | null
}

/** So many unknown ones have a line of their own. */
const UNKNOWN = 3
/** The later of the two: Orca's state can be older than the last turn, and the other way round. */
export const finishedAt = (session: Pick<Session, 'id' | 'since'>, ended: Record<string, number> | undefined, own: readonly Work[]): number =>
  Math.max(session.since, ended?.[session.id] ?? 0, ...own.filter(({ key }) => key === session.id).flatMap(({ pieces }) => pieces.map(({ b }) => b)))

export function glanceOf({ D, RAW, P, here, today, h }: Ctx): Glance {
  const bot = here ? here.bot : P.bot === LOOSE ? null : P.bot
  const id = bot === null ? null : (RAW.bots.find(({ name }) => name === bot)?.id ?? null)
  const me = here?.ses ?? null
  const project = here?.project ?? null
  // Without a bot those of this project that have none; beside a bot's workspace nobody else's.
  const edges = bot !== null ? D.edges.filter((edge) => edge.b === bot) : here ? D.loose.filter((edge) => edge.p === project) : D.view
  const place = (name: string) => (name === project ? -1 : D.pOrder.indexOf(name))
  const sorted = [...edges].sort((x, y) => place(x.p) - place(y.p))
  const open = sorted.filter((edge) => h.project(edge.p)?.private !== true)

  const stops = open.flatMap((edge) => edge.list.filter(({ kind }) => kind === 'stop')).sort((x, y) => y.hours - x.hours)
  const now = open.map((edge): Group => {
    const mine = edge.list.filter((session) => session.kind !== 'stop' || session.id === me?.id)
    const sessions = [...mine, ...edge.unknown.slice(0, UNKNOWN)]
    // Whoever is in one that is over is still there.
    if (me && me.project === edge.p && !sessions.some(({ id: one }) => one === me.id)) sessions.unshift(me)
    return { project: edge.p, isHere: edge.p === project && me === null, duty: edge.thin ? edge : null, sessions, more: Math.max(0, edge.unknown.length - UNKNOWN) }
  })
  // The bot has a workspace here, but no session, and nobody made it responsible: the person is here all the same.
  if (project !== null && !now.some((group) => group.project === project)) now.unshift({ project, isHere: me === null, duty: null, sessions: me ? [me] : [], more: 0 })

  const { shown } = today
  const day = shown?.day
  const own = shown?.whole.filter((work) => work.botId === id && (id !== null || !here || (work.projectId !== null && work.projectId === h.project(project!)?.key))) ?? []
  const areItems = shown !== null && !shown.day.off.includes('items')
  const waits = bot !== null && areItems ? waitingOf(shown, [day!.from, day!.now], id).items.filter(({ isOpen }) => isOpen) : []
  const items = waits.filter(({ hasTitle }) => hasTitle)
  const held = bot !== null && areItems ? withheldOf(shown, id) : { private: 0, unknown: 0 }
  const rest = { private: held.private, unknown: held.unknown + waits.length - items.length }
  // Orca's own count, for when they could not be read: never "nothing" then.
  const counted = bot === null ? 0 : (RAW.bots.find(({ name }) => name === bot)?.needs_you ?? 0)
  const inProjects = own.filter(({ projectId }) => projectId !== null)
  const chats = own.filter(({ projectId }) => projectId === null)
  const spans = (list: readonly Work[]) => merge(list.flatMap(({ pieces }) => pieces.map(({ a, b }): Span => [a, b])))
  const isSecret = bot !== null && shown !== null && shown.isSecret(bot)
  return {
    bot, me, project, isSecret, stops, items, now: now.filter((group) => group.sessions.length || group.duty || group.isHere || group.project === project),
    rest, count: areItems && !isSecret ? items.length + rest.private + rest.unknown : counted,
    running: open.reduce((sum, edge) => sum + edge.list.filter(({ kind }) => kind === 'run' || kind === 'fresh').length, 0),
    finished: open
      .flatMap((edge) => edge.done)
      .filter((session) => session.id !== me?.id)
      .map((session) => ({ session, at: finishedAt(session, day?.ended, own) }))
      .sort((x, y) => y.at - x.at),
    locks: sorted.filter((edge) => h.project(edge.p)?.private).map((edge) => ({ project: edge.p, sessions: h.totalOf(edge.p) })),
    work: day && !isSecret ? { spans: spans(inProjects), chat: spans(chats), long: workOf(inProjects), from: day.from, now: Math.max(day.now, day.from + MINUTE) } : null,
    isTalking: day && !isSecret && !day.off.includes('turns') ? chats.some(({ pieces }) => pieces.some(({ running }) => running)) : null
  }
}
