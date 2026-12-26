// One bot: what of it is for the owner, and under it on the same clock a line for each session, project by project, with the
// bursts as short brackets. Its own chat is one thin line.
import { esc } from '../parts.ts'
import type { Session } from '../graph.ts'
import { finishedAt } from '../sides/glance.ts'
import { words } from '../words.ts'
import type { Axis } from './axis.ts'
import { hm, waited, whenOf } from './clock.ts'
import { MINUTE, scopeOf } from './scope.ts'
import { locked, secrets } from './all.ts'
import { axisOf, bars, dayStart, folds, frameOf, gap, grid, headOfEnd, hmIn, isNowSeen, key, liveOf, ruler, RULER, thread, viewEnd, wordy, type Paint } from './pieces.ts'
import { drawQueue, queueOf } from './queue.ts'
import { avatar, base, boxOf, colour, dashes, sign, talk, widthOf } from './sheet.ts'
import { chatsOf, inView, lastOf, rowsOf, tell, workOf, type Item, type Work } from './shown.ts'

const THICK = 12
/** So many lines for the sessions of a project. The ones with least work are a number then. */
const LANES = 12
/** So far below hours, the lines that go down from them say enough. */
const NEAR = 400

interface Lane {
  work: Work
  /** The one on the map, when it is there and goes on. */
  live: Session | null
}
/** One that goes on, but did nothing on this day. */
const idle = (session: Session, projectId: string, bot: string, botId: string | null): Work => ({
  id: `${session.id} ${projectId}`, key: session.id, botId, bot, projectId, project: session.project, name: session.name, agent: session.agent, kind: session.kind, pieces: [], work: 0, asks: [], dispatches: []
})

