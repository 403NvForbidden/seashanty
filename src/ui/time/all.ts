// All bots: what is for the owner, and under it on the same clock a line for each bot in each project. Who did nothing in a
// project is one folded line.
import { esc, LOCK, LOOSE } from '../parts.ts'
import type { Session } from '../graph.ts'
import { words } from '../words.ts'
import type { Axis } from './axis.ts'
import { whenOf } from './clock.ts'
import { MINUTE } from './scope.ts'
import { axisOf, bars, dayStart, folds, frameOf, gap, grid, headOfEnd, hmIn, isNowSeen, key, liveOf, ruler, RULER, thread, viewEnd, type Paint } from './pieces.ts'
import { drawQueue, queueOf } from './queue.ts'
import { avatar, base, boxOf, colour, sign, widthOf } from './sheet.ts'
import { chatsOf, countOf, inView, lastOf, rowsOf, workOf, type Item, type Row, type Work } from './shown.ts'

const THICK = 10
/** An item whose work stands still brings its bot a line, also without work today; not when that is longer ago. */
const STILL = 4 * 24 * 60 * MINUTE
type Line = Row['lines'][number]

/** The rows stay as they were before somebody zoomed; what stands at them is of the hours in view. */
function rowsIn({ ctx, shown }: Paint, live: readonly Session[], open: readonly Item[]): { rows: Row[]; scant: { bot: string; project: string }[] } {
  const every = rowsOf(shown.all)
  const isLive = (project: string, bot?: string) => live.some((one) => one.project === project && (bot === undefined || (one.bot ?? LOOSE) === bot))
  const rows = every
    .filter((row) => row.work >= MINUTE || isLive(row.project))
    .map((row) => ({ ...row, lines: row.lines.filter((line) => line.work > 0 || isLive(row.project, line.bot)) }))
  const add = (project: string, projectId: string, bot: string, botId: string | null) => {
    let row = rows.find((one) => one.project === project)
    if (!row) rows.push((row = { project, projectId, work: 0, sessions: [], lines: [] }))
    if (!row.lines.some((line) => line.bot === bot)) row.lines.push({ bot, botId, work: 0, sessions: [] })
  }
  for (const one of live) add(one.project, ctx.h.project(one.project)?.key ?? '', one.bot ?? LOOSE, ctx.idOf(one.bot ?? LOOSE))
  const there = new Set(ctx.D.ses.map(({ id }) => id))
  for (const { bot, links, since } of open) {
    for (const link of links) {
      const project = link.project === null ? null : shown.projectLabel(link.project)
      if (project !== null && since < dayStart(shown) && link.since < MINUTE && link.last !== null && link.last > shown.day.now - STILL && link.session !== null && there.has(link.session)) add(project, link.project!, bot, ctx.idOf(bot))
    }
  }
  // Under a minute in all of a project is no row, but it is work.
  const scant = every.flatMap((row) => (row.work > 0 && !rows.some(({ project }) => project === row.project) ? row.lines.filter(({ work }) => work > 0).map(({ bot }) => ({ bot, project: row.project })) : []))
  return { rows, scant }
}

