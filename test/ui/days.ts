// Made-up days for the bots, projects and sessions of worlds.ts, put together by the code the worker uses,
// so that a page gets exactly what the worker would send. No name here belongs to anybody.
import type { TimelineDay, TurnBy } from '../../src/protocol.ts'
import { buildDay, type DayInput } from '../../src/timeline/day.ts'
import { boundsOf, moveDay, type Line } from '../../src/timeline/lines.ts'
import { busy, fixtureOf, overviewOf, type Fixture, type World } from './worlds.ts'

export const TODAY = '2026-03-18'
const HOUR = 3_600_000
const MINUTE = 60_000
/** That time of the day, by the clock on the wall. */
export const at = (day: string, hour: number, minute = 0): number => {
  const midnight = new Date(boundsOf(day)[0])
  return midnight.setHours(hour, minute, 0, 0)
}
export const NOW = at(TODAY, 15, 30)

type Turn = [from: [number, number], minutes: number, more?: { by?: TurnBy; exact?: boolean; waits?: [number, number][] }]
let made = 0
export const turns = (day: string, session: string, bot: string | null, project: string | null, name: string, list: readonly Turn[]): Line[] =>
  list.map(([[hour, minute], minutes, { by = (project === null ? 'owner' : 'mail') as TurnBy, exact = true, waits } = {}]): Line => {
    const start = at(day, hour, minute)
    return {
      v: 1, kind: 'turn', session, bot, project, name, agent: 'claude', start, end: start + minutes * MINUTE, exact, by,
      ...(project === null ? {} : { projectName: PROJECTS.get(project) ?? '' }),
      ...(waits ? { waits: waits.map(([from, long]) => [start + from * MINUTE, start + (from + long) * MINUTE]) } : {}),
      ...(project === null ? { messages: { [by]: 1 } } : {})
    }
  })
export const job = (day: string, session: string, bot: string | null, project: string, from: [number, number], to: [number, number], more: { ok?: boolean; again?: boolean; asks?: [number, number][]; id?: string } = {}): Line => ({
  v: 1, kind: 'dispatch', id: more.id ?? `job-${made++}`, session, project, bot, start: at(day, ...from), end: at(day, ...to), ok: more.ok ?? true, again: more.again ?? false,
  ...(more.asks ? { asks: more.asks.map(([a, b]) => [at(day, ...from) + a * MINUTE, at(day, ...from) + b * MINUTE]) } : {})
})
/** Orca was read in these minutes. */
export const reads = (day: string, from: [number, number], to: [number, number]): Line[] =>
  Array.from({ length: Math.round((at(day, ...to) - at(day, ...from)) / MINUTE) + 1 }, (_, i): Line => ({ v: 1, kind: 'read', at: at(day, ...from) + i * MINUTE }))

const PROJECTS = new Map([...busy.projects.map(({ key, name }) => [key, name] as const), ['p-gone', 'sunken-wreck']])
const BOTS = new Map(busy.bots.map(({ id, name }) => [id, name]))
/** The session with that place in its project in worlds.ts. */
export const key = (project: string, n: number): string => `${project}:${n}:${busy.projects.find((one) => one.key === project)!.sessions[n]!.name}`
export const named = (project: string, n: number): string => busy.projects.find((one) => one.key === project)!.sessions[n]!.name

const work = (day: string, project: string, n: number, bot: string | null, list: readonly Turn[]) => turns(day, key(project, n), bot, project, named(project, n), list)
const chat = (day: string, bot: string, list: readonly Turn[]) => turns(day, `chat-${bot}`, bot, null, '', list)

