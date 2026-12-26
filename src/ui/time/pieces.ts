// What the views have in common: one clock for all that stands on it, the lines, folded lists, what goes on now, the pale
// line of everything else, and the key.
import type { Span, TimelineBurst } from '../../protocol.ts'
import type { Ctx } from '../drawing.ts'
import { esc, LOOSE } from '../parts.ts'
import { isLive, type Session } from '../graph.ts'
import { words } from '../words.ts'
import { BESIDE, dayScale, straight, type Axis } from './axis.ts'
import { dayName, HOUR, hm, NEAR, ticks } from './clock.ts'
import { merge, MINUTE } from './scope.ts'
import { blocks, sign, type Sheet, widthOf } from './sheet.ts'
import { isWordy, type Shown, type Work } from './shown.ts'

export type TimeCtx = Ctx & {
  /** The snapshot is old: nothing says what goes on now. */
  old: boolean
  /** The height there is. */
  tall: number
  idOf(bot: string): string | null
  isUnread(bot: string | null): boolean
}
export interface Paint {
  sheet: Sheet
  ctx: TimeCtx
  shown: Shown
  /** The page can go somewhere and keep something. */
  canChange: boolean
  /** Too narrow for names beside the lines. */
  isNarrow: boolean
}

// ---- One clock ----

/** Where the lines begin and end: names on the left, what it comes to on the right. */
export function frameOf({ sheet: { W }, isNarrow }: Pick<Paint, 'sheet' | 'isNarrow'>): { x0: number; x1: number; tail: number } {
  if (isNarrow) return { x0: 0, x1: W - 5, tail: W }
  const [label, tail] = W >= 1160 ? [356, 164] : [Math.round(W * 0.31), 142]
  return { x0: label, x1: W - tail, tail: W - tail + 20 }
}
/** When the day began that is looked at, also with the one before joined to it. */
export const dayStart = ({ start }: Shown): number => start
/** Up to when there is something to say in these hours. */
export const viewEnd = ({ view, day }: Shown): number => Math.min(view[1], Math.max(view[0], day.now))
/** What stands at the end of the lines: how it is now, or how it was then. */
export const headOfEnd = (paint: Pick<Paint, 'ctx' | 'shown'>): string => {
  const { day } = paint.shown
  // Another hour in view changes nothing of it: there the last of the whole day stands.
  return isNowSeen(paint) ? words.glance.now : day.now < day.to ? words.time.today : words.time.headThen('24:00')
}
/** A time of this day: its end is 24:00, not the beginning of the next. */
export const hmIn = ({ day }: Shown, time: number): string => (time === day.to ? '24:00' : hm(time))
/** Now is in view, and the snapshot is not old: then states can be said. */
export const isNowSeen = ({ ctx, shown }: Pick<Paint, 'ctx' | 'shown'>): boolean => shown.window.isNow && !ctx.old && shown.view[1] >= shown.day.now - 1

/** The hours of a view. `first`: when the oldest item on it began to wait. */
export function axisOf({ shown, sheet, isNarrow }: Pick<Paint, 'shown' | 'sheet' | 'isNarrow'>, bursts: readonly TimelineBurst[], first: number | null): Axis {
  const { range, zoom, window, view } = shown
  const { day } = shown
  const { x0, x1 } = frameOf({ sheet, isNarrow })
  if (zoom || range === 'work' || NEAR[range]) return straight(view, x0, x1)
  const from = dayStart(shown)
  const to = range === 'busy' && window.isNow ? Math.max(day.now, from + HOUR / 2) : day.to
  // Between two that have words nobody worked, but for bits.
  const busy = wordy(bursts)
  const quiet = busy.map(({ a }, i) => ({ a: i ? busy[i - 1]!.b : from, b: a, work: 0 }))
  return dayScale([from, to], first === null || first >= from ? null : new Date(first).setHours(0, 0, 0, 0), range === 'busy' ? quiet : null, x0, x1)
}
/** The hours a burst is shown with when it fills the page. */
export const around = ({ a, b }: Pick<TimelineBurst, 'a' | 'b'>, { day }: Shown): Span => [Math.max(day.from, a - BESIDE), Math.min(day.now < day.to ? day.now : day.to, b + BESIDE)]

export const RULER = 46
/** The hours, on top of a part of the page. Gives back where its lines go. `days`: also those before.
 * `isNear`: the last ones are so close above that they do for this part too, as long as they are on screen. */
