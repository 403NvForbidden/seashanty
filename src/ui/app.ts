// One page: holds what the owner is looking at, draws it, and turns presses into requests. The full
// page and the sidebar are both this, with different drawings (page.ts, panel.ts).
import type { PluginRequests } from 'orca'
import type { FocusAnswer, Settings, Surface as PageKind, Theme } from '../protocol.ts'
import type { Snapshot } from '../types.ts'
import { createAdjuster } from './adjust.ts'
import { causeOf, mayPass, type Cause } from './cause.ts'
import { patchFor } from './deep-sea.ts'
import { all } from './dom.ts'
import { foldKey, helpers, type Ctx, type Drawing, type LayoutDrawing, type Pick, type SideDrawing, type ThemeParts } from './drawing.ts'
import { createFaces, letterFace } from './faces.ts'
import { createGear } from './gear.ts'
import { botName, buildGraph, loopingCount, type Graph, type Surface, type View } from './graph.ts'
import { inOrca } from './host.ts'
import { Lights } from './lights.ts'
import { connect, OLD_MS, type News } from './link.ts'
import { CREW, esc, GEAR, LOCK, renewButton, setBots } from './parts.ts'
import { timeCss } from './time/css.ts'
import { secretBots } from './time/shown.ts'
import { hm } from './time/clock.ts'
import { createTimes } from './time/times.ts'
import { FOLD } from './sides/column.ts'
import { createToday } from './today.ts'
import { ONLY_WORK_MOVES, onlyWork } from './motion.ts'
import { shellCss } from './shell-css.ts'
import { travel } from './travel.ts'
import { setAtLeast, setLanguage, spokenIn, words, type Count } from './words.ts'

/** Beside the one of the main bot: see shell-css.ts. */
const COLOURS = 8
/** Crossing one of these widths draws again; anything else only moves the lines. */
const WIDTHS = [520, 640, 760, 900, 1100, 1280]

/** `undefined`: moved, and the worker has not said yet where to. */
export type Focus = FocusAnswer | undefined

/** Nobody has one yet: then there is nothing to say about whose they are. */
const isNone = ({ atLeast, projects }: Snapshot): boolean => !atLeast && projects.every((project) => project.sessions === 0)
/** Whether every session is on the page of its bot or on that of "No bot": of a private project nobody says whose they are. */
const isAllSeen = ({ atLeast, projects }: Snapshot): boolean =>
  !atLeast && projects.every((project) => project.sessions === 0 || (!project.private && [...project.active, ...project.done, ...project.unknown].every(({ owner }) => owner !== null)))

export interface Parts {
  kind: PageKind
  themes: readonly ThemeParts[]
  layouts?: readonly LayoutDrawing[]
  sides?: readonly SideDrawing[]
}

export interface App {
  /** The sidebar moved with the owner. */
  setFocus(focus: Focus): void
  /** Asked for again whenever the picture may have changed. */
  onSnapshot(run: () => void): void
}

const SHELL = `<div class="page">
<header class="top"><div class="ov-t"><h1 id="title"></h1><div class="sub" id="sub"></div><nav class="tl-crumbs" id="crumbs" hidden></nav><div class="tl-news" id="news" hidden></div><button class="link ov-right" id="ov-right" data-key="right" hidden></button></div>
<div class="ov-c"><div class="tl-bar" id="bar" hidden></div><div class="tabs" role="group"><button data-go="one" data-key="tab-one"></button><button data-go="all" data-key="tab-all"></button></div><div class="tabs" id="looks" role="group"><button data-set="view:map" data-key="look-map"></button><button data-set="view:timeline" data-key="look-timeline"></button></div><button class="ov-gear" data-set="open" data-key="gear">${GEAR}</button><div class="ov-end"><div class="tl-who" id="who" hidden></div><div class="ov-read" id="read"></div></div></div></header>
<div class="frame" id="frame"><main class="stage" id="stage"></main><span id="renew-side" hidden></span><button class="ov-gear" id="gear-side" data-set="open" data-key="gear-side" hidden>${GEAR}</button></div>
<footer class="foot"><div class="key" id="key"></div></footer>
</div><div id="live" role="status" class="ov-sr"></div>`

const byId = (id: string): HTMLElement => document.getElementById(id)!
const byKey = (key: string | undefined): HTMLElement | null =>
  key === undefined ? null : document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)

