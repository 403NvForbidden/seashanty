// Uploads for the tests, made here: nobody's real picture is in this repository.
import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'

type Colour = readonly [number, number, number, number]
interface Made {
  side?: number
  height?: number
  ground?: Colour
  /** A disc in the middle. */
  disc?: Colour
  /** Dots that do not compress: about 1 MB at 512 px. */
  noise?: number
  /** A second picture, in this colour all over: an animated PNG. */
  then?: Colour
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const joined = (parts: readonly Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}
const numbers = (...values: number[]) => {
  const bytes = new Uint8Array(values.length * 4)
  values.forEach((value, i) => new DataView(bytes.buffer).setUint32(i * 4, value))
  return bytes
}
function chunk(name: string, data: Uint8Array): Uint8Array {
  const body = joined([new TextEncoder().encode(name), data])
  let crc = 0xffffffff
  for (const byte of body) crc = TABLE[(crc ^ byte) & 255]! ^ (crc >>> 8)
  return joined([numbers(data.length), body, numbers((crc ^ 0xffffffff) >>> 0)])
}

export function png({ side = 512, height = side, ground = [40, 90, 160, 255], disc, noise, then }: Made = {}): Uint8Array {
  const rows = (colourAt: (x: number, y: number) => Colour) => {
    const raw = new Uint8Array(height * (1 + side * 4))
    for (let y = 0; y < height; y++) for (let x = 0; x < side; x++) raw.set(colourAt(x, y), y * (1 + side * 4) + 1 + x * 4)
    return deflateSync(raw, { level: 1 })
  }
  let seed = noise ?? 0
  const next = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16 & 255
  const middle = side / 2
  const first = rows((x, y) => (noise !== undefined ? [next(), next(), next(), next()] : disc && Math.hypot(x - middle, y - middle) < side * 0.3 ? disc : ground))
  const frame = (order: number) => chunk('fcTL', joined([numbers(order, side, height, 0, 0), new Uint8Array([0, 1, 0, 25, 0, 0])]))
  return joined([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', joined([numbers(side, height), new Uint8Array([8, 6, 0, 0, 0])])),
    ...(then ? [chunk('acTL', numbers(2, 0)), frame(0)] : []),
    chunk('IDAT', first),
    ...(then ? [frame(1), chunk('fdAT', joined([numbers(2), rows(() => then)]))] : []),
    chunk('IEND', new Uint8Array(0))
  ])
}
export const codeOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex').slice(0, 16)
export const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')
