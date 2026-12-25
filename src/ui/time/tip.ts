// What ran at the moment under the pointer, or at the one the arrow keys reached.
import type { Span } from '../../protocol.ts'
import { esc } from '../parts.ts'
import { words } from '../words.ts'
import { hm } from './clock.ts'
import { merge } from './scope.ts'
import type { Ask, Sheet } from './sheet.ts'

const SHOWN = 5
/** So close to a piece, in px, still means it: the shortest are dots. */
const NEAR = 4

export interface Tip {
  hide(): void
  /** Escape: closes one that the keys opened. The one under the pointer is in nobody's way. */
  close(): boolean
  /** The page is drawn again: it stays at its moment, if its line is still there afterwards. */
  hold(): void
  resume(): void
}

export function createTip(sheet: Sheet): Tip {
  const tip = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'tl-tip', hidden: true }))
  tip.setAttribute('role', 'status')
  /** The moment, for the arrow keys. */
  let at: number | null = null
  let on: HTMLElement | null = null
  let isByKey = false
  let held: { key: string; at: number } | null = null

  function say({ axis, sessions, unknown }: Ask, time: number): string {
    const T = words.time
    const near = (more: number) => sessions.flatMap((work) => {
      const piece = work.pieces.find(({ a, b }) => time >= a - more && time < b + more)
      return piece ? [{ work, piece }] : []
    })
    let found = near(0)
    if (!found.length) found = near(NEAR / axis.px).slice(0, 1)
    const isLost = !found.length && unknown.some(([a, b]) => time >= a && time < b)
    const lines = found.slice(0, SHOWN).map(({ work, piece }) => {
      const long = T.len(piece.b - piece.a)
      const name = work.projectId === null ? T.chatOf(work.bot) : work.name
      return `<p>${esc(name)}<br>${T.fromTo(hm(piece.a), piece.running ? T.stillRuns : hm(piece.b))}${words.comma}${piece.exact ? long : T.about(long)}</p>`
    })
    return `<b>${hm(time)}</b> ${isLost ? T.notSeen : T.atOnce(found.length)}${lines.join('')}`
  }

  function show(element: HTMLElement, ask: Ask, time: number): void {
    ;[at, on] = [time, element]
    tip.innerHTML = say(ask, time)
    tip.hidden = false
    const box = element.getBoundingClientRect()
    const root = sheet.root.getBoundingClientRect()
    const place = (ask.upright ? root.top - sheet.root.scrollTop : root.left) + ask.axis.X(time)
    const clamp = (value: number, size: number, room: number) => Math.max(8, Math.min(room - size - 8, value))
    tip.style.left = `${clamp(ask.upright ? box.right + 4 : place + 12, tip.offsetWidth, innerWidth)}px`
    const y = ask.upright ? place + 8 : box.bottom + 4
    const above = (ask.upright ? place : box.top) - tip.offsetHeight - 8
    tip.style.top = `${y + tip.offsetHeight > innerHeight ? Math.max(8, above) : y}px`
  }
  function hide(): void {
    // Taken out of the page for a moment, its line loses the focus.
    if (held) return
    tip.hidden = true
    // It names sessions: nothing of that stays in the page.
    tip.innerHTML = ''
    at = on = null
  }
  const askOf = (target: EventTarget | null) => {
    const element = target instanceof Element ? target.closest<HTMLElement>('.hit') : null
    const ask = element && sheet.asks.get(element)
    return ask ? { element, ask } : null
  }

  const { root } = sheet
  root.addEventListener('pointermove', (event) => {
    const found = event.pointerType === 'touch' ? null : askOf(event.target)
    if (!found) return void hide()
    const box = root.getBoundingClientRect()
    isByKey = false
    show(found.element, found.ask, found.ask.axis.T(found.ask.upright ? event.clientY - box.top + root.scrollTop : event.clientX - box.left))
  })
  root.addEventListener('pointerleave', hide)
  root.addEventListener('focusout', hide)
  root.addEventListener('keydown', (event) => {
    const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    const found = way && askOf(event.target)
    if (!found) return
    event.preventDefault()
    const { axis, sessions } = found.ask
    const stops = merge(sessions.flatMap((work) => work.pieces.map(({ a, b }): Span => [a, b])), NEAR / axis.px).map(([a, b]) => (a + b) / 2)
    const from = on === found.element ? at : null
    const next = way > 0 ? stops.find((time) => time > (from ?? 0) + 1) : stops.filter((time) => time < (from ?? Infinity) - 1).at(-1)
    if (next === undefined) return
    isByKey = true
    show(found.element, found.ask, next)
  })
  return {
    hide() {
      held = null
      hide()
    },
    close() {
      if (tip.hidden || !isByKey) return false
      hide()
      return true
    },
    hold() {
      const key = on?.dataset.key
      if (!tip.hidden && at !== null && key !== undefined) held = { key, at }
    },
    resume() {
      if (!held) return
      const { key, at: moment } = held
      held = null
      const element = sheet.root.querySelector<HTMLElement>(`.hit[data-key="${CSS.escape(key)}"]`)
      const ask = element && sheet.asks.get(element)
      if (ask && moment >= ask.axis.a && moment <= ask.axis.b) show(element, ask, moment)
      else hide()
    }
  }
}
