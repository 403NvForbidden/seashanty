// The timeline on a page: which day, hours, burst or session is looked at, the one question to the worker
// for it, and what a press, a key or the wheel does. The views themselves only draw.
import type { Span, TimelineDay } from '../../protocol.ts'
import type { Snapshot } from '../../types.ts'
import type { Ctx, Drawing } from '../drawing.ts'
import type { Graph, Surface } from '../graph.ts'
import { esc, SAME_PRESS } from '../parts.ts'
import { words } from '../words.ts'
import { drawAll } from './all.ts'
import { KEY_MOVE, KEY_ZOOM, moved, straight, zoomed, type Axis } from './axis.ts'
import { drawBot } from './bot.ts'
import { dayName, dayOf, hm, moveDay, NEAR, RANGES, windowName, type Range } from './clock.ts'
import { around, type Paint, type TimeCtx } from './pieces.ts'
import { sentence } from './queue.ts'
import { drawSession, extentOf, findSession } from './session.ts'
import { avatar, Sheet } from './sheet.ts'
import { idOf, join, rowsOf, secretBots, show, within, type Shown, type Zoom, waitsNow, workOf } from './shown.ts'
import { LOOSE } from '../parts.ts'
import { drawSide } from './side.ts'
import { drawSums } from './sums.ts'
import { createTip } from './tip.ts'

/** Below this the names stand over the lines, not beside them. */
const NARROW = 900

export interface TimesHost {
  /** One day from the worker. */
  day(day: string): Promise<TimelineDay>
  ignore(item: number, since: number, on: boolean): Promise<unknown>
  /** Draws the page again. */
  draw(): void
  /** Shows a bot, or all of them. */
  go(to: { surface?: Surface; bot?: string | null }): void
  /** `isSeen`: also brings it into view. */
  focus(key: string | undefined, isSeen?: boolean): void
  /** Goes to a chat or a session in Orca. */
  open(kind: 'bot' | 'session', key: string): void
  /** Closes the lists that are open in the drawing. `false`: none was. */
  fold(): boolean
  /** One line at the bottom of the page. `undo`: with a button that takes it back. */
  say(text: () => string, undo?: () => void): void
  /** For screen readers only. */
  speak(text: string): void
  canChange: boolean
  now(): {
    /** It shows the timeline, and somebody can see it. */
    isSeen: boolean
    snapshot: Snapshot | null
    /** Another one with each reading of Orca. */
    version: string
    graph: Graph | null
    surface: Surface
    bot: string | null
    /** The sidebar, in a project: which one. */
    project: string | null
    /** Says how old the snapshot is, when it is. */
    old: string | null
    /** By which nobody may still see what was private a moment ago. */
    privates: string
  }
}
export interface Times {
  drawing: Drawing
  /** Asks for the day when there is a reason to. */
  follow(): void
  /** What the drawing depends on, apart from the snapshot. */
  key(): string
  /** The title and the bars of the header. `false`: nothing is drawn yet. */
  head(parts: { title: HTMLElement; sub: HTMLElement; crumbs: HTMLElement; news: HTMLElement; bar: HTMLElement; who: HTMLElement }): void
  /** A press beside the lists of the header, or the focus elsewhere: they close. */
  close(): void
  /** Whether that press was meant for it. */
  press(button: HTMLElement): boolean
  escape(): boolean
  /** Another view was chosen: nothing stays zoomed. */
  reset(): void
  /** Which session's page is open: another one begins at its top. */
  page(): string
  /** Something of the day on screen is running now. */
  isLive(): boolean
  /** Before the drawing is taken out of the page to be made again. */
  hold(): void
  /** A bot that is gone from Orca, but worked on this day, or whose page was opened. */
  knows(bot: string | null): boolean
  /** Those of them, as they are written. */
  gone(): string[]
}