export function ruler({ sheet, shown, isNarrow }: Paint, axis: Axis, y: number, { right, days, isFirst, isNear = false }: { right: string; days: boolean; isFirst: boolean; isNear?: boolean }): number[] {
  const { day, window, view } = shown
  const { tail } = frameOf({ sheet, isNarrow })
  const taken: Span[] = []
  const marks: number[] = []
  const put = (time: number, say: string, cls = 'h') => {
    const x = axis.X(time)
    const half = widthOf(say, 12, cls === 'h' ? 400 : 650) / 2
    // The time of now stands a little to the left, away from what is beside the line.
    const at = Math.min(sheet.W - half, Math.max(half, !isNarrow && (cls === 'now' || x > axis.x1 - 3) ? x - 9 : x))
    if (x < axis.x0 - 1 || x > axis.x1 + 1 || taken.some(([a, b]) => at + half + 6 > a && at - half - 6 < b)) return
    const element = sheet.add(`<time class="${cls} at${isNear ? ' near' : ''}">${say}</time>`, { x: at, y: y + 5 })
    if (!isNear && !marks.length) sheet.hours.push(element)
    sheet.back.push(`<path class="tick" d="M${x} ${y + 25}v7"/>`)
    taken.push([at - half, at + half])
    marks.push(x)
  }
  if (window.isNow && axis.b >= day.now && axis.a <= day.now) put(day.now, hm(day.now), 'now')
  else if (axis.b === day.to) put(day.to, '24:00')
  const start = dayStart(shown)
  for (const part of axis.parts) {
    if (part.squeezed === 'before') {
      if (!days) continue
      const count = Math.round((part.b - part.a) / (24 * HOUR))
      const step = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(part.w / 66))))
      for (let i = 0; i < count; i += step) {
        const time = new Date(part.a)
        time.setDate(time.getDate() + i)
        put(time.getTime(), dayName(time.getTime()))
      }
    } else if (part.squeezed === 'night') {
      put(part.a, hm(part.a))
      const long = part.b - part.a
      const [exact, round] = [words.time.len(long), words.time.len(Math.round(long / HOUR) * HOUR)]
      sheet.add(`<span class="h at${isNear ? ' near' : ''}" title="${words.time.keyNight}${words.colon}${exact}">${widthOf(exact, 12, 400) < part.w - 4 ? exact : round}</span>`, { x: part.x + part.w / 2, y: y + 22 })
    } else {
      if (part.a > start && part.a !== view[0]) put(part.a, hm(part.a))
      for (const time of ticks(part.a, part.b, part.w / (part.b - part.a || 1), 43)) if (time >= start || !axis.parts.some(({ squeezed }) => squeezed)) put(time, time === day.to ? '24:00' : hm(time))
    }
  }
  const lost = shown.unknown.map(([a, b]) => (b > axis.a && a < axis.b && axis.X(b) - axis.X(a) > 1 ? `M${axis.X(a)} ${y + 29}H${axis.X(b)}` : '')).join('')
  if (lost) sheet.lines.push(`<path class="lost" d="${lost}"/>`)
  if (!isNarrow) sheet.add(`<span class="th${isNear ? ' near' : ''}">${right}</span>`, { x: tail, y: y + 5 })
  if (isFirst) sheet.axis = axis
  // The hours are what somebody turns the wheel on, or reaches with Tab. It stays the same element, with its focus.
  const scale = sheet.add(isFirst ? `<div class="scale" data-key="tl-scale" role="slider" tabindex="0" aria-label="${words.time.scale}" title="${words.time.scaleHint}" aria-valuemin="0" aria-valuemax="1440"></div>` : `<div class="scale" title="${words.time.scaleHint}" aria-label="${words.time.scaleHint}"></div>`, { x: axis.x0, y: y, w: axis.x1 - axis.x0, h: 34 })
  if (isFirst) {
    const [a, b] = [axis.parts[0]!.squeezed === 'before' ? start : axis.a, axis.b]
    scale.setAttribute('aria-valuenow', String(Math.round(((a + b) / 2 - day.from) / MINUTE)))
    scale.setAttribute('aria-valuetext', words.time.fromTo(hm(a), hm(b)))
  }
  return marks
}
/** Thin lines down from the hours, and the ground of the days before. */
export function grid({ sheet }: Paint, axis: Axis, marks: readonly number[], top: number, bottom: number, days: boolean): void {
  const before = axis.parts.find(({ squeezed }) => squeezed === 'before')
  if (before && days) sheet.back.unshift(`<rect class="earlier" x="${before.x}" y="${top}" width="${before.w}" height="${bottom - top}"/>`)
  sheet.back.push(`<path class="hour" d="${marks.filter((x) => days || !before || x >= before.x + before.w - 1).map((x) => `M${x} ${top}V${bottom}`).join('') || 'M0 0'}"/>`)
}

