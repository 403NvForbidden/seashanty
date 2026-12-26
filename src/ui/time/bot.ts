// One bot: its face large, its projects, and in each a line for every session with its name on it.
import { esc, LOOSE } from '../parts.ts'
import type { Session } from '../graph.ts'
import { words } from '../words.ts'
import type { Axis } from './axis.ts'
import { MINUTE } from './scope.ts'
import { locked, secrets } from './all.ts'
import { axisOf, below, CARD, card, cards, CHIP, chip, ground, hush, key, liveOf, runner, thread, waitLine, wordy, type Paint } from './pieces.ts'
import { avatar, base, boxOf, colour, dashes, heightOf, middleOf, rope, sign, talk, widthOf } from './sheet.ts'
import { chatsOf, countOf, inView, rowsOf, strands, within, workOf, type Work } from './shown.ts'

const THICK = 13
const SIGN = 24
/** Between two sessions on one line. */
const APART = 18

interface Cell {
  /** One session, or all those under a minute, or those whose hours nobody knows. */
  works: Work[]
  kind: 'one' | 'tiny' | 'unknown'
  name: string
  long: string
  a: number
  b: number
  /** Where its name stands, and how wide it is. */
  at: number
  wide: number
  lane: number
}
const spanOf = (works: readonly Work[]): [number, number] => {
  const pieces = works.flatMap((work) => work.pieces)
  if (pieces.length) return [Math.min(...pieces.map(({ a }) => a)), Math.max(...pieces.map(({ b }) => b))]
  const given = works.flatMap((work) => work.dispatches)
  return [Math.min(...given.map(({ out }) => out)), Math.max(...given.map(({ out, back }) => back ?? out))]
}

/** Sessions one after another share a line when their names have room. */
function cellsOf(sessions: readonly Work[], axis: Axis): { cells: Cell[]; lanes: number } {
  const [timed, blank] = [sessions.filter((work) => work.pieces.length > 0), sessions.filter((work) => !work.pieces.length)]
  const tiny = timed.filter((work) => work.work < MINUTE)
  const named = timed.filter((work) => work.work >= MINUTE).sort((x, y) => x.pieces[0]!.a - y.pieces[0]!.a)
  const free: number[] = []
  const place = (works: Work[], kind: Cell['kind'], name: string, long: string): Cell => {
    const [from, to] = spanOf(works)
    const [a, b] = [axis.X(from), axis.X(to)]
    const wide = SIGN + widthOf(name, 13, kind === 'one' ? 600 : 400) + (long ? 8 + widthOf(long, 12, 400) : 0) + 2
    const at = nameAt(axis, a, b, wide)
    const [left, right] = [Math.min(a, at), Math.max(b, at + wide)]
    let lane = free.findIndex((end) => end + APART < left)
    if (lane < 0) lane = free.push(0) - 1
    free[lane] = right
    return { works, kind, name, long, a, b, at, wide, lane }
  }
  const cells = named.map((work) => place([work], 'one', work.name, words.time.len(work.work)))
  if (tiny.length) cells.push(place(tiny, 'tiny', words.time.tiny(tiny.length), ''))
  if (blank.length) cells.push(place(blank, 'unknown', words.time.noTimes(blank.length), ''))
  return { cells, lanes: free.length }
}
/** Between two cuts when the name fits there. Else the wavy lines stop for it. */
function nameAt(axis: Axis, a: number, b: number, wide: number): number {
  const open = axis.parts.filter((part) => !part.pause)
  const part = open.find(({ x, w }) => a >= x - 1 && a <= x + w) ?? open.find(({ x, w }) => b >= x && b <= x + w)
  const [from, to] = part && part.w - 10 >= wide ? [part.x + (part.x > axis.x0 ? 5 : 0), Math.min(part.x + part.w - 5, axis.x1)] : [axis.x0, axis.x1]
  return Math.max(from, Math.min(a - 2, to - wide))
}

