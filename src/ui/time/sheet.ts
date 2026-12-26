// What a view draws on. Elements that a drawing makes again exactly as before are kept and only moved:
// while somebody zooms, dozens of drawings follow each other, and no picture is decoded twice.
import type { Ctx } from '../drawing.ts'
import { faceOf, LOOSE } from '../parts.ts'
import type { Project, Session, Slot } from '../graph.ts'
import type { Span } from '../../protocol.ts'
import type { Axis } from './axis.ts'
import type { Strand, Work } from './shown.ts'

export interface Place {
  x?: number
  y: number
  /** From the right edge instead. */
  right?: number
  w?: number
  h?: number
}
/** What stands at the moment the pointer is on, for one element. */
export interface Ask {
  axis: Axis
  sessions: readonly Work[]
  unknown: readonly Span[]
  /** Time runs down. */
  upright?: boolean
}

const created = (html: string): HTMLElement => {
  const template = document.createElement('template')
  template.innerHTML = html.trim()
  return template.content.firstElementChild as HTMLElement
}

export class Sheet {
  readonly root = created('<div class="tl"><div class="tl-sheet"><svg class="w" aria-hidden="true"></svg></div><div class="tl-under"></div></div>')
  private readonly sheet = this.root.firstElementChild as HTMLElement
  private readonly svg = this.sheet.firstElementChild as SVGElement
  private readonly under = this.root.lastElementChild as HTMLElement
  private kept = new Map<string, HTMLElement[]>()
  private used: { html: string; element: HTMLElement }[] = []
  /** Behind everything, and on top of that. */
  back: string[] = []
  lines: string[] = []
  readonly asks = new Map<HTMLElement, Ask>()
  /** One of each line of hours that always shows. When none of them is on screen, those marked `near` show too. */
  readonly hours: HTMLElement[] = []
  private readonly onScreen = new Set<Element>()
  private watched = new Set<Element>()
  private readonly watcher = new IntersectionObserver((news) => {
    for (const { target, isIntersecting } of news) isIntersecting ? this.onScreen.add(target) : this.onScreen.delete(target)
    this.root.classList.toggle('no-hours', this.watched.size > 0 && this.onScreen.size === 0)
  })
  /** Where a wavy line stops for a word: left, top, right, bottom. */
  clear: [number, number, number, number][] = []
  W = 0
  /** The hours of this drawing. `null`: it has none to zoom. */
  axis: Axis | null = null
  /** How far down everything that follows is moved. */
  lift = 0
  private drawn = ''

  begin(width: number): void {
    this.W = width
    this.kept = new Map()
    for (const { html, element } of this.used) {
      const list = this.kept.get(html)
      if (list) list.push(element)
      else this.kept.set(html, [element])
    }
    this.used = []
    this.back = []
    this.lines = []
    this.clear = []
    this.lift = 0
    this.axis = null
    this.asks.clear()
    this.hours.length = 0
  }
  /** Words over the lines, on a narrow page: the wavy lines go around them. */
  free(x: number, y: number, width: number, height: number): void {
    this.clear.push([x, y, x + width, y + height])
  }
  shift(by: number): void {
    this.lift = by
  }
  /** One of the sheet's own variables. */
  el(name: string, value: string): void {
    this.root.style.setProperty(name, value)
  }

  add(html: string, { x, y, right, w, h }: Place, ask?: Ask): HTMLElement {
    const element = this.kept.get(html)?.shift() ?? created(html)
    this.used.push({ html, element })
    // At once, so that it can be measured; `end` puts them in order.
    if (!element.isConnected || element.parentElement !== this.sheet) this.sheet.append(element)
    const { style } = element
    const px = (value: number | undefined) => (value === undefined ? '' : `${Math.round(value * 10) / 10}px`)
    style.left = px(x)
    style.right = px(right)
    style.top = px(y + this.lift)
    style.width = px(w)
    style.height = px(h)
    if (ask) this.asks.set(element, ask)
    return element
  }

