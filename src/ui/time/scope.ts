// Stretches of time, and what a day's work comes to: bursts, pauses and sums. Pure, and used by both
// halves: the worker counts a day with it, and the page counts again when it shows only a part of one.
import type { Span, TimelineBurst, TimelinePause, TimelineScope, TimelineSession } from '../../protocol.ts'

export const MINUTE = 60_000
/** Work with less than this between it is one burst. */
export const BURST_GAP = 15 * MINUTE
/** A burst with less work gets no words, and does not end a pause. */
export const BURST_LEAST = 5 * MINUTE
export const PAUSE_LEAST = 45 * MINUTE

/** Sorted, and joined where they touch or are at most `gap` apart. */
export function merge(spans: readonly Span[], gap = 0): Span[] {
  const out: Span[] = []
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1)
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}
/** Overlaps once. */
export const lengthOf = (spans: readonly Span[]): number => merge(spans).reduce((sum, [a, b]) => sum + b - a, 0)

export const clip = (spans: readonly Span[], a: number, b: number): Span[] =>
  spans.flatMap(([x, y]): Span[] => (y > a && x < b ? [[Math.max(a, x), Math.min(b, y)]] : []))

/** What is left of one stretch without `holes`. */
export function minus(span: Span, holes: readonly Span[]): Span[] {
  const out: Span[] = []
  let [at] = span
  for (const [a, b] of merge(clip(holes, ...span))) {
    if (a > at) out.push([at, a])
    at = b
  }
  if (span[1] > at) out.push([at, span[1]])
  return out
}

type Worked = Pick<TimelineSession, 'key' | 'bot' | 'project' | 'pieces'>
export const spansOf = (sessions: readonly Pick<Worked, 'pieces'>[]): Span[] =>
  sessions.flatMap((session) => session.pieces.map(({ a, b }): Span => [a, b]))

const byMost = <T>(entries: Iterable<[T, Span[]]>): T[] =>
  [...entries]
    .map(([key, spans]) => ({ key, work: lengthOf(spans) }))
    .sort((x, y) => y.work - x.work)
    .map(({ key }) => key)

/** `given`: work handed out by whoever this is about. `now`: a pause may still be going on. */
export function scopeOf(mine: readonly Worked[], given: readonly { out: number; back: number | null; ok: boolean }[], now: number | null): TimelineScope {
  const inProjects = mine.filter((session) => session.project !== null)
  const work = spansOf(inProjects)
  const chat = spansOf(mine.filter((session) => session.project === null))
  const [base, of] = work.length > 0 ? [work, inProjects] : [chat, mine]
  const bursts = merge(base, BURST_GAP).map(([a, b]): TimelineBurst => {
    const [bySession, byProject, byBot] = [new Map<string, Span[]>(), new Map<string, Span[]>(), new Map<string | null, Span[]>()]
    const add = <T>(to: Map<T, Span[]>, key: T, found: Span[]) => void to.set(key, [...(to.get(key) ?? []), ...found])
    for (const session of of) {
      const found = clip(spansOf([session]), a, b)
      if (found.length === 0) continue
      add(bySession, session.key, found)
      if (session.project !== null) add(byProject, session.project, found)
      add(byBot, session.bot, found)
    }
    // Handed out just before it began, and handed in just after it ended, belong to it too.
    const during = (time: number | null) => time !== null && time >= a - MINUTE && time <= b + 2 * MINUTE
    return {
      a, b,
      work: lengthOf(clip(base, a, b)),
      sessions: byMost(bySession), projects: byMost(byProject), bots: byMost(byBot),
      out: given.filter((job) => during(job.out)).length,
      back: given.filter((job) => job.ok && during(job.back)).length,
      failed: given.filter((job) => !job.ok && during(job.back)).length
    }
  })
  const every = merge([...work, ...chat])
  const pauses: TimelinePause[] = []
  if (every.length > 0) {
    let at = every[0]![0]
    const last = now ?? every.at(-1)![1]
    for (const [a, b] of [...bursts.filter((burst) => burst.work >= BURST_LEAST).map((burst): Span => [burst.a, burst.b]), [last, last] as Span]) {
      if (a - at > PAUSE_LEAST) pauses.push({ a: at, b: a, work: lengthOf(clip(base, at, a)) })
      at = Math.max(at, b)
    }
  }
  return { work: lengthOf(work), chat: lengthOf(chat), bursts, pauses }
}