// ---- Lines ----

const blocksOf = (spans: readonly Span[], axis: Axis, y: number, thick: number, cls: string, less = 0): string =>
  blocks(spans, axis).map(([x, z]) => (z - x - 2 * less <= 0 ? '' : `<rect class="${cls}" x="${(x + less).toFixed(1)}" y="${y - thick / 2 + less}" width="${(z - x - 2 * less).toFixed(1)}" height="${thick - 2 * less}" rx="${Math.min(thick / 2 - less, (z - x) / 2 - less).toFixed(1)}"/>`)).join('')
/** Where anybody of them was at work. What goes on now is blue, with a ring where now is; an estimate is hollow. */
export function bars({ shown }: Paint, sessions: readonly Work[], axis: Axis, y: number, thick: number): string {
  const pieces = sessions.flatMap((work) => work.pieces)
  const draw = (list: readonly { a: number; b: number }[], cls: string, less = 0) => blocksOf(merge(list.map(({ a, b }): Span => [a, b])), axis, y, thick, cls, less)
  const [run, sure, about] = [pieces.filter((piece) => piece.running), pieces.filter((piece) => !piece.running && piece.exact), pieces.filter((piece) => !piece.running && !piece.exact)]
  const ring = run.length && axis.b >= shown.day.now ? `<circle class="ring" cx="${axis.X(shown.day.now)}" cy="${y}" r="5"/>` : ''
  return draw(about, 'work') + draw(about, 'work hollow', 2) + draw(sure, 'work') + draw(run, 'work run') + ring
}
/** So long nobody worked for an item that waits: said on the line, where there is room. */
export function gap({ sheet }: Paint, axis: Axis, from: number, to: number, y: number, say: string): void {
  const [x, z] = [axis.X(Math.max(from, axis.a)), axis.X(Math.min(to, axis.b))]
  if (z - x < 8) return
  sheet.lines.push(`<path class="gap" d="M${x} ${y}H${z}"/>`)
  if (z - x > widthOf(say, 12, 550) + 40) sheet.add(`<span class="tl-gap at">${say}</span>`, { x: (x + z) / 2, y: y - 9 })
}
export const wordy = (list: readonly TimelineBurst[]): TimelineBurst[] => list.filter(isWordy)

// ---- Folded lists ----

export const FOLD_H = 32
/** Quiet lines beside each other, each with a number. What is under one is only drawn when it is open. `hint`: there is nothing under it. */
export function folds({ sheet, ctx }: Paint, y: number, list: readonly { name: string; say: string; quiet?: string; cls?: string; hint?: string }[]): number {
  if (!list.length) return y
  const one = ({ name, say, quiet = '', cls = '', hint }: (typeof list)[number]) => hint ? `<span class="tl-fold still" data-held="${name}" title="${hint}">${say}</span>` : `<button class="tl-fold ${cls}" data-old="tl|${name}" data-key="old-tl|${name}" aria-expanded="${ctx.h.isOpen(`tl|${name}`)}">${say}${quiet && `<span>${quiet}</span>`}</button>`
  const box = sheet.add(`<div class="tl-folds">${list.map(one).join('')}</div>`, { x: 0, y, w: sheet.W })
  return y + Math.max(FOLD_H, box.offsetHeight)
}

// ---- Chats that do not answer the owner ----

/** What the bots' own chats did, as one line in one colour. */
export const thread = (sessions: readonly Work[], axis: Axis, y: number, thick: number, isPale: boolean): string => {
  const pieces = sessions.flatMap((work) => work.pieces)
  const line = (cls: string, spans: readonly Span[]) => blocksOf(merge(spans), axis, y, thick, cls)
  if (isPale) return line('work quiet', pieces.map(({ a, b }): Span => [a, b]))
  const part = (runs: boolean) => pieces.filter((piece) => (piece.running === true) === runs).map(({ a, b }): Span => [a, b])
  return line('work', part(false)) + line('work run', part(true))
}