  /** `under`: what follows in the flow of the page. */
  end(height: number, under: string): void {
    for (const list of this.kept.values()) for (const element of list) element.remove()
    this.kept.clear()
    // In the order of the drawing, so that Tab goes the way the eye does. What is in its place is not touched.
    let next: ChildNode | null = this.svg.nextSibling
    for (const { element } of this.used) {
      if (element === next) next = next.nextSibling
      else this.sheet.insertBefore(element, next)
    }
    this.sheet.style.height = `${Math.ceil(height + this.lift)}px`
    this.svg.innerHTML = `<g transform="translate(0 ${this.lift})">${this.back.join('')}${this.lines.join('')}</g>`
    if (under !== this.drawn) this.under.innerHTML = this.drawn = under
    for (const element of this.watched) if (!this.hours.includes(element as HTMLElement)) this.watcher.unobserve(element), this.onScreen.delete(element)
    for (const element of this.hours) if (!this.watched.has(element)) this.watcher.observe(element)
    this.watched = new Set(this.hours)
  }

  /** Nothing of the day before stays, also not in memory. */
  empty(): void {
    this.begin(this.W)
    this.end(0, '')
  }
}

// ---- Pictures of the theme ----

const drawn = new Map<string, string>()
/** The themes number their clip paths, so the same picture is another text each time: it is made once. */
function once(ctx: Ctx, key: string, make: () => string): string {
  const id = `${ctx.theme.id} ${key}`
  let html = drawn.get(id)
  if (html === undefined) {
    if (drawn.size > 400) drawn.clear()
    drawn.set(id, (html = make()))
  }
  return html
}
const faces = new Map<string, string>()
export function avatar(ctx: Ctx, bot: string, size: number): string {
  // Another picture for the same bot: nothing is kept of the one before, which may have been uploaded.
  const face = faceOf(bot, 'wide')
  if (faces.get(bot) !== face) {
    faces.set(bot, face)
    for (const key of drawn.keys()) if (key.includes(` bot|${bot}|`)) drawn.delete(key)
  }
  return once(ctx, `bot|${bot}|${size} ${ctx.h.botVar(bot === LOOSE ? null : bot)}`, () => ctx.theme.avatar(bot, { size }))
}
/** `isLit`: with a light for each workspace where something goes on. */
export function boxOf(ctx: Ctx, name: string, w: number, isLit: boolean): string {
  const found: Partial<Project> = ctx.h.project(name) ?? { name, workspaces: 1, private: false }
  let slots: Slot[] = isLit && ctx.h.project(name) ? ctx.h.slots(name, null) : []
  const isSmall = w < 60
  // Small, it has three places at most, those that need somebody first: a number in it could not be read.
  if (isSmall) slots = [...slots].sort((x, y) => ['stop', 'run', ''].indexOf(x) - ['stop', 'run', ''].indexOf(y)).slice(0, 3)
  const project = isSmall ? { ...found, workspaces: Math.min(3, found.workspaces ?? 1) } : found
  return once(ctx, `box ${name} ${w} ${project.workspaces} ${project.private} ${slots.join()}`, () => ctx.theme.box(project, { w, live: 0, slots }))
}
export const secretBox = (ctx: Ctx, name: string, w: number): string => once(ctx, `lock ${name} ${w}`, () => ctx.theme.box({ name, workspaces: 0, private: true }, { w }))
export const talk = (ctx: Ctx, size: number): string => once(ctx, `talk ${size}`, () => ctx.theme.icon('session', { size }))
export const sign = (ctx: Ctx, { id, kind, agent, name }: Pick<Work, 'id' | 'kind' | 'agent' | 'name'>, size: number): string =>
  once(ctx, `session ${kind} ${agent} ${size}`, () => ctx.theme.session({ id, kind, agent, name } as Session, { size }))