/** Of every kind something: at once, an estimate, a bot and a project that are gone, a session that moved. */
const linesOf = (day: string): Line[] => [
  ...work(day, 'p-shore', 0, 'kite', [[[9, 5], 38], [[9, 52], 26], [[13, 40], 45], [[14, 40], 30]]),
  ...work(day, 'p-shore', 3, 'kite', [[[9, 20], 30], [[10, 5], 12]]),
  ...work(day, 'p-shore', 2, 'owl', [[[9, 30], 25, { waits: [[5, 6]] }], [[13, 50], 40]]),
  ...work(day, 'p-shore', 5, null, [[[10, 10], 8, { exact: false }], [[10, 30], 6, { exact: false }]]),
  ...work(day, 'p-lantern', 0, 'kite', [[[14, 0], 25]]),
  ...work(day, 'p-lantern', 2, 'moss', [[[9, 40], 1]]),
  ...work(day, 'p-almanac', 0, 'kite', [[[8, 58], 22]]),
  ...turns(day, 'moved', 'kite', 'p-shore', '搬家的会话', [[[9, 0], 12]]),
  ...turns(day, 'moved', 'kite', 'p-almanac', '搬家的会话', [[[13, 45], 18]]),
  ...turns(day, 'was-here', 'gone-bot', 'p-gone', '旧地图', [[[13, 35], 20]]),
  ...turns(day, 'short-1', 'kite', 'p-shore', '一下就好', [[[9, 8], 0.5]]),
  ...turns(day, 'short-2', 'kite', 'p-shore', '也很快', [[[9, 12], 0.4]]),
  job(day, key('p-shore', 0), 'kite', 'p-shore', [9, 5], [9, 43], { asks: [[3, 4]], id: `first-${day}` }),
  job(day, key('p-shore', 0), 'kite', 'p-shore', [9, 52], [10, 18], { again: true }),
  job(day, key('p-shore', 0), 'kite', 'p-shore', [13, 40], [14, 25], { again: true, ok: false }),
  job(day, key('p-shore', 3), 'kite', 'p-shore', [9, 20], [10, 17]),
  job(day, 'no-times', 'kite', 'p-shore', [13, 50], [14, 20]),
  ...chat(day, 'harbor', [[[9, 1], 4], [[13, 30], 9]]),
  ...chat(day, 'kite', [[[9, 2], 3], [[11, 40], 2, { by: 'mail' }], [[13, 20], 6, { by: 'schedule' }], [[14, 5], 5, { by: 'command' }]]),
  ...chat(day, 'gone-bot', [[[13, 33], 2]]),
  { v: 1, kind: 'private', project: 'p-vault', sessions: 3 },
  { v: 1, kind: 'wait', item: 7, bot: 'kite', start: at(moveDay(TODAY, -3), 10), end: at(day, 14, 30) },
  { v: 1, kind: 'wait', item: 9, bot: 'moss', start: at(day, 9, 30), end: at(day, 11) }
]
const titles = new Map<number, string>([[7, '挑三张封面'], [9, '要不要换字体'], [11, '批准发布']])

/** What the worker would answer. */
export function dayOf(day: string, more: Partial<DayInput> = {}): TimelineDay {
  const found = buildDay({
    day, now: NOW, keptSince: at(moveDay(TODAY, -9), 9), first: moveDay(TODAY, -4), lines: linesOf(day), bots: BOTS,
    projects: new Map([...PROJECTS].filter(([one]) => one !== 'p-gone')), locked: new Map([['p-vault', 'vault']]),
    // Read all day: tests about gaps say otherwise.
    ...(more.lines ? {} : { near: reads(day, [0, 0], [23, 59]) }), ...more
  })
  for (const item of found.waiting.items) item.title = titles.get(item.item) ?? null
  return found
}
/** Today: one goes on, and an item waits. */
export const today = (more: Partial<DayInput> = {}): TimelineDay =>
  dayOf(TODAY, {
    running: [{ v: 1, kind: 'turn', session: key('p-shore', 0), bot: 'kite', project: 'p-shore', name: named('p-shore', 0), agent: 'claude', start: at(TODAY, 15, 20), exact: true, by: 'mail' }],
    open: { dispatches: [{ v: 1, kind: 'dispatch', id: 'now', session: key('p-shore', 0), project: 'p-shore', bot: 'kite', start: at(TODAY, 15, 20), ok: true, again: true }], waits: [{ v: 1, kind: 'wait', item: 11, bot: 'kite', start: at(TODAY, 13, 10) }] },
    ...more
  })