export function drawBot(paint: Paint, id: string | null): void {
  const { sheet, ctx, shown, isNarrow, canChange } = paint
  const { W } = sheet
  const { h, theme } = ctx
  const bot = shown.botLabel(id)
  const mine = shown.all.filter((work) => work.botId === id && (work.projectId !== null || id !== null))
  const scope = shown.scopeFor(id)
  const live = liveOf(paint, bot)
  const work = mine.filter((one) => one.projectId !== null)

  // ---- Places ----
  const LEFT = isNarrow ? 0 : 200
  if (shown.isSecret(bot)) {
    sheet.add(locked(paint, id, bot), { x: isNarrow ? 0 : LEFT + 40, y: 8 })
    return sheet.end(Math.max(others(paint, id, bot, isNarrow ? 70 : 8, isNarrow ? W : LEFT), 80), '')
  }
  const BW = isNarrow ? 62 : 108
  const gx = isNarrow ? 0 : LEFT + 40
  const x0 = isNarrow ? 6 : gx + BW + 34
  const share = live.length && !isNarrow ? 196 : 0
  const x1 = W - 6 - share
  const cut = isNarrow ? 58 : 78
  const axis = axisOf(paint, mine, scope.pauses, x0, x1, cut)
  const list = wordy(scope.bursts)
  const seen = (sessions: readonly Work[]) => inView(shown, sessions)

  // ---- The bot itself, as large as on the map ----
  const F = isNarrow ? 56 : 128
  const working = seen(work)
  const sum = scope.work
  const [out, back, failed] = given(shown, id)
  const facts = [words.sessions(countOf(working)), out || back || failed ? words.time.given(out, back, failed) : ''].filter(Boolean)
  sheet.el('--c', colour(ctx, bot).slice(4))
  sheet.add(id !== null && canChange && !shown.isGone(bot) ? `<button class="pic" data-tl="chat:${esc(id)}" data-bot="${esc(bot)}" data-key="tl-face" aria-label="${esc(words.time.chatOf(bot))}" title="${words.openBot}">${avatar(ctx, bot, F)}</button>` : `<span class="pic">${avatar(ctx, bot, F)}</span>`, { x: isNarrow ? 0 : (LEFT - F) / 2, y: 2 })
  if (ctx.isUnread(id)) {
    const at = { x: isNarrow ? F - 18 : (LEFT + F) / 2 - 26, y: isNarrow ? 0 : 8 }
    sheet.add(canChange ? `<button class="tl-dot" data-tl="chat:${esc(id)}" data-key="tl-dot" aria-label="${words.time.unreadDot}" title="${words.time.unreadDot}"></button>` : `<i class="tl-dot" style="right:auto" title="${words.time.unreadDot}"></i>`, at)
  }
  const long = sum ? words.time.len(sum) : words.time.none
  if (isNarrow) sheet.add(`<div><b style="font-size:17px;line-height:23px">${esc(bot)}</b> <b>${long}</b><br><span class="m">${facts.join(words.comma)}</span></div>`, { x: F + 12, y: 8, w: W - F - 12 })
  else sheet.add(`<div class="who"><b style="font-size:20px;line-height:26px">${esc(bot)}</b><b style="font-size:16px;line-height:22px">${long}</b><span class="m">${facts.join('<br>')}</span></div>`, { x: 0, y: F + 8, w: LEFT })
  // ---- What waits, the bursts, the hours ----
  const lift = isNarrow ? F + 24 : 0
  sheet.shift(lift)
  const up = waitLine(paint, axis, { labelX: isNarrow ? 0 : LEFT + 40, bot: id })
  const hasCards = (list.length > 0 || shown.zoom !== null) && !isNarrow
  const brace = up + (hasCards ? CARD : isNarrow && list.length ? 18 : 0) + 14
  const top = brace + 6
  let y = top + 40

  // ---- Projects ----
  const rows = rowsOf(work).map(({ project, sessions }) => ({ project, sessions }))
  for (const one of live) if (!rows.some(({ project }) => project === one.project)) rows.push({ project: one.project, sessions: [] })
  // While somebody zooms in, every session stays on its line: names only get more room by it.
  const still = shown.zoom && shown.zoom.b - shown.zoom.a < shown.zoom.rows[1] - shown.zoom.rows[0] ? axisOf({ ...paint, shown: { ...shown, zoom: null, view: shown.zoom.rows } }, mine, scope.pauses, x0, x1, cut) : null
  const groups = rows.map((row) => {
    const { cells, lanes } = cellsOf(still ? row.sessions : [...seen(row.sessions), ...row.sessions.filter((one) => !one.pieces.length)], still ?? axis)
    return { ...row, cells, lanes: Math.max(1, lanes) }
  })
  const chats = chatsOf(shown, seen(mine), id)
  const talks = mine.some((one) => one.projectId === null)
  const room = ctx.tall - top - 40 - (talks ? 72 : 0) - 44 - groups.length * 14
  const pitch = Math.max(isNarrow ? 46 : 42, Math.min(58, room / Math.max(1, groups.reduce((all, one) => all + Math.max(one.lanes, 2.6), 0))))
  const trunk: number[] = []
  const ends: { y: number; session: Session }[] = []
  const now = axis.X(shown.day.now)
  for (const { project, sessions, cells, lanes } of groups) {
    const label = esc(project)
    const box = boxOf(ctx, project, BW, shown.window.isNow && !ctx.old)
    const high = heightOf(box)
    const inRow = seen(sessions)
    const about = [words.time.len(workOf(inRow)), words.sessions(inRow.length)]
    const first = isNarrow ? y + high + 4 : y
    const need = isNarrow ? high + 4 + lanes * pitch : Math.max(high + 62, lanes * pitch)
    const boxY = isNarrow ? y : Math.max(y, Math.min(y + need / 2 - (high + 56) / 2, y + 60))
    const boxMiddle = boxY + middleOf(box)
    sheet.add(`<span class="pic" data-p="${label}">${box}</span>`, { x: gx, y: boxY })
    if (isNarrow) sheet.add(`<div class="name" style="text-align:left" title="${label}"><b style="font-size:15px;line-height:20px">${label}</b><span class="m">${about.join(words.comma)}</span></div>`, { x: BW + 10, y: y + high / 2 - 19, w: W - BW - 10 })
    if (isNarrow) sheet.free(BW + 6, y + high / 2 - 20, Math.max(widthOf(project, 15), widthOf(about.join(words.comma), 12)) + 8, 40)
    else sheet.add(`<div class="who" title="${label}"><b class="line" style="font-size:15px;line-height:20px">${label}</b><span class="m">${about.join('<br>')}</span></div>`, { x: gx - 10, y: boxY + high + 2, w: BW + 20 })
    trunk.push(boxMiddle)
    const lineY = (lane: number) => first + lane * pitch + 31

    // Where each name stands with this zoom, and how much room it has.
    const placed = cells.flatMap((cell) => {
      if (!still) return [cell]
      const works = cell.kind === 'unknown' ? cell.works : within(cell.works, shown.view)
      if (!works.length) return []
      const [from, to] = spanOf(works)
      const [a, b] = [axis.X(from), axis.X(to)]
      const text = cell.kind === 'one' ? words.time.len(works[0]!.work) : ''
      const name = cell.kind === 'tiny' ? words.time.tiny(works.length) : cell.name
      return [{ ...cell, works, name, long: text, a, b, at: Math.max(x0, Math.min(a - 2, x1 - cell.wide)) }]
    })
    const roomFor = (cell: Cell) => Math.min(x1 + (share ? 0 : 6), ...placed.filter((one) => one !== cell && one.lane === cell.lane && one.at >= cell.at && one.a > cell.a).map((one) => Math.min(one.at, one.a) - 8)) - cell.at
    for (let lane = 0; lane < lanes; lane++) {
      if (placed.length && !placed.some((cell) => cell.lane === lane)) continue
      const ly = lineY(lane)
      const last = Math.max(x0 + 20, ...placed.filter((cell) => cell.lane === lane).map((cell) => cell.b))
      const from = isNarrow ? '' : `<path class="thin" d="${h.elbow(gx + BW - 4, boxMiddle, gx + BW + 14, x0 - 8, ly, 10)}"/>`
      sheet.lines.push(`<g style="opacity:.5">${from}${base(axis, isNarrow ? x0 : x0 - 8, Math.min(last, axis.x1), ly, shown.unknown)}</g>`)
    }
    for (const cell of placed) {
      const ly = lineY(cell.lane)
      const [one] = cell.works
      const kind = cell.kind === 'one' ? live.find((session) => session.id === one!.key)?.kind : undefined
      if (cell.kind === 'tiny') sheet.lines.push(rope(strands(cell.works), axis, ly, THICK - 3, 1))
      else if (cell.kind === 'unknown') sheet.lines.push(dashes(cell.works.flatMap((each) => each.dispatches).map(({ out: a, back: b }) => ({ a, b: b ?? shown.day.now })), axis, 3, (a, b) => `<path class="lost" d="M${a} ${ly}H${b}"/>`))
      // Between two turns it waits: a pale line, not a thick one.
      else sheet.lines.push(`${one!.pieces.length > 1 ? `<path class="rest" d="M${cell.a} ${ly}H${cell.b}"/>` : ''}${rope(strands(cell.works), axis, ly, THICK, 1)}`)
      const width = roomFor(cell)
      if (width > 40) {
        const text = cell.kind === 'one' ? { ...one!, kind: kind ?? 'done' } : null
        const html = text
          ? `<button class="cell" data-tl="session:${esc(one!.id)}" data-sid="${esc(one!.key)}" data-key="n-${esc(one!.id)}" title="${esc(words.time.seeSession(cell.name, cell.long, one!.pieces.length))}" tabindex="-1">${sign(ctx, text, 18)}<b>${esc(cell.name)}</b><i class="m">${cell.long}</i></button>`
          : `<span class="cell">${talk(ctx, 18)}<span class="m">${cell.name}</span></span>`
        sheet.add(html, { x: cell.at, y: ly - 28, ...(width < cell.wide ? { w: width } : {}) })
        sheet.clear.push([cell.at - 4, ly - 29, cell.at + Math.min(width, cell.wide) + 4, ly - 8])
      }
      const asks = { axis, sessions: cell.works, unknown: shown.unknown }
      const at = { x: Math.max(x0 - 6, cell.a - 6), y: ly - 9, w: Math.max(24, Math.min(cell.b, axis.x1) - Math.max(cell.a, x0) + 12), h: 24 }
      if (cell.kind === 'one') sheet.add(`<button class="hit" data-tl="session:${esc(one!.id)}" data-menu="sid:${esc(one!.key)}" data-key="h-${esc(one!.id)}" aria-label="${esc(words.time.seeSession(cell.name, cell.long, one!.pieces.length))}"></button>`, at, asks)
      else sheet.add(`<div class="hit" role="img" tabindex="0" data-key="h-${label}-${cell.kind}" aria-label="${cell.name}"></div>`, at, asks)
      if (kind) ends.push({ y: ly, session: live.find((session) => session.id === one!.key)! })
    }
    const loose = live.filter((one) => one.project === project && !ends.some(({ session }) => session === one))
    loose.forEach((session, i) => ends.push({ y: lineY(lanes - 1) + i * (CHIP + 4), session }))
    y = first + Math.max(isNarrow ? lanes * pitch : need, isNarrow ? 0 : boxY + high + 58 - y, 0) + 12
    if (loose.length > 1) y += (loose.length - 1) * (CHIP + 4)
  }

  // ---- Its own chat ----
  if (talks) {
    const ly = y + (isNarrow ? 34 : 18)
    const about = [words.time.len(chats.work), chats.asked === null ? '' : words.time.youSaid(chats.asked)].filter(Boolean)
    if (isNarrow) sheet.add(`<div style="white-space:nowrap"><b style="font-size:15px">${words.time.withYou}</b> <span class="m">${about.join(words.comma)}</span></div>`, { x: 0, y })
    if (isNarrow) sheet.free(0, y, widthOf(words.time.withYou + about.join(words.comma), 15) + 8, 22)
    else {
      sheet.add(`<span class="pic">${talk(ctx, 34)}</span>`, { x: gx + BW / 2 - 48, y: ly - 17 })
      sheet.add(`<div title="${about.join(words.comma)}" style="white-space:nowrap"><b>${words.time.withYou}</b><br><span class="m">${about[0]}</span></div>`, { x: gx + BW / 2 - 8, y: ly - 18 })
      trunk.push(ly)
    }
    // English has longer words for it: the line begins after them.
    const from = isNarrow ? x0 : Math.max(x0 - 8, gx + BW / 2 - 8 + widthOf(words.time.withYou) + 6)
    sheet.lines.push(`${base(axis, from, Math.min(axis.x1, axis.X(Math.min(shown.day.now, axis.b))), ly, shown.unknown)}${thread(chats.mine.flatMap((one) => one.sessions), axis, ly, 10, false)}`)
    sheet.add(`<div class="hit" role="img" tabindex="0" data-key="tl-chat" aria-label="${esc(words.time.withYouOf(bot, words.time.len(chats.work)))}"></div>`, { x: x0, y: ly - 12, w: axis.x1 - x0, h: 24 }, { axis, sessions: chats.mine.flatMap((one) => one.sessions), unknown: shown.unknown })
    y = hush(paint, axis, chats, { y: ly + (isNarrow ? 22 : 27), right: x0 - 10, x0 }) + 4
  }
  if (!mine.length && !live.length) {
    sheet.add(`<p class="m" style="margin:0">${words.time.nothing}</p>`, { x: isNarrow ? 0 : x0, y })
    y += 40
  }
  const bottom = y
  ground(paint, axis, top, bottom)
  cards(paint, axis, list, { top: up, brace, bottom, from: isNarrow ? 0 : LEFT + 40, to: W, withBot: false })
  if (axis.b >= shown.day.now && axis.a <= shown.day.now) {
    for (const { y: ly, session } of ends) {
      if (share) sheet.add(chip(paint, session), { x: now + 20, y: ly - CHIP / 2, w: 176 })
      if (share) sheet.lines.push(`<path class="bus" stroke-width="2.5" d="M${now} ${ly}H${now + 20}"/>`)
      if (session.kind === 'run' || session.kind === 'fresh') sheet.lines.push(runner(paint, now, ly))
    }
  }
  if (!isNarrow) {
    const middle = F / 2 + 2
    for (const ty of trunk) {
      const isChat = talks && ty === trunk.at(-1)
      sheet.lines.unshift(`<path class="bus" stroke-width="${theme.lines.trunk}" d="${h.elbow((LEFT + F) / 2 - 3, middle, LEFT + 12, gx + (isChat ? BW / 2 - 50 : 4), ty, theme.lines.radius)}"/>`)
    }
  }
  const end = others(paint, id, bot, isNarrow ? bottom + 14 : F + 118, isNarrow ? W : LEFT)
  sheet.end(Math.max(bottom, end) + 8, `${isNarrow ? below(paint, list.map((burst) => card(shown, burst, false)), live) : ''}${secretsHere(paint, id)}${key(paint, seen(mine), { thick: THICK - 2, rest: work.some((one) => one.pieces.length > 1), cuts: axis.cuts.length > 0 })}`)
}
/** What is private stands on the page of the bots, and where the sessions of no bot are. */
const secretsHere = (paint: Paint, id: string | null): string => (id === null ? `<div class="tl-foot">${secrets(paint)}</div>` : '')