// ---- What goes on now ----

/**
 * It shows the session's own page, or, when there is nothing of it on this day, goes to it. The name has all the room
 * there is, and two lines: the picture and the colour say the state, and the hint both in words.
 */
export const CHIP = 34
export const chip = ({ ctx, shown }: Paint, session: Session): string =>
  `<button class="chip" data-kind="${session.kind}" data-tl="${esc(shown.whole.some((work) => work.key === session.id && work.project === session.project) ? `session:${session.id} ${ctx.h.project(session.project)?.key}` : `open:${session.id}`)}" data-sid="${esc(session.id)}" data-key="s-${esc(session.id)}" title="${esc(ctx.h.tip(session))}" aria-label="${esc(ctx.h.tip(session))}">${sign(ctx, session, 22)}<b>${esc(session.name)}</b><em>${words.state[session.kind]}</em></button>`
/**
 * Those the map shows as going on, of one bot or of all; private projects have none there. One of a bot
 * that is only for private projects belongs to nobody, also in its hint.
 */
export const liveOf = ({ ctx, shown }: Paint, bot?: string): Session[] =>
  shown.window.isNow && !ctx.old
    ? ctx.D.ses
        .filter((session) => isLive(session))
        .map((session) => (session.bot !== null && shown.isSecret(session.bot) ? { ...session, bot: null, source: null } : session))
        .filter((session) => bot === undefined || (session.bot ?? LOOSE) === bot)
    : []
/** What runs now stands on the line. A theme's own shapes keep their colours there. */
export const runner = ({ ctx }: Paint, x: number, y: number): string => `<g class="tl-mote" transform="translate(${x} ${y})">${ctx.theme.mote()}</g>`

// ---- The key ----

const swatch = (body: string): string => `<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true" fill="none" stroke="currentColor">${body}</svg>`
/** Only signs that are on the picture. */
export function key({ shown }: Paint, sessions: readonly Work[], { items = false, gaps = false, chat = false, night = false }: { items?: boolean; gaps?: boolean; chat?: boolean; night?: boolean }): string {
  const round = 'stroke-linecap="round"'
  const has = (test: (piece: Work['pieces'][number]) => boolean) => sessions.some((work) => work.pieces.some(test))
  const signs = [
    items && [swatch('<rect x="3" y="4" width="28" height="8" rx="4" fill="var(--amber)" stroke="var(--wait)"/>'), words.time.keyItem],
    gaps && [swatch('<path d="M3 8H31" stroke="var(--wait)" stroke-width="2" stroke-dasharray="6 4"/>'), words.time.keyGap],
    has((piece) => !piece.running) && [swatch(`<path d="M7 8H27" stroke-width="8" ${round}/>`), words.time.keyWork],
    has((piece) => piece.running === true) && [swatch(`<path d="M7 8H27" stroke="var(--run)" stroke-width="8" ${round}/>`), words.time.keyRuns],
    chat && [swatch(`<path d="M5 8H29" stroke-width="6" opacity=".5" ${round}/>`), words.time.keyChat],
    has((piece) => !piece.exact) && [swatch(`<path d="M8 8H26" stroke-width="10" ${round}/><path d="M8 8H26" stroke="var(--bg)" stroke-width="6" ${round}/>`), words.time.keyAbout],
    night && [swatch('<path d="M8 3V13M26 3V13M12 8H22" stroke-width="1.5"/>'), words.time.keyNight],
    shown.unknown.length > 0 && [swatch('<path d="M1 8H33" stroke-width="2.5" stroke-dasharray="1 5"/>'), words.time.notSeen]
  ].filter((one): one is [string, string] => Array.isArray(one))
  return `<div class="tl-key">${signs.map(([picture, say]) => `<span>${picture}${say}</span>`).join('')}${notes(shown)}</div>`
}
/** What this day does not know, said once. */
export function notes({ day }: Shown): string {
  const list = [
    day.off.length > 0 && words.time.off(day.off.map((name) => words.time.sources[name]).join(words.and)),
    day.detail === 'full' && (day.keptSince === null || day.keptSince >= day.to) && day.sessions.length > 0 && words.time.before,
    !day.keeping && words.time.notKept
  ].filter(Boolean)
  return list.map((say) => `<span class="tl-note">${say}</span>`).join('')
}