export const yesterday = moveDay(TODAY, -1)
export const longAgo = moveDay(TODAY, -4)

const sums = (day: string): TimelineDay =>
  dayOf(day, {
    lines: [
      { v: 1, kind: 'sum', bot: 'kite', project: 'p-shore', projectName: 'shoreline', work: 3 * HOUR, sessions: 6 }, { v: 1, kind: 'sum', bot: null, project: 'p-shore', projectName: 'shoreline', work: 20 * MINUTE, sessions: 1 },
      { v: 1, kind: 'sum', bot: 'gone-bot', project: 'p-gone', projectName: 'sunken-wreck', work: HOUR, sessions: 2 }, { v: 1, kind: 'sum', bot: 'kite', project: null, work: 40 * MINUTE, sessions: 1 },
      { v: 1, kind: 'private', project: 'p-vault', sessions: 2 }
    ]
  })

/** As many as the owner may ever have: `bots` bots in half as many projects, `pieces` turns in one day. */
export function crowd(bots: number, pieces: number): Partial<Fixture> {
  const projects = Math.max(1, Math.ceil(bots / 2))
  const sessions = Math.max(1, Math.min(90, Math.ceil(pieces / 5)))
  const world: World = {
    bots: Array.from({ length: bots }, (_, i) => ({ id: `bot-${i}`, name: `机器人 ${i + 1}` })),
    projects: Array.from({ length: projects }, (_, p) => ({ key: `p-${p}`, name: `project-${p + 1}`, sessions: [] })),
    ...{}
  }
  const each = Math.ceil(pieces / sessions)
  for (let s = 0; s < sessions; s++) world.projects[s % projects]!.sessions.push({ name: `会话 ${s + 1}`, state: 'done', bot: `bot-${s % bots}` })
  const lines = world.projects.flatMap((project, p) =>
    project.sessions.flatMap((session, n) => {
      const first = 7 * 60 + ((n * projects + p) * 53) % (7 * 60)
      return turns(TODAY, `${project.key}:${n}:${session.name}`, session.bot!, project.key, session.name, Array.from({ length: each }, (_, i): Turn => [[Math.floor((first + i * 13) / 60), (first + i * 13) % 60], 3 + ((i + n) % 5)]))
    })
  )
  const day = buildDay({
    day: TODAY, now: NOW, keptSince: at(longAgo, 0), first: longAgo, lines, near: reads(TODAY, [0, 0], [15, 30]),
    bots: new Map(world.bots.map(({ id, name }) => [id, name])), projects: new Map(world.projects.map(({ key: one, name }) => [one, name]))
  })
  const fixture = fixtureOf(world, {}, overviewOf(world, NOW))
  return { ...fixture, settings: { ...fixture.settings, view: 'timeline' }, now: NOW, days: { [TODAY]: day } }
}

/** For `more` of a look: the busy world with its days, at a quarter past three in the afternoon. */
export function timeline(days: Record<string, TimelineDay> = {}, world: World = busy): Partial<Fixture> {
  const fixture = fixtureOf(world, {}, overviewOf(world, NOW))
  return {
    ...fixture, settings: { ...fixture.settings, view: 'timeline', theme: 'sea' }, now: NOW,
    lastViewed: { bot: 'kite' },
    days: { [TODAY]: today(), [yesterday]: dayOf(yesterday), ...Object.fromEntries([-2, -3].map((by) => [moveDay(TODAY, by), dayOf(moveDay(TODAY, by), { lines: [] })])), [longAgo]: sums(longAgo), ...days }
  }
}