/** Handed out by this bot in the hours in view, handed in to it, and failed. */
function given({ given: jobs, view }: Paint['shown'], id: string | null): [number, number, number] {
  const mine = jobs.filter((one) => one.bot === id && id !== null)
  const inside = (time: number | null) => time !== null && time >= view[0] - MINUTE && time <= view[1] + 2 * MINUTE
  return [mine.filter(({ out }) => inside(out)).length, mine.filter(({ back, ok }) => ok && inside(back)).length, mine.filter(({ back, ok }) => !ok && inside(back)).length]
}

/** The other bots, with their work of the same hours, to change to. Gives back how far down they reach. */
function others({ sheet, ctx, shown, isNarrow }: Paint, id: string | null, bot: string, y: number, width: number): number {
  const known = [...ctx.D.order, ...(shown.whole.some((work) => work.botId === null) || ctx.D.loose.length ? [LOOSE] : []), ...shown.day.bots.map((one) => shown.botLabel(one.id)).filter((name) => shown.isGone(name))]
  const list = [...new Set(known)]
    .filter((name) => name !== bot && !shown.isSecret(name))
    .map((name) => ({ name, id: name === LOOSE ? null : (ctx.idOf(name) ?? shown.day.bots.find((one) => shown.botLabel(one.id) === name)?.id ?? null) }))
    .map((one) => ({ ...one, work: shown.scopeFor(one.id).work }))
    .sort((x, z) => z.work - x.work)
  if (!list.length) return y
  sheet.add(`<p class="m" style="margin:0">${words.time.otherBots}</p>`, { x: 6, y })
  const columns = isNarrow ? Math.max(1, Math.floor(width / 260)) : 1
  const high = isNarrow ? 46 : 40
  list.forEach((one, i) => {
    const dot = ctx.isUnread(one.id) ? `<i class="tl-dot" title="${words.time.unreadDot}"></i>` : ''
    const name = esc(one.name)
    sheet.add(
      `<button data-tl="bot:${esc(one.id ?? '')}" data-bot="${name}" data-key="b-${name}" class="other"><span class="pic" style="position:relative">${avatar(ctx, one.name, 32)}${dot}</span><b>${name}</b><span class="m">${one.work ? words.time.len(one.work) : words.time.none}</span></button>`,
      { x: (i % columns) * (width / columns), y: y + 22 + Math.floor(i / columns) * high, w: width / columns - 4, h: high }
    )
  })
  return y + 26 + Math.ceil(list.length / columns) * high
}
