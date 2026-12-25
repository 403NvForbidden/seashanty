// A bot's picture, ready to draw. The worker sends Orca's own drawing at run time (nothing of it is
// in this plugin), or the picture the owner uploaded; a bot without one gets the first letter of its name.
//
// Pictures only ever go into `src` or `href` of an image, never into the page itself: an image runs
// no script and loads nothing. So the page's variables do not reach it, and what a theme wants
// different (no blue ground, room around the edges) is written into the picture here.
import type { AvatarAnswer } from '../protocol.ts'
import { esc } from './parts.ts'

export interface Face {
  /** As Orca draws it. */
  full: string
  /** Without its ground, so the theme's own colour shows. */
  clear: string
  /** Without its ground and not cropped: feet and tail reach outside Orca's 128 px square. */
  wide: string
  /** Set when there is no picture. */
  letter?: string
  /** An uploaded picture: a full square, not a figure. It fills a round frame, and stands on nothing. */
  photo?: true
  /** How far its feet end above where most animals stand, in its own pixels. */
  foot: number
}

/** Half an emoji would make `encodeURIComponent` throw, and the page would never draw. */
const BROKEN = /\p{Cs}/gu
const uri = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg.replace(BROKEN, '?'))}`
/** Orca writes the ground as `fill:var(--avatar-bg,#b3dbf4)`. If that changes, the ground just stays. */
const clearOf = (svg: string): string => svg.replace(/var\(--avatar-bg[^)]*\)/g, 'transparent')
const WIDE = 'viewBox="-64 -64 256 256" width="256" height="256"'

