// The sidebar at a glance, from top to bottom: whose it is, what is for the owner, what goes on, what is finished, and today.
// Its lists are built when somebody opens them. In a row the name comes first: what else stands there goes, into the hint,
// before a name is cut (`give`). Only the state or the time stays, and "Here".
import type { Ctx, SideDrawing } from '../drawing.ts'
import type { Session } from '../graph.ts'
import { DOTS, esc, LOCK, ME } from '../parts.ts'
import { hm, HOUR, waited, whenOf } from '../time/clock.ts'
import { workSince, type Item } from '../time/shown.ts'
import { words } from '../words.ts'
import S from './base.ts'
import { glanceOf, type Finished, type Glance } from './glance.ts'

/** So many before the counted line. */
const [ITEMS, STOPS, FINISHED] = [4, 6, 3]
const ROW = 28
/** The folds of this drawing are for this visit: see `foldCrews` in app.ts. */
export const FOLD = 'glance'

const css = `
.sc{--edge:16px;min-height:100%;display:flex;flex-direction:column;container-type:inline-size;background:var(--panel);color:var(--ink);font-size:13px;line-height:19px}
.sc>*{flex-shrink:0;padding-inline:var(--edge)}
.sc small,.sc em{font-size:12px;font-style:normal;white-space:nowrap;color:var(--muted)}
.sc .clip{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sc>header{display:flex;align-items:center;gap:9px;height:68px;padding-right:10px;background:var(--bg);border-bottom:1px solid var(--hair)}
.sc>header>div{flex:1;min-width:0}
.sc-face{flex:none;width:34px;height:34px;display:grid;place-items:center;overflow:hidden}.sc-face>*{display:block;max-width:34px;max-height:34px}
.sc .sc-who{display:block;max-width:100%;font-size:16px;line-height:22px;font-weight:650}
.sc-sub{display:flex;align-items:center;height:18px;font-size:12px;color:var(--muted)}.sc-sub>span{flex:0 1 auto}.sc-sub b{color:var(--ink);font-weight:600}
.sc .sc-more{flex:none;width:32px;height:32px;display:grid;place-items:center;border-radius:6px;color:var(--ink)}.sc .sc-more:hover{background:color-mix(in srgb,var(--ink) 8%,transparent)}
.sc>section{border-bottom:1px solid var(--hair);padding-block:10px}
.sc h2{display:flex;align-items:center;gap:9px;height:28px;margin:0 0 6px;font-size:14px;line-height:20px;font-weight:650;white-space:nowrap}.sc h2 small{margin-left:auto;font-weight:450}
.sc h2.sc-count{height:30px;font-size:15px;gap:10px}.sc-count>i{flex:none;width:29px;height:29px;margin-left:-1px;display:grid;place-items:center;overflow:hidden}.sc-count>i>*{display:block;max-width:29px;max-height:29px}
.sc-count .w{color:var(--wait)}.sc-count .r{color:var(--stop)}.sc-count .w+.r{border-left:1px solid var(--hair);padding-left:10px}
.sc .sc-row{position:relative;display:flex;align-items:center;gap:6px;width:100%;height:${ROW}px;border-radius:4px;text-align:left;font-size:13px;line-height:19px;color:var(--ink)}
.sc button.sc-row:hover{background:color-mix(in srgb,var(--ink) 6%,transparent)}.sc button.sc-row:focus-visible{outline-offset:-2px}
.sc-row>.sc-t{flex:1 1 0;min-width:0}.sc-row>b.sc-t{font-weight:600}
.sc-i{flex:none;width:18px;height:18px;display:grid;place-items:center}.sc-i>svg{display:block;max-width:18px;max-height:18px;overflow:visible}
.sc-p>.sc-i{width:29px;height:25px}.sc-p>.sc-i>svg{max-width:29px;max-height:25px}
.sc-row[data-k=stop]{color:var(--stop)!important}.sc-row[data-k=stop]>.sc-t,.sc-row[data-k=stop]>em{font-weight:600;color:var(--stop)}
.sc-row:is([data-k=run],[data-k=fresh])>.sc-t{font-weight:530}.sc-row:is([data-k=run],[data-k=fresh])>em{color:var(--run);font-weight:530}
.sc .sc-item{height:auto;min-height:${ROW}px;padding-block:4px;align-items:flex-start}
.sc-item>.sc-t{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.sc-item>strong{font-size:12px;font-weight:600;color:var(--wait);white-space:nowrap}
.sc-dia{flex:none;width:9px;height:9px;margin:5px 5px 0 4px;border-radius:2px;transform:rotate(45deg);background:var(--amber);border:1px solid var(--wait)}
.sc-row+.sc-item.first{margin-top:4px}.sc-item.first{background:var(--honey);box-shadow:5px 0 var(--honey),-5px 0 var(--honey)}.sc-item.first>.sc-t,.sc-item.first>strong{font-weight:640}
.sc button.sc-item.first:hover{background:var(--honey)}.sc button.sc-item:hover>.sc-t{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.sc-held{display:flex;align-items:center;gap:7px;margin:0;min-height:26px;padding-left:4px;font-size:12px;color:var(--wait)}.sc-held>svg{width:13px;height:13px}.sc-held:not(:has(svg)){padding-left:24px}
.sc-quiet{margin:0;padding-block:4px;color:var(--muted)}
.sc .sc-fold{display:flex;align-items:center;gap:9px;min-height:${ROW}px;font-size:12px;font-weight:550;color:var(--muted)}.sc .sc-fold:hover{color:var(--ink)}
.sc-fold::before{content:"";width:6px;height:6px;margin:0 3px 0 4px;border:solid currentColor;border-width:1.6px 1.6px 0 0;transform:rotate(45deg)}.sc-fold[aria-expanded=true]::before{transform:rotate(135deg)}
.sc-fold.w{color:var(--wait)}.sc-fold.r{color:var(--stop)}
.sc .sc-p{font-weight:620}.sc-p+.sc-p,.sc-g+.sc-p{margin-top:8px}.sc-p.low{font-weight:450;color:var(--muted)}.sc-p.low>.sc-i{opacity:.6}
/* A project's line to its sessions, without anything to measure */
.sc-g{position:relative;padding-left:32px}
.sc-g::before{content:"";position:absolute;left:13px;top:-3px;bottom:14px;border-left:1.5px solid var(--twig)}
.sc-g>.sc-row::before{content:"";position:absolute;left:-19px;top:3px;width:17px;height:12px;border:solid var(--twig);border-width:0 0 1.5px 1.5px;border-bottom-left-radius:9px}
.sc-g>.sc-row:last-child::after{content:"";position:absolute;left:-20px;top:13px;bottom:0;width:3px;background:var(--panel)}
.sc{--twig:color-mix(in srgb,var(--c,var(--muted)) 48%,var(--hair))}
.sc .sc-here{background:var(--sky)!important;box-shadow:4px 0 var(--sky),-4px 0 var(--sky)}.sc-here>u{flex:none;padding:0 6px;border-radius:9px;background:var(--run);color:var(--panel);font-size:12px;line-height:17px;font-weight:600;text-decoration:none;white-space:nowrap}
.sc-lock{color:var(--muted);font-size:12px}
.sc>footer{margin-top:auto;padding-block:11px 13px;background:var(--bg);border-top:1px solid var(--hair)}.sc>section:last-of-type{margin-bottom:-1px}
.sc .sc-today{display:flex;align-items:center;gap:9px;width:100%;min-height:26px;font-weight:600}.sc-today>span{flex:1;min-width:0}.sc-today>small{color:var(--muted)}.sc-today:hover>small{color:var(--ink);text-decoration:underline;text-underline-offset:3px}
.sc-rail{display:block;position:relative;height:8px;margin:7px 0 5px;border-radius:4px;background:var(--hair);overflow:hidden}
.sc-rail>i{position:absolute;top:0;height:100%;min-width:2px;border-radius:4px;background:var(--c,var(--bot-none))}.sc-rail>i.t{top:2px;height:4px;opacity:.45}
.sc-hours{position:relative;height:16px;font-size:12px;line-height:16px;color:var(--muted)}.sc-hours>span{position:absolute;transform:translateX(-50%)}.sc-hours>span:first-child{transform:none}.sc-hours>span:last-child{transform:translateX(-100%);color:var(--ink);font-weight:600}
.sc h2>.by{margin-left:-4px}
.sc :is(.wide,.far),.sc .short :is(.pre,.last){display:none}
/* With 400 px at least 8 Chinese characters are left beside a project */
@container (min-width:400px){.sc .sc-row{gap:10px}.sc .sc-row:not(.tight)>.wide{display:block}.sc .sc-row:not(.tight)>.narrow{display:none}}
@container (min-width:480px){.sc .sc-row:not(.tight)>.far{display:block}}
.sc-row>small:is(.wide,.far){flex:none;width:118px;text-align:left}
@container (min-width:400px){.sc-row:not(.tight)>small.wide~em{min-width:72px;text-align:right}}
@container (min-width:480px){.sc-row:not(.tight)>small.far~strong{min-width:72px;text-align:right}}
/* Only what works now moves */
.sc :is([data-k=stop],[data-k=watch],[data-k=fresh],[data-k=done],[data-k=fail]) :is(*,*::before,*::after),.sc .still *{animation:none!important}
`

