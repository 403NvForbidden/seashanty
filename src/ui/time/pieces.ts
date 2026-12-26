// What the views have in common: the hours with their cuts, the bursts in words, what waits for the
// owner, the pale line of everything else, and the key.
import type { Span, TimelineBurst } from '../../protocol.ts'
import type { Ctx } from '../drawing.ts'
import { esc, LOOSE } from '../parts.ts'
import { isLive, type Session } from '../graph.ts'
import { words } from '../words.ts'
import { BESIDE, busy, straight, type Axis } from './axis.ts'
import { dayName, HOUR, hm, ticks, waited } from './clock.ts'
import { clip, lengthOf, merge } from './scope.ts'
import { avatar, base, CLOCK, CV, dashes, sign, type Sheet, widthOf } from './sheet.ts'
import { isWordy, tell, waitingOf, type Chats, type Shown, type Waiting, type Work } from './shown.ts'

/** What the owner opened on the page. */
export interface Opened {
  waits: boolean
  /** All of them, not only the first eight. */
  waitsAll: boolean
}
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
  opened: Opened
  /** The page can go somewhere and keep something. */
  canChange: boolean
  /** Too narrow for names beside the lines. */
  isNarrow: boolean
}

/** The hours of a view. `all`: everything in it, also what is not work in projects. */
export function axisOf({ shown, sheet }: Paint, all: readonly Work[], pauses: Shown['scope']['pauses'], x0: number, x1: number, cut: number, upright = false): Axis {
  const { range, zoom, window, day, view } = shown
  if (zoom || range !== 'busy') return straight(view, x0, x1)
  const every = all.flatMap((work) => work.pieces)
  if (!every.length) return straight([window.a, window.b], x0, x1)
  const a = Math.min(...every.map((piece) => piece.a))
  const b = window.isNow ? day.now : Math.min(day.to, Math.max(...every.map((piece) => piece.b)) + BESIDE)
  // With next to nothing in it, an hour around it still says when it was.
  if (b - a < HOUR) return straight([Math.max(day.from, a - HOUR / 2), Math.min(window.isNow ? day.now : day.to, b + HOUR / 2)], x0, x1)
  const axis = busy([a, b], pauses, x0, x1, cut)
  // A pause that goes on until now has its own words there, so now stands beside them.
  const room = sheet.W - NOW_BESIDE
  return !upright && window.isNow && axis.parts.at(-1)!.pause && x1 > room ? busy([a, b], pauses, x0, room, cut) : axis
}
const NOW_BESIDE = 106
/** The hours a burst is shown with when it fills the page. */
export const around = ({ a, b }: Pick<TimelineBurst, 'a' | 'b'>, { day }: Shown): Span => [Math.max(day.from, a - BESIDE), Math.min(day.now < day.to ? day.now : day.to, b + BESIDE)]

const wave = (x: number, top: number, bottom: number, clear: Sheet['clear']): string => {
  let d = ''
  let isOn = false
  for (let [y, k] = [top, 1]; y < bottom; [y, k] = [y + 9, -k]) {
    if (clear.some(([l, t, r, b]) => x + 4 > l && x - 4 < r && y + 9 > t && y < b)) isOn = false
    else {
      if (!isOn) d += `M${Math.round(x)} ${Math.round(y)}`
      isOn = true
      d += `q${3.5 * k} 4.5 0 9`
    }
  }
  return `<path class="torn" d="${d || 'M0 0'}"/>`
}

