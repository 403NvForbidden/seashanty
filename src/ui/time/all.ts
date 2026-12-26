// All bots: a row for each project with a line for each bot that worked in it, the bursts of the day in
// words above, and below what the bots talked about with the owner. Who did nothing is one line.
import { esc, LOCK, LOOSE } from '../parts.ts'
import { words } from '../words.ts'
import { MINUTE } from './scope.ts'
import { axisOf, below, besideNow, CARD, card, cards, CHIP, chip, ground, hush, key, liveOf, runner, thread, waitLine, wordy, type Paint } from './pieces.ts'
import { avatar, base, boxOf, colour, CV, heightOf, middleOf, rope, secretBox, talk, widthOf } from './sheet.ts'
import { chatsOf, inView, rowsOf, strands, workOf, type Row, type Work } from './shown.ts'

const THICK = 13
type Line = Row['lines'][number]

/** The rows stay as they were before somebody zoomed; what stands at them is of the hours in view. */
function rowsIn({ ctx, shown }: Paint, live: ReturnType<typeof liveOf>): { rows: Row[]; brief: { project: string; work: number }[] } {
  const every = rowsOf(shown.all)
  const isLive = (project: string, bot?: string) => live.some((one) => one.project === project && (bot === undefined || (one.bot ?? LOOSE) === bot))
  const rows = every
    .filter((row) => row.work >= MINUTE || isLive(row.project))
    .map((row) => ({ ...row, lines: row.lines.filter((line) => line.work > 0 || isLive(row.project, line.bot)) }))
  for (const one of live) {
    const bot = one.bot ?? LOOSE
    let row = rows.find(({ project }) => project === one.project)
    if (!row) rows.push((row = { project: one.project, projectId: ctx.h.project(one.project)?.key ?? '', work: 0, sessions: [], lines: [] }))
    if (!row.lines.some((line) => line.bot === bot)) row.lines.push({ bot, botId: ctx.idOf(bot), work: 0, sessions: [] })
  }
  return { rows, brief: every.filter((row) => row.work > 0 && !rows.some(({ project }) => project === row.project)).map(({ project, work }) => ({ project, work })) }
}

