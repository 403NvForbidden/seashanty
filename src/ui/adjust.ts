// The owner's four adjustments (assign, hide, pin, responsible): the menu by right click, "⋯", M or Shift+F10,
// for a bot without a project also by "Choose projects", and the line afterwards that takes it back. Only this picture changes, nothing in Orca.
import type { AdjustOp } from '../protocol.ts'
import { all } from './dom.ts'
import type { Bot, Graph, Project, Session } from './graph.ts'
import { DOTS, esc, faceOf, LOCK, SAME_PRESS } from './parts.ts'
import { words } from './words.ts'

const TOAST_MS = 10_000

/** A session in its project, a project, or a bot. `isMore`: opened by the "⋯" of the sidebar, with what else that has. */
export type Target = { element: HTMLElement } & ({ session: Session | null; project: Project; bot?: undefined; isMore?: undefined } | { bot: Bot; session: null; project?: undefined; isMore?: true } | { bot?: undefined; session: null; project?: undefined; isMore: true })

export interface Adjuster {
  closeMenu(back?: boolean): void
  /** After a drawing: nothing here may name what the picture no longer shows. */
  recheck(): void
  /** Presses inside the menu and the line are handled here. */
  owns(element: Element): boolean
  /** Runs one adjustment, says so, and offers to take it back. `focus`: the key to return to. */
  run(op: AdjustOp, key: string, name: string, bot?: { id: string; name: string }, focus?: string): Promise<void>
  /** `session`: the one the words name. They go when it does. `undo`: takes it back. */
  say(text: () => string, session?: string, undo?: () => void): void
  /** The menu behind the "⋯" of the sidebar: the full page, the settings, and the projects of this bot, by label. */
  more(button: HTMLElement, bot: string): void
  /** Another language: writes again what is on screen of this. */
  translate(): void
}

export interface AdjusterHost {
  /** `false`: no menus, only what `say` writes. */
  canChange: boolean
  graph(): Graph | null
  adjust(op: AdjustOp, key: string, bot?: string): Promise<{ undo: string }>
  undo(token: string): Promise<{ ok: boolean }>
  /** Draws again with what the worker has now. */
  refresh(): Promise<void>
  /** The element with this `data-key`, after a drawing. */
  byKey(key: string | undefined): HTMLElement | null
  gear(): HTMLElement | null
  /** What the menu of the sidebar opens. */
  openPage(bot: string | null): void
  openGear(button: HTMLElement): void
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>) =>
  document.body.appendChild(Object.assign(document.createElement(tag), props))

const NAMED = '[data-sid],[data-proj],[data-p],[data-bot],[data-hang],[data-menu]'
/** Walks up from an element: which session, or else which project or bot. */
function targetOf(from: EventTarget | null, graph: Graph | null): Target | null {
  if (!(from instanceof Element) || !graph || !from.closest('#stage,#key')) return null
  for (let at = from.closest<HTMLElement>(NAMED); at; at = at.parentElement?.closest<HTMLElement>(NAMED) ?? null) {
    // A line of the timeline is as wide as the day: `data-menu` says whose it is only for the menu, and "⋯" stays away.
    const [, kind, of] = /^(bot|sid):(.*)$/s.exec(at.dataset.menu ?? '') ?? []
    const { proj, p, hang } = at.dataset
    const sid = kind === 'sid' ? of : at.dataset.sid
    const label = kind === 'bot' ? of : at.dataset.bot
    const bot = sid === undefined && graph.RAW.bots.find((one) => one.name === (label ?? hang))
    if (bot) return { bot, session: null, element: at }
    const session = sid === undefined ? null : (graph.D.ses.find((one) => one.id === sid) ?? null)
    const name = session?.project ?? proj ?? p
    const project = graph.RAW.projects.find((one) => one.name === name)
    if (project) return { session, project, element: at }
  }
  return null
}

