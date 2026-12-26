// What is for the owner: the sentence on top, a row for each open item with the longest first, and folded what is left, what
// was answered, and what the owner took out.
import type { Span } from '../../protocol.ts'
import { esc, LOCK, ME } from '../parts.ts'
import { words, type Count } from '../words.ts'
import type { Axis } from './axis.ts'
import { dayName, hm, waited, whenOf } from './clock.ts'
import { avatar, widthOf } from './sheet.ts'
import { dayStart, folds, grid, ruler, RULER, viewEnd, type Paint } from './pieces.ts'
import { endedOf, waitingOf, withheldOf, workSince, type Ended, type Item, type Shown, type Waiting } from './shown.ts'

/** So many have a row; the others are a number. */
const ROWS = 5

/**
 * The hours that all of this is about: like the rows of the work they stay as they were when somebody zooms, and only the
 * lines are cut. Else the sentence and the rows would come and go under the wheel.
 */
const spanOf = ({ zoom, view, day }: Shown): Span => {
  const [from, to] = zoom ? [Math.min(zoom.rows[0], zoom.a), Math.max(zoom.rows[1], zoom.b)] : view
  return [from, Math.min(to, Math.max(from, day.now))]
}
export interface Queue extends Waiting {
  /** Those that may be named: each has a row. */
  open: Item[]
  /** Those that wait and have none: about a private project, or nobody can say about what. */
  rest: { private: number; unknown: number }
  /** All that waits and is not ignored: what stands on top. */
  count: number
  /** Of another moment than now, when others may have waited too of which nothing is known: then only of these can be spoken. */
  isPartly: boolean
  ended: Ended[]
}
/** `bot`: only this one's. Of a day that is over: as it was at its end. */
export function queueOf(shown: Shown, bot?: string | null): Queue {
  const waiting = waitingOf(shown, spanOf(shown), bot)
  const all = waiting.items.filter(({ isOpen }) => isOpen)
  const open = all.filter(({ hasTitle }) => hasTitle)
  // What the worker counts is of now.
  const held = isOfNow(shown) ? withheldOf(shown, bot) : { private: 0, unknown: 0 }
  const rest = { private: held.private, unknown: held.unknown + all.length - open.length }
  const isPartly = !isOfNow(shown) && shown.day.waiting.unsure === true
  return { ...waiting, open, rest, isPartly, count: open.length + rest.private + rest.unknown, ended: endedOf(shown, bot) }
}
/** Also hours that have not begun: there is only now to speak of. */
const isOfNow = (shown: Shown): boolean => shown.day.now < shown.day.to && spanOf(shown)[1] >= shown.day.now - 1
/** `count`: what Orca's own command says, for when the items could not be read. */
export interface Counted {
  count: Count
  isRead: boolean
  /** Sessions that stopped and need the owner now: no items, but "nothing for you" would be wrong with one. */
  stops: number
}
const median = (list: readonly number[]): number => {
  const sorted = [...list].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** The sentence, and one line under it. `isQuiet`: nothing is for the owner, or nobody knows. */
export function sentence(shown: Shown, { count: counted, isRead, stops }: Counted, bot?: string | null): { html: string; sub: string; isQuiet: boolean } {
  const T = words.time
  const { open, rest, count, isPartly } = queueOf(shown, bot)
  const [, end] = spanOf(shown)
  const isNow = isOfNow(shown)
  const when = end >= shown.day.to ? T.dayOver : T.atTime(hm(end))
  const [top] = open
  if (!top) {
    const say = (html: string, isQuiet: boolean) => ({ html, sub: '', isQuiet })
    if (count) return say(isNow ? T.onlyCount(`<em>${count}</em>`) : T.onlyCountThen(when, `<em>${count}</em>`, isPartly), false)
    if (!isRead) return say(T.itemsUnread(isNow && counted !== 0 ? counted : '?'), true)
    if (isNow && stops) return say(T.onlyStops(stops), false)
    return say(isNow ? words.glance.nothing : isPartly ? T.noneNamedThen(when) : T.nothingThen(when), true)
  }
  const long = `<em>${waited(top.long)}</em>`
  const [name, title] = [esc(shown.nameOf(top.bot)), esc(top.title)]
  const html = isNow ? T.waitedOn(name, long, title) : T.hadWaitedOn(when, name, long, title)
  const early = open.filter(({ since }) => since < dayStart(shown)).length
  const bots = new Map<string, number>()
  for (const { bot: whose } of open) bots.set(whose, (bots.get(whose) ?? 0) + 1)
  const [most] = [...bots].sort((x, y) => y[1] - x[1])
  // Of those without a row, or that nobody knows of, nobody can say these.
  const isAll = !isPartly && rest.private + rest.unknown === 0
  const sub = isAll ? [early > 0 && open.length > 1 && T.fromBefore(early, open.length, isNow), bot === undefined && bots.size > 1 && most![1] > 1 && T.hasMost(esc(most![0]), most![1])].filter(Boolean).join(words.gap) : ''
  return { html, sub, isQuiet: false }
}

/** Gives back how far down it reaches: 0 without anything to show. */
export function drawQueue(paint: Paint, axis: Axis, waiting: ReturnType<typeof queueOf>, bot?: string | null): number {
  const { sheet, ctx, shown, canChange, isNarrow } = paint
  const T = words.time
  const { open, ended, ignored, rest: held, count, isPartly } = waiting
  const isAll = bot === undefined
  const start = dayStart(shown)
  const isToday = shown.day.now < shown.day.to
  const high = isNarrow ? 58 : isAll ? 43 : 48
  const { x0 } = axis
  let y = 0

  const row = (item: Item, isFirst: boolean, isOut = false) => {
    const middle = isNarrow ? y + 45 : y + high / 2
    const since = `${item.since < start ? `${dayName(item.since)}${words.comma}` : ''}${hm(item.since)}`
    const about = isOut ? T.isIgnored : words.glance.since(since)
    const work = workSince(item, (time) => whenOf(time, start))
    const long = waited(item.long)
    const face = isAll ? `<span class="pic">${avatar(ctx, item.bot, 28)}</span>` : '<i class="dia"></i>'
    const hint = esc([item.title, shown.nameOf(item.bot), T.since(since, long, item.isOpen), work].filter(Boolean).join(words.comma))
    const inside = `${face}<span class="tq-t"><b>${esc(item.title)}</b><small>${isAll ? `<span>${esc(item.bot)}</span> · ` : ''}${about}</small></span>${isNarrow ? `<span class="tq-l"><strong>${long}</strong>${work && `<small>${work}</small>`}</span>` : ''}`
    if (isFirst) sheet.back.unshift(`<rect class="first" x="-10" y="${y}" width="${sheet.W + 20}" height="${high}" rx="7"/>`)
    const place = { x: 0, y, w: isNarrow ? sheet.W : x0 - 20, h: isNarrow ? 36 : high }
    const id = ctx.idOf(item.bot)
    sheet.add(canChange && id !== null ? `<button class="tq${isNarrow ? ' low' : ''}${isFirst ? ' is-first' : ''}${isOut ? ' gone' : ''}" data-tl="chat:${esc(id)}" data-link="${item.item}" data-key="i-${item.item}" title="${hint}">${inside}</button>` : `<div class="tq${isFirst ? ' is-first' : ''}" data-link="${item.item}" title="${hint}">${inside}</div>`, place)
    if (canChange) {
      const say = isOut ? T.restore : T.ignore
      const wide = Math.ceil(widthOf(say, 12, 400)) + 18
      // The words in the row give it that much room while it is there.
      sheet.el(isOut ? '--restore' : '--ignore', `${wide + 10}px`)
      const right = Math.ceil(Math.max(widthOf(long, 13, 660), work ? widthOf(work, 12, 400) : 0))
      sheet.add(`<button class="tq-x" data-tl="${isOut ? 'restore' : 'ignore'}:${item.item}:${item.mark}" data-key="w-${item.item}" aria-label="${esc((isOut ? T.restoreOne : T.ignoreOne)(item.title))}" title="${T.ignoreHint}">${say}</button>`, isNarrow ? { x: sheet.W - right - wide - 12, y: y + 20 } : { x: x0 - 20 - wide, y: y + high / 2 - 12 })
    }
    if (!isNarrow) sheet.add(`<div class="tl-tail"><strong>${long}</strong>${work && `<small>${work}</small>`}</div>`, { x: axis.x1 + 20, y: middle - (work ? 17 : 9), w: sheet.W - axis.x1 - 20 })
    // Its line, from when it began, or from the edge when that is not in view.
    const thick = isFirst ? 16 : 12
    const until = Math.min(viewEnd(shown), axis.b)
    sheet.back.push(`<path class="thin" d="M${axis.x0} ${middle}H${axis.X(until)}"/>`)
    if (item.since >= until || shown.view[0] >= shown.day.now) return void (y += high)
    const from = Math.max(axis.x0, axis.X(item.since))
    const to = Math.max(from + 6, axis.X(until))
    const isEarlier = item.since < axis.a
    sheet.lines.push(`<g${isOut ? ' opacity=".5"' : ''}><rect class="amber" x="${from}" y="${middle - thick / 2}" width="${to - from}" height="${thick}" rx="${Math.min(thick, to - from) / 2}"/>${isEarlier ? `<path class="chevron" d="M${from + 9} ${middle - 4}l-4 4l4 4"/>` : to - from > 14 ? `<circle class="start" cx="${from + 6}" cy="${middle}" r="4.5"/>` : ''}</g>`)
    y += high
  }
  const over = (one: Ended) => {
    const middle = isNarrow ? y + 30 : y + 17
    const long = waited(one.end - one.since)
    const said = T.overAt[one.by ?? 'nobody'](hm(one.end))
    sheet.add(`<div class="tq over" title="${esc(`${one.title}${words.comma}${one.bot}${words.comma}${long}${words.comma}${said}`)}">${isAll ? `<span class="pic">${avatar(ctx, one.bot, 22)}</span>` : '<i class="dia"></i>'}<span class="tq-t"><b>${esc(one.title)}</b></span><strong>${long}</strong></div>`, { x: 0, y, w: isNarrow ? sheet.W : x0 - 20, h: isNarrow ? 24 : 34 })
    if (!isNarrow) sheet.add(`<div class="tl-tail"><small>${said}</small></div>`, { x: axis.x1 + 20, y: middle - 9, w: sheet.W - axis.x1 - 20 })
    const [from, to] = [Math.max(axis.x0, axis.X(one.since)), axis.X(one.end)]
    if (one.end > axis.a && one.since < axis.b) sheet.lines.push(`<rect class="amber" x="${from}" y="${middle - 2}" width="${Math.max(4, to - from)}" height="4" rx="2"/>`)
    y += isNarrow ? 40 : 34
  }

  if (open.length) {
    const head = `<div class="th-you"><span class="pic">${ctx.theme.avatar(ME, { size: 29 })}</span><b>${isPartly ? T.named(open.length) : words.glance.forYou(count)}</b></div>`
    sheet.add(head, { x: 0, y: isNarrow ? 0 : 6 })
    if (isNarrow) y += 34
    const marks = ruler(paint, axis, y, { right: T.headWaited, days: true, isFirst: true })
    y += RULER
    const top = y - 12
    open.slice(0, ROWS).forEach((item, i) => row(item, i === 0))
    grid(paint, axis, marks, top, y, true)
  }
  const rest = open.slice(ROWS)
  const early = rest.filter(({ since }) => since < start).length
  const by = (who: Ended['by']) => ended.filter((one) => one.by === who)
  const [mine, closed, own, nobody] = [by('owner'), by('closed').length, by('bot').length, by(null).length]
  const split = [mine.length > 0 && T.median(waited(median(mine.map(({ since, end }) => end - since)))), closed > 0 && mine.length > 0 && T.closedByYou(closed), own > 0 && mine.length + closed > 0 && T.byBot(own, true), nobody > 0 && mine.length + closed + own > 0 && T.byNobody(nobody, true)].filter(Boolean).join(words.comma)
  y = folds(paint, y + 2, [
    ...(rest.length ? [{ name: 'items', say: words.glance.moreItems(rest.length), quiet: T.split(early, rest.length - early, isToday), cls: 'w' }] : []),
    ...(held.private ? [{ name: 'private', say: `${LOCK}${words.glance.onlyPrivate(held.private, open.length > 0)}`, hint: words.glance.onlyPrivateHint }] : []),
    ...(held.unknown ? [{ name: 'unknown', say: words.glance.cannotShow(held.unknown, open.length + held.private > 0), hint: words.glance.cannotShowHint }] : []),
    ...(ended.length ? [{ name: 'over', say: mine.length ? T.answered(mine.length, isToday) : closed ? T.closedByYou(closed) : own ? T.byBot(own, false) : T.byNobody(nobody, false), quiet: split }] : []),
    ...(ignored.length ? [{ name: 'ignored', say: T.ignoredSome(ignored.length) }] : [])
  ])
  if (ctx.h.isOpen('tl|items')) for (const item of rest) row(item, false)
  if (ctx.h.isOpen('tl|over')) for (const one of ended) over(one)
  if (ctx.h.isOpen('tl|ignored')) for (const item of ignored) row(item, false, true)
  return y > 2 ? y + 8 : 0
}