/** Small, so with three places at most: those that need somebody first. A number in it could not be read. */
const boxOf = (c: Ctx, project: string, bot: string | null, w: number): string => {
  const slots = c.h.slots(project, bot).sort((a, b) => ['stop', 'run', ''].indexOf(a) - ['stop', 'run', ''].indexOf(b)).slice(0, 3)
  return c.theme.box({ ...c.h.project(project), name: project, workspaces: Math.min(3, c.h.project(project)?.workspaces ?? 1) }, { w, name: false, live: slots.filter(Boolean).length, slots })
}
/** `hint`: what gives way to the name, or never had room. `said`: what a screen reader hears after the name. */
const rowOf = (c: Ctx, session: Session, { where = '', hint = [], state = '', said = [], meta, here = false }: { where?: string; hint?: string[]; state?: string; said?: string[]; meta: string; here?: boolean }): string =>
  `<button class="sc-row${here ? ' sc-here' : ''}" ${S.attrs(c, session, hint.map((one) => `${words.comma}${one}`).join(''), [session.name, ...said].join(words.comma), state)} data-dots="left"${here ? ' aria-current="true"' : ''}><span class="sc-i">${c.theme.session(session, { size: 17 })}</span><span class="sc-t clip">${esc(session.name)}</span>${where && `<small class="wide clip">${esc(where)}</small>`}${here ? `<u>${words.glance.here}</u>` : ''}${meta}</button>`

