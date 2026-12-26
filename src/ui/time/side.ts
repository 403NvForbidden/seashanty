// The sidebar: one bot, the hours from top to bottom, and beside each burst of work a bracket with its words.
import type { Span, TimelineBurst } from '../../protocol.ts'
import { esc } from '../parts.ts'
import S from '../sides/base.ts'
import { words } from '../words.ts'
import { hm, NEAR, RANGES, ticks, waited, dayName } from './clock.ts'
import { locked } from './all.ts'
import { axisOf, liveOf, notes, runner, wordy, type Paint } from './pieces.ts'
import { BURST_GAP, clip, lengthOf, merge, scopeOf } from './scope.ts'
import { avatar, base, boxOf, CLOCK, colour, dashes, rope, sign, widthOf } from './sheet.ts'
import { chatsOf, inView, strands, tell, waitingOf, type Work } from './shown.ts'

/** Where the bot's line runs, its chats beside it, and the brackets. */
const [TX, CX, BX, TEXT] = [70, 89, 98, 112]
const THICK = 10
/** So many that need the owner have a line with their name. */
const STOPS = 4
const CUT = 34

interface Block {
  burst: TimelineBurst
  isChat: boolean
  /** The words of its sessions, on one line or two. */
  text: string
  lines: number
  hasJobs: boolean
  isShown: boolean
}
const highOf = ({ isChat, lines, hasJobs }: Block): number => 19 + (isChat ? 16 : 22 + lines * 16 + (hasJobs ? 16 : 0)) + 10

