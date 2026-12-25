// The small thing that runs along a line: an HTML element over the lines that only moves by
// `transform` and `opacity`, so the browser does not lay the page out again on every frame.
import { all } from './dom.ts'
export interface Travel {
  loop?: boolean
  dur?: number
  delay?: number
  color?: string
  rotate?: '0deg' | 'auto'
}
/** On all lines together, those that run once included. */
export const MOST = 3

let made = 0

/** `null` when it does not run: motion is off, or there are three already. */
export function travel(
  svg: SVGElement | null,
  d: string,
  { loop = false, dur = loop ? 2600 : 700, delay = 0, color, rotate = '0deg' }: Travel,
  { on, mote }: { on: boolean; mote: string }
): HTMLElement | null {
  if (!svg || !d || !on) return null
  const running = all('.ov-mote')
  if (running.length >= MOST) {
    // One that runs once is news: it takes the place of one that loops.
    const last = loop ? undefined : running.filter((one) => one.classList.contains('loop')).at(-1)
    if (!last) return null
    last.remove()
  }
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  const length = path.getTotalLength()
  const steps = Math.max(10, Math.min(64, Math.ceil(length / 12)))
  const points = Array.from({ length: steps + 1 }, (_, i) => path.getPointAtLength((length * i) / steps))
  let turn = 0
  const at = (point: DOMPoint) =>
    `transform:translate(${point.x.toFixed(1)}px,${point.y.toFixed(1)}px)${rotate === 'auto' ? ` rotate(${turn.toFixed(1)}deg)` : ''}`
  const frames = points.map((point, i) => {
    const next = points[Math.min(i + 1, steps)]!
    const before = i === steps ? points[i - 1]! : point
    const angle = (Math.atan2(next.y - before.y, next.x - before.x) * 180) / Math.PI
    // The shorter way round, so it never spins.
    if (next !== before) turn += ((((angle - turn + 540) % 360) + 360) % 360) - 180
    return `${((Math.acos(1 - (2 * i) / steps) / Math.PI) * 88).toFixed(2)}%{${at(point)}}`
  })
  const name = `ovm${++made}`
  const element = document.createElement('div')
  element.className = `ov-mote ${loop ? 'loop' : 'once'}`
  element.setAttribute('aria-hidden', 'true')
  element.innerHTML = `<style>@keyframes ${name}{${frames.join('')}100%{${at(points[steps]!)}}}</style><svg width="1" height="1">${mote}</svg>`
  const { style } = element
  style.setProperty('--path', name)
  style.setProperty('--dur', `${dur}ms`)
  style.setProperty('--delay', `${delay}ms`)
  style.zIndex = getComputedStyle(svg).zIndex
  // `--run:var(--run)` would point at itself.
  if (color && color !== 'var(--run)') {
    style.setProperty('--run', color)
    style.color = color
  }
  if (!loop) element.addEventListener('animationend', (event) => event.target === element && element.remove())
  let after: Element = svg
  while (after.nextElementSibling?.classList.contains('ov-mote')) after = after.nextElementSibling
  after.after(element)
  return element
}