const itemRow = (c: Ctx, bot: string, item: Item, from: number, isFirst: boolean): string => {
  const since = workSince(item, (time) => whenOf(time, from))
  const long = waited(item.long)
  const hint = [item.title, words.time.since(`${item.since >= from ? '' : `${whenOf(item.since, from)}${words.comma}`}${hm(item.since)}`, long, true), since].filter(Boolean).join(words.comma)
  return `<button class="sc-row sc-item${isFirst ? ' first' : ''}" data-open-bot="${esc(bot)}" data-key="gi-${item.item}" title="${esc(hint)}"><i class="sc-dia"></i><span class="sc-t">${esc(item.title)}</span>${since && `<small class="far">${since}</small>`}<strong>${long}</strong></button>`
}
/** One quiet line with a number. What is under it is only made when it is open. */
const fold = (c: Ctx, name: string, say: string, cls: string, rows: () => string): string => {
  const isOpen = c.h.isOpen(`${FOLD}|${name}`)
  return `<button class="sc-fold ${cls}" data-old="${FOLD}|${name}" data-key="old-${FOLD}|${name}" aria-expanded="${isOpen}">${say}</button>${isOpen ? rows() : ''}`
}

/** Soon after midnight what began before it still has its hour. */
const beganAt = (session: Session, from: number): string => (session.hours < 12 ? hm(session.since) : whenOf(session.since, from))
/** Of what goes on: its state, and since when where there is room for it. */
function metaOf(session: Session, from: number, old: boolean): string {
  const G = words.glance
  const when = beganAt(session, from)
  // Its colour, its sign and the count above say it too.
  if (session.kind === 'stop') return `<em>${old ? words.state.stop : `<span class="pre">${G.needs('')}</span>${waited(session.hours * HOUR)}`}</em>`
  if (session.kind === 'run') return `<em>${G.since(when)}</em>`
  if (session.kind === 'done') return `<em>${when}</em>`
  const state = words.state[session.kind]
  return session.kind === 'fresh' || session.kind === 'unknown' ? `<em>${state}</em>` : `<em class="narrow">${state}</em><em class="wide">${G.stateSince(session.kind, when)}</em>`
}