export const heightOf = (html: string): number => Number(/^\s*<svg[^>]*?\sheight="([\d.]+)/.exec(html)?.[1] ?? 40)
/** Where lines meet it. */
export const middleOf = (html: string): number => Number(/data-cy="([\d.]+)"/.exec(html)?.[1] ?? heightOf(html) / 2)
export const colour = (ctx: Ctx, bot: string): string => `--c:var(${ctx.h.botVar(bot === LOOSE ? null : bot)})`

const pen = document.createElement('canvas').getContext('2d')!
const widths = new Map<string, number>()
export function widthOf(text: string, size = 13, weight = 600): number {
  const key = `${size} ${weight} ${text}`
  let width = widths.get(key)
  if (width === undefined) {
    if (widths.size > 2000) widths.clear()
    pen.font = `${weight} ${size}px -apple-system,"PingFang SC",sans-serif`
    widths.set(key, (width = pen.measureText(text).width))
  }
  return width
}

// ---- Lines ----

const round = (value: number): string => String(Math.round(value * 10) / 10)
/** From one place to another: also the shortest is 3 px wide, and what is less than 2 px apart is one. */
export function blocks(spans: readonly Span[], axis: Axis): Span[] {
  const joined: Span[] = []
  for (const [a, b] of spans) {
    if (b <= axis.a || a >= axis.b) continue
    const [x, z] = [axis.X(a), axis.X(b)]
    const last = joined.at(-1)
    if (last && x - last[1] < 2) last[1] = Math.max(last[1], z)
    else joined.push([x, z])
  }
  return joined.map(([x, z]) => (z - x < 3 ? [Math.min(x, axis.x1 - 3), Math.min(x, axis.x1 - 3) + 3] : [x, z]))
}
/** Round ends lie inside the true length; the shortest piece is a dot. Closer than 1.5 px they join, for the eye only. */
export function dashes(pieces: readonly { a: number; b: number }[], axis: Axis, thick: number, draw: (from: string, to: string) => string): string {
  const [from, to] = [axis.x0 - 0.5, axis.x1 + 0.5]
  const joined: Span[] = []
  for (const { a, b } of pieces) {
    if (b < axis.a || a > axis.b) continue
    const [x, z] = [axis.X(a), axis.X(b)]
    const last = joined.at(-1)
    if (last && x - last[1] < 1.5) last[1] = Math.max(last[1], z)
    else joined.push([x, z])
  }
  return joined
    .filter(([x, z]) => z >= from && x <= to)
    .map(([x, z]) => {
      const r = Math.min(thick, z - x) / 2
      const middle = (x + z) / 2
      return draw(round(Math.min(middle, x + r)), round(Math.max(middle + 0.1, z - r)))
    })
    .join('')
}
const TONES = ['about', 'exact', 'run'] as const
/** Several sessions at once lie side by side, `most` of them. */
export function rope(rows: readonly (readonly Strand[])[], axis: Axis, at: number, thick: number, most = 4, upright = false): string {
  return TONES.map((tone) => {
    const d = rows
      .slice(0, most)
      .map((row, n) => {
        const side = round(at + (n % 2 ? -(n + 1) / 2 : n / 2) * (thick + 2))
        return dashes(row.filter((strand) => strand.tone === tone), axis, thick, (from, to) => (upright ? `M${side} ${from}V${to}` : `M${from} ${side}H${to}`))
      })
      .join('')
    if (!d) return ''
    const solid = `<path class="busy ${tone}" d="${d}" stroke-width="${thick}"/>`
    return tone === 'about' ? `${solid}<path class="hollow" d="${d}" stroke-width="${thick - 4}"/>` : solid
  }).join('')
}
/** The line itself: dotted where nobody looked, so that it never reads as no work. */
export function base(axis: Axis, from: number, to: number, y: number, unknown: readonly Span[], upright = false): string {
  const line = (a: number, b: number) => (upright ? `M${round(y)} ${round(a)}V${round(b)}` : `M${round(a)} ${round(y)}H${round(b)}`)
  let at = from
  let [known, lost] = ['', '']
  for (const [a, b] of unknown) {
    const [x, z] = [Math.max(at, axis.X(a)), Math.min(to, axis.X(b))]
    if (z - x < 2) continue
    if (x > at) known += line(at, x)
    lost += line(x, z)
    at = z
  }
  if (to > at) known += line(at, to)
  return `<path class="thin" d="${known || 'M0 0'}"/>${lost && `<path class="lost" d="${lost}"/>`}`
}
/** On a dark or a light ground, without words. */
export const CV = '<svg class="cv" width="9" height="9" viewBox="0 0 8 8" aria-hidden="true"><path d="M2 .8L6 4L2 7.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
export const CLOCK = (size = 18): string => `<svg width="${size}" height="${size}" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 1.8a7.2 7.2 0 1 0 0 14.4a7.2 7.2 0 0 0 0-14.4M9 5v4.2l2.8 1.7"/></svg>`