export function drawAll(paint: Paint): void {
  const { sheet, ctx, shown, isNarrow } = paint
  const T = words.time
  const isToday = shown.window.isNow
  const isDay = shown.day.now < shown.day.to
  const live = liveOf(paint)
  const waiting = queueOf(shown)
  const start = dayStart(shown)
  const oldest = Math.min(...waiting.open.map(({ since }) => since))
  const axis = axisOf(paint, shown.scope.bursts, Number.isFinite(oldest) ? oldest : null)
  let y = drawQueue(paint, axis, waiting)
  sheet.el('--queue', `${y}px`)

  // ---- Projects ----
  const { x0, tail } = frameOf(paint)
  const { rows, scant } = rowsIn(paint, live, waiting.open)
  const seen = (sessions: readonly Work[]) => inView(shown, sessions)
  const projects = rows.filter((row) => seen(row.sessions).length > 0).length
  y += waiting.open.length ? 10 : 6
  sheet.add(`<h2 class="tl-h">${shown.scope.work ? `${T.len(shown.scope.work)} <small>${T.workIn(projects, shown.isPart)}</small>` : `<small>${T.nothing}</small>`}</h2>`, { x: 0, y })
  if (isNarrow) y += 28
  const marks = ruler(paint, axis, y, { right: headOfEnd(paint), days: false, isFirst: !waiting.open.length })
  y += RULER
  const top = y - 12
  const before = axis.parts.find(({ squeezed }) => squeezed === 'before')
  // What each did stands where the days before are above, or else under its name.
  const isBeside = before !== undefined && before.w > 130
  // Nothing is for the owner: then the work has the room.
  const high = isNarrow ? 48 : isBeside ? (waiting.open.length ? 33 : 40) : waiting.open.length ? 40 : 46
  const [trunk, faceX, nameX] = isNarrow ? [0, 0, 32] : x0 > 330 ? [160, 174, 206] : [134, 146, 178]
  let gaps = false
  rows.forEach((row, i) => {
    const project = esc(row.project)
    if (i) sheet.back.push(`<path class="rule" d="M0 ${y}H${sheet.W}"/>`)
    const box = boxOf(ctx, row.project, 38, isToday && !ctx.old)
    const sum = workOf(seen(row.sessions))
    const pressable = ctx.h.project(row.project) !== undefined
    const label = `<span class="pic">${box}</span><b>${project}</b>`
    const place = { x: 0, y: isNarrow ? y + 4 : y, w: isNarrow ? sheet.W : trunk - 6, h: isNarrow ? 32 : high }
    sheet.add(pressable ? `<button class="tp" data-proj="${project}" data-key="p-${project}" title="${project}">${label}</button>` : `<span class="tp" title="${project}">${label}</span>`, place).setAttribute('aria-label', `${row.project}${words.comma}${sum ? T.len(sum) : T.none}`)
    if (isNarrow) y += 36
    /** Where the line before this one is. */
    let above = 0
    row.lines.forEach((line, j) => {
      // The name of one that needs somebody is a second line at the end.
      const isTwo = !isNarrow && high < 40 && isNowSeen(paint) && live.some((one) => one.kind === 'stop' && one.project === row.project && (one.bot ?? LOOSE) === line.bot)
      const own = isTwo ? 40 : high
      const ly = y + own / 2 + (isNarrow ? 12 : 0)
      const mine = seen(line.sessions)
      gaps = lane(paint, axis, row, line, mine, { y, ly, high: own, isBeside, trunk, faceX, nameX, from: j ? above : ly, isFirst: j === 0, live, open: waiting.open, start, tail }) || gaps
      above = ly
      y += own
    })
    if (isNarrow) y += 6
  })
  grid(paint, axis, marks, top, y, false)

  // ---- Who did nothing in a project, private ones, the signs ----
  const worked = new Set(rows.flatMap((row) => row.lines.map((line) => line.bot)))
  const talked = new Map(chatsOf(shown, seen(shown.all)).mine.map((one) => [one.bot, one]))
  const others = [...new Set([...ctx.RAW.bots.map(({ name }) => name), ...talked.keys()])].filter((bot) => !worked.has(bot) && !shown.isSecret(bot))
  /** Those that did work on this day, but not in the hours in view. */
  const busy = new Set(shown.today.flatMap((work) => (work.projectId !== null ? [work.bot] : [])))
  // Work without a bot is no bot's: it goes by its project.
  const [loose, scantOnes] = [scant.filter(({ bot }) => bot === LOOSE).map(({ project }) => project), scant.filter(({ bot }) => bot !== LOOSE)]
  const little = [...new Set(scantOnes.map(({ bot }) => bot))]
  const idle = others.filter((bot) => !little.includes(bot))
  const [away, lazy] = [idle.filter((bot) => busy.has(bot)), idle.filter((bot) => !busy.has(bot))]
  if (idle.length || scant.length) {
    y = folds(paint, y + 4, [
      ...(little.length ? [{ name: 'scant', say: T.scantBots(little.length, shown.isPart), quiet: esc(scantOnes.map(({ bot, project }) => T.inProject(bot, project)).join(words.and)) }] : []),
      ...(loose.length ? [{ name: 'loose', say: T.scantLoose(shown.isPart), quiet: esc(loose.join(words.and)) }] : []),
      ...(away.length ? [{ name: 'away', say: T.awayBots(away.length), quiet: esc(away.join(words.and)) }] : []),
      ...(lazy.length ? [{ name: 'idle', say: T.restBots(lazy.length, isDay, rows.length > 0), quiet: esc(lazy.join(words.and)) }] : [])
    ])
    for (const [name, list] of [['scant', little], ['away', away], ['idle', lazy]] as const) {
      if (!ctx.h.isOpen(`tl|${name}`)) continue
      for (const bot of list) {
        const chat = talked.get(bot)
        const ly = y + 16
        face(paint, bot, ctx.idOf(bot), 24, isNarrow ? 0 : 16, ly, 'idle')
        sheet.add(`<button class="tn" data-tl="bot:${esc(ctx.idOf(bot) ?? '')}" data-key="t-${esc(bot)}">${esc(bot)}</button>`, { x: isNarrow ? 32 : 48, y: ly - 14, w: isNarrow ? 160 : x0 - 68, h: 28 })
        if (chat && !isNarrow) sheet.lines.push(`<g style="${colour(ctx, bot)}">${base(axis, before ? before.x + before.w : axis.x0, axis.X(viewEnd(shown)), ly, shown.unknown)}<g class="pale">${thread(chat.sessions, axis, ly, 6, false)}</g></g>`)
        const last = lastOf(shown, (work) => work.bot === bot && work.projectId !== null)
        const say = `<small>${last ? T.last(hmIn(shown, last)) : chat ? T.chatted(T.len(chat.work)) : T.didNothing}</small>`
        sheet.add(`<div class="tl-tail">${say}</div>`, isNarrow ? { right: 0, y: ly - 9 } : { x: tail, y: ly - 9 })
        y += 32
      }
    }
    if (loose.length && ctx.h.isOpen('tl|loose')) {
      for (const project of loose) {
        const last = lastOf(shown, (work) => work.bot === LOOSE && work.project === project)
        const label = `<span class="pic">${boxOf(ctx, project, 24, false)}</span><b>${esc(project)}</b>`
        const place = { x: isNarrow ? 0 : 16, y: y + 2, w: isNarrow ? 190 : x0 - 36, h: 28 }
        sheet.add(ctx.h.project(project) ? `<button class="tp few" data-proj="${esc(project)}" data-key="p-${esc(project)}" title="${esc(project)}">${label}</button>` : `<span class="tp few" title="${esc(project)}">${label}</span>`, place)
        if (last) sheet.add(`<div class="tl-tail"><small>${T.last(hmIn(shown, last))}</small></div>`, isNarrow ? { right: 0, y: y + 7 } : { x: tail, y: y + 7 })
        y += 32
      }
    }
  }
  sheet.end(y + 6, `<div class="tl-foot">${key(paint, seen(shown.all).filter(({ projectId }) => projectId !== null), { items: waiting.open.length > 0, gaps, night: axis.parts.some(({ squeezed }) => squeezed === 'night') })}${secrets(paint)}</div>`)
}

