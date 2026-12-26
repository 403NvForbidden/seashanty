// From a time to a place along the line, and back. Long pauses are cut; zoomed in, nothing is.
import type { Span, TimelinePause } from '../../protocol.ts'
import { HOUR } from './clock.ts'
import { MINUTE } from './scope.ts'

export interface Part {
  a: number
  b: number
  /** Drawn `w` px wide however long it is. */
  pause: TimelinePause | null
  /** Drawn narrower than it is: the days before this one, or hours at its beginning in which nobody worked. */
  squeezed?: 'before' | 'night'
  x: number
  w: number
}
export interface Axis {
  /** The place of a time. */
  X(time: number): number
  /** The time at a place. */
  T(x: number): number
  parts: Part[]
  cuts: (Part & { pause: TimelinePause })[]
  /** Pixels for each millisecond, where nothing is cut. */
  px: number
  x0: number
  x1: number
  a: number
  b: number
}

/** Room left of a burst before the cut begins, and right of it. */
const PAD = 4 * MINUTE
/** A cut that is hardly narrower than the pause only hides something. */
const WORTH = 1.3

function lay(raw: readonly Omit<Part, 'x' | 'w'>[], x0: number, x1: number, cut: number): Axis {
  const open = raw.filter((part) => !part.pause).reduce((sum, { a, b }) => sum + b - a, 0)
  const px = Math.max(0, x1 - x0 - cut * raw.filter((part) => part.pause).length) / (open || 1)
  let x = x0
  const parts = raw.map((part): Part => {
    const w = part.pause ? cut : (part.b - part.a) * px
    x += w
    return { ...part, x: x - w, w }
  })
  return axisOn(parts, px, x0, x1)
}
function axisOn(parts: Part[], px: number, x0: number, x1: number): Axis {
  const X = (time: number) => {
    const part = parts.find(({ b }) => time <= b) ?? parts.at(-1)!
    return part.x + (Math.max(0, Math.min(part.b - part.a, time - part.a)) / (part.b - part.a || 1)) * part.w
  }
  const T = (at: number) => {
    const part = parts.find((one) => at <= one.x + one.w) ?? parts.at(-1)!
    return part.a + (Math.max(0, Math.min(part.w, at - part.x)) / (part.w || 1)) * (part.b - part.a)
  }
  return { X, T, parts, cuts: parts.filter((part): part is Axis['cuts'][number] => part.pause !== null), px, x0, x1, a: parts[0]!.a, b: parts.at(-1)!.b }
}

/** Of the width: the days before, and the night. */
const BEFORE = 0.29
const NIGHT = 0.07
/** So long nobody worked, or it is no night. */
const NIGHT_LEAST = 2 * HOUR
/** Later than this hour nobody has begun to sleep. */
const NIGHT_UNTIL = 6 * HOUR

/**
 * One day, `[from, to]`, on one clock for all that stands on it. The days since `first` are a narrow part before it, and
 * hours without work at its beginning another one. Everything else has the same scale.
 */
export function dayScale([from, to]: Span, first: number | null, pauses: readonly TimelinePause[] | null, x0: number, x1: number): Axis {
  const width = x1 - x0
  const night = [...(pauses ?? [])].filter(({ a, b }) => a < from + NIGHT_UNTIL && b - a >= NIGHT_LEAST).sort((x, y) => y.b - y.a - (x.b - x.a))[0]
  // The next work begins on a full hour's line, not right at the edge.
  const wakes = night && Math.floor((night.b - from) / HOUR) * HOUR + from
  const isNight = night !== undefined && wakes! - night.a >= NIGHT_LEAST && to - wakes! >= HOUR / 2
  const raw: { a: number; b: number; squeezed?: Part['squeezed']; w: number }[] = []
  if (first !== null && first < from) raw.push({ a: first, b: from, squeezed: 'before', w: Math.round(width * BEFORE) })
  if (isNight) {
    if (night.a > from) raw.push({ a: from, b: night.a, w: 0 })
    raw.push({ a: night.a, b: wakes!, squeezed: 'night', w: Math.max(44, Math.round(width * NIGHT)) }, { a: wakes!, b: to, w: 0 })
  } else raw.push({ a: from, b: to, w: 0 })
  const open = raw.filter((part) => !part.squeezed).reduce((sum, { a, b }) => sum + b - a, 0)
  const px = (width - raw.reduce((sum, { w }) => sum + w, 0)) / (open || 1)
  let x = x0
  const parts = raw.map((part): Part => {
    const w = part.squeezed ? part.w : (part.b - part.a) * px
    x += w
    return { ...part, pause: null, x: x - w, w }
  })
  return axisOn(parts, px, x0, x1)
}

/** From `a` to `b` without a cut. */
export const straight = ([a, b]: Span, x0: number, x1: number): Axis => lay([{ a, b, pause: null }], x0, x1, 0)

/** Only the hours with something in them: `[a, b]` is the first to the last of it. A pause is cut when that saves room. */
export function busy([a, b]: Span, pauses: readonly TimelinePause[], x0: number, x1: number, cut: number): Axis {
  const inner = (pause: TimelinePause): Span => [pause.a <= a ? a : pause.a + PAD, pause.b >= b ? b : pause.b - PAD]
  let chosen = [...pauses].filter((pause) => inner(pause)[1] > inner(pause)[0])
  // With one cut less there is another scale, so it is tried again.
  for (;;) {
    const open = b - a - chosen.reduce((sum, pause) => sum + inner(pause)[1] - inner(pause)[0], 0)
    const px = Math.max(1, x1 - x0 - cut * chosen.length) / (open || 1)
    const kept = chosen.filter((pause) => (inner(pause)[1] - inner(pause)[0]) * px > cut * WORTH)
    if (kept.length === chosen.length) break
    chosen = kept
  }
  const parts: Omit<Part, 'x' | 'w'>[] = []
  let at = a
  for (const pause of chosen) {
    const [from, to] = inner(pause)
    if (from > at) parts.push({ a: at, b: from, pause: null })
    parts.push({ a: from, b: to, pause })
    at = to
  }
  if (b > at) parts.push({ a: at, b, pause: null })
  return lay(parts, x0, x1, cut)
}

// ---- Zoom ----

/** A screen never shows less than this. */
export const FINEST = 15 * MINUTE

/** `by` over 1 zooms in. The time at `x` stays where it is, as far as `limits` let it. */
export function zoomed(axis: Axis, x: number, by: number, limits: Span): Span {
  const width = axis.x1 - axis.x0
  const time = axis.T(x)
  const most = limits[1] - limits[0]
  const span = Math.min(most, Math.max(Math.min(FINEST, most), width / axis.px / by))
  return within([time - ((x - axis.x0) / width) * span, time + ((axis.x1 - x) / width) * span], limits)
}
/** Moves it by that many pixels. */
export const moved = (axis: Axis, by: number, limits: Span): Span => {
  const [a, span] = [axis.cuts.length || axis.parts.some((part) => part.squeezed) ? Math.max(limits[0], axis.T(axis.x0)) : axis.a, (axis.x1 - axis.x0) / axis.px]
  return within([a + by / axis.px, a + by / axis.px + Math.min(span, limits[1] - limits[0])], limits)
}
function within([a, b]: Span, [from, to]: Span): Span {
  const by = a < from ? from - a : b > to ? to - b : 0
  return [Math.max(from, a + by), Math.min(to, b + by)]
}
/** One press of a key. */
export const KEY_ZOOM = 1.5
export const KEY_MOVE = 0.2
/** At least this much of an hour on each side of a burst. */
export const BESIDE = HOUR / 15