/** The hours, the cuts with their true length, and now. Last, because it lies over the lines. */
export function ground({ sheet, shown }: Paint, axis: Axis, top: number, bottom: number): void {
  const { day, window, range } = shown
  const taken: Span[] = []
  for (const cut of axis.cuts) {
    const { pause, x, w } = cut
    sheet.lines.push(`<rect class="veil" x="${x + 3}" y="${top + 32}" width="${w - 6}" height="${Math.max(0, bottom - top - 32)}"/>${wave(x + 3, top + 32, bottom, sheet.clear)}${wave(x + w - 3, top + 32, bottom, sheet.clear)}`)
    const missing = lengthOf(clip(shown.unknown, pause.a, pause.b))
    const what = missing > (pause.b - pause.a) / 2 ? words.time.notSeenFor(words.time.len(missing)) : pause.work ? words.time.bits(words.time.len(pause.work)) : words.time.cut
    sheet.add(`<div class="cutsay at" title="${words.time.cutTitle(hm(pause.a), hm(pause.b))}"><i class="m">${what}</i><br>${words.time.len(pause.b - pause.a)}</div>`, { x: x + w / 2, y: top - 2 })
    const half = Math.max(w / 2 + 2, widthOf(what, 12, 400) / 2 + 4)
    taken.push([x + w / 2 - half, x + w / 2 + half])
  }
  if (window.isNow && axis.b >= day.now && axis.a <= day.now) {
    const x = axis.X(day.now)
    const say = words.time.nowAt(hm(day.now))
    const half = widthOf(say, 12) / 2 + 9
    const at = Math.min(x, sheet.W - half)
    const isFree = taken.every(([a, b]) => at + half < a || at - half > b)
    const place = isFree ? at : Math.min(sheet.W - half, Math.max(...taken.map(([, b]) => b)) + half)
    sheet.add(`<time class="now at">${say}</time>`, { x: place, y: top + 6 })
    sheet.back.push(`<path class="noon" d="M${x} ${top + 28}V${bottom}"/>`)
    taken.push([place - half, place + half])
  }
  for (const part of axis.parts) {
    if (part.pause) continue
    for (const t of ticks(part.a, part.b, axis.px, 58)) {
      const x = axis.X(t)
      if (x < axis.x0 - 1 || x > axis.x1 + 1 || x > sheet.W - 17 || taken.some(([a, b]) => x + 19 > a && x - 19 < b)) continue
      const say = t === day.to && range === 'day' ? '24:00' : hm(t)
      sheet.add(`<time class="h at">${say}</time>`, { x: Math.max(17, x), y: top + 8 })
      sheet.back.push(`<path d="M${x} ${top + 27}v5" stroke="var(--muted)"/>`)
      taken.push([x - 18, x + 18])
    }
  }
  const lost = shown.unknown.map(([a, b]) => (b > axis.a && a < axis.b && axis.X(b) - axis.X(a) > 1 ? `M${axis.X(a)} ${top + 30}H${axis.X(b)}` : '')).join('')
  if (lost) sheet.lines.push(`<path class="lost" d="${lost}"/>`)
  sheet.axis = axis
  // The hours are what somebody turns the wheel on, or reaches with Tab. It stays the same element, with its focus.
  const scale = sheet.add(`<div class="scale" data-key="tl-scale" role="slider" tabindex="0" aria-label="${words.time.scale}" aria-valuemin="0" aria-valuemax="1440"></div>`, { x: axis.x0, y: top + 4, w: axis.x1 - axis.x0, h: 30 })
  scale.setAttribute('aria-valuenow', String(Math.round(((axis.a + axis.b) / 2 - day.from) / 60_000)))
  scale.setAttribute('aria-valuetext', words.time.fromTo(hm(axis.a), hm(axis.b)))
}