/** The same in words, whole: nothing is cut there. */
function saidOf(session: Session, from: number, old: boolean): string[] {
  const { kind } = session
  const when = beganAt(session, from)
  if (kind === 'stop' && !old) return [words.state.stop, waited(session.hours * HOUR)]
  if (kind === 'watch' || kind === 'fail') return [words.glance.stateSince(kind, when)]
  return [words.state[kind], ...(kind === 'run' ? [words.glance.since(when)] : kind === 'done' ? [when] : [])]
}

function forYou(c: Ctx, g: Glance, from: number): string {
  const G = words.glance
  const { stops, items, count, bot } = g
  if (bot === null && !stops.length) return ''
  const { state, shown } = c.today
  // Why there is only a number.
  const { rest } = g
  const why = !count || items.length || rest.private || rest.unknown ? '' : g.isSecret ? G.secret : state === 'off' ? G.timesOff : state === 'failed' || shown?.day.off.includes('items') ? G.itemsNotRead : ''
  if (!stops.length && !count) return `<section class="sc-you"><p class="sc-quiet">${G.nothing}</p></section>`
  const stop = (session: Session) => rowOf(c, session, { where: session.project, hint: [session.project], said: [...saidOf(session, from, c.h.old), session.project], meta: metaOf(session, from, c.h.old) })
  const item = (one: Item, i: number) => itemRow(c, bot!, one, from, i === 0)
  return `<section class="sc-you"><h2 class="sc-count"><i class="still">${c.theme.avatar(ME, { size: 29 })}</i>${count ? `<span class="w">${G.forYou(count)}</span>` : ''}${stops.length ? `<span class="r">${words.stopped(c.h.old ? '?' : stops.length)}</span>` : ''}</h2>${stops.slice(0, STOPS).map(stop).join('')}${stops.length > STOPS ? fold(c, 'stops', G.moreStops(stops.length - STOPS), 'r', () => stops.slice(STOPS).map(stop).join('')) : ''}${items.slice(0, ITEMS).map(item).join('')}${items.length > ITEMS ? fold(c, 'items', G.moreItems(items.length - ITEMS), 'w', () => items.slice(ITEMS).map((one) => itemRow(c, bot!, one, from, false)).join('')) : ''}${rest.private ? `<p class="sc-held" title="${G.onlyPrivateHint}">${LOCK}${G.onlyPrivate(rest.private, items.length > 0)}</p>` : ''}${rest.unknown ? `<p class="sc-held" title="${G.cannotShowHint}">${G.cannotShow(rest.unknown, items.length + rest.private > 0)}</p>` : ''}${why && `<p class="sc-quiet">${why}</p>`}</section>`
}

function goesOn(c: Ctx, g: Glance, from: number): string {
  const G = words.glance
  const groups = g.now.map(({ project, isHere, duty, sessions, more }) => {
    const why = esc(duty ? c.h.why(duty) : (c.h.project(project)?.full ?? project))
    const rows = sessions.map((session) => rowOf(c, session, { state: session.kind === 'watch' || session.kind === 'fail' ? G.stateSince(session.kind, beganAt(session, from)) : '', said: [...saidOf(session, from, c.h.old), project], meta: metaOf(session, from, c.h.old), here: session.id === g.me?.id })).join('')
    const head = `<div class="sc-row sc-p${sessions.length || isHere ? '' : ' low'}${isHere ? ' sc-here' : ''}" data-p="${esc(project)}"${duty ? ' data-thin' : ''}${isHere ? ' aria-current="true"' : ''} title="${why}" aria-label="${why}"><span class="sc-i still">${boxOf(c, project, g.bot, 29)}</span><span class="sc-t clip">${esc(project)}</span>${duty ? `<em class="last">${G.duty}</em>` : ''}${isHere ? `<u>${G.here}</u>` : ''}</div>`
    return `${head}${rows || more ? `<div class="sc-g">${rows}${more ? `<div class="sc-row sc-t"><small>${G.moreUnknown(more)}</small></div>` : ''}</div>` : ''}`
  })
  const [last] = g.finished
  const hasProject = c.D.edges.some((edge) => edge.b === g.bot) || g.bot === null
  const none = g.now.some(({ sessions }) => sessions.length) ? '' : g.stops.length || g.isSecret ? '' : last ? `<p class="sc-quiet">${G.lastEnded(`${whenOf(last.at, from)}${last.at < from ? `${words.comma}${hm(last.at)}` : ''}`)}</p>` : hasProject ? `<p class="sc-quiet">${words.noSessions}</p>` : `<p class="sc-quiet">${words.noProjectYet}</p>${c.h.hang(g.bot!)}`
  return `<section class="sc-now"><h2>${G.now}<small>${c.h.old ? '' : g.running ? words.running(g.running) : G.noneWorks}</small></h2>${none}${groups.join('')}</section>`
}

