// Hours and days on this computer's clock, and which part of a day is looked at.
import type { Span, TimelineDay } from '../../protocol.ts'
import { words } from '../words.ts'
import { MINUTE } from './scope.ts'

export const HOUR = 60 * MINUTE

/** The hours with work in them, all day, working hours, the last six, the last three. */
export type Range = 'busy' | 'day' | 'work' | 'h6' | 'h3'
export const RANGES: readonly Range[] = ['busy', 'day', 'work', 'h6', 'h3']
/** Hours back from now, for the ranges that have no day of their own. */
export const NEAR: Partial<Record<Range, number>> = { h6: 6, h3: 3 }
const WORKING = [8, 20] as const

const two = (n: number): string => String(n).padStart(2, '0')
export function hm(time: number): string {
  const at = new Date(time)
  return `${two(at.getHours())}:${two(at.getMinutes())}`
}
export const dayName = (time: number): string => words.time.day(new Date(time))
export function dayOf(time: number): string {
  const at = new Date(time)
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`
}
export function moveDay(day: string, by: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  // Noon is there on every day, also when the clocks change at midnight.
  return dayOf(new Date(year, month - 1, date + by, 12).getTime())
}

/** A length with seconds, for one session. */
export const brief = (ms: number): string => (ms < MINUTE ? words.time.seconds(Math.max(1, Math.round(ms / 1000))) : words.time.len(ms))
/** How long something waited: days first. */
export function waited(ms: number): string {
  const days = Math.floor(ms / (24 * HOUR))
  return days ? words.time.long(days, Math.floor((ms % (24 * HOUR)) / HOUR)) : words.time.len(ms)
}
/** Of today the time, of another day its date. `from`: when today began. */
export const whenOf = (time: number, from: number): string => (time >= from ? hm(time) : dayName(time))

export interface Window {
  a: number
  b: number
  /** Until when there can be something: now, at most. */
  end: number
  /** Now lies in it. */
  isNow: boolean
}
export function windowOf({ from, to, now }: Pick<TimelineDay, 'from' | 'to' | 'now'>, range: Range): Window {
  const near = NEAR[range]
  const hour = (h: number) => new Date(from).setHours(h, 0, 0, 0)
  const [a, b]: Span = near ? [now - near * HOUR, now] : range === 'work' ? [hour(WORKING[0]), hour(WORKING[1])] : [from, to]
  return { a, b, end: Math.max(a, Math.min(b, now)), isNow: now >= a && now <= b }
}
/** What the window is called in the title. */
export function windowName({ from }: Pick<TimelineDay, 'from'>, range: Range): string {
  if (NEAR[range]) return words.time.ranges[range]
  return dayName(from) + (range === 'work' ? ` ${words.time.fromTo('08:00', '20:00')}` : '')
}

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360]
/** Round times between `a` and `b`, at least `room` px apart when a millisecond is `px` wide. */
export function ticks(a: number, b: number, px: number, room: number): number[] {
  const step = STEPS.find((minutes) => minutes * MINUTE * px >= room) ?? 360
  const midnight = new Date(a).setHours(0, 0, 0, 0)
  const every = Math.min(step, 60) * MINUTE
  const found: number[] = []
  for (let t = midnight + Math.ceil((a - midnight) / every) * every; t <= b; t += every) {
    // By the clock on the wall: when the clocks change, the hours do not follow from midnight.
    if (step <= 60 || new Date(t).getHours() % (step / 60) === 0) found.push(t)
  }
  return found
}