export function letterFace(name: string): Face {
  const letter = ([...name.trim()][0]?.toUpperCase() ?? '?').replace(BROKEN, '?')
  const draw = (ground: string) =>
    uri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${ground}<text x="64" y="64" dy=".36em" text-anchor="middle" font-family="-apple-system,PingFang SC,sans-serif" font-size="62" font-weight="600" fill="#fff">${esc(letter)}</text></svg>`
    )
  const full = draw('<rect width="128" height="128" fill="#5d6673"/>')
  return { full, clear: full, wide: full, letter, foot: 0 }
}

export function pictureFace(svg: string): Face {
  const clear = clearOf(svg)
  return { full: uri(svg), clear: uri(clear), wide: uri(clear.replace('viewBox="0 0 128 128"', WIDE)), foot: 0 }
}

/** Twice the largest frame a theme has. */
const PHOTO = 320
/**
 * Drawn once and kept small: the page has it in many places and draws often, and the original may have
 * 2 MB. One that moves stands still by this. `null`: it does not decode, or there is nothing on it.
 */
async function photoFace(png: string): Promise<Face | null> {
  const image = new Image()
  image.src = `data:image/png;base64,${png}`
  try {
    await image.decode()
  } catch {
    return null
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PHOTO
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  if (!pen) return null
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(image, 0, 0, PHOTO, PHOTO)
  const { data } = pen.getImageData(0, 0, PHOTO, PHOTO)
  let at = 3
  while (at < data.length && data[at]! < 16) at += 4
  if (at >= data.length) return null
  const full = canvas.toDataURL('image/webp', 0.92)
  return { full, clear: full, wide: full, photo: true, foot: 0 }
}

const GROUND = 156
/**
 * Tries the picture once: `null` when it does not decode. `foot` tells where the feet are, so that a
 * statue stands on its floor (0 when it cannot be measured).
 */
async function settleFace(face: Face): Promise<Face | null> {
  const image = new Image()
  image.src = face.wide
  try {
    await image.decode()
  } catch {
    return null
  }
  return { ...face, foot: footOf(image) }
}

function footOf(image: HTMLImageElement): number {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  if (!pen) return 0
  pen.drawImage(image, 0, 0, size, size)
  const { data } = pen.getImageData(0, 0, size, size)
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      if (data[(y * size + x) * 4 + 3]! > 128) return Math.max(0, GROUND - (y + 1 - 64))
    }
  }
  return 0
}

/** Only so long does a drawing wait for the pictures. */
const WAIT_MS = 1500
/** Those that come later are drawn together. */
const LATE_MS = 200

/** Not the last word: Orca is replacing the file, or the worker does not know the homes yet. */
const AWAY = new Set(['changed', 'missing', 'no-home'])
/** So often is such a picture asked for again, at most `ASKS` times until something is new. */
const AGAIN_MS = 60_000
const ASKS = 6
/** So long the picture that was there stays without it. */
const KEEP_MS = 120_000

export interface Faces {
  /** The letter as long as there is no picture. */
  of(id: string, name: string): Face
  /**
   * Gets what is new, and what is due again: call it with every news, so nothing is asked for while the page is
   * hidden. `null`: there is nothing to get. Else it says, after 1.5 s at the latest, whether anything looks
   * different now; what comes later calls `onLate`. Until then a bot keeps the picture it had.
   */
  prepare(ids: readonly string[], avatars: ReadonlyMap<string, AvatarAnswer>): Promise<boolean> | null
  /** The page is seen again: the next `prepare` also asks for what it had given up. */
  retry(): void
}

/** `load` as `Link.upload`. Of an uploaded picture only the small one is kept, and only while it is in use. */
export function createFaces(load: (id: string, code: string) => Promise<{ png: string } | { missing: string }>, onLate: () => void): Faces {
  interface Kept {
    /** What the picture was made of. */
    from: string
    face: Face | null
    /** When to ask again. `null`: not for this one. Until it is settled it says so too. */
    due: number | null
    asks: number
    /** Since when the picture is away. */
    since: number | null
  }
  const kept = new Map<string, Kept>()
  let heard: ReadonlyMap<string, AvatarAnswer> | null = null
  let late: unknown

  /** A picture, `null` for the letter, or `away`. */
  async function get(id: string, answer: AvatarAnswer): Promise<Face | null | 'away'> {
    if ('svg' in answer) return settleFace(pictureFace(answer.svg))
    const found = 'upload' in answer ? await load(id, answer.upload) : answer
    if ('png' in found) return photoFace(found.png)
    return AWAY.has(found.missing) ? 'away' : null
  }

  async function settle(id: string, answer: AvatarAnswer, mine: Kept): Promise<boolean> {
    let face: Face | null
    try {
      const found = await get(id, answer)
      if (found === 'away') {
        const now = performance.now()
        mine.since ??= now
        mine.due = mine.asks < ASKS ? now + AGAIN_MS : Infinity
        face = now - mine.since < KEEP_MS ? mine.face : null
      } else {
        mine.since = null
        face = found
      }
    } catch {
      // The worker did not answer. It may only have been starting: once more with the next news, then slowly.
      mine.due = performance.now() + (mine.asks > 1 ? AGAIN_MS : 0)
      return false
    }
    if (kept.get(id) !== mine) return false
    const news = mine.face !== face
    mine.face = face
    return news
  }

  return {
    of: (id, name) => kept.get(id)?.face ?? letterFace(name),
    retry: () => (heard = null),
    prepare(ids, avatars) {
      const anew = avatars !== heard
      heard = avatars
      for (const id of kept.keys()) if (!ids.includes(id)) kept.delete(id)
      const work = ids.flatMap((id) => {
        const answer = avatars.get(id) ?? { missing: 'no-home' }
        const from = 'svg' in answer ? answer.svg : 'upload' in answer ? `upload:${answer.upload}` : `missing:${answer.missing}`
        const was = kept.get(id)
        const same = was?.from === from
        if (same && (was.due === null || (!anew && performance.now() < was.due))) return []
        const mine: Kept = { from, face: was?.face ?? null, due: null, asks: same && !anew ? was.asks + 1 : 1, since: was?.since ?? null }
        kept.set(id, mine)
        return [settle(id, answer, mine)]
      })
      if (!work.length) return null
      let waits = true
      let news = false
      const all = work.map(async (each) => {
        if (!(await each)) return
        news = true
        if (!waits) late ??= setTimeout(() => ((late = undefined), onLate()), LATE_MS)
      })
      return Promise.race([Promise.all(all), new Promise((resolve) => setTimeout(resolve, WAIT_MS))]).then(() => {
        waits = false
        return news
      })
    }
  }
}