/** `room`: how many the height leaves. When all that show are of one project, `by` says it once and no row does. */
const finishedOf = (c: Ctx, list: readonly Finished[], room: number, from: number): { by: string; rows: string } => {
  // One line for the fold: with only one left behind it, that one stands there itself.
  const shown = list.length <= room + 1 ? list.length : room
  const left = list.length - shown
  const seen = left && c.h.isOpen(`${FOLD}|finished`) ? list : list.slice(0, shown)
  const isOne = new Set(seen.map(({ session }) => session.project)).size === 1
  const row = ({ session, at }: Finished) => rowOf(c, session, { where: isOne ? '' : session.project, hint: [session.project], said: [words.state.done, whenOf(at, from), session.project], meta: `<em>${whenOf(at, from)}</em>` })
  return {
    by: isOne ? `· ${esc(seen[0]!.session.project)}` : '',
    rows: `${list.slice(0, shown).map(row).join('')}${left ? fold(c, 'finished', words.glance.moreFinished(left), '', () => list.slice(shown).map(row).join('')) : ''}`
  }
}

function strip(c: Ctx, g: Glance): string {
  const { work, bot, isSecret } = g
  const G = words.glance
  const { state } = c.today
  const link = (say: string) => `<button class="sc-today" data-full="${bot === null ? '' : esc(bot)}" data-look="timeline" data-key="to-timeline" aria-label="${esc(`${say}${words.comma}${G.toTimeline}`)}"><span class="clip">${say}</span><small>${G.timeline} ↗</small></button>`
  if (state === 'off') return `<footer>${link(words.time.today)}<p class="sc-quiet">${words.time.emptyOff}</p></footer>`
  if (isSecret) return `<footer>${link(words.time.today)}<p class="sc-quiet">${g.count ? '' : G.secret}</p></footer>`
  if (!work) return `<footer>${link(words.time.today)}${state === 'failed' ? `<p class="sc-quiet">${G.timesNotRead}</p>` : '<span class="sc-rail"></span><div class="sc-hours"></div>'}</footer>`
  const { from, now } = work
  const place = (time: number) => (100 * (Math.min(time, now) - from)) / (now - from)
  const bars = (spans: Glance['work'] extends infer W ? (W extends { spans: infer X } ? X : never) : never, cls: string) =>
    spans.map(([a, b]) => `<i${cls} style="left:${Math.min(place(a), 99.4).toFixed(2)}%;width:${(place(b) - place(a)).toFixed(2)}%"></i>`).join('')
  // At most five round hours, and none where now stands.
  const step = [1, 2, 3, 4, 6].find((hours) => (now - from) / (hours * HOUR) <= 4.5) ?? 6
  const hours = Array.from({ length: 24 / step }, (_, i) => new Date(from).setHours(i * step, 0, 0, 0)).filter((time, i) => i === 0 || place(time) < 82)
  return `<footer>${link(work.long ? G.today(words.time.len(work.long)) : G.todayNone)}<span class="sc-rail">${bars(work.chat, ' class="t"')}${bars(work.spans, '')}</span><div class="sc-hours">${hours.map((time) => `<span style="left:${place(time).toFixed(2)}%">${hm(time)}</span>`).join('')}<span style="left:100%">${hm(now)}</span></div></footer>`
}