/** `project`: where the owner is, when that session belongs to no bot. */
export function drawSide(paint: Paint, id: string | null, project: string | null): void {
  const { sheet, ctx, shown, canChange } = paint
  const { W } = sheet
  const { day, range, window } = shown
  const T = words.time
  const bot = shown.botLabel(id)
  const mine = shown.all.filter((work) => work.botId === id && (id !== null || work.projectId === project))
  const seen = (list: readonly Work[]) => inView(shown, list)
  const work = mine.filter((one) => one.projectId !== null)
  const whole = shown.scopeFor(id)
  // Of the sessions of no bot only those of this project are here, so they are counted by themselves.
  const scope = id === null ? scopeOf(seen(work).map((one) => ({ ...one, bot: null, project: one.projectId })), work.flatMap((one) => one.dispatches), window.isNow && !shown.zoom ? day.now : null) : whole
  const live = liveOf(paint, bot).filter((one) => id !== null || (project !== null && one.project === shown.projectLabel(project)))
  sheet.el('--c', colour(ctx, bot).slice(4))

  // ---- The bot, its sum, what waits ----
  sheet.add(`<div class="sdx tl-top">${S.top(ctx, id === null ? '' : bot)}</div>`, { right: 0, y: 0, w: 80, h: 40 })
  if (shown.isSecret(bot)) {
    sheet.add(locked(paint, id, bot), { x: 14, y: 44, w: W - 28 })
    return sheet.end(100, '')
  }
  const face = avatar(ctx, bot, 68)
  sheet.add(id === null || shown.isGone(bot) ? `<span class="pic">${face}</span>` : `<button class="pic" data-full="${esc(bot)}" data-key="tl-face" aria-label="${esc(bot)}${words.comma}${words.fullPage}">${face}</button>`, { x: W / 2 - 34, y: 12 })
  if (ctx.isUnread(id)) sheet.add(canChange ? `<button class="tl-dot" data-tl="chat:${esc(id)}" data-key="tl-dot" aria-label="${T.unreadDot}" title="${T.unreadDot}"></button>` : '<i class="tl-dot"></i>', { x: W / 2 + 12, y: 10 })
  const isToday = window.isNow || day.now < day.to
  const when = NEAR[range] ? T.ranges[range] : isToday ? T.today : dayName(day.from)
  const step = (by: number, name: string, d: string, isOff: boolean) =>
    `<button class="tl-step" data-tl="day:${by}" data-key="tl-day${by}" aria-label="${name}" title="${name}" aria-disabled="${isOff}"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
  const sum = scope.work
  sheet.add(
    `<p class="tl-when">${step(-1, T.dayBefore, 'M9 3L4.5 7L9 11', day.first === null || day.day <= day.first)}<span>${shown.zoom ? T.fromTo(hm(shown.view[0]), hm(shown.view[1])) : day.detail === 'sums' ? when : range === 'work' ? T.sideWork(when) : T.sideIn(when)} <b>${day.detail === 'sums' ? '' : sum ? T.len(sum) : T.none}</b></span>${step(1, T.dayAfter, 'M5 3L9.5 7L5 11', isToday)}</p>`,
    { x: 0, y: 84, w: W }
  )
  const waiting = waitingOf(shown, [shown.view[0], Math.min(day.now, shown.view[1])], id)
  const count = id === null ? 0 : isToday ? waiting.last : waiting.most
  // Of today only what still waits: the longest of them stands first.
  if (count) sheet.add(`<p class="tl-waits" title="${esc(waiting.items[0]!.title)}">${CLOCK(14)}<span>${T.sideWaits(count, waited(waiting.items[0]!.long))}</span></p>`, { x: 0, y: 112, w: W })
  const top = 112 + (count ? 20 : 0)

  // ---- What stands under the hours ----
  const chats = chatsOf(shown, seen(mine), id)
  const about = notes(shown)
  const lines = [...about.matchAll(/>([^<]+)</g)].reduce((all, [, say]) => all + Math.ceil(widthOf(say!, 12, 400) / (W - 28)) * 18, 0)
  const rest = chats.rest.sessions.length ? `<p class="tl-rest">${chats.rest.count === null ? T.byCount(T.restSay, null, T.len(chats.rest.work)) : T.sideRest(chats.rest.count)}</p>` : ''
  const tabs = day.detail === 'sums' ? '' : `<div class="tabs" role="group" aria-label="${T.range}">${RANGES.map((one) => `<button data-tl="range:${one}" data-key="tl-${one}" aria-pressed="${!shown.zoom && range === one}" aria-label="${T.ranges[one]}">${T.rangesShort[one]}</button>`).join('')}</div>`
  // Those that need the owner by name, the others as signs at the end of the line.
  const stops = live.filter((one) => one.kind === 'stop')
  const calm = live.filter((one) => one.kind !== 'stop')
  const isMany = stops.length > STOPS
  const listed = stops.slice(0, isMany ? STOPS - 1 : STOPS)
  const more = (left: number, cls: string) => `<button class="${cls}" data-full="${id === null ? '' : esc(bot)}" data-key="${cls}" aria-label="${T.sideMore(left)}" title="${T.sideMore(left)}">+${left}</button>`
  const names = stops.length ? `<div class="sdx tl-stops">${listed.map((one) => S.dot(ctx, one, '', one.project)).join('')}${isMany ? more(stops.length - listed.length, 'tl-plus') : ''}</div>` : ''
  const under = `${names}${rest}${tabs}${about && `<div class="tl-key">${about}</div>`}`
  const ends = calm.length ? 52 : 8
  const bottom = Math.max(top + 230, ctx.tall - ends - (names ? Math.min(stops.length, STOPS) * 34 + 8 : 0) - (rest ? 24 : 0) - (tabs ? 58 : 0) - (lines ? lines + 12 : 0) - 14)

  if (day.detail === 'sums') {
    const sums = day.sums.filter((one) => one.bot === id && (one.project === null || shown.projectLabel(one.project) !== null)).sort((a, b) => b.work - a.work)
    sheet.add(`<p class="m" style="margin:0;text-align:center">${T.sumsHint}</p>`, { x: 14, y: top + 6, w: W - 28 })
    sums.forEach((one, i) => {
      const name = one.project === null ? T.ownChat : shown.projectLabel(one.project)!
      sheet.add(`<div class="tl-sum"><b>${esc(name)}</b><span>${T.len(one.work)}</span></div>`, { x: 14, y: top + 62 + i * 34, w: W - 28 })
    })
    if (!sums.length) sheet.add(`<p class="m" style="margin:0;text-align:center">${T.nothing}</p>`, { x: 14, y: top + 62, w: W - 28 })
    return sheet.end(top + 80 + sums.length * 34, about && `<div class="tl-key">${about}</div>`)
  }

  // ---- The hours ----
  const [y0, y1] = [top + 34, bottom]
  const axis = axisOf(paint, mine, scope.pauses, y0, y1, CUT, true)
  sheet.lines.push(`<path d="M${W / 2} ${top}C${W / 2} ${top + 20} ${TX} ${top + 4} ${TX} ${y0}" stroke="var(--c)" stroke-linecap="round" stroke-width="${sum ? 5 : 1.5}"/>`)
  sheet.lines.push(base(axis, y0, Math.min(y1, axis.X(Math.min(day.now, axis.b))), TX, shown.unknown, true))
  sheet.lines.push(rope(strands(seen(work)), axis, TX, THICK, 3, true))
  const beside = (list: readonly Work[], cls: string) => {
    const spans = merge(list.flatMap((one) => one.pieces.map(({ a, b }): Span => [a, b])))
    return `<path class="${cls}" stroke-width="5" d="${dashes(spans.map(([a, b]) => ({ a, b })), axis, 5, (a, b) => `M${CX} ${a}V${b}`) || 'M0 0'}"/>`
  }
  sheet.lines.push(beside(chats.rest.sessions, 'hush'), beside(chats.mine.flatMap((one) => one.sessions), 'own'))
  // What waits: a line beside the hours, wider when more waits.
  if (id !== null) {
    for (const { a, b, count: n } of waiting.steps) {
      const wide = 2 + (5 * n) / Math.max(waiting.most, 4)
      const [y, z] = [axis.X(a), axis.X(b)]
      if (n && b > axis.a && a < axis.b) sheet.lines.push(`<rect class="wait" x="${46 - wide / 2}" y="${y}" width="${wide}" height="${Math.max(1, z - y + 0.3)}"/>`)
    }
  }
  const taken: Span[] = []
  for (const { pause, x: y, w: high } of axis.cuts) {
    const wave = (at: number) => `<path class="torn" d="M${TX - 14} ${at}q3.5 -3.5 7 0t7 0t7 0t7 0t7 0"/>`
    sheet.lines.push(`<rect class="veil" x="${TX - 15}" y="${y + 5}" width="44" height="${high - 10}"/>${wave(y + 5)}${wave(y + high - 5)}`)
    const missing = lengthOf(clip(shown.unknown, pause.a, pause.b))
    const isLost = missing > (pause.b - pause.a) / 2
    const [long, title] = [T.len(pause.b - pause.a), `${T.cutTitle(hm(pause.a), hm(pause.b))}${isLost ? `${words.comma}${T.notSeenFor(T.len(missing))}` : ''}`]
    sheet.add(`<div class="tl-hour cut" title="${title}">${long.replace(/ (\d+ \S+)$/, '<br>$1')}</div>`, { x: 4, y: y + high / 2 - (window.isNow && pause.b >= day.now ? 20 : 13), w: 40 })
    taken.push([y - 4, y + high + 4])
  }
  const now = axis.X(day.now)
  const isNow = window.isNow && axis.a <= day.now && axis.b >= day.now
  if (isNow) {
    sheet.add(`<time class="tl-hour is-now">${hm(day.now)}</time>`, { x: 4, y: now - 7 })
    sheet.back.push(`<path class="noon" d="M42 ${now}H${BX}"/>`)
    taken.push([now - 14, now + 9])
  }
  for (const part of axis.parts) {
    if (part.pause) continue
    for (const t of ticks(part.a, part.b, axis.px, 30)) {
      const y = axis.X(t)
      if (taken.some(([a, b]) => y + 7 > a && y - 7 < b)) continue
      sheet.add(`<time class="tl-hour">${t === day.to && range === 'day' ? '24:00' : hm(t)}</time>`, { x: 4, y: y - 7 })
      sheet.lines.push(`<path d="M${TX - 19} ${y}h5" stroke="var(--muted)"/>`)
      taken.push([y - 7, y + 7])
    }
  }
  sheet.axis = axis
  const scale = sheet.add(`<div class="scale" data-key="tl-scale" role="slider" aria-orientation="vertical" tabindex="0" aria-label="${T.scale}" aria-valuemin="0" aria-valuemax="1440"></div>`, { x: 0, y: y0, w: 44, h: y1 - y0 })
  scale.setAttribute('aria-valuenow', String(Math.round(((axis.a + axis.b) / 2 - day.from) / 60_000)))
  scale.setAttribute('aria-valuetext', T.fromTo(hm(axis.a), hm(axis.b)))
  sheet.add(`<div class="hit" role="img" tabindex="0" data-key="tl-line" aria-label="${esc(`${bot}${words.colon}${T.len(sum)}`)}"></div>`, { x: TX - 22, y: y0, w: 44, h: y1 - y0 }, { axis, sessions: seen(mine), unknown: shown.unknown, upright: true })

  // ---- The bursts: those in projects, and of the chats what lies outside them ----
  const main = wordy(scope.work ? scope.bursts : [])
  const talks = chats.mine.flatMap((one) => one.sessions).map((one) => ({ ...one, bot: id, project: null, pieces: one.pieces.filter(({ a, b }) => !main.some((burst) => b > burst.a - BURST_GAP && a < burst.b + BURST_GAP)) }))
  const width = W - TEXT - 6
  const blocks = [...main.map((burst) => ({ burst, isChat: false })), ...wordy(scopeOf(talks, [], null).bursts).map((burst) => ({ burst, isChat: true }))]
    .filter(({ burst }) => burst.b > axis.a && burst.a < axis.b)
    .sort((x, z) => x.burst.a - z.burst.a)
    .map(({ burst, isChat }): Block => {
      const { count: n, names, more } = tell(burst, mine)
      const text = T.burstSessions(n, names, more && !names.at(-1)!.endsWith('…'))
      return { burst, isChat, text, lines: Math.min(2, Math.ceil(widthOf(text, 12, 400) / width)), hasJobs: burst.out + burst.back + burst.failed > 0, isShown: true }
    })
  // Too many for the height: first shorter words, then only the largest.
  const need = () => blocks.reduce((all, one) => all + (one.isShown ? highOf(one) : 0), 0)
  const room = y1 - y0 + 24
  if (need() > room) for (const one of blocks) one.lines = 1
  if (need() > room) for (const one of blocks) one.hasJobs = false
  for (const one of [...blocks].sort((x, z) => Number(z.isChat) - Number(x.isChat) || x.burst.work - z.burst.work)) if (need() > room) one.isShown = false
  const said = blocks.filter((one) => one.isShown)
  const middle = ({ burst }: Block) => (axis.X(burst.a) + axis.X(burst.b)) / 2
  const at = said.map((one) => middle(one) - highOf(one) / 2 + 5)
  for (let i = 0; i < at.length; i++) at[i] = Math.max(at[i]!, i ? at[i - 1]! + highOf(said[i - 1]!) : y0 - 12)
  for (let i = at.length - 1; i >= 0; i--) at[i] = Math.min(at[i]!, (i === at.length - 1 ? y1 + 22 : at[i + 1]!) - highOf(said[i]!))
  for (const one of blocks) {
    const { burst, isChat } = one
    const a = Math.min(axis.X(burst.a), axis.X(burst.b) - 4)
    const b = Math.max(axis.X(burst.b), a + 4)
    sheet.lines.push(`<path class="brace" d="M${BX - 5} ${a}H${BX}V${b}H${BX - 5}"/>`)
    const i = said.indexOf(one)
    if (i < 0) continue
    const { project: name } = tell(burst, mine)
    const long = T.len(burst.work)
    const body = isChat || name === null ? `<div>${T.withYou}</div>` : `<div class="p">${boxOf(ctx, name, 34, false)}<span>${esc(name)}</span></div><div class="w" style="-webkit-line-clamp:${one.lines}">${esc(one.text)}</div>${one.hasJobs ? `<div>${T.sideGiven(burst.out, burst.back, burst.failed)}</div>` : ''}`
    sheet.add(`<button class="tl-block" data-tl="zoom:${burst.a}:${burst.b}" data-key="z-${burst.a}" title="${T.zoomTo(hm(burst.a), hm(burst.b), long)}"><strong>${long}</strong><i>${T.fromTo(hm(burst.a), hm(burst.b))}</i>${body}</button>`, { x: TEXT, y: at[i]!, w: width })
    sheet.lines.push(`<path class="lead" d="M${BX} ${middle(one)}L${BX + 10} ${at[i]! + 10}"/>`)
  }
  if (!blocks.length && !seen(mine).some((one) => one.pieces.length)) sheet.add(`<p class="m" style="margin:0">${T.nothing}</p>`, { x: TEXT, y: (y0 + y1) / 2 - 9, w: width })

  // ---- What goes on now ----
  const places = Math.floor((W - 62) / 44)
  const some = calm.slice(0, calm.length > places ? places - 1 : places)
  some.forEach((one, i) => {
    const x = 58 + i * 44
    const middleX = x + 19
    sheet.add(`<button class="tl-end${ctx.here?.ses?.id === one.id ? ' me' : ''}" ${S.attrs(ctx, one)}>${sign(ctx, one, 25)}</button>`, { x, y: y1 + 14, w: 38, h: 38 })
    if (isNow) sheet.lines.push(`<path class="tl-to" data-k="${one.kind}" d="M${TX} ${now}C${TX} ${y1 + 12} ${middleX} ${y1 + 2} ${middleX} ${y1 + 14}"/>`)
  })
  const left = calm.length - some.length
  if (left) sheet.add(more(left, 'tl-more'), { x: 58 + some.length * 44, y: y1 + 14, w: 38, h: 38 })
  if (isNow && live.some(({ kind }) => kind === 'run' || kind === 'fresh')) sheet.lines.push(runner(paint, TX, now))
  sheet.end(y1 + ends, under)
}
