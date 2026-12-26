// One session: every turn is a solid piece, every wait a hollow one, and what happened stands on pins above.
import type { Span, TimelineDispatch } from '../../protocol.ts'
import { esc } from '../parts.ts'
import { words } from '../words.ts'
import { busy, straight, type Axis } from './axis.ts'
import { brief, dayName, dayOf, hm, ticks } from './clock.ts'
import { CHIP, chip, folds, liveOf, runner, type Paint } from './pieces.ts'
import { clip, lengthOf, merge, minus, MINUTE } from './scope.ts'
import { avatar, boxOf, colour, rope, sign, widthOf } from './sheet.ts'
import { strands, within, type Work } from './shown.ts'

const SIGNS = {
  out: '<path d="M3 2v12M3 3h9l-2.5 3L12 9H3"/>',
  ask: '<path d="M5.5 6a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2.9-1.2 1.8M8 13v.1"/>',
  back: '<path d="M3 8.5l3.5 3.5L13 4.5"/>',
  again: '<path d="M4 6h6a3 3 0 0 1 0 6H6M6.5 3.5L4 6l2.5 2.5"/>',
  closed: '<rect x="4" y="4" width="8" height="8" rx="1.5"/>',
  failed: '<path d="M4 4l8 8M12 4l-8 8"/>'
}
type Sign = keyof typeof SIGNS
const picture = (name: Sign): string => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIGNS[name]}</svg>`

interface Round {
  a: number
  b: number
  next: number | null
  given: TimelineDispatch | null
}
const TALL = 40
const ROUNDS = 12
/** Of the words above the line. */
const ROWS = 5
const SIGN = 18

/** Its record on this day; it is asked for anew with each drawing, because names and bots change. */
export const findSession = ({ whole }: Paint['shown'], id: string): Work | undefined => whole.find((work) => work.id === id)

/** From when to when it is drawn, and what that comes to. */
export function extentOf({ day }: Paint['shown'], { pieces, dispatches }: Work) {
  const runs = pieces.some((piece) => piece.running)
  const spans = merge(pieces.map(({ a, b }): Span => [a, b]))
  const today = dispatches.filter(({ out }) => out >= day.from)
  const first = Math.min(spans[0]?.[0] ?? Infinity, today[0]?.out ?? Infinity)
  const a = Number.isFinite(first) ? first : day.from
  /** It was handed work, and that is all anybody knows. */
  const isBlank = spans.length === 0
  const isOpen = isBlank && dispatches.some(({ back }) => back === null)
  const lastBack = Math.max(0, ...dispatches.map(({ back }) => (back !== null && back < day.to ? back : 0)))
  const b = runs || isOpen ? Math.min(day.now, day.to) : Math.max(spans.at(-1)?.[1] ?? 0, lastBack, a + MINUTE)
  const lost = clip(day.unknown, a, b)
  return { a, b, runs, isBlank, isOpen, spans, today, lost, works: lengthOf(spans), waits: isBlank ? 0 : lengthOf(minus([a, b], [...spans, ...lost])) }
}

export function drawSession(paint: Paint, work: Work): void {
  const { sheet, ctx, shown, canChange, isNarrow } = paint
  const { W } = sheet
  const { day } = shown
  const T = words.time
  sheet.el('--c', colour(ctx, work.bot).slice(4))
  const real = ctx.D.ses.find((one) => one.id === work.key)
  const jobs = work.dispatches
  const { a, b, runs, isBlank, isOpen, spans, today, lost, works, waits } = extentOf(shown, work)
  const isOlder = today.length < jobs.length
  // Questions to the owner, and to whoever handed the work out.
  const asks = [...work.asks, ...jobs.flatMap((job) => job.asks)].filter(([at]) => at >= a && at <= b).sort((x, y) => x[0] - y[0])
  const closings = jobs.flatMap(({ closed }) => (closed === undefined ? [] : [closed]))
  // Opened again later, it was not closed for good.
  const closed = !runs && closings.length ? Math.max(...closings) : null
  const isClosed = closed !== null && closed >= b - MINUTE && closed < day.to

  // ---- What it is, whose, and the sums ----
  const big = 48
  const { kind } = work
  sheet.add(`<span class="pic">${sign(ctx, { ...work, kind }, big)}</span>`, { x: 0, y: 6 })
  const from = (today[0] ?? jobs.at(-1))?.bot
  const owner = from ? shown.botLabel(from) : ''
  const sender = from ? T.sentBy(owner, `<b>${esc(owner)}</b>`) : isOlder ? T.sentEarlier : T.sentByNobody
  const left = big + 20
  const id = work.botId
  const face = `<button class="pic" data-tl="bot:${esc(id ?? '')}" data-key="tl-owner" aria-label="${esc(words.look(work.bot))}" title="${esc(words.look(work.bot))}">${avatar(ctx, work.bot, 36)}</button>`
  const days = dayOf(a) !== dayOf(b)
  const stamp = (time: number) => (days ? `${dayName(time)} ${hm(time)}` : hm(time))
  const number = (label: string, value: string, more: string) => `<div class="big"><span class="m">${label}</span><b>${value}</b><span class="m">${more}</span></div>`
  const story = [today.length > 1 && T.againTimes(today.length - 1), asks.length > 0 && T.askedTimes(asks.length)].filter(Boolean).join(words.comma) || (jobs.some(({ back }) => back === null) ? T.notBack : jobs.at(-1)?.ok && kind !== 'fail' ? T.inOneGo : '')
  const sums = sheet.add(
    `<div style="display:flex;flex-wrap:wrap;gap:8px ${isNarrow ? 24 : 40}px">${number(T.works, isBlank ? T.notKnown : T.len(works), isBlank ? '' : T.parts(spans.length))}${number(T.waitsFor, isBlank ? T.notKnown : T.len(waits), isBlank ? '' : T.share(Math.round((100 * waits) / Math.max(1, b - a))))}${number(T.fromTo(stamp(a), (runs || isOpen) && day.now < day.to ? T.now : stamp(b)), T.len(b - a), story)}</div>`,
    isNarrow ? { x: 0, y: 0, w: W } : { right: 0, y: 8 }
  )
  const head = sheet.add(
    `<div class="say"><b style="font-size:18px;line-height:24px;display:block;overflow-wrap:anywhere">${esc(work.name)}</b><div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:8px">${face}<span>${sender}</span><span class="pic" style="margin-left:14px">${boxOf(ctx, work.project ?? '', 58, false)}</span><b>${esc(work.project)}</b></div></div>`,
    { x: left, y: 8, w: isNarrow ? W - left : Math.min(560, W - sums.offsetWidth - 32) - left }
  )
  const under = Math.max(big + 4, head.offsetHeight + 8) + (isNarrow ? 14 : 4)
  if (isNarrow) sums.style.top = `${under}px`
  let down = isNarrow ? under + sums.offsetHeight + 10 : Math.max(78, under)
  const listed = canChange && real
  sheet.add(
    listed ? `<button class="link" data-tl="open:${esc(work.key)}" data-key="tl-open" style="font-size:13px;font-weight:600">${T.goTo}</button>` : `<span class="m">${real ? '' : T.goneSession}</span>`,
    { x: isNarrow ? 0 : left, y: down }
  )
  // The same session, in another project on the same day.
  const twin = shown.whole.find((one) => one.key === work.key && one.id !== work.id && one.projectId !== null)
  if (twin) sheet.add(`<button class="link" data-tl="session:${esc(twin.id)}" data-key="tl-twin" style="font-size:13px">${esc(T.alsoIn(twin.project!))}</button>`, { x: (isNarrow ? 0 : left) + 150, y: down })
  down += 36
  sheet.el('--queue', `${down}px`)
  down += 16

  // ---- The line ----
  const share = runs && real && !isNarrow ? 190 : isNarrow ? 8 : 100
  const [x0, x1] = [6, W - share]
  const holes = spans.slice(1).map(([p], i) => ({ a: spans[i]![1], b: p, work: 0 })).filter((hole) => hole.b - hole.a > 45 * MINUTE)
  const axis: Axis = holes.length ? busy([a, b], holes, x0, x1, 78) : straight([a, b], x0, x1)
  interface Pin { at: number; sign: Sign; say: string; x: number; wide: number; left: number; level: number }
  const pin = (at: number, name: Sign, say: string): Pin => ({ at, sign: name, say, x: 0, wide: 0, left: 0, level: 0 })
  const pins = [
    ...jobs.flatMap((job) => [
      ...(job.out >= a - 1 ? [pin(job.out, job.again || job !== jobs[0] ? 'again' : 'out', job.again || job !== jobs[0] ? T.again : T.out)] : []),
      ...(job.back !== null && job.back <= b + MINUTE && job.back >= a ? [pin(job.back, job.ok ? 'back' : 'failed', job.ok ? T.back : T.failedOne)] : [])
    ]),
    ...asks.map(([at, end]) => pin(at, 'ask', T.asked(end === null ? null : brief(end - at)))),
    ...(isClosed ? [pin(closed!, 'closed', T.closed)] : [])
  ].sort((p, q) => p.at - q.at)
  // From right to left they climb until they have room: no word lies on another, and no line runs through one.
  // Where a word has no such place only its sign stands, or not even that: the rounds below say it all.
  const placed: Pin[] = []
  const isFree = (one: Pin, level: number) =>
    placed.every((other) => {
      if (other.level < 0) return !(other.x > one.left + SIGN && other.x < one.left + one.wide)
      if (other.level === level) return other.left + other.wide < one.left - 6 || other.left > one.left + one.wide + 6
      // The line of the upper one comes down past the lower one. It may touch a sign, never a word.
      const [upper, lower] = other.level > level ? [other, one] : [one, other]
      return upper.x < lower.left + SIGN || upper.x > lower.left + lower.wide
    })
  for (const one of [...pins].reverse()) {
    one.x = Math.min(axis.X(one.at), x1)
    const wide = SIGN + 4 + widthOf(`${one.say} ${hm(one.at)}`, 13, 500) + 6
    one.level = -1
    for (const width of [wide, SIGN]) {
      one.wide = width
      one.left = Math.max(0, Math.min(one.x - 8, W - width))
      one.level = [...Array(ROWS).keys()].find((level) => isFree(one, level)) ?? -1
      if (one.level >= 0) break
    }
    placed.push(one)
  }
  const levels = Math.max(1, ...pins.map(({ level }) => level + 1))
  const y = down + levels * 28 + 20 + TALL / 2
  for (const one of pins) {
    const top = down + (levels - 1 - one.level) * 28
    const said = `${one.say} ${hm(one.at)}`
    if (one.level >= 0) sheet.add(one.wide === SIGN ? `<div class="cell pin" role="img" aria-label="${said}" title="${said}">${picture(one.sign)}</div>` : `<div class="cell pin">${picture(one.sign)}<span>${one.say}</span><i class="m">${hm(one.at)}</i></div>`, { x: one.left, y: top })
    sheet.back.push(`<path class="lead" d="M${one.x} ${one.level < 0 ? y - TALL / 2 - 14 : top + 21}V${y - TALL / 2 - 2}"/>`)
  }
  const write = (from: number, to: number, text: string, isInside: boolean) => {
    const wide = widthOf(text)
    if (wide > axis.X(to) - axis.X(from) + (isInside ? -6 : 8)) return
    sheet.add(`<span class="at${isInside ? ' m' : ''}" style="${isInside ? 'padding:0 3px;background:var(--bg)' : 'font-weight:600'}">${text}</span>`, { x: Math.max(wide / 2, (axis.X(from) + axis.X(to)) / 2), y: isInside ? y - 9 : y + TALL / 2 + 5 })
  }
  if (isBlank) {
    sheet.lines.push(`<path class="lost" d="M${axis.X(a) + 2} ${y}H${axis.X(b) - 2}"/>`)
    if (axis.X(b) - axis.X(a) > widthOf(T.blank)) sheet.add(`<span class="at m">${T.blank}</span>`, { x: (axis.X(a) + axis.X(b)) / 2, y: y + 5 })
  }
  for (const [p, q] of isBlank ? [] : minus([a, b], [...spans, ...lost])) {
    const [l, r] = [axis.X(p), axis.X(q)]
    if (q - p < 1000 || r - l < 6) continue
    sheet.lines.push(`<rect x="${l + 2}" y="${y - TALL / 2 + 5}" width="${r - l - 4}" height="${TALL - 10}" rx="${Math.min(12, (r - l - 4) / 2)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="3 4"/>`)
    write(p, q, T.waitedFor(brief(q - p)), true)
  }
  for (const [p, q] of isBlank ? [] : lost.flatMap((span) => minus(span, spans))) {
    sheet.lines.push(`<path class="lost" d="M${axis.X(p) + 2} ${y}H${axis.X(q) - 2}"/>`)
    if (axis.X(q) - axis.X(p) > widthOf(T.notSeen) + 12) sheet.add(`<span class="at m">${T.notSeen}</span>`, { x: (axis.X(p) + axis.X(q)) / 2, y: y + 5 })
  }
  for (const piece of merged(work)) {
    const l = axis.X(piece.a)
    const r = Math.max(l + 5, axis.X(piece.b))
    const tone = piece.runs ? '--run' : '--c'
    const rx = Math.min(10, (r - l) / 2)
    sheet.lines.push(piece.exact ? `<rect x="${l}" y="${y - TALL / 2}" width="${r - l}" height="${TALL}" rx="${rx}" fill="var(${tone})"/>` : `<rect x="${l + 1}" y="${y - TALL / 2 + 1}" width="${Math.max(3, r - l - 2)}" height="${TALL - 2}" rx="${rx}" fill="color-mix(in srgb,var(${tone}) 14%,var(--bg))" stroke="var(${tone})" stroke-width="2"/>`)
    const say = brief(piece.b - piece.a)
    write(piece.a, piece.b, piece.exact ? say : T.about(say), false)
  }
  if (runs) {
    const x = axis.X(day.now)
    sheet.lines.push(runner(paint, x, y))
    if (real && !isNarrow) sheet.add(chip(paint, liveOf(paint).find((one) => one.id === real.id) ?? real), { x: x + 20, y: y - CHIP / 2, w: 156 })
  }
  for (const { x, w } of axis.cuts) {
    const wave = (at: number) => `<path class="torn" d="M${at} ${y - 34}${Array.from({ length: 8 }, (_, i) => `q${i % 2 ? -3.5 : 3.5} 4.25 0 8.5`).join('')}"/>`
    sheet.lines.push(wave(x + 5), wave(x + w - 5))
  }
  for (const part of axis.parts) {
    if (part.pause) continue
    for (const t of ticks(part.a, part.b, axis.px, isNarrow ? 58 : 200)) {
      const x = axis.X(t)
      if (x < 17 || x > W - 18 || axis.cuts.some((cut) => x > cut.x - 20 && x < cut.x + cut.w + 20)) continue
      sheet.add(`<time class="h at">${hm(t)}</time>`, { x, y: y + TALL / 2 + 30 })
      sheet.back.push(`<path d="M${x} ${y + TALL / 2 + 24}v5" stroke="var(--muted)"/>`)
    }
  }
  sheet.add(`<div class="hit" role="img" tabindex="0" data-key="tl-line" aria-label="${esc(`${work.name}${words.colon}${isBlank ? T.titleSessionBlank : T.titleSession(T.len(works), T.len(waits))}`)}"></div>`, { x: x0, y: y - TALL / 2, w: x1 - x0, h: TALL }, { axis, sessions: [work], unknown: lost })

  // ---- Round by round, in words ----
  const rounds: Round[] = today.length
    ? today.map((job, i) => ({ given: job, a: job.out, b: job.back ?? today[i + 1]?.out ?? b, next: today[i + 1]?.out ?? null }))
    : spans.map(([p, q], i) => ({ given: null, a: p, b: q, next: spans[i + 1]?.[0] ?? null }))
  // The latest are there at once: one of them may still be open. The others are a number until somebody opens them.
  const hidden = ctx.h.isOpen('tl|rounds') ? 0 : Math.max(0, rounds.length - ROUNDS)
  const some = rounds.slice(hidden)
  const inside = (round: Round) => clip(spans, round.a - 5000, round.next === null ? b + MINUTE : round.next - 5000)
  const longest = Math.max(1, ...some.map((round) => lengthOf(inside(round))))
  const columns = isNarrow ? 1 : Math.min(4, Math.max(some.length, 1))
  const width = isNarrow ? W : W / columns - 44
  let at = y + TALL / 2 + 66
  if (rounds.length > ROUNDS) at = folds(paint, at - 8, [{ name: 'rounds', say: T.moreRounds(rounds.length - ROUNDS) }]) + 8
  for (let row = 0; row * columns < some.length; row++) {
    let high = 0
    some.slice(row * columns, (row + 1) * columns).forEach((round, i) => {
      const n = hidden + row * columns + i
      const time = lengthOf(inside(round))
      const asked = asks.filter(([when]) => when >= round.a && when < (round.next ?? Infinity))
      const isOn = (runs || isOpen) && round.next === null && (round.given === null || round.given.back === null)
      const by = round.given?.bot ? shown.botLabel(round.given.bot) : null
      const lines: [Sign, string][] = [
        round.given ? [round.given.again || n > 0 || isOlder ? 'again' : 'out', (round.given.again || n > 0 || isOlder ? T.saysAgain : T.saysOut)(hm(round.a), by)] : ['out', T.saysBegan(hm(round.a))],
        ...asked.map(([when, end]): [Sign, string] => ['ask', T.saysAsked(hm(when), end === null ? null : brief(end - when))]),
        ...(isOn ? [] : round.given && round.given.back === null ? [['ask', T.notBack] as [Sign, string]] : [[round.given && !round.given.ok ? 'failed' : 'back', (round.given ? (round.given.ok ? T.saysBack : T.saysFailed) : T.saysStopped)(hm(round.b))] as [Sign, string]]),
        ...(round.next === null && isClosed ? [['closed', T.saysClosed(hm(closed!))] as [Sign, string]] : [])
      ]
      const bar = Math.max(6, (width * time) / longest)
      sheet.add(
        `<div class="round"><span class="m">${T.round(n + 1)}</span><b${isOn ? ' style="color:var(--run)"' : ''}>${isBlank ? T.blank : isOn ? T.runsFor(brief(time)) : T.worked(time ? brief(time) : T.len(0))}</b><svg width="${Math.round(width)}" height="14" style="display:block;margin:4px 0 6px" aria-hidden="true">${isBlank ? '' : `<rect y="1" width="${bar.toFixed(1)}" height="12" rx="6" fill="var(${isOn ? '--run' : '--c'})"/>`}</svg>${lines.map(([name, say]) => `<div><span class="pic" style="color:var(--muted)">${picture(name)}</span>${esc(say)}</div>`).join('')}</div>`,
        { x: i * (width + 44), y: at, w: width }
      )
      high = Math.max(high, 17 + 27 + 24 + lines.length * 24)
      const missing = round.next === null ? 0 : lengthOf(clip(lost, round.b, round.next))
      const gap = round.next === null ? 0 : round.next - round.b
      // Hours nobody saw are no waiting, and neither is work it went on with after it had handed in.
      const waited = round.next === null || gap <= 0 ? 0 : lengthOf(minus([round.b, round.next], [...spans, ...lost]))
      const between = missing > gap / 2 ? T.notSeen : T.waitedFor(brief(waited)).replace(' ', '<br>')
      if ((waited > 0 || missing > gap / 2) && gap > 0 && !isNarrow && !isBlank) sheet.add(`<div class="m" style="text-align:center;line-height:15px">${between}</div>`, { x: i * (width + 44) + width, y: at + 26, w: 44 })
    })
    at += high + 26
  }

  // ---- What else this bot had going at the same time, on the same hours ----
  const near = id === null ? [] : within(shown.whole.filter((one) => one.key !== work.key && one.projectId !== null && one.botId === id), [a, b]).filter((one) => one.work >= MINUTE).sort((p, q) => p.pieces[0]!.a - q.pieces[0]!.a)
  const few = near.slice(0, Math.max(3, Math.floor((ctx.tall - at - 100) / 40)))
  if (few.length) {
    const say = sheet.add(`<p style="margin:0"><b>${esc(T.meanwhile(work.bot, near.length))}</b></p>`, { x: 0, y: at, w: W })
    at += say.offsetHeight + 10
    for (const one of few) {
      const ly = at + 26
      const [l, r] = [axis.X(one.pieces[0]!.a), axis.X(one.pieces.at(-1)!.b)]
      const long = T.len(one.work)
      const wide = 24 + widthOf(one.name, 13, 500) + 16 + widthOf(long, 12, 400)
      sheet.lines.push(`<g opacity=".62"><path class="rest" d="M${l} ${ly}H${r}"/>${rope(strands([one]), axis, ly, 10, 1)}</g>`)
      sheet.add(`<button class="cell" data-tl="session:${esc(one.id)}" data-key="n-${esc(one.id)}" aria-label="${esc(T.seeSession(one.name, long, one.pieces.length))}">${sign(ctx, one, 18)}<span>${esc(one.name)}</span><i class="m">${long}</i></button>`, { x: Math.max(0, Math.min(l - 2, W - wide)), y: ly - 27 })
      at += 40
    }
  }
  const box = (body: string) => `<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">${body}</svg>`
  const signs = [
    !isBlank && [box('<rect x="1" y="1" width="32" height="14" rx="6" fill="currentColor"/>'), T.keyWork],
    waits > 0 && [box('<rect x="1" y="3" width="32" height="10" rx="5" stroke-dasharray="3 4"/>'), T.keyWait],
    work.pieces.some((piece) => !piece.exact) && [box('<rect x="1" y="2" width="32" height="12" rx="6" stroke-width="2"/>'), T.keyAbout],
    axis.cuts.length > 0 && [box('<path d="M10 1q3 3.5 0 7t0 7M24 1q3 3.5 0 7t0 7"/>'), T.keyCutWait],
    (lost.length > 0 || isBlank) && [box('<path d="M1 8H33" stroke-width="2.5" stroke-dasharray="1 5"/>'), isBlank ? T.blank : T.notSeen],
    (isOlder || work.pieces.some((piece) => piece.a === day.from || piece.b === day.to)) && ['', T.otherDays]
  ].filter((one): one is [string, string] => Array.isArray(one))
  sheet.end(at + 4, `<div class="tl-key">${signs.map(([image, say]) => `<span>${image}${say}</span>`).join('')}</div>`)
}

/** Pieces that touch are one, apart from an estimate beside a certain one and what still runs. */
function merged(work: Work): { a: number; b: number; exact: boolean; runs: boolean }[] {
  const out: { a: number; b: number; exact: boolean; runs: boolean }[] = []
  for (const { a, b, exact, running = false } of work.pieces) {
    const last = out.at(-1)
    if (last && last.exact === exact && a <= last.b) {
      last.b = Math.max(last.b, b)
      last.runs ||= running
    } else out.push({ a, b, exact, runs: running })
  }
  return out
}