export function drawAll(paint: Paint): void {
  const { sheet, ctx, shown, isNarrow } = paint
  const { W } = sheet
  const { D, RAW } = ctx
  /** For the sums at the right: English says the same with longer words. */
  const SUM = words.lang === 'en' ? 126 : 104
  const live = liveOf(paint)
  const seen = (sessions: readonly Work[]) => inView(shown, sessions)
  const { rows, brief } = rowsIn(paint, live)
  const openIdle = ctx.h.isOpen('tl|idle')
  const secret = (bot: string) => shown.isSecret(bot)
  const idle = D.edges.filter((edge) => !ctx.h.project(edge.p)?.private && !secret(edge.b) && !rows.some((row) => row.project === edge.p && row.lines.some((line) => line.bot === edge.b)))
  if (openIdle) {
    for (const { p, b } of idle) {
      let row = rows.find(({ project }) => project === p)
      if (!row) rows.push((row = { project: p, projectId: ctx.h.project(p)?.key ?? '', work: 0, sessions: [], lines: [] }))
      row.lines.push({ bot: b, botId: ctx.idOf(b), work: 0, sessions: [] })
    }
  }
  const lines = rows.flatMap((row) => row.lines)

  // ---- Places ----
  const BW = isNarrow ? 62 : 104
  const boxes = rows.map((row) => boxOf(ctx, row.project, BW, shown.window.isNow && !ctx.old))
  const nameW = isNarrow ? 0 : Math.max(96, Math.min(190, Math.max(0, ...rows.map((row) => widthOf(row.project, 16) + 4))))
  const cx = nameW + 12 + BW / 2
  const faceX = isNarrow ? 0 : cx + BW / 2 + 22
  const x0 = isNarrow ? 34 : faceX + 48
  const share = live.length && !isNarrow && shown.window.isNow && (!shown.zoom || shown.zoom.b >= shown.day.now - 1 || shown.zoom.rows[1] - shown.zoom.rows[0] > shown.zoom.b - shown.zoom.a) ? 190 : 0
  const x1 = isNarrow ? W - 6 : W - SUM - 8 - share
  const axis = axisOf(paint, shown.all, shown.scope.pauses, x0, x1, isNarrow ? 58 : 78)
  const list = wordy(shown.scope.bursts)
  const up = waitLine(paint, axis, { labelX: 0 })
  const hasCards = (list.length > 0 || shown.zoom !== null) && !isNarrow
  const brace = up + (hasCards ? CARD : isNarrow && list.length ? 18 : 0) + 14
  const top = brace + 6
  let y = top + 40

  // ---- Projects ----
  const chipsOf = (row: Row, line: Line) => live.filter((one) => one.project === row.project && (one.bot ?? LOOSE) === line.bot)
  const pitch = isNarrow ? 48 : Math.max(45, Math.min(shown.zoom && shown.zoom.a === shown.zoom.rows[0] && shown.zoom.b === shown.zoom.rows[1] ? 60 : 51, (ctx.tall - 420 - rows.length * 8) / Math.max(1, lines.length)))
  const ends: { y: number; bot: string; chips: ReturnType<typeof liveOf> }[] = []
  rows.forEach((row, i) => {
    const project = esc(row.project)
    const inRow = seen(row.sessions)
    const work = workOf(inRow)
    const sum = work ? words.time.len(work) : words.time.none
    const box = boxes[i]!
    const high = heightOf(box)
    // Side by side they reach up to where the words are on a narrow page, and four of them into the line above on a wide one.
    const isHigh = row.lines.map((line) => strands(line.sessions).length > (isNarrow ? 1 : 3))
    const high4 = isNarrow ? 0 : 8
    const tall = row.lines.map((line, j) => {
      const forChips = isNarrow ? 0 : chipsOf(row, line).length * (CHIP + 4) + 4
      return isHigh[j] ? Math.max(pitch + 14, isNarrow ? 0 : 66, forChips + 2 * high4) : Math.max(pitch, forChips)
    })
    const used = tall.reduce((all, one) => all + one, 0)
    const need = isNarrow ? high + 8 + used : Math.max(high + 4, used)
    const middle = y + need / 2
    const boxY = isNarrow ? y : middle - high / 2
    const pressable = ctx.h.project(row.project) ? `<button class="pic" data-proj="${project}" data-key="p-${project}">${box}</button>` : `<span class="pic">${box}</span>`
    // Not in the text of it: the picture is kept while the sum changes.
    const place = isNarrow ? { x: 0, y } : { x: cx - BW / 2, y: boxY }
    sheet.add(pressable, place).setAttribute('aria-label', `${row.project}${words.comma}${sum}`)
    if (isNarrow) {
      const room = W - BW - 10
      sheet.add(`<div class="name" style="text-align:left" title="${project}"><b style="font-size:15px;line-height:20px">${project}</b><span class="m">${sum}</span></div>`, { x: BW + 10, y: y + high / 2 - 19, w: room })
      sheet.free(BW + 6, y + high / 2 - 20, Math.min(room, Math.max(widthOf(row.project, 15), widthOf(sum, 12))) + 8, 40)
    } else {
      sheet.add(`<div class="name" title="${project}"><b style="font-size:16px;line-height:21px">${project}</b><span class="m">${sum}</span></div>`, { x: 0, y: middle - 19, w: nameW })
    }
    let at = isNarrow ? y + high + 8 : middle - used / 2
    row.lines.forEach((line, j) => {
      const ly = at + tall[j]! / 2 + (isNarrow ? (isHigh[j] ? 10 : 6) : isHigh[j] ? high4 : 0)
      at += tall[j]!
      const mine = seen(line.sessions)
      const count = mine.length
      const length = workOf(mine)
      const worked = length ? words.time.len(length) : words.time.none
      const many = strands(mine)
      const to = Math.min(axis.x1, axis.X(Math.min(shown.day.now, axis.b)))
      const bus = isNarrow ? '' : `<path class="bus" stroke-width="${line.work ? 5 : 1.5}" d="${curve(cx + BW * 0.36, boxY + middleOf(box) + Math.max(-high * 0.2, Math.min(high * 0.2, (ly - middle) * 0.25)), faceX, ly)}"/>`
      sheet.lines.push(`<g class="x" data-b="${esc(line.bot)}" data-p="${project}" style="${colour(ctx, line.bot)}">${bus}${base(axis, isNarrow ? x0 : faceX + 30, to, ly, shown.unknown)}${rope(many, axis, ly, THICK, isNarrow ? 3 : 4)}</g>`)
      face(paint, line.bot, line.botId, isNarrow ? 26 : 34, isNarrow ? 0 : faceX, ly, row.project)
      const say = esc(words.time.lineOf(line.bot, row.project, worked, count))
      if (isNarrow) {
        const facts = count ? `${words.comma}${words.time.sessionsAtOnce(count, many.length)}` : ''
        const wide = widthOf(worked + facts, 12) + 8
        const right = besideNow(paint, axis, wide)
        sheet.add(`<span class="m over"><b style="color:var(--ink)">${worked}</b>${facts}</span>`, { right, y: ly - (isHigh[j] ? 39 : 25) })
        sheet.free(W - right - wide, ly - (isHigh[j] ? 40 : 26), wide, 18)
      }
      else sheet.add(`<div class="sum"><b>${worked}</b>${count ? `<i class="m">${words.time.sessionsAtOnce(count, many.length)}</i>` : ''}</div>`, { right: 0, y: ly - (count ? 19 : 10), w: SUM })
      sheet.add(`<button class="hit" data-tl="bot:${esc(line.botId ?? '')}" data-menu="bot:${esc(line.bot)}" data-key="l-${project}-${esc(line.bot)}" aria-label="${say}"></button>`, { x: x0, y: ly - 20, w: axis.x1 - x0, h: 40 }, { axis, sessions: mine, unknown: shown.unknown })
      const chips = chipsOf(row, line)
      if (chips.length && !isNarrow) ends.push({ y: ly, bot: line.bot, chips })
    })
    y += need + (isNarrow ? 14 : 8)
  })
  if (!rows.length) {
    sheet.add(`<p class="m" style="margin:0">${words.time.nothing}</p>`, { x: x0, y })
    y += 30
  }

  // ---- What the bots talked about with the owner ----
  const chats = chatsOf(shown, seen(shown.all))
  // The lines stay, like the rows.
  const talks = chatsOf(shown, shown.all).mine.map((line) => chats.mine.find(({ botId }) => botId === line.botId) ?? { ...line, sessions: [], work: 0 })
  if (talks.length || chats.rest.sessions.length || chats.rest.count) {
    const step = isNarrow ? 30 : 21
    const first = y + (isNarrow ? 34 : 14)
    const middle = first + ((Math.max(1, talks.length) - 1) * step) / 2
    const end = Math.min(axis.x1, axis.X(Math.min(shown.day.now, axis.b)))
    const about = [words.time.len(chats.work), chats.asked === null ? '' : words.time.youSaid(chats.asked)].filter(Boolean)
    if (isNarrow) sheet.add(`<div style="white-space:nowrap"><b style="font-size:15px">${words.time.withYou}</b> <span class="m">${about.join(words.comma)}</span></div>`, { x: 0, y })
    if (isNarrow) sheet.free(0, y, widthOf(words.time.withYou + about.join(words.comma), 15) + 8, 22)
    else {
      sheet.add(`<div class="name"><b style="font-size:15px">${words.time.withYou}</b><span class="m">${about.join('<br>')}</span></div>`, { x: 0, y: middle - 27, w: nameW })
      sheet.add(`<span class="pic">${talk(ctx, 40)}</span>`, { x: cx - 20, y: middle - 20 })
    }
    talks.forEach((line, i) => {
      const ly = first + i * step
      const from = isNarrow ? '' : `<path class="thin" d="M${cx + 22} ${middle}C${cx + 44} ${middle} ${cx + 40} ${ly} ${faceX + 8} ${ly}H${faceX + 30}"/>`
      sheet.lines.push(`<g class="x" data-b="${esc(line.bot)}" style="${colour(ctx, line.bot)}">${from}${base(axis, isNarrow ? x0 : faceX + 30, end, ly, shown.unknown)}${thread(line.sessions, axis, ly, 9, false)}</g>`)
      face(paint, line.bot, line.botId, 20, isNarrow ? 3 : faceX + 7, ly, words.time.withYou)
      if (!isNarrow) sheet.add(`<span class="m" style="text-align:right">${words.time.len(line.work)}</span>`, { right: 0, y: ly - 9, w: 104 })
      sheet.add(`<button class="hit" data-tl="bot:${esc(line.botId ?? '')}" data-menu="bot:${esc(line.bot)}" data-key="t-${esc(line.bot)}" aria-label="${esc(words.time.withYouOf(line.bot, words.time.len(line.work)))}"></button>`, { x: x0, y: ly - 10, w: axis.x1 - x0, h: 20 }, { axis, sessions: line.sessions, unknown: shown.unknown })
    })
    y = hush(paint, axis, chats, { y: first + Math.max(1, talks.length) * step + 2, right: cx + BW / 2 - 6, x0 }) + 4
  }

  const bottom = y
  ground(paint, axis, top, bottom)
  cards(paint, axis, list, { top: up, brace, bottom, from: 0, to: W, withBot: true })
  // What goes on: right after now, as on the map.
  if (axis.b >= shown.day.now) {
    const x = axis.X(shown.day.now)
    for (const { y: ly, bot, chips } of ends) {
      chips.forEach((one, i) => {
        const cy = ly + (i - (chips.length - 1) / 2) * (CHIP + 4)
        if (share) sheet.add(chip(paint, one), { x: x + 26, y: cy - CHIP / 2, w: 170 })
        if (share) sheet.lines.push(`<path style="${colour(ctx, bot)}" class="bus" stroke-width="2.5" d="M${x} ${ly}C${x + 14} ${ly} ${x + 10} ${cy} ${x + 26} ${cy}"/>`)
      })
      if (chips.some(({ kind }) => kind === 'run' || kind === 'fresh')) sheet.lines.push(runner(paint, x, ly))
    }
  }

  // ---- Under it: bursts as a list where there is no room above, who did nothing, private ones, the key ----
  const worked = new Set(rows.flatMap((row) => row.lines.filter((line) => line.work >= MINUTE).map((line) => line.bot)))
  const lazy = RAW.bots.filter(({ name }) => !worked.has(name) && !secret(name)).map(({ name }) => name)
  const quiet = [...RAW.projects.filter((project) => !project.private && !rows.some((row) => row.project === project.name) && !brief.some((one) => one.project === project.name)).map(({ name }) => name), ...brief.map(({ project }) => words.time.justUnder(project))]
  const say = `${lazy.map((bot) => `<span class="pic">${avatar(ctx, bot, 28)}</span>`).join('')}${lazy.length ? `<b>${words.time.idle(lazy.length)}</b>` : RAW.bots.length ? `<b>${words.time.idleNone}</b>` : ''}${quiet.length ? `<span class="m">${esc(words.time.quiet(quiet.join(words.and)))}</span>` : ''}`
  const fold = lazy.length || quiet.length ? (idle.length || openIdle ? `<button class="fold" data-old="tl|idle" data-key="old-tl|idle" aria-expanded="${openIdle}">${say}${CV}</button>` : `<div class="fold">${say}</div>`) : ''
  sheet.end(bottom + 6, `${isNarrow ? below(paint, list.map((burst) => card(shown, burst, true)), live) : ''}<div class="tl-foot">${fold}${secrets(paint)}</div>${key(paint, seen(shown.all), { thick: THICK, strands: true, cuts: axis.cuts.length > 0 })}`)
}

