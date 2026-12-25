// Looks at a drawn page from inside the browser and says what is wrong with it. One function on its
// own, because its text is sent into the page.
export interface Expected {
  view: 'one' | 'all' | 'side'
  motion: 'on' | 'off'
  /** Sessions that must be drawn: stopped, just started, working and watching ones in view. */
  live: string[]
  stopped: number
  /** Names of the private projects. */
  locked: string[]
  /** A start is on: things that run once may move. */
  started?: boolean
}

export function probe(expected: Expected): string[] {
  const { view, motion } = expected
  const problems: string[] = []
  const stage = document.getElementById('stage')!
  const page = document.documentElement
  const all = <E extends Element = HTMLElement>(query: string, root: ParentNode = document) => Array.from(root.querySelectorAll<E>(query))
  const nameOf = (element: Element | null) => element?.getAttribute('class')?.split(' ')[0] || element?.tagName.toLowerCase() || '?'
  const seen = (element: Element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  type Edges = [left: number, top: number, right: number, bottom: number]
  const overlap = (a: Edges, b: Edges) => [Math.min(a[2], b[2]) - Math.max(a[0], b[0]), Math.min(a[3], b[3]) - Math.max(a[1], b[1])] as const

  if (page.scrollWidth > page.clientWidth + 1) problems.push(`scrolls sideways: ${page.scrollWidth} > ${page.clientWidth}`)

  // ---- Words: readable, and not over each other ----
  const texts: { node: Node; text: string; at: Edges }[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const text = node.textContent!.trim()
    const element = node.parentElement!
    if (!text || element.closest('script,style,title,desc,.ov-sr') || !seen(element)) continue
    const matrix = element instanceof SVGGraphicsElement ? element.getScreenCTM() : null
    const size = parseFloat(getComputedStyle(element).fontSize) * (matrix ? Math.hypot(matrix.a, matrix.b) : 1)
    let clip: Edges = [0, -1e6, 1e6, 1e6]
    for (let up: Element | null = element; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up)
      if (!/hidden|clip|auto|scroll/.test(style.overflowX + style.overflowY) || up.id === 'frame') continue
      const box = up.getBoundingClientRect()
      clip = [Math.max(clip[0], box.left), Math.max(clip[1], box.top), Math.min(clip[2], box.right), Math.min(clip[3], box.bottom)]
    }
    const range = document.createRange()
    range.selectNodeContents(node)
    let shown = false
    for (const box of Array.from(range.getClientRects() as unknown as ArrayLike<DOMRect>)) {
      const middle = (box.top + box.bottom) / 2
      const half = Math.min(box.height, size * 0.85) / 2
      const at: Edges = [Math.max(box.left, clip[0]), Math.max(middle - half, clip[1]), Math.min(box.right, clip[2]), Math.min(middle + half, clip[3])]
      if (at[2] - at[0] <= 1 || at[3] - at[1] <= 1) continue
      shown = true
      texts.push({ node, text, at })
    }
    if (shown && size < 11.95) problems.push(`too small, ${size.toFixed(1)}px: ${text.slice(0, 16)} (${nameOf(element)})`)
  }
  for (const [i, a] of texts.entries()) {
    for (const b of texts.slice(i + 1)) {
      if (a.node === b.node) continue
      const [x, y] = overlap(a.at, b.at)
      if (x > 2 && y > 2) problems.push(`words over words: ${a.text.slice(0, 14)} and ${b.text.slice(0, 14)}`)
    }
  }
  if (/NaN|undefined|\[object/.test(stage.innerHTML)) problems.push('NaN, undefined or [object in the drawing')

  // ---- Pictures ----
  for (const image of all<HTMLImageElement>('img')) if (image.complete && !image.naturalWidth && image.checkVisibility()) problems.push(`broken picture in ${nameOf(image.parentElement)}`)
  for (const image of all('image')) if (!image.getAttribute('href')) problems.push(`a picture without an address in ${nameOf(image.parentElement)}`)

  // ---- No dashed line: there is no "to be confirmed" in the product ----
  for (const shape of all<SVGGeometryElement>('path,line,rect,circle,ellipse,polyline', stage as unknown as ParentNode)) {
    const style = getComputedStyle(shape)
    if (style.strokeDasharray === 'none' || style.stroke === 'none' || !seen(shape)) continue
    const length = Number(shape.getAttribute('pathLength')) || shape.getTotalLength()
    if (parseFloat(style.strokeDasharray) < length * 0.98 && !shape.closest('.sf-ghost')) {
      problems.push(`dashed line: ${nameOf(shape)}`)
      break
    }
  }

  // ---- Red is never faded, and everything going on is drawn ----
  if (motion === 'off') {
    const sample = document.body.appendChild(document.createElement('i'))
    sample.style.color = 'var(--stop)'
    const red = getComputedStyle(sample).color
    sample.remove()
    const wanted = document.body.dataset.mode === 'dark' ? 'rgb(255, 107, 107)' : 'rgb(209, 36, 47)'
    if (red !== wanted) problems.push(`--stop is ${red}`)
    const opacity = (element: Element) => {
      let value = 1
      for (let up: Element | null = element; up; up = up.parentElement) value *= Number(getComputedStyle(up).opacity)
      return value
    }
    const tones = new Map<Element, number>()
    for (const element of all<Element>('*', stage)) {
      if (element.closest('defs,style') || !element.checkVisibility()) continue
      const style = getComputedStyle(element)
      const isRed =
        element instanceof SVGElement
          ? element instanceof SVGGraphicsElement && !element.children.length && ((style.fill === red && Number(style.fillOpacity) > 0) || (style.stroke === red && Number(style.strokeOpacity) > 0))
          : style.backgroundColor === red ||
            (style.color === red && Array.from(element.childNodes as unknown as ArrayLike<Node>).some((node) => node.nodeType === 3 && node.textContent!.trim())) ||
            (style.borderTopColor === red && parseFloat(style.borderTopWidth) > 0)
      if (!isRed) continue
      const value = opacity(element)
      if (value < 0.01) continue
      // In a small picture only its strongest stroke counts; the rest may be shading.
      const svg = element.closest('svg')
      const whole = svg && svg.getBoundingClientRect().width <= 160 ? svg : element
      tones.set(whole, Math.max(tones.get(whole) ?? 0, value))
    }
    for (const [element, value] of tones) {
      if (value >= 0.99) continue
      problems.push(`red is faded to ${value.toFixed(2)}: ${nameOf(element)} in ${nameOf(element.parentElement)}`)
      break
    }
    if (expected.stopped && !tones.size) problems.push('a session waits and nothing is red')
  }
  const drawn = new Set(all('[data-sid]', stage).map((element) => element.dataset.sid))
  const missing = expected.live.filter((id) => !drawn.has(id))
  if (missing.length) problems.push(`not drawn: ${missing.length}, ${missing[0]}`)

  // ---- Private: a name and a total ----
  for (const name of expected.locked) {
    for (const element of all(`[data-p="${CSS.escape(name)}"],[data-proj="${CSS.escape(name)}"]`)) {
      const said = [element.textContent, element.title, element.getAttribute('aria-label')].join(' ')
      if (/workspace|没挂|归|no bot|belongs|your choice/i.test(said)) problems.push(`says too much about a private project: ${said.slice(0, 60)}`)
    }
  }
  if (/不该出现|MUST-NOT-SHOW/.test(document.body.innerHTML.replace(/<script[^]*?<\/script>/g, ''))) problems.push('a session of a private project is in the page')

  // ---- All bots: lines keep off words and pictures ----
  if (view === 'all') {
    const area = stage.getBoundingClientRect()
    const svgs = all<SVGSVGElement>('svg', stage).filter((svg) => !svg.parentElement!.closest('svg') && seen(svg))
    const canvases = svgs.filter((svg) => svg.getBoundingClientRect().width > area.width * 0.6)
    const pictures = [...svgs.filter((svg) => !canvases.includes(svg)), ...all<HTMLImageElement>('img', stage).filter(seen)]
      .map((element) => {
        let { left, top, right, bottom } = element.getBoundingClientRect()
        const matrix = element instanceof SVGSVGElement ? element.getScreenCTM() : null
        if (matrix) {
          const box = (element as SVGSVGElement).getBBox()
          if (box.width) {
            left = Math.max(left, box.x * matrix.a + matrix.e)
            top = Math.max(top, box.y * matrix.d + matrix.f)
            right = Math.min(right, (box.x + box.width) * matrix.a + matrix.e)
            bottom = Math.min(bottom, (box.y + box.height) * matrix.d + matrix.f)
          }
        }
        return { element: element as Element, at: [left, top, right, bottom] as Edges }
      })
      .filter(({ at }) => at[2] - at[0] > 14 && at[3] - at[1] > 14)
    const title = (element: Element) => element.closest('[data-proj],[data-bot],[data-sid],[data-p],[data-b]')?.getAttribute('data-key') ?? nameOf(element.parentElement)
    const inside = texts.filter(({ node }) => stage.contains(node))
    for (const [i, picture] of pictures.entries()) {
      for (const { node, text, at } of inside) {
        const [x, y] = overlap(picture.at, at)
        if (x > 4 && y > 4 && !picture.element.contains(node)) problems.push(`picture over words: ${title(picture.element)} and ${text.slice(0, 14)}`)
      }
      for (const other of pictures.slice(i + 1)) {
        const [a, b] = [picture.element.parentElement!, other.element.parentElement!]
        if (a === b || a.contains(other.element) || b.contains(picture.element)) continue
        const [x, y] = overlap(picture.at, other.at)
        if (x > 4 && y > 4) problems.push(`picture over picture: ${title(picture.element)} and ${title(other.element)}`)
      }
    }
    for (const canvas of canvases) {
      for (const line of all<SVGPathElement>('path', canvas)) {
        const style = getComputedStyle(line)
        const matrix = line.getScreenCTM()
        const length = line.getTotalLength()
        if (style.fill !== 'none' || style.stroke === 'none' || !seen(line) || line.closest('.ov-mote,defs') || length < 24 || !matrix) continue
        const crossed = new Map<Element, number>()
        const covered = new Set<string>()
        for (let d = 0; d <= length; d += 4) {
          const point = line.getPointAtLength(d).matrixTransform(matrix)
          const within = (at: Edges, m: number) => point.x > at[0] + m && point.x < at[2] - m && point.y > at[1] + m && point.y < at[3] - m
          for (const { node, text, at } of inside) if (within(at, 0) && node.parentElement!.closest('svg') !== canvas) covered.add(text)
          if (d > 16 && d < length - 16) for (const { element, at } of pictures) if (within(at, 5)) crossed.set(element, (crossed.get(element) ?? 0) + 4)
        }
        for (const text of covered) problems.push(`line over words: ${text.slice(0, 14)}`)
        for (const [element, much] of crossed) if (much > 12) problems.push(`line through a picture: ${title(element)}, ${much}px`)
      }
    }
  }

  // ---- What moves ----
  const moving = document.getAnimations().filter((animation) => animation.playState === 'running')
  const targetOf = (animation: Animation) => (animation.effect as KeyframeEffect).target
  const label = (animation: Animation) => `${(animation as CSSAnimation).animationName ?? 'transition'} on ${nameOf(targetOf(animation))}`
  const loops = moving.filter((animation) => animation.effect!.getComputedTiming().iterations === Infinity)
  const looping = document.body.dataset.live === '1'
  const wrong = motion === 'off' ? moving : looping ? [] : expected.started ? loops : moving
  if (wrong.length) problems.push(`moves and should not: ${[...new Set(wrong.map(label))].slice(0, 5).join(', ')}`)
  const cheap = new Set(['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity', 'translate', 'rotate', 'scale'])
  for (const animation of loops) {
    for (const frame of (animation.effect as KeyframeEffect).getKeyframes()) {
      for (const property of Object.keys(frame)) if (!cheap.has(property)) problems.push(`a loop animates ${property}: ${label(animation)}`)
    }
  }
  if (all('.ov-mote').length > 3) problems.push(`${all('.ov-mote').length} things on the lines, 3 at most`)
  return [...new Set(problems)]
}
