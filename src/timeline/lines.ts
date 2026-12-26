// The lines of the timeline's files: one JSON object a line, one file for every day. Another program that
// reads the files needs only this file and day.ts.
//
// A line stands in the file of every day it touches, with its true times: a turn over midnight is in two
// files. So take a line once by `keyOf` when reading more than one day, and cut it to the day.
import { cleanLabel, cleanSessionName } from '../model.ts'
import { AGENT, isId } from '../read.ts'
import type { SourceName, Span, TurnBy, WaitEnd } from '../protocol.ts'

/** Goes up when an older reader would misread a line. Lines of a version nobody here knows are left alone. */
export const VERSION = 1

/** One finished turn. A terminal agent has none: there it is a stretch of messages, and `exact` is false. */
export interface TurnLine {
  v: 1
  kind: 'turn'
  session: string
  /** By Orca's record, and never one that is only for private projects. What the owner chose is not in here: it can change. */
  bot: string | null
  /** Orca's repoId. `null`: a bot's own chat. */
  project: string | null
  projectName?: string
  /** Never the first words of a message: then there is none, and `agent` and `start` have to do. */
  name?: string
  /** Such as claude. */
  agent?: string
  start: number
  end: number
  exact: boolean
  by: TurnBy
  /** When it stood still for a question to the owner. */
  waits?: Span[]
  /** Only in a bot's own chat: how many messages came in since the turn before, by who sent them. */
  messages?: Partial<Record<TurnBy, number>>
}
/** The session got its name, or another one, after its turns were written. The last one counts. */
export interface NameLine {
  v: 1
  kind: 'name'
  session: string
  /** The one its turns stand under here. */
  project: string
  name: string
}
/** Work handed out to a session, and handed in again. */
export interface DispatchLine {
  v: 1
  kind: 'dispatch'
  id: string
  session: string | null
  project: string | null
  /** The bot whose own chat got it, when that is no project's. */
  home?: string
  /** The bot whose chat handed it out. */
  bot: string | null
  start: number
  end: number
  ok: boolean
  /** It went to a session that had handed in before. */
  again: boolean
  /** When the session waited for an answer of whoever handed it out. */
  asks?: Span[]
}
/** An item of a bot that waited for the owner. */
export interface WaitLine {
  v: 1
  kind: 'wait'
  item: number
  bot: string
  /**
   * The projects its work was handed to, by key, and the bots whose own chats got it. When one of them becomes
   * private, the line goes. It can come later: then there is a second line, and the last one counts.
   */
  from?: string[]
  /** Who ended it. Lines from before version 0.2.0 do not say, until Orca was read again. */
  by?: WaitEnd
  start: number
  end: number
}
/** Orca was read in this minute. `off`: without these sources. */
export interface ReadLine {
  v: 1
  kind: 'read'
  at: number
  off?: SourceName[]
}
/**
 * All there is of a private project, or of a bot that is only for private ones: how many of its sessions
 * worked that day. The highest counts.
 */
export type PrivateLine = { v: 1; kind: 'private'; sessions: number } & ({ project: string; bot?: undefined } | { bot: string; project?: undefined })
/** Whose number it is. Orca's ids of projects and bots never meet. */
export const secretOf = (line: PrivateLine): string => line.project ?? line.bot!
/** What is left of a day after its time in detail. `work` in ms, two sessions at once counted once. */
export interface SumLine {
  v: 1
  kind: 'sum'
  bot: string | null
  project: string | null
  projectName?: string
  work: number
  sessions: number
  /** From when to when that day went, by the clock of then: the next one to be summed up begins where it ended. */
  from?: number
  to?: number
}
export type SpanLine = TurnLine | DispatchLine | WaitLine
export type Line = SpanLine | NameLine | ReadLine | PrivateLine | SumLine

export const isSpan = (line: Line): line is SpanLine => line.kind === 'turn' || line.kind === 'dispatch' || line.kind === 'wait'

/** Two lines with the same key say the same; an estimate and Orca's record of one start do not. */
export function keyOf(line: Line): string {
  switch (line.kind) {
    case 'turn':
      return `${line.exact ? 'turn' : 'guess'} ${line.session} ${line.start}`
    case 'dispatch':
      return `dispatch ${line.id}`
    case 'wait':
      return `wait ${line.item} ${line.start}`
    case 'read':
      return `read ${Math.floor(line.at / 60_000)}`
    case 'name':
      return `name ${line.session} ${line.project} ${line.name}`
    case 'private':
      return `private ${secretOf(line)} ${line.sessions}`
    case 'sum':
      return `sum ${line.bot} ${line.project}`
  }
}

// ---- Reading them ----