const curve = (x: number, y: number, to: number, ly: number): string => `M${x} ${y}C${x + 34} ${y} ${to - 26} ${ly} ${to + 4} ${ly}`

/** A bot's face at its line; a press shows its own page. `of`: whose line it is. */
export function face({ sheet, ctx, shown }: Paint, bot: string, id: string | null, size: number, x: number, y: number, of: string): void {
  const picture = avatar(ctx, bot, size)
  const say = esc(words.look(bot))
  const dot = !shown.isSecret(bot) && ctx.isUnread(id) && size > 24 ? `<i class="tl-dot" title="${words.time.unreadDot}"></i>` : ''
  sheet.add(`<button class="pic" data-tl="bot:${esc(id ?? '')}" data-bot="${esc(bot)}" data-key="f-${esc(of)}-${esc(bot)}" title="${say}" aria-label="${say}" tabindex="-1">${picture}${dot}</button>`, { x, y: y - size / 2 })
}

/** The page of a bot that is only for private projects. */
export function locked({ shown }: Paint, id: string | null, bot: string): string {
  const own = shown.secrets.find(({ key }) => key === id)
  return `<div class="fold"><span class="pic"><span class="tl-lock">${LOCK}</span></span><b>${esc(bot)}</b>${own ? `<span class="m">${words.time.privateSay(own.sessions)}</span>` : ''}</div>`
}
/** Private: a lock, a name and a number, and nothing else. */
export function secrets({ ctx, shown }: Paint): string {
  if (!shown.secrets.length) return ''
  return `<div class="secrets">${shown.secrets.map(({ of, name, sessions }) => `<div class="fold"><span class="pic">${of === 'bot' ? `<span class="tl-lock">${LOCK}</span>` : secretBox(ctx, name, 44)}</span><b>${esc(name)}</b><span class="m">${words.time.privateSay(sessions)}</span></div>`).join('')}</div>`
}