export const CARD = 112
/** A bracket over each burst, a thin line up to its words, and these side by side. The largest get words first. */
export function cards(paint: Paint, axis: Axis, list: readonly TimelineBurst[], at: { top: number; brace: number; bottom: number; from: number; to: number; withBot: boolean }): void {
  const { sheet, shown, isNarrow } = paint
  const { from, to, top, brace, bottom, withBot } = at
  const room = to - from
  const most = isNarrow ? 0 : Math.max(1, Math.floor((room + 12) / 188))
  const seen = list.filter(({ a, b }) => b > axis.a && a < axis.b)
  const width = Math.max(176, Math.min(250, (room + 12) / Math.max(1, Math.min(most, seen.length)) - 12))
  const big = new Set([...seen].sort((x, y) => y.work - x.work).slice(0, most))
  const told = seen.filter((burst) => big.has(burst))
  const middle = ({ a, b }: TimelineBurst) => (axis.X(a) + axis.X(b)) / 2
  const left = told.map((burst) => Math.max(from, Math.min(to - width, middle(burst) - width / 2)))
  for (let i = 1; i < left.length; i++) left[i] = Math.max(left[i]!, left[i - 1]! + width + 12)
  for (let i = left.length - 1; i >= 0; i--) left[i] = Math.min(left[i]!, i === left.length - 1 ? to - width : left[i + 1]! - width - 12)
  let free = -Infinity
  for (const burst of seen) {
    const p = Math.min(axis.X(burst.a), axis.X(burst.b) - 6)
    const q = Math.max(axis.X(burst.b), p + 6)
    sheet.back.unshift(`<rect class="band" x="${p}" y="${brace}" width="${q - p}" height="${Math.max(0, bottom - brace)}" rx="6"/>`)
    sheet.back.push(`<path class="brace" d="M${p} ${brace + 7}V${brace}H${q}V${brace + 7}"/>`)
    if (big.has(burst)) continue
    const say = words.time.len(burst.work)
    const half = widthOf(say, 12) / 2
    const x = Math.max(from + half, Math.min(to - half, (p + q) / 2))
    // Without room for its number it has the list below, or a wider page.
    if (x - half < free + 8) continue
    sheet.add(`<button class="short at" data-tl="zoom:${burst.a}:${burst.b}" data-key="z-${burst.a}" aria-label="${words.time.zoomTo(hm(burst.a), hm(burst.b), say)}">${say}</button>`, { x, y: brace - 18 })
    free = x + half
  }
  told.forEach((burst, i) => {
    const x = middle(burst)
    const foot = Math.max(left[i]! + 6, Math.min(left[i]! + width - 6, x))
    sheet.add(card(shown, burst, withBot), { x: left[i]!, y: top, w: width })
    sheet.back.push(`<path class="lead" d="M${foot} ${top + CARD - 3}L${x} ${brace}"/>`)
  })
}
export function card(shown: Shown, burst: TimelineBurst, withBot: boolean): string {
  const { count, names, more, project } = tell(burst, shown.whole)
  const bot = burst.bots[0]
  const where = [withBot && bot !== undefined && shown.botLabel(bot), project ?? words.time.ownChat].filter(Boolean).join(words.comma)
  const text = words.time.burstSessions(count, names.map(esc), more && !names.at(-1)!.endsWith('…'))
  return `<button class="card" data-tl="zoom:${burst.a}:${burst.b}" data-key="z-${burst.a}" aria-label="${esc(`${words.time.zoomTo(hm(burst.a), hm(burst.b), words.time.len(burst.work))}${words.comma}${where}`)}"><strong>${words.time.len(burst.work)}</strong><span>${words.time.fromTo(hm(burst.a), hm(burst.b))}</span><span class="t">${esc(where)}</span><span class="two">${text}</span>${burst.out || burst.back || burst.failed ? `<span>${words.time.given(burst.out, burst.back, burst.failed)}</span>` : ''}</button>`
}
export const wordy = (list: readonly TimelineBurst[]): TimelineBurst[] => list.filter(isWordy)

// ---- What waits for the owner ----

const LISTED = 8
const from = (time: number): string => `${dayName(time)} ${hm(time)}`
const said = ({ since, long, isOpen }: Waiting['items'][number]): string => words.time.since(from(since), waited(long), isOpen)

/**
 * One amber line over the hours: the more wait, the thicker it is, and the number stands on it. Gives
 * back how far down it reaches. `bot`: only this one's, and the number stands with the words.
 */