function head(c: Ctx, g: Glance): string {
  const G = words.glance
  const { bot, me, project } = g
  const title = me?.name ?? (bot === null ? null : (c.RAW.bots.find(({ name }) => name === bot)?.full ?? bot)) ?? project ?? words.loose
  const face = bot !== null ? c.theme.avatar(bot, { size: 34 }) : project !== null ? boxOf(c, project, null, 34) : c.theme.avatar(words.loose, { size: 34 })
  const about = me || project !== null ? (bot !== null ? (me ? bot : project!) : words.loose) : bot === null ? '' : `${G.chat}${g.isTalking === null || c.h.old ? '' : ` · ${g.isTalking ? G.works : G.quiet}`}`
  const who = bot === null ? `<span class="sc-who clip" title="${esc(title)}">${esc(title)}</span>` : `<button class="sc-who clip" data-open-bot="${esc(bot)}" data-key="sd-open" title="${esc(`${title}${me ? `${words.comma}${bot}` : ''}`)}">${esc(title)}</button>`
  return `<header><span class="sc-face still"${bot === null ? '' : ` data-bot="${esc(bot)}" data-key="sd-bot" tabindex="0" role="group" aria-label="${esc(bot)}" data-dots="none"`}>${face}</span><div>${who}<p class="sc-sub">${about && `<span class="clip">${esc(about)}</span><span>&nbsp;·&nbsp;</span>`}${c.h.readAt()}</p></div><button class="sc-more" data-more="${bot === null ? '' : esc(bot)}" data-key="gear-side" aria-haspopup="menu" aria-label="${G.more}" title="${G.more}">${DOTS}</button></header>`
}

/** The top of the sidebar, for its timeline as well. */
export const headOf = (c: Ctx): string => head(c, glanceOf(c))

function render(root: HTMLElement, c: Ctx): void {
  if (c.here?.private) return S.lone(root, c, c.here)
  const g = glanceOf(c)
  const from = c.today.shown?.day.from ?? new Date(Date.now()).setHours(0, 0, 0, 0)
  const ended = finishedOf(c, g.finished, c.h.isOpen(`${FOLD}|finished`) ? room : FINISHED, from)
  root.innerHTML = `<div class="sc"${g.bot === null ? '' : ` style="${c.h.color(g.bot)}"`}>${head(c, g)}${forYou(c, g, from)}${goesOn(c, g, from)}${g.finished.length ? `<section class="sc-last"><h2>${words.glance.finished}<small class="by clip">${ended.by}</small></h2><div class="sc-list">${ended.rows}</div></section>` : ''}${g.locks.length ? `<section class="sc-locks">${g.locks.map(({ project, sessions }) => `<div class="sc-row sc-lock" data-p="${esc(project)}"><span class="sc-i">${LOCK}</span><span class="sc-t clip">${esc(project)}</span><em>${words.sessions(sessions)}</em></div>`).join('')}</section>` : ''}${strip(c, g)}</div>`
  drawn = { g, from }
}
let drawn: { g: Glance; from: number } | null = null
/** As many as there were before the list was opened: what was pressed stays where it is. */
let room = FINISHED

/** The name first: a row whose name is cut gives up first what stands between, then the words before its time. */
function give(rows: readonly HTMLElement[]): void {
  for (const row of rows) row.classList.remove('tight', 'short')
  // All are looked at, and then all are changed: twice at most, however many there are.
  let cut = rows
  for (const step of ['tight', 'short']) {
    cut = cut.filter((row) => {
      const name = row.querySelector<HTMLElement>('.sc-t')!
      return name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight + 1
    })
    for (const row of cut) row.classList.add(step)
  }
}
const giving = (root: HTMLElement): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>('.sc-row:has(>:is(.wide,.far,.last),>em>.pre)'))

/** The room between the last line and today goes to finished ones. Measured once, with the least there is. */
function wires(root: HTMLElement, c: Ctx): void {
  const list = root.querySelector<HTMLElement>('.sc-list')
  if (!drawn || !list || c.h.isOpen(`${FOLD}|finished`)) return give(giving(root))
  const { g, from } = drawn
  const put = (count: number) => {
    const { by, rows } = finishedOf(c, g.finished, count, from)
    list.innerHTML = rows
    root.querySelector('.sc-last .by')!.innerHTML = by
  }
  if (list.dataset.n !== undefined) put(FINISHED)
  give(giving(root))
  const foot = root.querySelector('.sc>footer')!
  const free = foot.getBoundingClientRect().top - foot.previousElementSibling!.getBoundingClientRect().bottom
  room = FINISHED + Math.max(0, Math.floor(free / ROW))
  list.dataset.n = String(room)
  if (room > FINISHED) {
    put(room)
    give(giving(list))
  }
}

const drawing: SideDrawing = { id: 'tree', css, render, wires }
export default drawing