interface Step {
  surface: Surface
  bot: string | null
  zoom: Zoom | null
  session: string | null
  focus: string | undefined
}
const ARROW = (d: string) => `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const [LEFT, RIGHT] = ['M9 3L4.5 7L9 11', 'M5 3L9.5 7L5 11']

export function createTimes(host: TimesHost): Times {
  // ---- What is looked at ----
  interface Look {
    /** `null`: today, also after midnight. */
    day: string | null
    range: Range
  }
  /** What was asked for, and what is on screen: they differ until the answer is there, and it may fail. */
  let wish: Look = { day: null, range: 'busy' }
  let seen: Look = wish
  let zoom: Zoom | null = null
  let session: string | null = null
  let trail: Step[] = []
  let news = false
  /** The list of the bots to change to. */
  let picking = false
  /** Bots whose page was opened here: one that is gone from Orca stays on screen on a day it did nothing. */
  const visited = new Set<string>()

  // ---- What came from the worker ----
  let data: TimelineDay | null = null
  let stamp = ''
  let asked = ''
  /** What `asked` was for the day on screen. */
  let answered = ''
  let isAsking = 0
  let hasFailed = false
  let privates = ''

  // ---- What is on screen ----
  const sheet = new Sheet()
  let last: { root: HTMLElement; ctx: TimeCtx; paint: Paint; axis: Axis | null } | null = null
  let shown: Shown | null = null
  let frame = 0
  const tip = createTip(sheet)

  const today = () => dayOf(Date.now())
  const wanted = ({ day, range }: Look): string[] => {
    const own = day ?? today()
    const near = NEAR[range]
    // Hours back from now may begin on the day before.
    return near && dayOf(Date.now() - near * 3_600_000) !== own ? [moveDay(own, -1), own] : [own]
  }

  function forget(): void {
    data = shown = null
    stamp = ''
    asked = answered = ''
    isAsking++
    last = null
    sheet.empty()
    tip.hide()
  }

  /** Another day only comes on screen when its data is there: until then, what is drawn stays. */
  function follow(): void {
    const { isSeen, snapshot, version, privates: now } = host.now()
    if (now !== privates) {
      privates = now
      if (data) forget()
    }
    if (!snapshot || (snapshot.status !== 'ok' && snapshot.status !== 'stale')) return
    if (!isSeen) return
    const look = wish
    const days = wanted(look)
    const key = `${version} ${days.join()}`
    if (key === asked) return
    asked = key
    const mine = ++isAsking
    Promise.all(days.map((one) => host.day(one))).then(
      (found) => {
        if (mine !== isAsking) return
        const [first, second] = found as [TimelineDay, TimelineDay | undefined]
        const before = data
        data = second ? join(first, second) : first
        // Another range of these days may have been pressed meanwhile: it needs no other answer.
        const was = [stamp, seen, zoom, session, hasFailed] as const
        ;[seen, answered] = [wanted(wish).join() === days.join() ? wish : look, key]
        hasFailed = false
        const { from } = data
        const isOver = (one: Zoom | null) => one !== null && one.a < from
        // Midnight brought another day, or the one before is not in the last hours any more: what was
        // zoomed into there means nothing now.
        if ((before && before.day !== data.day && !second) || isOver(zoom)) {
          zoom = session = null
          trail = []
        }
        trail = trail.map((step) => (isOver(step.zoom) ? { ...step, zoom: null } : step))
        // A day that is over only changes when something in it does.
        const { now: at, ...rest } = data
        stamp = JSON.stringify([rest, at < data.to ? at : 0])
        // The worker found nothing new, and it is the same minute: the picture is the same.
        if ([stamp, seen, zoom, session, hasFailed].some((one, i) => one !== was[i])) host.draw()
      },
      () => {
        if (mine !== isAsking) return
        hasFailed = true
        if (data && (wish.day !== seen.day || wish.range !== seen.range)) {
          // Back to what is on screen, so that the next press starts from there and asks again.
          wish = seen
          asked = answered
          host.say(() => words.time.failedDay)
        }
        host.draw()
      }
    )
  }

  // ---- Drawing ----

  const isNow = () => data !== null && data.now < data.to

  function paint(): void {
    if (!last || !data) return
    const { snapshot, graph, project, surface, old, ...now } = host.now()
    if (!snapshot || !graph) return
    const { ctx, root } = last
    const { bot: id } = now
    // In a session of an open project its bot, when that is only for private ones, is nobody.
    const bot = project !== null && id !== null && secretBots(snapshot).has(id) ? null : id
    if (zoom) zoom.rows = [Math.min(zoom.rows[0], zoom.a), Math.max(zoom.rows[1], zoom.b)]
    shown = show({ day: data, snapshot, graph, old: old !== null, range: data.detail === 'sums' ? 'day' : seen.range, zoom, bot })
    sheet.begin(Math.max(260, root.clientWidth))
    const paint: Paint = { sheet, ctx, shown, canChange: host.canChange, isNarrow: sheet.W < NARROW }
    last.paint = paint
    const scrolled = held ?? scrolls()
    held = null
    const found = session === null ? undefined : findSession(shown, session)
    if (session !== null && !found) session = null
    if (surface === 'side') drawSide(paint, bot, project)
    else if (data.detail === 'sums') drawSums(paint, surface === 'one' ? bot : undefined)
    else if (found) drawSession(paint, found)
    else if (surface === 'one') drawBot(paint, bot)
    else drawAll(paint)
    last.axis = sheet.axis
    light(root, ctx)
    // Another view begins at its top.
    if (!ctx.enter) scrollTo(scrolled)
    tip.resume()
    ctx.enter = false
  }

  /** How far the sidebar is scrolled: a drawing takes it out of the page and in again. */
  const scrolls = () => sheet.root.scrollTop
  let held: number | null = null
  const scrollTo = (top: number) => void (sheet.root.scrollTop = top)

  /** An item and the sessions of its work belong together: pointing at one of them shows the others. */
  function link(event: Event): void {
    const on = event.type === 'pointerover' || event.type === 'focusin' ? (event.target as Element).closest<HTMLElement>('[data-link]')?.dataset.link?.split(' ') : undefined
    for (const one of Array.from(sheet.root.querySelectorAll<HTMLElement>('[data-link]'))) one.classList.toggle('linked', on !== undefined && one.dataset.link!.split(' ').some((item) => on.includes(item)))
  }
  document.addEventListener('focusin', ({ target }) => {
    if ((news || picking) && target instanceof Element && target !== document.body && !target.closest('.tl-who,.tl-news')) close()
  })
  // Out of the page altogether no other element gets it.
  document.addEventListener('keydown', ({ key }) => {
    if (key === 'Tab' && (news || picking)) setTimeout(() => {
      if (!document.activeElement?.closest('.tl-who,.tl-news')) close()
    })
  })
  for (const type of ['pointerover', 'pointerleave', 'focusin', 'focusout']) sheet.root.addEventListener(type, link)

  const isEmpty = (one: TimelineDay) => one.first === null && !one.sessions.length && !one.sums.length && !one.private.length
  const state = (title: string, hint: string) => `<div class="ov-state"><h2>${title}</h2><p>${hint}</p></div>`
  const drawing: Drawing = {
    render(root) {
      if (!data || isEmpty(data)) tip.hide()
      if (!data) root.innerHTML = hasFailed ? state(words.time.failed, words.time.failedHint) : state(words.loading, '')
      else if (isEmpty(data)) root.innerHTML = data.keeping ? state(words.time.empty, words.time.emptyHint) : state(words.time.emptyOff, host.canChange ? words.time.emptyOffHint : '')
      else root.append(sheet.root)
    },
    wires(root, ctx) {
      if (!data || isEmpty(data)) return
      const { snapshot, graph, old, surface } = host.now()
      const secret = snapshot ? secretBots(snapshot) : new Set<string>()
      const unread = new Set(snapshot?.bots.filter((bot) => bot.unread && !secret.has(bot.id)).map(({ id }) => id))
      const top = root.getBoundingClientRect().top + (document.scrollingElement?.scrollTop ?? 0)
      const time: TimeCtx = { ...ctx, old: old !== null, tall: innerHeight - top - (surface === 'side' ? 0 : 40), idOf: (bot) => graph?.botId(bot) ?? null, isUnread: (bot) => bot !== null && unread.has(bot) }
      last = { root, ctx: time, paint: null as never, axis: null }
      paint()
    },
    light
  }
  function light(root: HTMLElement, { hover, pin }: Pick<Ctx, 'hover' | 'pin'>): void {
    const on = hover?.proj !== undefined || pin ? (hover ?? pin) : null
    for (const group of Array.from(root.querySelectorAll<SVGElement>('svg.w g.x'))) {
      group.classList.toggle('dim', on !== null && !(on.bot === undefined ? group.dataset.p === on.proj : group.dataset.b === on.bot))
    }
  }

  // ---- Zoom ----

  function limits(): Span {
    const { from, to, now } = data!
    return [from, isNow() && seen.range !== 'day' ? now : to]
  }
  function zoomTo([a, b]: Span): void {
    if (!zoom) trail.push(place('tl-scale'))
    // Rows for all it has reached stay: `paint` makes them wider with it.
    zoom = { a, b, rows: zoom?.rows ?? [shown!.window.a, shown!.window.end] }
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (!last || !data) return
      paint()
      onZoom()
    })
  }
  /** The axis of what will be drawn next: several steps may come before one frame. */
  function axisNow(): Axis | null {
    if (!last?.axis) return null
    return zoom ? straight([zoom.a, zoom.b], last.axis.x0, last.axis.x1) : last.axis
  }
  const isScale = (target: EventTarget | null): target is HTMLElement => target instanceof HTMLElement && target.classList.contains('scale')
  /** Along the hours, which run down in the sidebar. */
  const isUpright = () => host.now().surface === 'side'
  const placeOf = (event: MouseEvent) => {
    const box = sheet.root.getBoundingClientRect()
    return isUpright() ? event.clientY - box.top + sheet.root.scrollTop : event.clientX - box.left
  }

  sheet.root.addEventListener(
    'wheel',
    (event) => {
      const axis = axisNow()
      if (!isScale(event.target) || !axis || session) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
      const [dx, dy] = [event.deltaX * unit, event.deltaY * unit]
      const aside = event.shiftKey ? dx || dy : Math.abs(dx) > Math.abs(dy) ? dx : 0
      if (aside) zoomTo(moved(axis, aside, limits()))
      else if (dy) zoomTo(zoomed(axis, placeOf(event), Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.002)), limits()))
    },
    { passive: false }
  )
  sheet.root.addEventListener('dblclick', (event) => {
    if (isScale(event.target)) back()
  })
  // One finger moves it, two zoom.
  const fingers = new Map<number, number>()
  sheet.root.addEventListener('pointerdown', (event) => {
    if (!isScale(event.target)) return
    fingers.set(event.pointerId, placeOf(event))
    event.target.setPointerCapture(event.pointerId)
  })
  sheet.root.addEventListener('pointermove', (event) => {
    const before = fingers.get(event.pointerId)
    const axis = axisNow()
    if (before === undefined || !axis) return
    const at = placeOf(event)
    // A press that trembles is no move.
    if (!zoom && fingers.size === 1 && Math.abs(at - before) < 4) return
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1]
    if (other === undefined) zoomTo(moved(axis, before - at, limits()))
    else if (Math.abs(before - other) > 8) zoomTo(zoomed(axis, other, Math.abs(at - other) / Math.abs(before - other), limits()))
    fingers.set(event.pointerId, at)
  })
  for (const name of ['pointerup', 'pointercancel'] as const) sheet.root.addEventListener(name, (event) => void fingers.delete(event.pointerId))
  sheet.root.addEventListener('keydown', (event) => {
    const axis = axisNow()
    if (!isScale(event.target) || !axis || event.metaKey || event.ctrlKey || event.altKey) return
    const middle = (axis.x0 + axis.x1) / 2
    const step = (axis.x1 - axis.x0) * KEY_MOVE
    if (event.key === '+' || event.key === '=') zoomTo(zoomed(axis, middle, KEY_ZOOM, limits()))
    else if (event.key === '-') zoomTo(zoomed(axis, middle, 1 / KEY_ZOOM, limits()))
    else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) zoomTo(moved(axis, event.key === 'ArrowRight' || event.key === 'ArrowDown' ? step : -step, limits()))
    else if (event.key === '0') back()
    else return
    event.preventDefault()
  })
  /** As it was before somebody turned the wheel. */
  function back(): void {
    if (!zoom) return
    zoom = null
    trail = trail.filter((step) => !step.zoom && step.focus !== 'tl-scale')
    host.draw()
    host.focus('tl-scale')
  }
  let onZoom = () => {}

  // ---- Steps ----

  const place = (focus?: string): Step => {
    const { surface, bot } = host.now()
    return { surface, bot, zoom, session, focus }
  }
  const focused = () => (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.key : undefined)
  function forward(next: { bot?: string | null; zoom?: Zoom | null; session?: string | null }): void {
    trail.push(place(focused()))
    news = picking = false
    if (next.zoom !== undefined) zoom = next.zoom
    if (next.bot) visited.add(next.bot)
    session = next.session ?? null
    host.go(next.bot === undefined ? {} : { surface: 'one', bot: next.bot })
    // Up one level, or where another bot is chosen.
    host.focus(session || zoom ? 'tl-up' : 'tl-pick')
    tellWhere()
  }
  function backTo(step: Step): void {
    ;({ zoom, session } = step)
    host.go({ surface: step.surface, ...(step.surface === 'one' ? { bot: step.bot } : {}) })
    host.focus(step.focus, true)
    tellWhere()
  }
  const tellWhere = () => host.speak(document.getElementById('title')?.textContent ?? '')

  /** One step back: where it came from, or else one level up. */
  function stepBack(): boolean {
    const { surface, bot } = host.now()
    const step = trail.pop() ?? (session ? { surface, bot, zoom, session: null, focus: undefined } : zoom ? { surface, bot, zoom: null, session: null, focus: undefined } : surface === 'one' ? { surface: 'all' as const, bot, zoom: null, session: null, focus: undefined } : null)
    if (!step) return false
    backTo(step)
    return true
  }
  function reset(): void {
    zoom = session = null
    trail = []
    news = picking = false
    tip.hide()
  }

  function toDay(next: string | null): void {
    wish = { day: next === null || next >= today() ? null : next, range: NEAR[wish.range] ? 'busy' : wish.range }
    reset()
    follow()
  }
  const isFirst = () => data === null || (data.first === null ? true : data.day <= data.first)

  function close(): void {
    if (!news && !picking) return
    news = picking = false
    host.draw()
  }
  function press(button: HTMLElement): boolean {
    const verb = button.dataset.tl
    if (news && verb !== 'news' && !button.closest('.tl-pop')) {
      news = false
      host.draw()
    }
    if (picking && verb !== 'pick' && !button.closest('.tl-pop')) {
      picking = false
      host.draw()
    }
    if (verb === undefined) return false
    const [what, ...rest] = verb.split(':') as [string, ...string[]]
    const value = rest.join(':')
    if (what === 'day' && button.getAttribute('aria-disabled') === 'true') return true
    if (what === 'day') toDay(value === 'today' ? null : moveDay(wish.day ?? today(), Number(value)))
    else if (what === 'range') {
      const range = value as Range
      wish = { day: NEAR[range] ? null : wish.day, range }
      reset()
      // When all of it is here it is drawn at once. Else the hours on screen keep their name until the answer.
      const days = wanted(wish)
      if (data && days.at(-1) === data.day && (days.length === 2) === data.from < boundary(data.day)) seen = wish
      follow()
      host.draw()
    } else if (what === 'zoom' && shown) {
      const [a, b] = rest.map(Number) as [number, number]
      const span = around({ a, b }, shown)
      forward({ zoom: { a: span[0], b: span[1], rows: span }, session: null })
    } else if (what === 'bot') forward({ bot: value || null })
    else if (what === 'session') openSession(value)
    else if (what === 'up') up(value)
    else if (what === 'pick') {
      picking = !picking
      host.draw()
    } else if (what === 'all') {
      picking = false
      up('all')
      host.focus('tl-pick')
    } else if (what === 'ignore' || what === 'restore') ignore(Number(rest[0]), Number(rest[1]), what === 'ignore')
    else if (what === 'news') {
      const list = unread()
      if (list.length === 1 && !news) host.open('bot', list[0]!.id)
      else {
        news = !news
        host.draw()
      }
    } else if (what === 'chat') {
      news = false
      host.draw()
      host.open('bot', value)
    } else if (what === 'open') host.open('session', value)
    return true
  }
  /** Where a day begins, also when the one before is joined to it. */
  const boundary = (day: string) => new Date(`${day}T00:00`).getTime()
  function openSession(id: string): void {
    const found = shown?.whole.find((one) => one.id === id)
    if (!found) return
    const { surface, bot } = host.now()
    forward({ ...(surface === 'one' && bot === found.botId ? {} : { bot: found.botId }), session: id })
  }
  function up(to: string): void {
    const { bot } = host.now()
    trail = []
    backTo(to === 'all' ? { surface: 'all', bot, zoom: null, session: null, focus: undefined } : { surface: 'one', bot, zoom: null, session: null, focus: undefined })
  }
  let ignoredAt = -Infinity
  const rowsInList = () => Array.from(sheet.root.querySelectorAll<HTMLElement>('[data-key^="w-"]'))
  /** Shown at once; the worker keeps it, and its next answer says the same. */
  function ignore(item: number, since: number, on: boolean): void {
    // The next one has moved to where this one was: a second press of a double one is not for it.
    if (!data || (on && Date.now() - ignoredAt < SAME_PRESS)) return
    if (on) ignoredAt = Date.now()
    const before = data
    const title = data.waiting.items.find((one) => one.item === item)?.title
    const mark = (one: TimelineDay['waiting']['items'][number]) => {
      if (one.item !== item) return one
      const { ignored: _old, ...rest } = one
      return on ? { ...rest, ignored: since } : rest
    }
    data = { ...data, waiting: { ...data.waiting, items: data.waiting.items.map(mark) } }
    const next = data
    // It goes on with the one that is in its place now.
    const place = rowsInList().findIndex((one) => one.dataset.key === `w-${item}`)
    host.draw()
    const rows = rowsInList()
    host.focus((rows[Math.min(place, rows.length - 1)] ?? sheet.root.querySelector<HTMLElement>('.tl-fold'))?.dataset.key)
    if (on) host.say(() => words.time.ignoredOne(title ?? words.time.noTitle), () => ignore(item, since, false))
    host.ignore(item, since, on).catch(() => {
      if (data === next) data = before
      host.say(() => words.notSaved)
      host.draw()
    })
  }

  // ---- The header ----

  const unread = () => {
    const { snapshot } = host.now()
    if (!snapshot) return []
    const secret = secretBots(snapshot)
    return snapshot.bots.filter((bot) => bot.unread === true && !secret.has(bot.id))
  }
  /** Whose hours these are, and a press opens the list of the others, each with its own. */
  function picker(): string {
    const { surface, bot, graph, snapshot } = host.now()
    const ctx = last?.ctx
    if (!ctx || !shown || !data) return ''
    const T = words.time
    const day = shown
    const all = ctx.theme.icon('bot', { size: 27 })
    const isOne = surface === 'one'
    const name = isOne ? day.botLabel(bot) : words.tabAll
    const button = `<button class="tl-pick" data-tl="pick" data-key="tl-pick" aria-expanded="${picking}" aria-haspopup="true" title="${T.choose}"><span>${isOne ? avatar(ctx, name, 28) : all}</span><span class="n">${esc(name)}</span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5L6 7.5L9 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
    if (!picking) return button
    const names = [...ctx.D.order, ...(day.whole.some((work) => work.botId === null) || ctx.D.loose.length ? [LOOSE] : []), ...data.bots.map((one) => day.botLabel(one.id)).filter(day.isGone)]
    const rows = [...new Set(names)]
      .filter((one) => !day.isSecret(one))
      .map((one) => ({ one, id: one === LOOSE ? null : (graph?.botId(one) ?? data!.bots.find(({ id }) => day.botLabel(id) === one)?.id ?? null) }))
      .map((row) => ({ ...row, work: workOf(day.today.filter((one) => one.projectId !== null && one.botId === row.id)), wants: row.id === null || !isNow() ? 0 : data!.off.includes('items') ? (snapshot?.bots.find(({ id }) => id === row.id)?.needsYou ?? 0) : waitsNow(day, row.id) }))
      // Whoever has something for the owner first: that is what one opens it for.
      .sort((x, y) => y.wants - x.wants || y.work - x.work)
    const row = (verb: string, key: string, picture: string, say: string, more: string, isHere: boolean, wants = 0) => `<button data-tl="${esc(verb)}" data-key="${esc(key)}" title="${esc(day.nameOf(say))}"${isHere ? ' aria-current="true"' : ''}><span>${picture}</span><span>${esc(say)}</span>${wants ? `<b>${esc(words.glance.forYou(wants))}</b>` : ''}<small>${more}</small></button>`
    return `${button}<div class="tl-pop">${row('all', 'b-all', all, words.tabAll, T.len(workOf(day.today.filter((one) => one.projectId !== null))), !isOne)}${rows.map(({ one, id, work, wants }) => row(`bot:${id ?? ''}`, `b-${one}`, `${avatar(ctx, one, 28)}${ctx.isUnread(id) ? `<i class="tl-dot" title="${T.unreadDot}"></i>` : ''}`, one, work ? T.len(work) : T.none, isOne && one === name, wants)).join('')}</div>`
  }
  const write = (element: HTMLElement, html: string) => {
    if (element.dataset.html !== html) element.innerHTML = element.dataset.html = html
  }

  interface Title {
    /** As HTML. */
    html: string
    sub?: string
    isQuiet?: boolean
  }
  function titleOf(): Title {
    const { surface, bot, snapshot, graph, old } = host.now()
    const isOne = surface === 'one'
    if (!data || !shown || data.detail === 'sums' || session !== null || (isOne && (bot === null || shown.isSecret(shown.botLabel(bot))))) return { html: esc(plainTitle()) }
    const counts = (snapshot?.bots ?? []).filter((one) => !one.private && (!isOne || one.id === bot)).map(({ needsYou }) => needsYou)
    const stops = old || !graph ? 0 : graph.D.ses.filter((one) => one.kind === 'stop' && (!isOne || (one.bot !== null && graph.botId(one.bot) === bot))).length
    const count = counts.includes(null) ? '?' : counts.reduce<number>((sum, one) => sum + one!, 0)
    return sentence(shown, { count, isRead: !data.off.includes('items'), stops }, isOne ? bot : undefined)
  }
  function plainTitle(): string {
    const T = words.time
    if (!data) return T.views.timeline
    if (!shown) return `${T.views.timeline}${words.comma}${dayName(data.from)}`
    const { surface, bot } = host.now()
    const own = session === null ? undefined : findSession(shown, session)
    if (data.detail === 'sums') return T.titleSums(dayName(data.from))
    if (own) {
      const { works, waits, isBlank } = extentOf(shown, own)
      return isBlank ? T.titleSessionBlank : T.titleSession(T.len(works), T.len(waits))
    }
    if (surface === 'one' && shown.isSecret(shown.botLabel(bot))) return T.titleSecret(shown.botLabel(bot), shown.secrets.find(({ key }) => key === bot)?.sessions ?? null)
    const when = zoom ? '' : windowName(data, seen.range)
    const scope = shown.scopeFor(null)
    const view = shown.view
    // One with less than a minute has no row either.
    const worked = rowsOf(within(shown.all.filter((work) => work.botId === null), view))
    const projects = worked.filter(({ work }) => work >= 60_000).length || worked.length
    const span = when || T.fromTo(hm(view[0]), hm(view[1]))
    return scope.work ? T.titleLoose(when, projects, T.len(scope.work)) : host.now().graph?.RAW.bots.length ? T.titleLooseNone(span) : T.titleNone(span)
  }

  function head({ title, sub, crumbs, news: place, bar, who }: Parameters<Times['head']>[0]): void {
    const T = words.time
    const { surface, bot, old } = host.now()
    const say = titleOf()
    write(title, say.html)
    title.classList.toggle('quiet', say.isQuiet === true)
    onZoom = () => head({ title, sub, crumbs, news: place, bar, who })
    // Its own data can be older than the snapshot.
    const age = data && isNow() ? Date.now() - data.now : 0
    const late = old ?? (hasFailed && age > 60_000 ? words.old(Math.floor(age / 60_000)) : null)
    write(sub, `${late ? `<span class="ov-old">${late}</span>` : ''}${say.sub ? `<span>${say.sub}</span>` : ''}`)

    const steps: string[] = []
    if (data && shown && !isEmpty(data)) {
      const own = session === null ? undefined : findSession(shown, session)
      const link = (to: string, name: string, isUp: boolean) => `<button class="link" data-tl="up:${to}"${isUp ? ' data-key="tl-up"' : ''}>${esc(name)}</button>`
      const deep = own !== undefined || zoom !== null
      if (surface === 'one' && deep) steps.push(link('all', words.tabAll, false), link('bot', shown.botLabel(bot), true))
      else if (zoom) steps.push(link('all', words.tabAll, true))
      if (own) steps.push(`<b>${esc(own.name)}</b>`)
      else if (zoom) steps.push(`<b>${T.fromTo(hm(zoom.a), hm(zoom.b))}</b>`)
    }
    write(crumbs, steps.join('<span aria-hidden="true">›</span>'))

    const list = unread()
    const ctx = last?.ctx
    const pill = `<i></i>${T.unread(list.length)}`
    const rows = news && ctx ? `<div class="tl-pop">${list.map((one) => `<button data-tl="chat:${esc(one.id)}" data-key="tl-chat-${esc(one.id)}"><span>${avatar(ctx, host.now().graph?.botLabel(one.id) ?? one.name, 28)}</span><span>${esc(T.chatOf(one.name))}</span>${ARROW(RIGHT)}</button>`).join('')}</div>` : ''
    write(place, !list.length ? '' : host.canChange ? `<button class="tl-new" data-tl="news" data-key="tl-news"${list.length > 1 ? ` aria-expanded="${news}"` : ''}>${pill}</button>${rows}` : `<span class="tl-new">${pill}</span>`)

    write(who, picker())
    bar.hidden = session !== null || data === null
    if (!data) return
    const isToday = isNow()
    const step = (by: string, name: string, picture: string, isOff: boolean) => `<button data-tl="day:${by}" data-key="tl-day${by}" aria-label="${name}" title="${name}" aria-disabled="${isOff}">${ARROW(picture)}</button>`
    const isYesterday = !isToday && data.day === moveDay(today(), -1)
    write(
      bar,
      `<div class="tl-day">${step('-1', T.dayBefore, LEFT, isFirst())}<b>${isToday ? T.today : dayName(new Date(data.to - 1).getTime())}</b>${step('1', T.dayAfter, RIGHT, isToday)}</div>` +
        (data.detail === 'sums' ? '' : `<div class="tabs" role="group" aria-label="${T.range}">${RANGES.map((one) => `<button data-tl="range:${one}" data-key="tl-${one}" aria-pressed="${!zoom && seen.range === one}" aria-label="${T.ranges[one]}"><span class="long">${T.ranges[one]}</span><span class="brief">${T.rangesShort[one]}</span></button>`).join('')}</div>`) +
        // After the others, so that none of them moves when it comes.
        (isToday || isYesterday ? '' : `<button class="link" data-tl="day:today" data-key="tl-today">${T.toToday}</button>`)
    )
  }

  return {
    drawing,
    follow: () => follow(),
    key: () => `${stamp.length} ${stamp} ${hasFailed}`,
    head,
    press,
    escape() {
      if (tip.close()) return true
      if (news || picking) {
        const from = news ? 'tl-news' : 'tl-pick'
        news = picking = false
        host.draw()
        host.focus(from)
        return true
      }
      return host.fold() || stepBack()
    },
    reset,
    close,
    page: () => session ?? '',
    isLive: () => data !== null && isNow() && data.sessions.some((one) => one.pieces.some((piece) => piece.running)),
    gone: () => {
      const { snapshot, graph } = host.now()
      if (!data || !snapshot || !graph) return []
      const { bot } = host.now()
      const all = show({ day: data, snapshot, graph, old: true, range: 'day', zoom: null, bot })
      return [...new Set([...data.sessions, ...data.sums, { bot }].map((one) => all.botLabel(one.bot)))].filter(all.isGone)
    },
    hold() {
      if (!sheet.root.isConnected) return
      held = scrolls()
      tip.hold()
    },
    knows: (bot) => (bot !== null && visited.has(bot)) || (data !== null && (data.sessions.some((one) => one.bot === bot) || data.sums.some((one) => one.bot === bot)))
  }
}