/** One bot in one project. Gives back whether something stands still on it. */
function lane(paint: Paint, axis: Axis, row: Row, line: Line, mine: readonly Work[], at: { y: number; ly: number; high: number; isBeside: boolean; trunk: number; faceX: number; nameX: number; from: number; isFirst: boolean; live: readonly Session[]; open: readonly Item[]; start: number; tail: number }): boolean {
  const { sheet, ctx, shown, isNarrow } = paint
  const T = words.time
  const { y, ly, high, faceX, nameX, trunk } = at
  const project = esc(row.project)
  const work = workOf(mine)
  const count = countOf(mine)
  const did = work ? T.did(T.len(work), count) : ''
  // Of the whole day: what is said of now or of today does not hang on the hours in view.
  const last = lastOf(shown, (one) => one.projectId === row.projectId && one.bot === line.bot)
  const end = axis.X(viewEnd(shown))
  const before = axis.parts.find(({ squeezed }) => squeezed === 'before')
  const left = before ? before.x + before.w : axis.x0
  const branch = isNarrow ? '' : at.isFirst ? `<path class="bus" d="M${trunk - 6} ${ly}H${faceX}"/>` : `<path class="bus" d="M${trunk} ${at.from}V${ly - 10}Q${trunk} ${ly} ${trunk + 10} ${ly}H${faceX}"/>`
  sheet.lines.push(`<g class="x" data-b="${esc(line.bot)}" data-p="${project}" style="${colour(ctx, line.bot)}">${branch}${base(axis, left, end, ly, shown.unknown)}${bars(paint, mine, axis, ly, THICK)}</g>`)

  // Its items whose work here stands still.
  const still = at.open.flatMap(({ bot, since, item, links }) => (bot === line.bot ? links.filter((link) => link.project === row.projectId && link.since < MINUTE && link.last !== null && last <= Math.max(since, link.last!)).map((link) => ({ item, since, last: link.last! })) : []))
  if (still.length) {
    const latest = Math.max(...still.map((one) => one.last))
    gap(paint, axis, Math.max(at.start, last, ...still.map(({ since }) => since)), viewEnd(shown), ly, T.noWorkSince(whenOf(latest, at.start)))
  }
  const links = [...new Set(at.open.flatMap(({ bot, item, links: to }) => (bot === line.bot && to.some((link) => link.project === row.projectId) ? [item] : [])))]
  const say = esc(T.lineOf(line.bot, row.project, work ? T.len(work) : T.none, count))
  const link = links.length ? ` data-link="${links.join(' ')}"` : ''

  face(paint, line.bot, line.botId, 24, faceX, isNarrow ? y + 12 : ly, row.project)
  const wide = axis.x0 - 14 - nameX
  // How it stands now.
  const here = at.live.filter((one) => one.project === row.project && (one.bot ?? LOOSE) === line.bot)
  const [stops, fails] = [here.filter(({ kind }) => kind === 'stop'), here.filter(({ kind }) => kind === 'fail')]
  const runs = here.find(({ kind }) => kind === 'run' || kind === 'fresh') ?? null
  const isSeen = isNowSeen(paint)
  const two = isSeen && stops.length > 0
  const flat = isNarrow && !at.isBeside && did && !two ? `<small>${T.len(work)} ·</small>` : ''
  const under = !at.isBeside && !isNarrow && did ? `<small>${widthOf(did, 12, 400) < wide ? did : T.len(work)}</small>` : ''
  sheet.add(`<button class="tn"${link} data-tl="bot:${esc(line.botId ?? '')}" data-bot="${esc(line.bot)}" data-key="n-${project}-${esc(line.bot)}" title="${esc(words.look(line.bot))}"><span>${esc(line.bot)}</span>${under}</button>`, { x: nameX, y: isNarrow ? y - 2 : y, w: (isNarrow ? sheet.W - (flat ? widthOf(T.len(work), 12, 400) + 96 : two ? 150 : 100) : axis.x0 - 14) - nameX, h: isNarrow ? 28 : high })
  if (at.isBeside && did) sheet.add(`<span class="m did">${did}</span>`, { x: axis.x0, y: ly - 9 })
  sheet.add(`<button class="hit" data-tl="bot:${esc(line.botId ?? '')}" data-menu="bot:${esc(line.bot)}" data-key="l-${project}-${esc(line.bot)}" aria-label="${say}" tabindex="0"></button>`, { x: left, y: ly - 12, w: axis.x1 - left, h: 24 }, { axis, sessions: mine, unknown: shown.unknown })

  const state = isSeen && stops.length
    ? `<button class="st stop" data-sid="${esc(stops[0]!.id)}" data-key="s-${esc(stops[0]!.id)}" title="${esc(stops.map((one) => ctx.h.tip(one)).join('\n'))}">${sign(ctx, stops[0]!, 15)}<span><b>${stops.length > 1 ? words.stopped(stops.length) : words.state.stop}</b><small>${esc(stops[0]!.name)}</small></span></button>`
    : isSeen && runs
      ? `<span class="st run">${sign(ctx, runs, 15)}<b>${words.state.run}</b></span>`
      : isSeen && fails.length
        ? `<span class="st" title="${esc(ctx.h.tip(fails[0]!))}">${sign(ctx, fails[0]!, 15)}<b>${words.state.fail}</b></span>`
        : `<small>${last ? T.last(hmIn(shown, last)) : T.noWorkYet(shown.day.now < shown.day.to)}</small>`
  sheet.add(`<div class="tl-tail${isNarrow ? ' flat' : ''}">${flat}${state}</div>`, isNarrow ? { right: 0, y: y + (two ? -5 : 3) } : { x: at.tail, y: ly - (two ? 17 : 9), w: sheet.W - at.tail })
  return still.length > 0
}