export function startApp({ kind, themes, layouts = [], sides = [] }: Parts, host = inOrca()): App {
  const { plugin, canChange } = host
  const addStyle = (css: string) => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }))
  addStyle(shellCss)
  addStyle(timeCss)
  for (const side of sides) addStyle(side.css)
  const themeStyle = addStyle('')
  if (ONLY_WORK_MOVES) addStyle(onlyWork)
  // From the first frame on: the settings come later, and nothing of the full page belongs in the sidebar.
  document.body.dataset.view = kind === 'panel' ? 'side' : 'one'
  document.body.insertAdjacentHTML('beforeend', SHELL)
  setLanguage(spokenIn(host.locale))
  writeShell()
  const root = byId('stage')
  const frame = byId('frame')
  const calm = matchMedia('(prefers-reduced-motion:reduce)')

  const lights = new Lights()
  const open = new Set<string>()
  /** The line of a project's other bots that was pressed last, and where in the picture it was. */
  let held: { key: string; y: number; width: number } | null = null
  const faces = createFaces((id, code) => link.upload(id, code), () => {
    drawnData = ''
    drawIfChanged()
  })
  let surface: Surface = kind === 'panel' ? 'side' : 'one'
  /** The bot in view, once it is chosen; `null` is "No bot". In the sidebar: the one picked by hand. */
  let bot: string | null | undefined
  /** The sidebar only. */
  let focus: Focus
  let pin: { bot?: string; project?: string; key: string | undefined } | null = null
  let hover: Pick | null = null
  let graph: Graph | null = null
  let ctx: Ctx | null = null
  let drawnView = ''
  let drawnData = ''
  let styled: Theme | null = null
  let timers: ReturnType<typeof setTimeout>[] = []
  let lightTimer: ReturnType<typeof setTimeout> | undefined
  let spoken: ReturnType<typeof setTimeout> | undefined
  /** The sessions the last spoken words are about. */
  let spokenOf: readonly string[] = []
  let width = 0
  let height = 0
  let onScreen = true
  /** A drawing between a press and its release would lose the press. */
  let pressed = false
  let waiting = false
  /** The owner is here: a picture taken of a hidden window clears no mark. */
  let present = false
  let toldViewed = ''
  /** "Start over" was pressed once. */
  let resetting = false
  let snapshotHeard = () => {}
  /** "Refresh now" was pressed, and what came of it is not here yet. */
  let isRenewing = false
  /** What it was called for last. `undefined`: never, and the first call comes also without a picture. */
  let heardOf: Snapshot | null | undefined

  const link = connect(plugin, kind, (news) => void hear(news), {
    now: () => Date.now(),
    later: (run, ms) => setTimeout(run, ms),
    cancel: (timer) => clearTimeout(timer as number)
  }, spokenIn(host.locale))
  const adjuster = createAdjuster({
    canChange,
    graph: () => graph,
    adjust: (op, key, to) => plugin.request('adjust', { op, key, ...(to === undefined ? {} : { bot: to }) }),
    undo: (token) => plugin.request('undo', { token }),
    refresh: () => link.refresh(),
    byKey,
    gear: () => gear.button(),
    openPage: (id) => void openIt({ kind: 'page', bot: id }),
    // After the press that chose it, which would close it again.
    openGear: (button) => void setTimeout(() => gear.toggle(button))
  })
  const privates = () =>
    link.unreadable || !link.settings ? '' : JSON.stringify([link.settings.privateProjects, link.snapshot?.projects.filter((project) => project.private).map(({ key, responsible }) => [key, responsible]), link.snapshot && [...secretBots(link.snapshot)]])
  const today = createToday({
    day: (day) => plugin.request('timeline', { day }),
    draw: () => drawIfChanged(),
    now: () => ({ isSeen: isGlance() && !document.hidden && sideBot() !== undefined && link.settings?.times === 'on', snapshot: link.snapshot, version: link.version, privates: privates() })
  })
  const timeline = createTimes({
    day: (day) => plugin.request('timeline', { day }),
    ignore: (item, since, on) => plugin.request('ignore', { item, since, on }),
    draw: () => draw(),
    go: (to) => go(to),
    focus(key, isSeen = false) {
      const element = byKey(key)
      element?.focus({ preventScroll: true })
      if (isSeen) element?.scrollIntoView({ block: 'nearest' })
    },
    open: (kind, key) => (canChange ? void openIt({ kind, key }) : sayWhere(key)),
    fold: () => closeCrews('.tl-fold,.more'),
    say: (text, undo) => adjuster.say(text, undefined, undo),
    speak,
    canChange,
    now: () => ({
      isSeen: isTimeline() && !document.hidden && (kind === 'page' || sideBot() !== undefined),
      snapshot: link.snapshot, version: link.version, graph, surface,
      bot: kind === 'panel' ? (sideBot() ?? null) : link.snapshot ? chooseBot(link.snapshot) : null,
      project: focus?.kind === 'project' ? focus.project : null,
      old: link.snapshot ? oldSay(link.snapshot) : null,
      privates: privates()
    })
  })
  /** Of a private project the sidebar has only a lock, in every drawing. */
  const isTimeline = () => (kind === 'page' ? link.settings?.view === 'timeline' : link.settings?.side === 'timeline' && focus?.kind !== 'private')
  /** The first way to draw the sidebar has titles and times. */
  const isGlance = () => kind === 'panel' && link.settings !== null && drawingOf(link.settings) === sides[0] && focus?.kind !== 'private'
  const gear = createGear(themes, canChange, () =>
    link.settings && { settings: link.settings, motion: motionChoice(link.settings), dark: isDark(link.settings), snapshot: link.snapshot }
  )

  // ---- What is chosen ----

  /** Everything outside the drawing, which is made again with every change. */
  function writeShell(): void {
    document.documentElement.lang = words.lang
    document.title = words.title
    document.querySelector('.tabs:has([data-go])')!.setAttribute('aria-label', words.look2)
    for (const tab of all('.tabs [data-go]')) tab.textContent = tab.dataset.go === 'all' ? words.tabAll : words.tabOne
    byId('looks').setAttribute('aria-label', words.time.look)
    byId('crumbs').setAttribute('aria-label', words.time.where)
    for (const tab of all('#looks button')) tab.textContent = tab.dataset.set === 'view:map' ? words.time.views.map : words.time.views.timeline
    for (const one of all('.ov-gear')) {
      one.title = words.settings
      one.setAttribute('aria-label', words.settings)
    }
  }

  /** At once and everywhere. Without settings nobody knows what was chosen, so it stays as it is. */
  function chooseLanguage({ language }: Settings): void {
    if (!setLanguage(language === 'zh' || language === 'en' ? language : spokenIn(host.locale))) return
    writeShell()
    adjuster.translate()
    speak('')
    hover = null
  }

  const motionChoice = (settings: Settings) => settings.motion ?? (calm.matches ? 'off' : 'on')
  const isDark = (settings: Settings) =>
    settings.mode === 'follow' ? document.documentElement.classList.contains('dark') : settings.mode === 'dark'
  const themeOf = (settings: Settings) => themes.find((theme) => theme.id === settings.theme) ?? themes[0]!
  const drawingOf = (settings: Settings): Drawing =>
    isTimeline()
      ? timeline.drawing
      : surface === 'one'
      ? themeOf(settings).single
      : surface === 'all'
        ? (layouts.find((layout) => layout.id === settings.layout) ?? layouts[0]!)
        : (sides.find((side) => side.id === settings.side) ?? sides[0]!)

  /** How old the data on screen is, once it is old; the worker says so, or it stopped saying anything. */
  function oldness(snapshot: Snapshot): string | null {
    const age = Date.now() - (snapshot.readAt ?? 0)
    if (snapshot.status !== 'stale' && !link.lost && age < OLD_MS) return null
    return words.old(Math.floor(age / 60_000))
  }

  /** The same, and why there is nothing newer. */
  function oldSay(snapshot: Snapshot): string | null {
    const old = oldness(snapshot)
    return old && snapshot.status === 'stale' ? `${old}${words.colon}${words.cannot[causeOf(snapshot.failure)].short}` : old
  }

  /** Has a line in the picture: sessions in a project, or the owner made it responsible for one. */
  const hasLine = (snapshot: Snapshot, id: string) =>
    snapshot.projects.some((project) =>
      project.private
        ? !project.hidden && project.responsible.includes(id)
        : (!project.hidden || project.surfacedBy.length > 0) && project.links.some((line) => line.botId === id)
    )

  /**
   * The bot opened last. The first time, of the bots with a line the one with most items waiting, and
   * "No bot" when none has one: never an empty picture beside sessions. Only a complete list can take
   * one away.
   */
  function chooseBot(snapshot: Snapshot): string | null {
    const known = (id: string | null) => id === null || snapshot.bots.some((one) => one.id === id) || (isTimeline() && timeline.knows(id))
    if (bot !== undefined && (known(bot) || snapshot.botsStale)) return bot
    if (link.lastViewed && known(link.lastViewed.bot)) return (bot = link.lastViewed.bot)
    const most = snapshot.bots.filter((one) => hasLine(snapshot, one.id)).sort((a, b) => (b.needsYou ?? 0) - (a.needsYou ?? 0))[0]?.id ?? null
    // The first picture comes before the counts, and an empty Orca says nothing: until then this is only a guess.
    bot = snapshot.projects.length > 0 && snapshot.bots.some((one) => one.needsYou !== null) ? most : undefined
    return most
  }

  /** Whose tree the sidebar shows; `undefined`: nobody's yet. */
  function sideBot(): string | null | undefined {
    if (!focus) return graph?.botId(graph.bot) ?? undefined
    if (focus.kind === 'none') return bot
    return focus.kind === 'private' ? null : focus.bot
  }

  function go(next: { surface?: Surface; bot?: string | null }): void {
    if (next.bot !== undefined) bot = next.bot
    if (next.surface && next.surface !== surface) {
      surface = next.surface
      pin = null
      gear.close()
    }
    hover = null
    adjuster.closeMenu()
    draw()
  }

  // ---- News ----

  async function hear({ started, show }: News): Promise<void> {
    if (link.settings) chooseLanguage(link.settings)
    const pictures = link.snapshot && faces.prepare(link.snapshot.bots.map((one) => one.id), link.avatars)
    if (pictures && (await pictures)) drawnData = ''
    lights.start(started)
    if (show) {
      bot = show.bot
      surface = 'one'
      pin = null
      drawnData = ''
      timeline.reset()
    }
    if (started.length) announceStarts(started)
    timeline.follow()
    today.follow()
    drawIfChanged()
    // The hello every 10 s is heard as well, and mostly brings the picture there is.
    if (link.snapshot === heardOf) return
    heardOf = link.snapshot
    snapshotHeard()
  }

  function announceStarts(keys: readonly string[]): void {
    const sessions = (link.snapshot?.projects ?? []).flatMap((project) =>
      project.private ? [] : [...project.active, ...project.done, ...project.unknown].map((session) => ({ session, project }))
    )
    const lines = keys.flatMap((key) => {
      const found = sessions.find(({ session }) => session.key === key)
      const owner = link.snapshot?.bots.find((one) => one.id === found?.session.owner?.botId)
      return found ? [words.launched(owner ? botName(owner) : null, found.project.name)] : []
    })
    spokenOf = keys
    speak(lines.join(words.semi))
  }

  /** For screen readers only. */
  function speak(text: string): void {
    const live = byId('live')
    live.textContent = ''
    clearTimeout(spoken)
    if (text) spoken = setTimeout(() => (live.textContent = text), 100)
  }

  /**
   * What names somebody goes when its time is over, or when it is not on the picture any more: its
   * project was made private, or nothing can be read.
   */
  function dropNames(): void {
    const shown = new Set(graph?.D.ses.map((session) => session.id))
    if (!lights.lit(Date.now()).size || spokenOf.some((key) => !shown.has(key))) speak('')
    adjuster.recheck()
  }

  // ---- Drawing ----

  /** Every read makes a new version; most change nothing that is drawn. */
  function dataKey(): string {
    const { snapshot, settings } = link
    if (!snapshot) return `${link.lost} ${link.unreadable}`
    const now = Date.now()
    const ago = snapshot.projects.flatMap((project) =>
      project.private ? [] : [...project.active, ...project.done, ...project.unknown].map((session) => words.ago((now - session.stateStartedAt) / 3_600_000))
    )
    const { version: _version, readAt: _readAt, ...content } = snapshot
    return JSON.stringify([content, settings, ago, oldness(snapshot), [...lights.lit(now)], isTimeline() && timeline.key(), isGlance() && today.key()])
  }

  function drawIfChanged(): void {
    if (dataKey() !== drawnData) return draw()
    // Only the time of the data is another one.
    const at = link.snapshot?.readAt
    for (const one of all('#stage .ov-at')) if (at) one.textContent = hm(at)
    writeFoot()
  }

  function draw(): void {
    if (pressed) {
      waiting = true
      return
    }
    waiting = false
    drawnData = dataKey()
    for (const timer of timers) clearTimeout(timer)
    timers = []
    const { snapshot, settings } = link
    if (settings) dress(settings, !snapshot || oldness(snapshot) !== null)
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const key = focused?.dataset.key
    const inside = focused !== null && (gear.element.contains(focused) || adjuster.owns(focused))
    const message = messageFor(snapshot, settings)
    if (message || !snapshot || !settings) {
      graph = ctx = null
      drawnView = ''
      clearStage()
      root.innerHTML = message ?? ''
      setLive(0)
      tellRight(true)
      writeHead()
      writeFoot()
    } else drawGraph(snapshot, settings)
    byId('gear-side').hidden = surface !== 'side' || root.querySelector('button[data-set],button[data-more]') !== null
    // It stands in every state: also where nothing could be read, or no bot is chosen.
    const renewing = byId('renew-side')
    renewing.hidden = byId('gear-side').hidden || !canChange
    renewing.innerHTML = renewing.hidden ? '' : renewButton(isRenewing)
    width = root.clientWidth
    height = root.clientHeight
    gear.mark()
    gear.refresh()
    dropNames()
    if (key && !inside) byKey(key)?.focus({ preventScroll: true })
  }

  /** The lists of a project's other bots, and those of the sidebar, are for this visit only. `false`: none was open. */
  function foldCrews(): boolean {
    const crews = [...open].filter((key) => [CREW, FOLD, 'tl'].includes(key.split('|')[0]!))
    for (const key of crews) open.delete(key)
    held = null
    return crews.length > 0
  }
  /** By Escape: back to the line that opened it. */
  function closeCrews(folds = isGlance() ? '.sc-fold' : ''): boolean {
    if (!folds && (surface !== 'one' || isTimeline())) return false
    const line = folds ? document.querySelector<HTMLElement>(`:is(${folds})[aria-expanded=true]`)?.dataset.key : document.activeElement?.closest('.ov-crew')?.querySelector<HTMLElement>('[data-old]')?.dataset.key
    if (!foldCrews()) return false
    draw()
    byKey(line)?.focus({ preventScroll: true })
    return true
  }

  /** Where it is in the picture, whatever is scrolled. */
  const placeOf = (line: HTMLElement) => line.getBoundingClientRect().top - root.getBoundingClientRect().top
  /**
   * A tree that got taller finds another middle. The line that opened the list stays where it was pressed: else it
   * slides away from under the pointer, and the press that should close it hits a bot. So its projects begin lower, and
   * nothing else moves.
   */
  function holdLine(): void {
    if (!held) return
    const { key, y, width: was } = held
    const projects = byKey(key)?.closest('section')?.parentElement
    if (!projects || root.clientWidth !== was) return void (held = null)
    const rest = () => y - placeOf(byKey(key)!)
    if (rest() < -1) return void (frame.scrollTop -= rest())
    const own = parseFloat(getComputedStyle(projects).paddingTop)
    // Where the projects stand in the middle, half of what is added goes to the bottom: a few steps, then it is there.
    for (let more = 0, n = 0; n < 16 && Math.abs(rest()) > 0.2; n++) {
      more = Math.max(0, more + rest())
      projects.style.paddingTop = `${own + more}px`
      wire()
    }
  }

  function clearStage(): void {
    root.className = 'stage'
    root.removeAttribute('style')
    root.innerHTML = ''
  }

  function drawGraph(snapshot: Snapshot, settings: Settings): void {
    const old = oldness(snapshot)
    setAtLeast(snapshot.atLeast)
    if (old) lights.clear()
    const inside = focus?.kind === 'project' || focus?.kind === 'private' ? focus : null
    const shown = surface === 'side' ? (sideBot() ?? null) : chooseBot(snapshot)
    const now = Date.now()
    const view: View = { surface, bot: shown, focus: inside, lit: lights.lit(now), old: old !== null, now }
    graph = buildGraph(snapshot, view)
    setBots(whoIsWho(snapshot, graph))
    const picked = pinned(graph)
    if (!picked) pin = null

    const drawing = drawingOf(settings)
    const drawn = graph
    const viewKey = () => [surface, isTimeline() ? `timeline ${shown} ${timeline.page()}` : drawn.botId(drawn.bot), surface === 'all' && settings.layout, surface === 'side' && [settings.side, drawn.here?.project, drawn.here?.ses?.id]].join('|')
    const enter = viewKey() !== drawnView
    drawnView = viewKey()
    if (enter) foldCrews()
    const motion = !old && motionChoice(settings) === 'on'
    const theme = themeOf(settings)
    const looping = isTimeline() ? Number(old === null && timeline.isLive()) : loopingCount(graph, surface, old !== null)
    setLive(looping)
    ctx = {
      RAW: graph.RAW,
      D: graph.D,
      P: { v: surface, bot: graph.bot, focus: graph.here ? 'session' : 'bot' },
      here: graph.here,
      theme,
      today: today.look(snapshot, graph, old !== null, settings.times === 'on'),
      motion,
      enter,
      pin: picked,
      hover,
      travel: (svg, d, options = {}) => travel(svg, d, options, { on: motion && (!options.loop || looping > 0), mote: theme.mote() }),
      later(run, ms) {
        const timer = setTimeout(run, ms)
        timers.push(timer)
        return timer
      },
      h: helpers(graph, snapshot, { old, open, canChange, isRenewing }, root)
    }
    // Before the drawing, which has the height that the head leaves.
    if (surface !== 'side') writeRead()
    if (!isTimeline()) writeHead()
    const scroller = document.scrollingElement!
    const at = [scroller.scrollTop, frame.scrollTop, root.scrollLeft, sideways()?.scrollLeft ?? 0] as const
    if (isTimeline()) timeline.hold()
    clearStage()
    if (safely(() => drawing.render(root, ctx!))) wire()
    if (isTimeline()) writeHead()
    writeFoot()
    // Drawing may find that the session it showed is gone, and shows its bot instead: from its top, and once.
    const isOther = enter || viewKey() !== drawnView
    drawnView = viewKey()
    ;[scroller.scrollTop, frame.scrollTop, root.scrollLeft] = isOther ? [0, 0, 0] : at
    holdLine()
    const wide = sideways()
    if (wide && !isOther) wide.scrollLeft = at[3]
    tellRight(true)
    document.documentElement.toggleAttribute('data-stale', old !== null)
    root.title = surface === 'side' && old ? oldSay(snapshot)! : ''
    afterPaint()
  }

  function setLive(looping: number): void {
    for (const element of [document.documentElement, document.body]) element.dataset.live = looping > 0 ? '1' : '0'
  }

  /** An error in one drawing must not take the page with it; it still reaches Orca's log. */
  function safely(run: () => void): boolean {
    try {
      run()
      return true
    } catch (error) {
      reportError(error)
      return false
    }
  }

  function wire(): void {
    for (const mote of all('.ov-mote', root)) mote.remove()
    if (ctx && link.settings) safely(() => drawingOf(link.settings!).wires?.(root, ctx!))
  }

  /** What scrolls to the side by itself because the page is too narrow for it. */
  const sideways = (): HTMLElement | undefined =>
    surface === 'all' && !isTimeline() ? [root, ...all('.ol,.iv', root)].find((one) => one.scrollWidth > one.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(one).overflowX)) : undefined

  /** Says that there is more at the right, until the end is in view. `anew`: also how many wait there. */
  function tellRight(anew = false): void {
    const wide = sideways()
    const right = byId('ov-right')
    const isMore = wide !== undefined && wide.scrollWidth - wide.clientWidth - wide.scrollLeft > 2
    frame.classList.toggle('ov-more', isMore)
    if (!isMore && document.activeElement === right) byKey('tab-all')?.focus({ preventScroll: true })
    // Its place stays, or the page would jump at the end.
    right.style.visibility = isMore ? '' : 'hidden'
    if (!anew) return
    const edge = wide?.getBoundingClientRect().right ?? 0
    if (wide) right.textContent = words.moreRight(all('[data-kind=stop][data-sid]', wide).filter((one) => one.getBoundingClientRect().right > edge + 1).length)
    // In a narrow head it takes a line. The page grows by that, so that the drawing keeps the height it was made for.
    const [page, head] = [document.querySelector<HTMLElement>('.page')!, document.querySelector<HTMLElement>('.top')!]
    right.hidden = true
    const without = head.offsetHeight
    right.hidden = !wide
    page.style.minHeight = wide ? `calc(100vh + ${head.offsetHeight - without}px)` : ''
  }

  function whoIsWho(snapshot: Snapshot, { botLabel }: Graph) {
    let next = 0
    const colours = new Map(snapshot.bots.map((one) => [botLabel(one.id), one.main ? 'main' : String((next++ % COLOURS) + 1)]))
    // One that is gone from Orca has no picture any more, and no colour of its own.
    const gone = isTimeline() ? timeline.gone().map((name) => [name, letterFace('?')] as const) : []
    return { colours, faces: new Map([...gone, ...snapshot.bots.map((one) => [botLabel(one.id), faces.of(one.id, botName(one))] as const)]) }
  }

  /** The eight seconds count from the first frame that showed them, and only while seen. */
  function afterPaint(): void {
    clearTimeout(lightTimer)
    if (document.hidden) return
    const show = () => {
      lights.painted(Date.now())
      const next = lights.next(Date.now())
      if (!next) return
      lightTimer = setTimeout(() => {
        if (!next.settle) return draw()
        root.classList.add('settle')
        root.classList.remove('dim')
        const end = lights.next(Date.now())
        if (end) lightTimer = setTimeout(draw, Math.max(0, end.at - Date.now()))
      }, Math.max(0, next.at - Date.now()))
    }
    if (lights.lit(Date.now()).size) requestAnimationFrame(() => setTimeout(show))
    tellViewed()
  }

  /** Looking at a bot clears its marks; looking is what a person does, not a screenshot. */
  function tellViewed(): void {
    const { snapshot } = link
    if (!graph || !snapshot || snapshot.status !== 'ok' || graph.here) return
    if (document.hidden || !(present || document.hasFocus())) return
    // Moving, or only a guess: nobody chose to look at this one.
    if (surface === 'side' ? !focus : surface === 'one' && bot === undefined) return
    if (isTimeline()) return tellOpened()
    const id = graph.botId(graph.bot)
    const group = id === null ? snapshot.unassigned : snapshot.bots.find((one) => one.id === id)
    const told = surface === 'all' ? `all|${snapshot.starts.unseen}|${snapshot.starts.lastId}` : `${id}|${group?.unseenStarts.join()}`
    if (told === toldViewed) return
    toldViewed = told
    const upTo = snapshot.starts.lastId
    plugin.request('viewed', surface === 'all' ? { all: true, upTo } : { bot: id, upTo }).catch(() => (toldViewed = ''))
  }

  /** The hours show no start, so its mark stays. Only the bot is kept, to begin with next time. */
  function tellOpened(): void {
    if (surface !== 'one' || bot === undefined || !link.snapshot?.bots.some((one) => one.id === bot) || toldViewed === `opened|${bot}`) return
    toldViewed = `opened|${bot}`
    plugin.request('viewed', { bot, upTo: 0 }).catch(() => (toldViewed = ''))
  }

  function dress(settings: Settings, still: boolean): void {
    const theme = themeOf(settings)
    if (styled !== theme.id) {
      themeStyle.textContent = theme.css
      styled = theme.id
    }
    for (const element of [document.documentElement, document.body]) {
      element.classList.remove(...Array.from(element.classList).filter((name) => name.startsWith('th-')))
      element.classList.add(`th-${theme.id}`)
      element.dataset.mode = isDark(settings) ? 'dark' : 'light'
      element.dataset.motion = still ? 'off' : motionChoice(settings)
    }
    document.body.dataset.view = surface
    document.body.dataset.look = isTimeline() ? 'timeline' : 'map'
  }

  // ---- Words around the drawing ----

  const say = (title: string, hint = '', more = '') => `<div class="ov-state"><h2>${title}</h2>${hint ? `<p>${hint}</p>` : ''}${more}</div>`
  /** From the sidebar: Orca shows it first to whoever has just installed the plugin. */
  const toPage = () => (canChange ? `<button class="ov-full" data-full="" data-key="to-page">${words.fullPage}</button>` : '')

  const button = (label: string, attributes: string) => `<button class="link" ${attributes}>${label}</button>`
  /** The second press empties it; the first only says what is lost. */
  const sure = () => `${button(words.resetYes, 'data-reset="yes" data-key="reset-yes"')}${button(words.cancel, 'data-reset="no" data-key="reset-no"')}`
  const sayReset = () => {
    if (!canChange) return say(words.notRead, words.notReadHint)
    const ask = resetting ? `<h2>${words.resetSure}</h2><p>${words.resetAll}</p><p class="ov-ask">${sure()}</p>` : `<h2>${words.notStored}</h2><p>${words.notStoredHint}</p><p>${button(words.reset, 'data-reset="ask" data-key="reset"')}</p>`
    return `<div class="ov-state">${ask}</div>`
  }

  const sayCause = (cause: Cause) => say(words.cannot[cause].title, words.cannot[cause].hint + (mayPass(cause) ? words.gap + words.again : ''))

  /** Instead of a drawing, when there is nothing to draw. */
  function messageFor(snapshot: Snapshot | null, settings: Settings | null): string | null {
    if (link.unreadable) return sayReset()
    if (!snapshot || !settings) return link.lost ? sayCause('silent') : say(words.loading)
    if (snapshot.status === 'loading') return say(words.loading)
    if (snapshot.status === 'failed' || snapshot.status === 'unreadable') return sayCause(causeOf(snapshot.failure))
    if (!snapshot.bots.length && !snapshot.projects.length) return say(words.empty, words.emptyHint, surface === 'side' ? toPage() : '')
    // A new Orca has a project of its own, without a session.
    const isQuiet = snapshot.projects.every((project) => project.sessions === 0)
    if (!isTimeline() && isQuiet && surface !== 'side' && !snapshot.bots.length) return say(words.noSessions, words.emptyAllHint)
    if (!isTimeline() && (surface === 'all' || (surface === 'one' && !chooseBot(snapshot))) && !snapshot.projects.length) return say(words.emptyAll, words.emptyAllHint)
    if (surface !== 'side') return null
    // Somebody new is here: their workspace has nothing to draw.
    const at = focus?.kind === 'project' && focus.bot === null ? focus.project : null
    if (!isTimeline() && snapshot.projects.some((project) => !project.private && project.key === at && project.sessions === 0)) return say(words.noSessions, words.emptyAllHint, toPage())
    if (sideBot() !== undefined) return null
    if (!focus) return say('')
    if (!snapshot.bots.length) return say(words.here, words.emptyAllHint, toPage())
    const bots = snapshot.bots.map(
      (one) => `<button data-choose="${esc(one.id)}" data-key="choose-${esc(one.id)}"><img src="${faces.of(one.id, botName(one)).full}" alt=""><span>${esc(botName(one))}</span></button>`
    )
    return `<div class="ov-pick"><p>${words.pickOne}</p>${bots.join('')}${toPage()}</div>`
  }

  /** At the right end of the top line: when the data was read, and the button that reads it anew. */
  function writeRead(): void {
    const at = link.snapshot?.readAt
    const place = byId('read')
    const html = `${at ? `<span class="ov-when" title="${esc(words.readAt(new Date(at)))}"><span class="long">${words.dataFrom(hm(at))}</span><span class="brief">${hm(at)}</span></span>` : ''}${canChange ? renewButton(isRenewing) : ''}`
    if (place.dataset.html === html) return
    const had = place.contains(document.activeElement)
    place.innerHTML = place.dataset.html = html
    if (had) byKey('renew')?.focus({ preventScroll: true })
  }

  /** One round at a time: the worker sees to that as well, for all pages together. */
  async function renew(): Promise<void> {
    if (isRenewing || !canChange) return
    const mark = () => {
      for (const one of all('.ov-renew')) isRenewing ? one.setAttribute('aria-busy', 'true') : one.removeAttribute('aria-busy')
    }
    isRenewing = true
    mark()
    await link.renew()
    isRenewing = false
    mark()
    drawIfChanged()
  }

  function writeHead(): void {
    const title = byId('title')
    const sub = byId('sub')
    const { snapshot } = link
    for (const tab of all('.tabs [data-go]')) tab.setAttribute('aria-pressed', String(tab.dataset.go === surface))
    for (const tab of all('#looks button')) tab.setAttribute('aria-pressed', String((tab.dataset.set === 'view:timeline') === isTimeline()))
    // The sidebar has no header.
    if (surface === 'side') return
    const isTime = isTimeline() && graph !== null
    for (const id of ['crumbs', 'news', 'bar', 'who']) byId(id).hidden = !isTime
    if (isTime) return timeline.head({ title, sub, crumbs: byId('crumbs'), news: byId('news'), bar: byId('bar'), who: byId('who') })
    // It names sessions and bots: nothing of that stays in the page while it is not shown.
    title.classList.remove('quiet')
    for (const id of ['crumbs', 'news', 'bar', 'sub', 'who', 'title']) {
      byId(id).innerHTML = ''
      delete byId(id).dataset.html
    }
    if (!graph || !ctx || !snapshot) {
      title.textContent = words.title
      sub.textContent = ''
      return
    }
    const { RAW, D } = graph
    const every = surface === 'all'
    const counts = ctx.h.counts(every ? null : graph.bot)
    title.textContent = every
      ? words.titleAll(RAW.bots.length, RAW.projects.length, D.best.S.length)
      : graph.botId(graph.bot) === null
        ? isNone(snapshot) ? words.noSessions : words.titleLoose(D.view.length, counts.total, isAllSeen(snapshot))
        : D.view.length && D.view.every((edge) => edge.thin)
          ? words.titleDuty(graph.bot, D.view.length)
          : words.titleBot(graph.bot, D.view.length, counts.total)
    const { pin: picked } = ctx
    const openBot = (name: string) => (canChange ? button(words.openBot, `data-open-bot="${esc(name)}" data-key="open-bot"`) : '')
    if (picked) {
      const more = picked.bot === undefined ? '' : button(words.alone, `data-solo="${esc(picked.bot)}" data-key="solo"`) + openBot(picked.bot)
      sub.innerHTML = `<span>${esc(words.only(picked.bot ?? picked.proj))}</span>${more}${button(words.showAll, 'data-clear data-key="clear"')}`
      return
    }
    const old = oldSay(snapshot)
    const states: [Count, string][] = [
      [counts.fresh, words.justStarted(counts.fresh)],
      [counts.waiting, `<b class="ov-stop">${words.stopped(counts.waiting)}</b>`],
      [old ? 0 : counts.failed, words.folded(words.state.fail, counts.failed)],
      [counts.running, words.running(counts.running)],
      [old ? 0 : counts.watching, words.watching(counts.watching)],
      [old ? 0 : counts.unknown, words.folded(words.state.unknown, counts.unknown)]
    ]
    const now = states.filter(([n]) => n).map(([, text]) => text)
    sub.innerHTML = [
      old && `<span class="ov-old">${old}</span>`,
      snapshot.bots.length || snapshot.botsStale ? '' : `<span>${words.noBots}</span>`,
      now.length ? `<span>${now.join(words.comma)}</span>` : counts.total && !old ? `<span>${words.allDone}</span>` : '',
      !every && graph.botId(graph.bot) !== null ? openBot(graph.bot) : ''
    ]
      .filter(Boolean)
      .join('')
  }

  function writeFoot(): void {
    if (surface === 'side') return
    writeRead()
    const { snapshot } = link
    const notes = [`<span>${words.thisMac}</span>`]
    if (snapshot?.atLeast) notes.push(`<span>${words.partial}</span>`)
    if (snapshot?.starts.discovered) notes.push(`<span>${words.discovered(snapshot.starts.discovered)}</span>`)
    if (snapshot?.botsStale) notes.push(`<span>${words.botsOld}</span>`)
    if (snapshot?.adjustmentsMissing) {
      const ask = resetting ? `${words.resetSure}${words.resetAdjustments}${sure()}` : button(words.reset, 'data-reset="ask" data-key="reset"')
      notes.push(`<span class="ov-ask">${words.adjustmentsMissing}${words.afterMissing}${ask}</span>`)
    }
    if (snapshot?.privateNotFound && !canChange) notes.push(`<span>${words.privateNotFound}${words.comma}${words.chooseInOrca}</span>`)
    else if (snapshot?.privateNotFound) notes.push(`<button class="link" data-private-again data-key="private-again">${words.privateNotFound}</button>`)
    // A private project the drawing left out still has its place: a lock, its name, its total.
    if (graph && !isTimeline() && (surface === 'all' || graph.botId(graph.bot) === null)) {
      const drawn = new Set(all('[data-proj]', root).map((element) => element.dataset.proj))
      for (const { p, n } of graph.D.locked) {
        if (!drawn.has(p)) notes.unshift(`<button class="ov-lock" data-proj="${esc(p)}" data-key="lock-${esc(p)}">${LOCK}${esc(p)}${words.comma}${words.sessions(n)}</button>`)
      }
    }
    const foot = byId('key')
    const html = notes.join('')
    if (foot.dataset.html === html) return
    foot.innerHTML = foot.dataset.html = html
  }

  // ---- Picking one in the picture of all ----

  /** By label for the drawing; kept by id, because a label can change. */
  function pinned({ botLabel, projectLabel, RAW }: Graph): Pick | null {
    if (!pin || surface !== 'all') return null
    if (pin.bot !== undefined) return RAW.bots.some((one) => one.id === pin!.bot) ? { bot: botLabel(pin.bot) } : null
    const proj = projectLabel(pin.project!)
    return proj !== undefined && RAW.projects.some((one) => one.name === proj) ? { proj } : null
  }

  function light(): void {
    if (!ctx || !graph || !link.settings) return
    ctx.pin = pinned(graph)
    ctx.hover = hover
    if (!isTimeline()) writeHead()
    safely(() => drawingOf(link.settings!).light?.(root, ctx!))
  }

  function unpin(): void {
    if (!pin && !hover) return
    const key = pin?.key
    pin = hover = null
    light()
    byKey(key)?.focus({ preventScroll: true })
  }

  function pick(next: Pick, key: string | undefined): void {
    if (!graph) return
    if (next.bot !== undefined) {
      const id = graph.botId(next.bot)
      if (id === null) return
      if (!graph.D.edges.some((edge) => edge.b === next.bot)) return go({ surface: 'one', bot: id })
      pin = pin?.bot === id ? null : { bot: id, key }
    } else {
      const project = graph.RAW.projects.find((one) => one.name === next.proj)?.key
      if (project === undefined) return
      pin = pin?.project === project ? null : { project, key }
    }
    hover = null
    light()
  }

  // ---- Presses ----

  async function openIt(input: PluginRequests['open']['input']): Promise<void> {
    const answer = await plugin.request('open', input).catch(() => ({ ok: false, why: 'failed' }) as const)
    if (answer.ok) return
    adjuster.say(() => words.notOpened[answer.why])
    if (answer.why === 'gone') link.refresh().catch(() => {})
  }

  /** Where a press opens nothing. */
  function sayWhere(key: string): void {
    const session = graph?.D.ses.find((one) => one.id === key)
    if (!session || !ctx) return
    const { where } = ctx.h
    adjuster.say(() => where(session), key)
  }

  function change(patch: Partial<Settings>): void {
    link.change(patch).catch(() => adjuster.say(() => words.notSaved))
  }

  async function answerTimes(answer: string): Promise<void> {
    gear.askTimes(false)
    if (answer === 'cancel') return
    try {
      await link.change({ times: 'off' })
    } catch {
      return adjuster.say(() => words.notSaved)
    }
    if (answer !== 'delete') return
    const isDone = await plugin.request('forgetTimes').then(() => true, () => false)
    adjuster.say(() => (isDone ? words.timesDeleted : words.timesNotDeleted))
  }

  async function resetStored(): Promise<void> {
    resetting = false
    await link.reset().catch(() => adjuster.say(() => words.notSaved))
    draw()
  }

  function togglePrivate(key: string): void {
    const { settings, snapshot } = link
    if (!settings || !snapshot) return
    const list = settings.privateProjects
    if (list.some((one) => one.key === key)) return change({ privateProjects: list.filter((one) => one.key !== key) })
    const name = snapshot.projects.find((project) => project.key === key)?.name
    if (name === undefined) return
    // Chosen again: the entry it replaces has its name and a key that Orca no longer has.
    const kept = list.filter((one) => one.name !== name || snapshot.projects.some((project) => project.key === one.key))
    change({ privateProjects: [...kept, { key, name }] })
  }

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLElement>('button')
    if (gear.isOpen() && !gear.element.contains(event.target) && button?.dataset.set === undefined && button?.dataset.privateAgain === undefined) gear.close()
    if (isTimeline() && !event.target.closest('.tl-pop,.tl-pick,.tl-new')) timeline.close()
    if (!button || adjuster.owns(button)) return
    const { set, show, main, renew: again, more, look, private: privateKey, sid, old, solo, clear, go: tab, full, choose, openBot, privateAgain, reset, times, bot: name, proj, key } = button.dataset
    if (set === 'open') return gear.toggle(button)
    if (again !== undefined) return void renew()
    if (more !== undefined) return gear.isOpen() ? gear.close(true) : adjuster.more(button, more)
    if (isTimeline() && timeline.press(button)) return
    if (privateAgain !== undefined) return gear.toggle(button, true)
    if (key === 'right') {
      const wide = sideways()
      return wide?.scrollBy({ left: wide.clientWidth * 0.8, behavior: link.settings && motionChoice(link.settings) === 'on' ? 'smooth' : 'auto' })
    }
    if (set !== undefined) {
      const [setting, value] = set.split(':') as [keyof Settings, string]
      if (setting === 'times' && value === 'off') return gear.askTimes(true)
      if (setting === 'view') timeline.reset()
      const patch = link.settings ? patchFor(link.settings, setting, value) : {}
      return Object.keys(patch).length ? change(patch) : undefined
    }
    if (show !== undefined) {
      const project = link.snapshot?.projects.find((one) => one.key === show)
      return project && void adjuster.run('show', show, project.name)
    }
    if (reset === 'yes') return void resetStored()
    if (reset !== undefined) {
      resetting = reset === 'ask'
      draw()
      return byKey(resetting ? 'reset-no' : 'reset')?.focus()
    }
    if (times !== undefined) return void answerTimes(times)
    if (main !== undefined) return change({ mainBot: main || null })
    if (privateKey !== undefined) return togglePrivate(privateKey)
    if (choose !== undefined) return go({ bot: choose })
    if (sid !== undefined) return canChange ? void openIt({ kind: 'session', key: sid }) : sayWhere(sid)
    if (old !== undefined) {
      const fold = foldKey(old)
      if (!open.delete(fold)) open.add(fold)
      if (fold.startsWith(`${CREW}|`)) held = [...open].some((one) => one.startsWith(`${CREW}|`)) ? { key: key!, y: placeOf(button), width: root.clientWidth } : null
      return draw()
    }
    if (clear !== undefined) return unpin()
    if (tab === 'one' || tab === 'all') {
      timeline.reset()
      return go({ surface: tab })
    }
    if (full !== undefined) {
      // The page opens on what it showed last: here on the hours.
      if (look === 'timeline' && link.settings?.view !== 'timeline') change({ view: 'timeline' })
      return void openIt({ kind: 'page', bot: full && graph ? graph.botId(full) : null })
    }
    if (!graph) return
    if (solo !== undefined) return go({ surface: 'one', bot: graph.botId(solo) })
    if (openBot !== undefined) {
      const id = graph.botId(openBot)
      return id === null ? undefined : void openIt({ kind: 'bot', key: id })
    }
    if (surface !== 'all') return name === undefined ? undefined : go({ bot: graph.botId(name) })
    if (name) pick({ bot: name }, key)
    else if (proj) pick({ proj }, key)
  })

  const hoverOver = (event: Event) => {
    if (surface !== 'all' || !ctx || (event instanceof PointerEvent && event.pointerType === 'touch')) return
    const at = event.target instanceof Element ? event.target.closest<HTMLElement>('#stage button')?.dataset : undefined
    const next: Pick | null = at?.bot ? { bot: at.bot } : at?.proj ? { proj: at.proj } : null
    if (next?.bot === hover?.bot && next?.proj === hover?.proj) return
    ctx.hover = hover = next
    if (link.settings) safely(() => drawingOf(link.settings!).light?.(root, ctx!))
  }
  // It does not bubble.
  root.addEventListener('scroll', () => tellRight(), true)
  document.addEventListener('pointerover', hoverOver)
  document.addEventListener('focusin', hoverOver)

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (gear.isOpen()) gear.close(true)
      else if (!closeCrews() && (pin || !isTimeline() || !timeline.escape())) unpin()
      return
    }
    if (!(event.target instanceof HTMLElement)) return
    if (event.key.toLowerCase() === 'r' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.repeat && !event.target.matches('input,textarea,select,[contenteditable]')) return void renew()
    if (event.key === 'Tab' && gear.element.contains(event.target)) {
      const stops = all('button,summary', gear.element).filter((one) => one.getClientRects().length > 0)
      if (event.target === (event.shiftKey ? stops[0] : stops.at(-1))) {
        event.preventDefault()
        gear.close(true)
      }
      return
    }
    const direction = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].indexOf(event.key)
    const group = direction < 0 ? null : event.target.closest('.ov-g')
    if (!group) return
    event.preventDefault()
    const buttons = all('button', group)
    const row = direction % 2 === 1 && group.querySelector('.ov-theme,.ov-layout,.ov-side') ? 3 : 1
    const from = buttons.indexOf(event.target as HTMLButtonElement)
    buttons.at((from + (direction < 2 ? -row : row)) % buttons.length)?.focus()
  })
  document.addEventListener('focusin', (event) => {
    if (gear.isOpen() && event.target instanceof HTMLElement && !gear.element.contains(event.target) && event.target.dataset.set === undefined && event.target.dataset.privateAgain === undefined) gear.close()
  })

  document.addEventListener('pointerdown', () => (pressed = true), true)
  const release = () => {
    pressed = false
    // After the click, which comes right behind the release.
    if (waiting) setTimeout(() => waiting && draw())
  }
  for (const event of ['pointerup', 'pointercancel']) window.addEventListener(event, release, true)
  window.addEventListener('blur', release)
  for (const event of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus'] as const) {
    window.addEventListener(
      event,
      () => {
        if (present) return
        present = true
        tellViewed()
      },
      { passive: true, capture: true }
    )
  }

  // ---- Seen or not, light or dark, wide or narrow ----

  function see(): void {
    document.documentElement.toggleAttribute('data-paused', document.hidden || !onScreen)
    if (document.hidden) present = false
    else faces.retry()
    link.setVisible(!document.hidden)
    if (!document.hidden) {
      timeline.follow()
      today.follow()
    }
  }
  document.addEventListener('visibilitychange', see)
  new IntersectionObserver((entries) => {
    onScreen = entries.at(-1)!.isIntersecting
    document.documentElement.toggleAttribute('data-paused', document.hidden || !onScreen)
  }).observe(frame)
  window.addEventListener('pagehide', () => link.close())
  calm.addEventListener('change', () => draw())
  host.onTheme(() => draw())

  const band = () => WIDTHS.filter((limit) => innerWidth >= limit).length
  let lastBand = band()
  let resizing = 0
  new ResizeObserver(() => {
    // The sidebar at a glance has as many lines as its height leaves room for.
    if (root.clientWidth === width && (!isGlance() || root.clientHeight === height)) return
    cancelAnimationFrame(resizing)
    resizing = requestAnimationFrame(() => {
      width = root.clientWidth
      height = root.clientHeight
      if (ctx) ctx.enter = false
      if (band() !== lastBand) {
        lastBand = band()
        draw()
      } else wire()
      gear.place()
    })
  }).observe(root)

  draw()
  see()

  return {
    setFocus(next) {
      const moved = JSON.stringify(next) !== JSON.stringify(focus)
      // Somewhere else: what was picked by hand was for the place before.
      if (!next) bot = undefined
      focus = next
      if (moved) {
        timeline.reset()
        timeline.follow()
        today.follow()
        draw()
      }
    },
    onSnapshot(run) {
      snapshotHeard = run
    }
  }
}
