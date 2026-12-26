// What is wrong with a drawing of the timeline, looked at from inside the page. One function: its text is sent there.
/** Words over words, words out of the page, small ones, holes in the drawing. */
export const flaws = (): string[] => {
  const found: string[] = []
  const wide = document.documentElement
  if (wide.scrollWidth > wide.clientWidth) found.push(`scrolls sideways by ${wide.scrollWidth - wide.clientWidth}`)
  if (/NaN|undefined|\[object|Infinity/.test(document.querySelector('#stage')!.innerHTML)) found.push('NaN or undefined')
  const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  const rgb = (colour: string) => {
    pen.clearRect(0, 0, 1, 1)
    pen.fillStyle = colour
    pen.fillRect(0, 0, 1, 1)
    return Array.from(pen.getImageData(0, 0, 1, 1).data)
  }
  const bright = (colour: number[]) => {
    const [r, g, b] = colour.slice(0, 3).map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const texts: { node: Node; text: string; at: DOMRect }[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent!.trim()
    const element = walker.currentNode.parentElement!
    if (!text || element.closest('script,style,.ov-sr,#ov-more') || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    if (element.closest('svg')) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    let clip = [-1e6, 1e6]
    for (let up: Element | null = element; up; up = up.parentElement) if (/hidden|auto/.test(getComputedStyle(up).overflowX)) clip = [Math.max(clip[0]!, up.getBoundingClientRect().left), Math.min(clip[1]!, up.getBoundingClientRect().right)]
    const style = getComputedStyle(element)
    let ground: Element | null = element
    while (ground && rgb(getComputedStyle(ground).backgroundColor)[3]! < 200) ground = ground.parentElement
    const under = rgb(getComputedStyle(ground ?? document.body).backgroundColor)
    // What fades words fades them towards the ground.
    let solid = 1
    for (let up: Element | null = element; up; up = up.parentElement) solid *= parseFloat(getComputedStyle(up).opacity)
    const ink = rgb(style.color).map((value, i) => (i < 3 ? value * solid + under[i]! * (1 - solid) : value))
    const least = parseFloat(style.fontSize) >= 24 ? 3 : 4.5
    const [light, dark] = [bright(ink), bright(under)].sort((a, b) => b - a) as [number, number]
    if ((light + 0.05) / (dark + 0.05) < least - 0.05) found.push(`contrast ${((light + 0.05) / (dark + 0.05)).toFixed(1)}: ${text.slice(0, 20)}`)
    if (parseFloat(style.fontSize) < 12) found.push(`small: ${text}`)
    for (const box of Array.from(range.getClientRects() as unknown as ArrayLike<DOMRect>)) {
      const at = new DOMRect(Math.max(box.left, clip[0]!), box.top + box.height * 0.15, Math.min(box.right, clip[1]!) - Math.max(box.left, clip[0]!), box.height * 0.7)
      if (at.width < 1) continue
      if (at.right > innerWidth + 1 || at.left < -1) found.push(`outside: ${text}`)
      texts.push({ node: walker.currentNode, text, at })
    }
  }
  texts.forEach((a, i) => {
    for (const b of texts.slice(i + 1)) {
      if (a.node === b.node) continue
      const [x, y] = [Math.min(a.at.right, b.at.right) - Math.max(a.at.left, b.at.left), Math.min(a.at.bottom, b.at.bottom) - Math.max(a.at.top, b.at.top)]
      if (x > 2 && y > 2) found.push(`over: ${a.text.slice(0, 16)} and ${b.text.slice(0, 16)}`)
    }
  })
  const moving = document.getAnimations().filter((one) => one.playState === 'running').length
  if (moving) found.push(`${moving} things move`)
  return [...new Set(found)]
}