/** A bot's face at its line; a press shows its own page. `of`: whose line it is. */
export function face({ sheet, ctx, shown }: Paint, bot: string, id: string | null, size: number, x: number, y: number, of: string): void {
  const picture = avatar(ctx, bot, size)
  const say = esc(words.look(bot))
  const dot = !shown.isSecret(bot) && ctx.isUnread(id) ? `<i class="tl-dot" title="${words.time.unreadDot}"></i>` : ''
  sheet.add(`<button class="pic" data-tl="bot:${esc(id ?? '')}" data-bot="${esc(bot)}" data-key="f-${esc(of)}-${esc(bot)}" title="${say}" aria-label="${say}" tabindex="-1">${picture}${dot}</button>`, { x, y: y - size / 2 })
}

/** The page of a bot that is only for private projects. */
export function locked({ shown }: Paint, id: string | null, bot: string): string {
  const own = shown.secrets.find(({ key }) => key === id)
  return `<div class="fold"><span class="pic"><span class="tl-lock">${LOCK}</span></span><b>${esc(bot)}</b>${own ? `<span class="m">${words.time.privateSay(own.sessions)}</span>` : ''}</div>`
}
/** Private: a lock, a name and a number, and nothing else. */
export function secrets({ shown }: Paint): string {
  if (!shown.secrets.length) return ''
  return `<div class="secrets">${shown.secrets.map(({ name, sessions }) => `<span title="${words.time.privateSay(sessions)}">${LOCK}${esc(name)} ${sessions}</span>`).join('')}</div>`
}