export function drawBot(paint: Paint, id: string | null): void {
  const { sheet, ctx, shown, isNarrow } = paint
  const T = words.time
  const bot = shown.botLabel(id)
  sheet.el('--c', colour(ctx, bot).slice(4))
  if (shown.isSecret(bot)) {
    sheet.el('--queue', '0px')
    sheet.add(locked(paint, id, bot), { x: 0, y: 12 })
    return sheet.end(80, '')
  }
  const mine = shown.all.filter((work) => work.botId === id && (work.projectId !== null || id !== null))
  const scope = shown.scopeFor(id)
  const live = liveOf(paint, bot)
  const jobs = mine.filter((one) => one.projectId !== null)
  const seen = (sessions: readonly Work[]) => inView(shown, sessions)
  const start = dayStart(shown)
  const waiting = id === null ? { ...queueOf(shown, null), open: [], ended: [], ignored: [] } : queueOf(shown, id)
  const oldest = Math.min(...waiting.open.map(({ since }) => since))
  const axis = axisOf(paint, scope.bursts, Number.isFinite(oldest) ? oldest : null)
  let y = drawQueue(paint, axis, waiting, id)
  sheet.el('--queue', `${y}px`)
  y += y ? 14 : 12

  // ---- Projects, and in each its sessions ----
  const { tail } = frameOf(paint)
  const left = axis.parts.find(({ squeezed }) => squeezed !== 'before')!.x
  const end = axis.X(viewEnd(shown))
  const rows = rowsOf(jobs).map(({ project, projectId, sessions }) => ({ project, projectId, sessions }))
  for (const one of live) if (!rows.some(({ project }) => project === one.project)) rows.push({ project: one.project, projectId: ctx.h.project(one.project)?.key ?? '', sessions: [] })
  // Without anything for the owner the work has the room.
  const lanes = rows.reduce((all, { sessions }) => all + Math.min(LANES, Math.max(1, sessions.length)), 0)
  const high = isNarrow ? 50 : waiting.open.length ? 42 : Math.max(42, Math.min(56, (ctx.tall - 160 - rows.length * 90) / Math.max(1, lanes)))
  const right = headOfEnd(paint)
  let isFirst = !waiting.open.length
  /** Where hours stand that always show. */
  let hours = -Infinity
  let above = 0
  let gaps = false
  /** Of the sessions that items are about: those that have a line. */
  const lined = new Set<string>()
  rows.forEach(({ project, projectId, sessions }, i) => {
    if (i) y += 10
    const inRow = seen(sessions)
    // Each has a line, or is in the number under them.
    const count = new Set([...sessions.map(({ key }) => key), ...live.flatMap((one) => (one.project === project ? [one.id] : []))]).size
    const box = boxOf(ctx, project, 36, shown.window.isNow && !ctx.old)
    sheet.add(`<div class="tl-pj" data-p="${esc(project)}" title="${esc(project)}"><span class="pic">${box}</span><b>${esc(project)}</b>${count ? `<small>${words.sessions(count)}</small>` : ''}</div>`, { x: 0, y: y - 2, w: isNarrow ? sheet.W : axis.x0 - 16 })
    if (isNarrow) y += 34
    const isNear = y - hours <= NEAR
    const marks = ruler(paint, axis, y, { right, days: false, isFirst, isNear })
    if (!isNear) hours = y
    isFirst = false
    y += RULER - 8
    // Without hours of its own the lines come down from those above, but not through a name on a narrow page.
    const top = isNear && !isNarrow ? above : y - 6

    // The bursts: a bracket with its length, the rest when pointed at or pressed.
    const bursts = wordy(rows.length > 1 ? scopeOf(inRow.map((one) => ({ ...one, bot: id, project: one.projectId })), handed(paint, id, projectId, sessions), null).bursts : scope.bursts.filter((burst) => burst.projects.length > 0)).filter(({ a, b }) => b > axis.a && a < axis.b)
    if (!isNarrow && inRow.length) sheet.add(`<span class="m">${T.ofWork(T.len(workOf(inRow)), shown.isPart)}</span>`, { x: 46, y: y + 6 })
    const ends = bursts.map(({ a, b }) => {
      const p = Math.max(left, Math.min(axis.X(a), axis.X(b) - 4))
      return [p, Math.max(axis.X(b), p + 4)] as const
    })
    let free = -Infinity
    for (const [n, burst] of bursts.entries()) {
      const [p, q] = ends[n]!
      const long = T.len(burst.work)
      const half = widthOf(long, 12, 550) / 2
      const at = Math.max(left + half, Math.min(axis.x1 - half, (p + q) / 2))
      sheet.back.push(`<path class="brace" d="M${p} ${y + 21}v5H${q}v-5"/>`)
      const { count: many, names, more } = tell(burst, shown.whole)
      const about = esc([T.fromTo(hm(burst.a), hm(burst.b)), T.burstSessions(many, names, more), burst.out || burst.back || burst.failed ? T.given(burst.out, burst.back, burst.failed) : ''].filter(Boolean).join('\n'))
      // Without room for its length it is still there to point at.
      // Nor may it reach over the bracket beside it: then it would be said of both.
      const isSaid = at - half > free + 6 && !ends.some(([a, b], other) => other !== n && b > at - half - 4 && a < at + half + 4)
      if (isSaid) free = at + half
      const wide = Math.max(q - p, isSaid ? half * 2 : 10)
      sheet.add(`<button class="burst" data-tl="zoom:${burst.a}:${burst.b}" data-key="z-${esc(projectId)}-${burst.a}" title="${long}\n${about}" aria-label="${esc(T.zoomTo(hm(burst.a), hm(burst.b), long))}">${isSaid ? long : ''}</button>`, { x: at - wide / 2, y: y + 2, w: wide, h: 25 })
    }
    y += 34

    // Those that need somebody first, then by when they began.
    const own = live.filter((one) => one.project === project)
    const known = new Map(sessions.map((work) => [work.key, work]))
    const all: Lane[] = [
      ...own.filter(({ id: key }) => !known.has(key)).map((one) => ({ work: idle(one, projectId, bot, id), live: one })),
      ...sessions.map((work) => ({ work, live: own.find((one) => one.id === work.key) ?? null }))
    ]
    const isLong = (lane: Lane) => lane.live !== null || lane.work.work >= MINUTE || !lane.work.pieces.length
    const most = all.filter(isLong).sort((a, b) => Number(b.live !== null) - Number(a.live !== null) || b.work.work - a.work.work)
    const kept = new Set(most.length > LANES ? most.slice(0, LANES) : most)
    const began = ({ work }: Lane) => work.pieces[0]?.a ?? work.dispatches[0]?.out ?? 0
    const list = all.filter((lane) => kept.has(lane)).sort((a, b) => Number(b.live?.kind === 'stop') - Number(a.live?.kind === 'stop') || began(a) - began(b))
    const rest = all.filter((lane) => !kept.has(lane))
    const from = y - 34 - RULER + 40
    const draw = (lane: Lane) => {
      lined.add(lane.work.key)
      gaps = drawLane(paint, axis, lane, { y, high, left, end, tail, start, open: waiting.open }) || gaps
      y += high
    }
    list.forEach(draw)
    // The trunk from the project down to its last session.
    if (list.length && !isNarrow) sheet.back.push(`<path class="trunk" d="M18 ${from}V${y - high / 2 - 10}"/>`)
    grid(paint, axis, marks, top, y, false)
    above = y
    if (rest.length) {
      const name = `rest-${projectId}`
      y = folds(paint, y, [{ name, say: T.smallOnes(rest.length), quiet: T.len(workOf(rest.map(({ work }) => seen([work])).flat())) }])
      if (ctx.h.isOpen(`tl|${name}`)) rest.forEach(draw)
    }
  })
  if (!rows.length) {
    sheet.add(`<p class="m" style="margin:0">${T.nothing}</p>`, { x: 0, y: y + 8 })
    y += 34
  }

  // ---- Its own chat ----
  const chats = chatsOf(shown, seen(mine), id)
  if (mine.some((one) => one.projectId === null)) {
    if (!rows.length) {
      const marks = ruler(paint, axis, y, { right, days: false, isFirst })
      y += RULER
      grid(paint, axis, marks, y - 12, y + 42, false)
    }
    const ly = y + (isNarrow ? 36 : 21)
    const answers = chats.mine.flatMap((one) => one.sessions)
    const isTalking = isNowSeen(paint) && answers.some(({ pieces }) => pieces.some(({ running }) => running))
    if (rows.length) sheet.back.push(`<path class="rule" d="M0 ${y}H${sheet.W}"/>`)
    const say = `${T.len(chats.work)}${chats.asked === null ? '' : `${words.comma}${T.youSaid(chats.asked)}`}`
    sheet.add(`<div class="tl-pj own" title="${esc(say)}"><span class="pic">${id === null ? talk(ctx, 26) : avatar(ctx, bot, 26)}</span><b>${T.ownChat}</b></div>`, { x: 5, y: y + 4, h: isNarrow ? 26 : 34 })
    sheet.lines.push(`${base(axis, left, end, ly, shown.unknown)}<g class="pale">${thread(answers, axis, ly, 6, false)}</g>`)
    sheet.add(`<div class="hit" role="img" tabindex="0" data-key="tl-chat" aria-label="${esc(T.withYouOf(bot, T.len(chats.work)))}"></div>`, { x: left, y: ly - 12, w: axis.x1 - left, h: 24 }, { axis, sessions: answers, unknown: shown.unknown })
    const state = isNowSeen(paint) ? `<b>${isTalking ? words.state.run : words.glance.quiet}</b>` : ''
    sheet.add(`<div class="tl-tail${isTalking ? ' run' : ''}${isNarrow ? ' flat' : ''}">${state}<small>${T.len(chats.work)}</small></div>`, isNarrow ? { right: 0, y: y + 8 } : { x: tail, y: ly - (state ? 17 : 9) })
    y += isNarrow ? 52 : 42
  }

  // ---- What is left, folded ----
  const others = waiting.open.flatMap((item) => item.links.filter(({ session, project }) => session !== null && project !== null && !lined.has(session) && shown.projectLabel(project) !== null).map((link) => ({ item, link })))
  const byKey = new Map(others.map((one) => [one.link.session, one]))
  const { rest } = chats
  const isRest = rest.sessions.length > 0 || Boolean(rest.count)
  y = folds(paint, y + 4, [
    ...(byKey.size ? [{ name: 'linked', say: T.ofItems(byKey.size), quiet: [...byKey.values()].some(({ link }) => shown.today.some((work) => work.key === link.session)) ? T.noWorkHere : T.noWorkYet(shown.day.now < shown.day.to) }] : []),
    ...(isRest ? [{ name: 'rest', say: rest.count === null ? T.restPlain : T.restOf(rest.count), quiet: T.byCount(T.restSay, null, T.len(rest.work)) }] : [])
  ])
  if (ctx.h.isOpen('tl|linked')) {
    for (const { item, link } of byKey.values()) {
      const middle = y + (isNarrow ? 28 : 16)
      const session = ctx.D.ses.find((one) => one.id === link.session)
      const name = session?.name ?? link.name ?? T.nameless
      const inside = `${sign(ctx, session ?? { id: '', kind: 'unknown', agent: '', name }, 18)}<span class="tq-t"><b>${esc(name)}</b></span>`
      const place = { x: 24, y, w: (isNarrow ? sheet.W : axis.x0 - 16) - 24, h: isNarrow ? 22 : 32 }
      sheet.add(session && paint.canChange ? `<button class="tq over" data-tl="open:${esc(session.id)}" data-sid="${esc(session.id)}" data-link="${item.item}" data-key="k-${esc(session.id)}">${inside}</button>` : `<div class="tq over" data-link="${item.item}">${inside}</div>`, place)
      if (link.last !== null) gap(paint, axis, Math.max(start, item.since), viewEnd(shown), middle, T.noWorkSince(whenOf(link.last, start)))
      if (!isNarrow) sheet.add(`<div class="tl-tail"><small class="clip" title="${esc(item.title)}">${esc(T.forItem(item.title))}</small></div>`, { x: tail, y: middle - 9, w: sheet.W - tail })
      y += isNarrow ? 42 : 32
    }
    gaps ||= byKey.size > 0
  }
  if (ctx.h.isOpen('tl|rest')) {
    for (const kind of rest.kinds) {
      const ly = y + (isNarrow ? 28 : 15)
      sheet.add(`<span class="m">${T.by[kind.by]}</span>`, { x: 24, y: y + 6 })
      sheet.lines.push(`${base(axis, left, end, ly, shown.unknown)}${thread(kind.sessions, axis, ly, 5, true)}`)
      const said = T.byCount('', kind.count, T.len(kind.work)).replace(/^[^\p{L}\p{N}]+/u, '')
      sheet.add(`<div class="tl-tail"><small>${said}</small></div>`, isNarrow ? { right: 0, y: y + 5 } : { x: tail, y: ly - 9 })
      y += isNarrow ? 40 : 30
    }
  }
  const foot = key(paint, seen(jobs), { items: waiting.open.length > 0, gaps, chat: chats.mine.length > 0, night: axis.parts.some(({ squeezed }) => squeezed === 'night') })
  // What is private stands on the page of the bots, and where the sessions of no bot are.
  sheet.end(y + 6, `<div class="tl-foot">${foot}${id === null ? secrets(paint) : ''}</div>`)
}