/** From 2001 to 2286: seconds, or a date of nobody's, are no time in ms. */
export const isTime = (value: unknown): value is number => typeof value === 'number' && value > 1e12 && value < 1e13
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''
/**
 * Bots, projects and sessions: Orca's ids of them are all of this form, also in the files of the first version, and
 * the map takes no others. Anything else was not written by us. The id of a dispatch is only compared, never drawn.
 */
const isIdOrNull = (value: unknown): value is string | null => value === null || isId(value)
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const BY: readonly unknown[] = ['owner', 'mail', 'schedule', 'command', 'other'] satisfies TurnBy[]
const isSpans = (value: unknown): boolean =>
  value === undefined || (Array.isArray(value) && value.every((span) => Array.isArray(span) && isTime(span[0]) && isTime(span[1])))
const runs = (line: { start: unknown; end: unknown }) => isTime(line.start) && isTime(line.end) && line.end >= line.start

const GOOD: Record<Line['kind'], (line: Record<string, unknown>) => boolean> = {
  turn: (l) => isId(l.session) && isIdOrNull(l.bot) && isIdOrNull(l.project) && runs(l as never) && typeof l.exact === 'boolean' && BY.includes(l.by) && isSpans(l.waits),
  dispatch: (l) => isText(l.id) && isIdOrNull(l.session) && isIdOrNull(l.project) && isIdOrNull(l.bot) && (l.home === undefined || isId(l.home)) && runs(l as never) && isSpans(l.asks),
  wait: (l) => isCount(l.item) && isId(l.bot) && runs(l as never) && (l.from === undefined || (Array.isArray(l.from) && l.from.every(isId))) && [undefined, 'owner', 'closed', 'bot'].includes(l.by as WaitEnd | undefined),
  read: (l) => isTime(l.at),
  name: (l) => isId(l.session) && isId(l.project) && isText(l.name),
  private: (l) => (l.project === undefined ? isId(l.bot) : l.bot === undefined && isId(l.project)) && isCount(l.sessions),
  sum: (l) => isIdOrNull(l.bot) && isIdOrNull(l.project) && isCount(l.work) && isCount(l.sessions) && [l.from, l.to].every((time) => time === undefined || isTime(time))
}
/** Whether `parseLine` would take it back: what it would not is never written, or it came again with every look. */
export const isGood = (line: Line): boolean => GOOD[line.kind](line as unknown as Record<string, unknown>)

/** `null` for a line that was cut off, is of another version, or is no line of ours. */
export function parseLine(text: string): Line | null {
  let line: Record<string, unknown> | null
  try {
    line = JSON.parse(text) as Record<string, unknown> | null
  } catch {
    return null
  }
  if (typeof line !== 'object' || line === null || line.v !== VERSION || !Object.hasOwn(GOOD, String(line.kind))) return null
  if (!GOOD[line.kind as Line['kind']](line)) return null
  // Somebody else may have written the file: a name is one short line, as everywhere here.
  if (typeof line.name === 'string') line.name = cleanSessionName(line.name)
  if (typeof line.agent !== 'string' || !AGENT.test(line.agent)) delete line.agent
  if (typeof line.projectName === 'string') line.projectName = cleanLabel(line.projectName)
  return line as unknown as Line
}

// ---- Days ----

const two = (n: number) => String(n).padStart(2, '0')
/** The day on this Mac's clock, as in the name of its file. */
export function dayOf(time: number): string {
  const at = new Date(time)
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`
}
/** `null` unless it is a day that exists. */
export function parseDay(day: unknown): string | null {
  const parts = typeof day === 'string' ? /^(\d{4})-(\d\d)-(\d\d)$/.exec(day) : null
  if (!parts) return null
  // Noon is there on every day, also when the clocks change at midnight.
  const known = dayOf(new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12).getTime())
  return known === day ? known : null
}
/** The day `by` days later. */
export function moveDay(day: string, by: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  return dayOf(new Date(year, month - 1, date + by, 12).getTime())
}
/** From midnight to midnight: 23 or 25 hours when the clocks change. */
export function boundsOf(day: string): Span {
  const start = (which: string) => {
    const [year, month, date] = which.split('-').map(Number) as [number, number, number]
    return new Date(year, month - 1, date).getTime()
  }
  return [start(day), start(moveDay(day, 1))]
}
/** Every day a stretch touches. One that ends at midnight does not touch the day after. */
export function daysOf(start: number, end: number): string[] {
  const days = [dayOf(start)]
  const last = dayOf(Math.max(start, end - 1))
  while (days.at(-1)! < last) days.push(moveDay(days.at(-1)!, 1))
  return days
}