export function waitLine(paint: Paint, axis: Axis, { labelX, bot }: { labelX: number; bot?: string | null }): number {
  const { sheet, ctx, shown, opened, canChange, isNarrow } = paint
  const waiting = waitingOf(shown, [axis.a, axis.b], bot)
  const { steps, most, last, items, ignored } = waiting
  const one = bot !== undefined
  const Y = isNarrow ? 66 : 42
  const tall = (n: number) => (n ? 4 + (16 * n) / Math.max(most, 8) : 1.5)
  const end = Math.min(shown.day.now, axis.b)
  const counts = one && last ? `<b>${words.time.waitsNow(last)}</b>` : `<b>${words.time.waits}</b><span>${words.time.waitsMost(most)}</span>`
  sheet.add(`<div class="wl" role="group" aria-label="${words.time.waitsSay(last, most)}">${CLOCK()}${counts}</div>`, { x: labelX, y: isNarrow ? 0 : Y - 21 })
  const rects: { x: number; z: number; count: number }[] = []
  for (const step of steps) {
    const [x, z] = [axis.X(Math.max(step.a, axis.a)), axis.X(Math.min(step.b, axis.b))]
    if (step.b <= axis.a || step.a >= axis.b) continue
    const before = rects.at(-1)
    if (before && (before.count === step.count || z - x < 1)) before.z = z
    else rects.push({ x, z, count: step.count })
  }
  let free = -Infinity
  let html = ''
  for (const { x, z, count } of rects) {
    const h = tall(count)
    html += `<rect class="wait" x="${x.toFixed(1)}" y="${(Y - h).toFixed(1)}" width="${Math.max(1, z - x + 0.3).toFixed(1)}" height="${h.toFixed(1)}" opacity="${count ? (0.45 + (0.55 * count) / Math.max(most, 1)).toFixed(2) : 0.3}"/>`
    const middle = (x + z) / 2
    if (!count || z - x < 15 || middle - free < 24) continue
    sheet.add(`<span class="wn at" aria-hidden="true">${count}</span>`, { x: middle, y: Y - h - 16 })
    free = middle
  }
  sheet.lines.push(html)
  if (!one) sheet.add(`<div class="sum" style="color:var(--wait)"><b>${words.time.items(last)}</b><i class="m">${shown.day.now < shown.day.to && axis.b >= shown.day.now ? words.time.now : words.time.until(end === shown.day.to ? '24:00' : hm(end))}</i></div>`, { right: 0, y: isNarrow ? 0 : Y - 24, w: 104 })
  const [first] = items
  if (!first && !ignored.length) return Y + 14
  const room = sheet.W - (isNarrow ? 0 : axis.x0)
  const oldest = first ? `<i>${words.time.oldest}</i><span class="pic">${avatar(ctx, first.bot, 20)}</span><b>${esc(first.title)}</b>${room > 420 ? `<i>${said(first)}</i>` : ''}` : ''
  const x = isNarrow ? 0 : axis.x0
  sheet.add(`<button class="old" data-tl="waits" data-key="tl-waits" aria-expanded="${opened.waits}">${oldest}${ignored.length ? `<i>${words.time.ignoredSome(ignored.length)}</i>` : ''}<span class="more">${CV}</span></button>`, { x, y: Y + 4 })
  if (opened.waits) {
    const some = opened.waitsAll ? items : items.slice(0, LISTED)
    const press = (item: Waiting['items'][number], isOut: boolean) =>
      canChange ? `<button data-tl="${isOut ? 'restore' : 'ignore'}:${item.item}:${item.mark}" data-key="w-${item.item}" aria-label="${esc((isOut ? words.time.restoreOne : words.time.ignoreOne)(item.title))}">${isOut ? words.time.restore : words.time.ignore}</button>` : ''
    const row = (item: Waiting['items'][number], isOut: boolean) =>
      `<div${isOut ? ' class="gone"' : ''}><span class="pic">${avatar(ctx, item.bot, 26)}</span><b title="${esc(item.title)}">${esc(item.title)}</b><span class="m">${isOut ? words.time.isIgnored : isNarrow ? waited(item.long) : said(item)}</span>${press(item, isOut)}</div>`
    const left = items.length - some.length
    const more = left ? `<button data-tl="waitsall" data-key="tl-waitsall">${words.time.moreItems(left)}</button>` : ''
    sheet.add(`<div class="list" role="group" aria-label="${words.time.waitList}">${some.map((item) => row(item, false)).join('')}${ignored.map((item) => row(item, true)).join('')}<p class="m">${more}${canChange ? `<span>${words.time.ignoreHint}</span>` : ''}</p></div>`, { x, y: Y + (isNarrow ? 50 : 30), w: Math.min(720, sheet.W - x) })
  }
  return Y + 30
}

// ---- Chats that do not answer the owner ----

/** What the bots' own chats did, as one line in one colour. */
export const thread = (sessions: readonly Work[], axis: Axis, y: number, thick: number, isPale: boolean): string => {
  const pieces = sessions.flatMap((work) => work.pieces)
  const line = (cls: string, spans: readonly Span[]) => {
    const d = dashes(merge(spans).map(([a, b]) => ({ a, b })), axis, thick, (a, b) => `M${a} ${y}H${b}`)
    return d && `<path class="${cls}" d="${d}" stroke-width="${thick}"/>`
  }
  if (isPale) return line('hush', pieces.map(({ a, b }): Span => [a, b]))
  const part = (runs: boolean) => pieces.filter((piece) => (piece.running === true) === runs).map(({ a, b }): Span => [a, b])
  return line('busy', part(false)) + line('busy run', part(true))
}
/**
 * How far from the right edge words of this width stand: at it, or left of the line of now, which would run
 * through them. Early in the day there is no room for them on that side: to be read goes first.
 */