/** What this bot handed out in one project, also to a session nobody knows. */
const handed = ({ shown }: Paint, id: string | null, project: string, sessions: readonly Work[]): { out: number; back: number | null; ok: boolean }[] =>
  id === null ? [] : [...sessions.flatMap(({ dispatches }) => dispatches), ...shown.day.handed.filter((one) => one.project === project)].filter(({ bot }) => bot === id)
/** One session: its hours, and how it stands. Gives back whether something stands still on it. */
function drawLane(paint: Paint, axis: Axis, { work, live }: Lane, at: { y: number; high: number; left: number; end: number; tail: number; start: number; open: readonly Item[] }): boolean {
  const { sheet, ctx, shown, isNarrow } = paint
  const T = words.time
  const { y, high, left, end, start } = at
  const [seen] = inView(shown, [work])
  const ly = isNarrow ? y + 34 : y + high / 2
  const kind = live?.kind ?? work.kind
  const pieces = seen?.pieces ?? []
  // Of the whole day, whatever is in view.
  const all = shown.today.find(({ id }) => id === work.id)
  const long = T.len(all?.work ?? 0)
  const last = lastOf(shown, ({ id }) => id === work.id)
  const isBlank = !work.pieces.length && work.dispatches.length > 0

  // Its items, when nothing was done for them since.
  const about = at.open.filter(({ links }) => links.some(({ session }) => session === work.key))
  const still = about.filter(({ links }) => links.some((link) => link.session === work.key && link.since < MINUTE && link.last !== null))
  const [link] = still.flatMap(({ links }) => links.filter(({ session }) => session === work.key))
  sheet.lines.push(base(axis, left, end, ly, shown.unknown))
  if (link?.last) gap(paint, axis, Math.max(start, last, Math.min(...still.map(({ since }) => since))), viewEnd(shown), ly, T.noWorkSince(whenOf(link.last, start)))
  if (isBlank) sheet.lines.push(dashes(work.dispatches.map(({ out: a, back: b }) => ({ a, b: b ?? shown.day.now })), axis, 3, (a, b) => `<path class="lost" d="M${a} ${ly}H${b}"/>`))
  sheet.lines.push(bars(paint, seen ? [seen] : [], axis, ly, THICK))
  if (!isNarrow) sheet.back.push(`<path class="trunk" d="M18 ${ly - 10}q0 10 10 10h12"/>`)

  // Of one without anything on this day there is no page of its own: a press goes to it.
  const isThere = shown.whole.some(({ id }) => id === work.id)
  const verb = isThere ? `session:${work.id}` : `open:${work.key}`
  const say = esc(T.seeSession(work.name, isBlank ? T.blank : T.len(seen?.work ?? 0), work.pieces.length))
  const mark = about.length ? ` data-link="${about.map(({ item }) => item).join(' ')}"` : ''
  sheet.add(`<button class="tq job"${mark} data-tl="${esc(verb)}" data-sid="${esc(work.key)}" data-k="${kind}" data-key="n-${esc(work.id)}" title="${say}">${sign(ctx, { ...work, kind }, 19)}<span class="tq-t"><b>${esc(work.name)}</b></span></button>`, { x: isNarrow ? 0 : 42, y, w: isNarrow ? sheet.W - 150 : axis.x0 - 58, h: isNarrow ? 26 : high })
  sheet.add(`<button class="hit" data-tl="${esc(verb)}" data-menu="sid:${esc(work.key)}" data-key="h-${esc(work.id)}" aria-label="${say}" tabindex="-1"></button>`, { x: left, y: ly - 12, w: axis.x1 - left, h: 24 }, { axis, sessions: seen ? [seen] : [], unknown: shown.unknown })

  // Soon after midnight what began before it still has its hour.
  const since = live ? (live.hours < 12 ? hm(live.since) : whenOf(live.since, start)) : ''
  const over = last ? hmIn(shown, Math.max(last, live === null && isNowSeen(paint) ? finishedOn(ctx.D.ses.find(({ id }) => id === work.key), shown.day.ended, start, last) : 0)) : ''
  const running = pieces.find((piece) => piece.running)
  const done = [over, all && long].filter(Boolean).join(' · ')
  const [state, more] =
    // Of another moment than now only the hours are said.
    !isNowSeen(paint) || (kind === 'unknown' && live === null) ? ['', isBlank ? T.notKnown : done]
    : kind === 'stop' ? [words.state.stop, live ? waited(shown.day.now - live.since) : '']
    : kind === 'run' || kind === 'fresh' ? [words.state[kind], words.glance.since(running && running.a > start ? hm(running.a) : since)]
    : kind === 'watch' || kind === 'fail' || kind === 'unknown' ? [words.state[kind], since || over]
    : isBlank ? [words.state.done, T.notKnown]
    : [words.state.done, done]
  const cls = !state ? '' : kind === 'stop' ? ' stop' : kind === 'run' || kind === 'fresh' ? ' run' : ''
  sheet.add(`<div class="tl-tail${cls}${isNarrow ? ' flat' : ''}">${state && `<b>${state}</b>`}<small>${more}</small></div>`, isNarrow ? { right: 0, y: y + 4 } : { x: at.tail, y: ly - (state ? 17 : 9) })
  return Boolean(link?.last)
}
/** Orca's state can be newer than the last turn. Only of this day: of another one its time says nothing here. */
function finishedOn(session: Session | undefined, ended: Record<string, number> | undefined, start: number, last: number): number {
  const at = session?.kind === 'done' ? finishedAt(session, ended, []) : 0
  return at >= start ? at : last
}