export function createAdjuster(host: AdjusterHost): Adjuster {
  const menu = make('div', { id: 'ov-menu', className: 'ov-pop ov-menu', hidden: true })
  const toast = make('div', { id: 'ov-toast', hidden: true })
  const more = make('button', { id: 'ov-more', hidden: true, tabIndex: -1, innerHTML: DOTS })
  menu.setAttribute('role', 'menu')
  toast.setAttribute('role', 'status')

  const pointedAt = (from: EventTarget | null) => (host.canChange ? targetOf(from, host.graph()) : null)

  let open: (Target & { back: HTMLElement; key: string | undefined }) | null = null
  let hovered: Target | null = null
  /** Where the pointer was last. */
  let pointer: { x: number; y: number } | null = null
  let moreTimer: ReturnType<typeof setTimeout> | undefined
  let toastTimer: ReturnType<typeof setTimeout> | undefined
  let takeBack: (() => void) | null = null
  let said: (() => string) | null = null
  /** What the line at the bottom names: a session, or `null` for a project or a bot. */
  let named: { session: string | null } | null = null

  function show(target: Target, x: number, y: number): void {
    const graph = host.graph()!
    const { session, project, bot: one, isMore } = target
    const item = (act: string, html: string, checked?: boolean, role = checked === undefined ? 'menuitem' : 'menuitemradio') =>
      `<button role="${role}"${checked === undefined ? '' : ` aria-checked="${checked}"`} data-act="${esc(act)}" tabindex="-1">${html}</button>`
    const bots = graph.RAW.bots.map((bot) =>
      item(`assign:${bot.id}`, `<img src="${faceOf(bot.name)}" alt=""><span>${esc(bot.full)}</span>`, session?.bot === bot.name)
    )
    const forSession = session
      ? `<h2>${esc(words.give(session.name))}</h2>${bots.join('')}${session.source === 'manual' ? item('auto', words.auto) : ''}<hr>`
      : ''
    // Also those that Orca does not have any more: only here they can be taken away.
    const duties = (bot: Bot) =>
      [
        ...graph.RAW.projects.map((each) => ({ ...each, on: each.responsible.includes(bot.id) })),
        ...bot.gone.map((each) => ({ ...each, full: words.time.goneProject, on: true }))
      ].map(({ on, ...each }) => {
        const lock = each.private ? `<span role="img" aria-label="${words.privateProject}">${LOCK}</span>` : ''
        return item(`${on ? 'offDuty' : 'duty'}:${each.key}`, `${lock}<span>${esc(each.full)}</span>`, on, 'menuitemcheckbox')
      })
    const forMore = isMore ? `${item('page', words.fullPage)}${item('gear', words.settings)}` : ''
    menu.innerHTML = one ? `${forMore && `${forMore}<hr>`}<h2>${esc(words.dutiesOf(one.full))}</h2>${duties(one).join('')}` : !project ? forMore : `${forSession}<h2>${esc(words.projectNamed(project.full))}</h2>${item(project.pinned ? 'unpin' : 'pin', project.pinned ? words.unpin : words.pin)}${item(project.peek ? 'show' : 'hide', project.peek ? words.unhide : words.hide)}`
    menu.setAttribute('aria-label', isMore ? words.more : one ? words.dutiesOf(one.full) : (session?.name ?? project!.full))
    const focused = document.activeElement
    const back = focused instanceof HTMLElement && focused !== document.body ? focused : target.element
    open = { ...target, back, key: back.dataset.key }
    more.hidden = true
    menu.hidden = false
    menu.style.left = `${Math.max(8, Math.min(x, document.documentElement.clientWidth - menu.offsetWidth - 8))}px`
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`
    ;((isMore ? null : menu.querySelector<HTMLElement>('[aria-checked=true]')) ?? menu.querySelector('button'))?.focus({ preventScroll: true })
  }

  function closeMenu(back = false): void {
    if (menu.hidden) return
    menu.hidden = true
    const was = open
    open = null
    if (back && was) (was.back.isConnected ? was.back : host.byKey(was.key))?.focus({ preventScroll: true })
    // The pointer is where it was, and nothing tells of it again: "⋯" and its keys are for the same thing as before.
    const under = pointer && was && hovered?.element === was.element ? pointedAt(document.elementFromPoint(pointer.x, pointer.y)) : null
    if (under && under.element === hovered?.element) more.hidden = false
  }

  const isShown = (session: string | null, bot?: string) => {
    const graph = host.graph()
    return graph !== null && (session === null || graph.D.ses.some((one) => one.id === session)) && (bot === undefined || graph.RAW.bots.some((one) => one.id === bot))
  }
  function recheck(): void {
    if (open && !isShown(open.session?.id ?? null, open.bot?.id)) closeMenu(true)
    if (menu.hidden) {
      menu.innerHTML = ''
      menu.removeAttribute('aria-label')
    }
    // The drawing it was beside is gone; the next move of the pointer brings it back.
    if (hovered && !hovered.element.isConnected) {
      hovered = null
      more.hidden = true
    }
    if (named && !isShown(named.session)) clearToast()
  }

  const held = () => toast.matches(':hover') || toast.querySelector(':focus-visible') !== null
  /** Goes away after 10 s, but not while the owner is on it. */
  function wait(): void {
    // An emptied line has its own time to go: the pointer and the focus leave it on every "Undo".
    if (toast.hidden || toast.classList.contains('done')) return
    clearTimeout(toastTimer)
    if (held()) return
    toastTimer = setTimeout(clearToast, TOAST_MS)
  }
  /**
   * Taken back: the line is empty at once, but keeps its place a moment, so that a second press hits nothing under it.
   * So does the focus, for a second Enter. `focus`: where it goes then.
   */
  function emptyToast(focus?: string): void {
    clearTimeout(toastTimer)
    takeBack = named = said = null
    toast.classList.add('done')
    toastTimer = setTimeout(() => {
      clearToast()
      if (focus !== undefined) rescue(focus)
    }, SAME_PRESS)
  }
  function clearToast(): void {
    toast.classList.remove('done')
    toast.hidden = true
    toast.innerHTML = ''
    takeBack = named = said = null
  }
  for (const event of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) toast.addEventListener(event, () => setTimeout(wait))

  function say(text: () => string, undo?: () => void): void {
    takeBack = undo ?? null
    named = null
    said = text
    toast.classList.remove('done')
    writeToast()
    toast.hidden = false
    wait()
  }
  function writeToast(): void {
    if (said) toast.innerHTML = `<span>${esc(said())}</span>${takeBack ? `<button>${words.undo}</button>` : ''}`
  }
  function translate(): void {
    more.title = words.moreKey
    more.setAttribute('aria-label', words.more)
    closeMenu(true)
    writeToast()
  }
  translate()

  const isLost = () => !document.activeElement || document.activeElement === document.body
  const rescue = (key?: string) => {
    if (isLost()) (host.byKey(key) ?? toast.querySelector('button') ?? host.gear())?.focus({ preventScroll: true })
  }

  async function run(op: AdjustOp, key: string, name: string, bot?: { id: string; name: string }, focus?: string): Promise<void> {
    try {
      const { undo } = await host.adjust(op, key, bot?.id)
      await host.refresh().catch(() => {})
      const session = op === 'assign' || op === 'auto' ? key : null
      if (!isShown(session)) return
      say(() => words.adjusted(op, name, bot?.name), () => void putBack(undo, focus))
      named = { session }
      rescue(focus)
    } catch {
      say(() => words.notSaved)
    }
  }

  async function putBack(token: string, focus?: string): Promise<void> {
    emptyToast(focus)
    try {
      const { ok } = await host.undo(token)
      await host.refresh().catch(() => {})
      if (!ok) say(() => words.notUndone)
    } catch {
      say(() => words.notSaved)
    }
    rescue(focus)
  }

  function act(name: string): void {
    if (!open) return
    const { session, project, bot: whose, key, element } = open
    const focus = key ?? element.dataset.key
    closeMenu(true)
    if (name === 'page') return host.openPage(whose?.id ?? null)
    if (name === 'gear') return host.openGear(host.byKey(focus) ?? element)
    const [op, id] = name.split(/:(.*)/s) as [AdjustOp, string | undefined]
    if (whose) {
      const chosen = host.graph()?.RAW.projects.find((one) => one.key === id)
      const isGone = whose.gone.some((one) => one.key === id)
      if (id && (chosen || isGone)) void run(op, id, chosen?.full ?? words.goneDuty, { id: whose.id, name: whose.full }, focus)
      return
    }
    if (!project) return
    if (op === 'assign' || op === 'auto') {
      if (!session) return
      const bot = host.graph()?.RAW.bots.find((one) => one.id === id)
      void run(op, session.id, session.name, bot && { id: bot.id, name: bot.full }, focus)
    } else void run(op, project.key, project.full, undefined, focus)
  }

  /** What a key is for: that of "⋯" while it shows, else what has the focus. While somebody types it is a letter. */
  const keyTarget = (): Target | null => {
    const focused = document.activeElement
    if (focused?.matches('input,textarea,select,[contenteditable]')) return null
    return !more.hidden && hovered?.element.isConnected ? hovered : pointedAt(focused)
  }
  const hideMore = () => {
    clearTimeout(moreTimer)
    moreTimer = setTimeout(() => (more.hidden = true), 200)
  }

  document.addEventListener('contextmenu', (event) => {
    const target = pointedAt(event.target)
    if (!target) {
      if (event.target instanceof Element && menu.contains(event.target)) event.preventDefault()
      return
    }
    event.preventDefault()
    const at = target.element.getBoundingClientRect()
    show(target, event.clientX || at.left + 16, event.clientY || at.top + 16)
  })
  menu.addEventListener('click', (event) => {
    const button = event.target instanceof Element && event.target.closest<HTMLElement>('button')
    if (button) act(button.dataset.act!)
  })
  menu.addEventListener('keydown', (event) => {
    const buttons = all('button', menu)
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[event.key]
    if (to !== undefined) {
      event.preventDefault()
      buttons.at(to % buttons.length)?.focus()
    } else if (event.key === 'Tab') {
      event.preventDefault()
      closeMenu(true)
    }
  })
  toast.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) takeBack?.()
  })
  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element && event.target.closest<HTMLElement>('[data-hang]')
    const target = button && pointedAt(button)
    const at = button && button.getBoundingClientRect()
    if (target && at) show(target, at.left, at.bottom + 4)
  })
  // "⋯" shows beside what the pointer is on: a session's to its right, a project's in its corner, and
  // a bot's like the one it is as small as.
  document.addEventListener('pointermove', (event) => void (pointer = { x: event.clientX, y: event.clientY }), true)
  document.addEventListener('pointerover', (event) => {
    pointer = { x: event.clientX, y: event.clientY }
    if (!menu.hidden) return
    if (event.target instanceof Element && event.target.closest('#ov-more')) return clearTimeout(moreTimer)
    const target = pointedAt(event.target)
    if (!target || target.element.dataset.menu !== undefined) return hideMore()
    clearTimeout(moreTimer)
    if (hovered?.element === target.element && !more.hidden) return
    hovered = target
    const at = target.element.getBoundingClientRect()
    const outside = target.session || at.width < 100 || at.height < 72
    // In a row as wide as the sidebar it stands on the picture: at the end are the state and the time.
    const { dots } = target.element.dataset
    if (dots === 'none') return void (more.hidden = true)
    more.hidden = false
    more.style.left = `${dots === 'left' ? at.left - 3 : Math.min(document.documentElement.clientWidth - 26, outside ? at.right + 1 : at.right - 25)}px`
    more.style.top = `${Math.max(2, target.session || (target.bot && at.height < 72) ? (at.top + at.bottom) / 2 - 12 : at.top + 1)}px`
  })
  // Somebody goes on with the keyboard: the pointer only lies where it was.
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof Element && event.target.matches(':focus-visible') && pointedAt(event.target)) more.hidden = true
  })
  more.addEventListener('click', (event) => {
    event.stopPropagation()
    const at = more.getBoundingClientRect()
    if (hovered) show(hovered, at.left, at.bottom + 2)
  })
  document.addEventListener('scroll', () => (more.hidden = true), true)
  document.addEventListener('pointerdown', (event) => {
    if (!menu.hidden && !(event.target instanceof Node && menu.contains(event.target))) closeMenu()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.stopImmediatePropagation()
      return closeMenu(true)
    }
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z' && takeBack) {
      event.preventDefault()
      return takeBack()
    }
    // M alone: on most keyboards of a Mac Shift+F10 needs Fn as well.
    const isM = event.key.toLowerCase() === 'm' && !event.metaKey && !event.ctrlKey && !event.altKey && menu.hidden
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey) && !isM) return
    const target = keyTarget()
    if (!target) return
    event.preventDefault()
    const at = target.element.getBoundingClientRect()
    show(target, at.left + 16, at.top + Math.min(at.height, 28))
  })

  return {
    closeMenu,
    recheck,
    owns: (element) => menu.contains(element) || toast.contains(element) || more.contains(element),
    run,
    translate,
    more(button, bot) {
      const one = host.graph()?.RAW.bots.find(({ name }) => name === bot)
      const at = button.getBoundingClientRect()
      if (host.graph()) show({ element: button, session: null, isMore: true, ...(one ? { bot: one } : {}) } as Target, at.right, at.bottom + 4)
    },
    say(text, session, undo) {
      say(text, undo && (() => {
        emptyToast()
        undo()
      }))
      if (session !== undefined) named = { session }
    }
  }
}