export function besideNow({ sheet, shown }: Paint, axis: Axis, wide: number): number {
  if (axis.b < shown.day.now || axis.a > shown.day.now) return 0
  const now = axis.X(shown.day.now)
  return now > sheet.W - wide - 6 && now - 8 - wide >= 0 ? sheet.W - now + 8 : 0
}
/** The pale line with its number; opened, one for each kind. Gives back how far down it reaches. */
export function hush(paint: Paint, axis: Axis, { rest }: Chats, { y, right, x0 }: { y: number; right: number; x0: number }): number {
  const { sheet, ctx, shown, isNarrow } = paint
  if (!rest.sessions.length && !rest.count) return y - 8
  const isOpen = ctx.h.isOpen('tl|rest')
  const end = Math.min(axis.x1, axis.X(Math.min(shown.day.now, axis.b)))
  const label = isOpen ? words.time.foldRest : rest.count === null ? words.time.restPlain : words.time.restOf(rest.count)
  sheet.add(`<button class="more" data-old="tl|rest" data-key="old-tl|rest" aria-expanded="${isOpen}">${label}${CV}</button>`, isNarrow ? { x: 0, y: y - 11 } : { right: sheet.W - right, y: y - 11 })
  const lines = isOpen ? rest.kinds.map((kind) => ({ ...kind, say: words.time.byCount(words.time.by[kind.by], kind.count, words.time.len(kind.work)) })) : [{ ...rest, say: words.time.byCount(words.time.restSay, null, words.time.len(rest.work)) }]
  const first = isNarrow ? y + 20 : y
  lines.forEach((line, i) => {
    const at = first + i * 30
    sheet.lines.push(`<path class="hush t" d="M${x0} ${at}H${end}"/>${thread(line.sessions, axis, at, 5, true)}`)
    const wide = widthOf(line.say, 12, 400)
    const right = besideNow(paint, axis, wide)
    sheet.add(`<span class="m over">${line.say}</span>`, { right, y: at + 5 })
    if (isNarrow) sheet.free(sheet.W - right - wide - 6, at + 4, wide + 6, 18)
  })
  return first + (lines.length - 1) * 30 + 24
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

/** On a narrow page the bursts and what goes on now follow under the lines. */
export const below = (paint: Paint, bursts: readonly string[], live: readonly Session[]): string =>
  `${live.length ? `<div class="tl-chips">${live.map((one) => chip(paint, one)).join('')}</div>` : ''}${bursts.length ? `<div class="tl-cards">${bursts.join('')}</div>` : ''}`

// ---- The key ----

const swatch = (body: string): string => `<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true" fill="none" stroke="currentColor">${body}</svg>`
export interface Key {
  thick: number
  strands?: boolean
  rest?: boolean
  cuts: boolean
}
/** Only signs that are on the picture. */
export function key({ ctx, shown }: Paint, sessions: readonly Work[], { thick, strands = false, rest = false, cuts }: Key): string {
  const round = 'stroke-linecap="round"'
  const has = (test: (piece: Work['pieces'][number]) => boolean) => sessions.some((work) => work.pieces.some(test))
  const signs = [
    [swatch(`<path d="M7 8H27" stroke-width="${thick}" ${round}/>`), words.time.keyWork],
    strands && [swatch(`<path d="M6 12.500H28M11 3.500H23" stroke-width="${Math.min(7, thick)}" ${round}/>`), words.time.keyStrands],
    rest && [swatch(`<path d="M3 8H31" stroke-width="4" opacity=".45" ${round}/>`), words.time.keyRest],
    has((piece) => piece.running === true) && [`<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true"><path d="M7 8H24" stroke="var(--run)" stroke-width="${thick}" ${round}/><g transform="translate(26 8)">${ctx.theme.mote()}</g></svg>`, words.time.keyRuns],
    has((piece) => !piece.exact) && [swatch(`<path d="M8 8H26" stroke-width="${thick}" ${round}/><path d="M8 8H26" stroke="var(--bg)" stroke-width="${thick - 4}" ${round}/>`), words.time.keyAbout],
    cuts && [swatch('<path d="M8 1q3 3.5 0 7t0 7M26 1q3 3.5 0 7t0 7" stroke-width="1.5"/>'), words.time.keyCut],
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
