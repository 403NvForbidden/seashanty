// A bot's home folder -> its id and avatar code (bot.json) -> the picture: one inside the Orca app, or
// the owner's own, `avatar.png` in that home. None of it is documented, so everything read is checked:
// real path, size, format, every tag and attribute of a drawing, and the hash of an upload. Nothing
// from Orca is copied into the plugin.
import { createHash } from 'node:crypto'
import { constants, open, readdir, realpath } from 'node:fs/promises'
import { join, sep } from 'node:path'

const PICTURES = 'Contents/Resources/app.asar.unpacked/out/renderer/assets'
const MAX_JSON = 64 * 1024
const MAX_SVG = 64 * 1024
/** What Orca 1.4.318 takes as an upload (its `isBotAvatarImage`): a square PNG, and no other format. */
const UPLOAD = 'avatar.png'
const MAX_UPLOAD = 2 * 1024 * 1024
const UPLOAD_SIDE = [512, 2000] as const

export type AvatarProblem =
  | 'no-home'
  | 'missing'
  | 'outside'
  | 'too-big'
  | 'broken'
  | 'unknown-code'
  | 'no-picture'
  | 'unsafe-picture'
  | 'changed'

class Refused extends Error {
  readonly why: AvatarProblem
  constructor(why: AvatarProblem) {
    super(why)
    this.why = why
  }
}
const problemOf = (error: unknown): AvatarProblem => (error instanceof Refused ? error.why : 'broken')

/** Follows no link out of `root`, and reads at most `max` bytes. */
async function readInside(root: string, path: string, max: number): Promise<Uint8Array> {
  const [realRoot, real] = await Promise.all([realpath(root), realpath(path)]).catch(() => {
    throw new Refused('missing')
  })
  if (!real.startsWith(realRoot + sep)) throw new Refused('outside')
  // Without waiting: a pipe with nobody at its other end would never open. What it is, the open file says.
  const file = await open(real, constants.O_RDONLY | constants.O_NONBLOCK).catch(() => {
    throw new Refused('missing')
  })
  try {
    const info = await file.stat()
    if (!info.isFile()) throw new Refused('broken')
    if (info.size > max) throw new Refused('too-big')
    // One byte more than it says, to see that it has not grown.
    const buffer = new Uint8Array(info.size + 1)
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
    if (bytesRead > info.size) throw new Refused('changed')
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

const textInside = async (root: string, path: string, max: number) => new TextDecoder().decode(await readInside(root, path, max))

const TAGS = new Set(
  ('svg g path circle ellipse rect line polyline polygon defs clipPath mask filter feGaussianBlur ' +
    'linearGradient radialGradient stop').split(' ')
)
const ATTRIBUTES = new Set(
  ('viewBox id d fill stroke stroke-width stroke-linejoin stroke-linecap stroke-opacity fill-opacity ' +
    'fill-rule clip-rule opacity filter clip-path mask transform width height x y x1 y1 x2 y2 cx cy r rx ' +
    'ry points offset stdDeviation stop-color stop-opacity gradientUnits gradientTransform clipPathUnits ' +
    'filterUnits').split(' ')
)
const PLAIN = /^[\w\s#.,()%+-]*$/
const LOCAL_URL = /^url\(#[\w-]+\)$/
const AVATAR_STYLE = /^(fill|opacity):var\(--avatar-[a-z]+,(#[0-9a-fA-F]{3,8}|[0-9.]+)\)$/

function safeAttribute(tag: string, name: string, value: string): boolean {
  if (name === 'xmlns') return tag === 'svg' && value === 'http://www.w3.org/2000/svg'
  if (name === 'style') return AVATAR_STYLE.test(value)
  if (!ATTRIBUTES.has(name)) return false
  return LOCAL_URL.test(value) || (PLAIN.test(value) && !/url/i.test(value))
}

/** Only shapes, with only local references: no script, text, link, style sheet or entity. */
export function isSafeSvg(svg: string): boolean {
  if (!/^\s*<svg[\s>]/.test(svg) || !/<\/svg>\s*$/.test(svg)) return false
  let safe = true
  const rest = svg.replace(
    /<(\/?)([A-Za-z]+)((?:\s+[A-Za-z][\w:-]*="[^"<>&]*")*)\s*\/?>/g,
    (_all, closing: string, tag: string, attributes: string) => {
      if (!TAGS.has(tag) || (closing && attributes.trim())) safe = false
      for (const [, name, value] of attributes.matchAll(/([\w:-]+)="([^"]*)"/g)) {
        if (!safeAttribute(tag, name ?? '', value ?? '')) safe = false
      }
      return ''
    }
  )
  return safe && rest.trim() === ''
}

export interface BotFile {
  id: string
  /** Orca's avatar code as written; `readPicture` and `uploadCode` decide whether they know it. */
  avatar: string | null
}

/** Null when this folder is not a bot's home, or its file cannot be trusted. */
export async function readBotFile(home: string): Promise<BotFile | null> {
  try {
    const value = JSON.parse(await textInside(home, join(home, 'bot.json'), MAX_JSON)) as Partial<BotFile> | null
    if (typeof value?.id !== 'string') return null
    return { id: value.id, avatar: typeof value.avatar === 'string' ? value.avatar : null }
  } catch {
    return null
  }
}

export async function readPicture(
  code: string | null,
  /** The Orca app. `null`: it was not found. */
  app: string | null
): Promise<{ svg: string } | { missing: AvatarProblem }> {
  try {
    const id = /^mascot:([A-Z][0-9]{1,2})$/.exec(code ?? '')?.[1]
    if (!id) throw new Refused('unknown-code')
    if (app === null) throw new Refused('no-picture')
    const folder = join(app, PICTURES)
    const named = new RegExp(`^${id}-[\\w-]+\\.svg$`)
    const files = (await readdir(folder).catch((): string[] => [])).filter((file) => named.test(file))
    const [file] = files
    if (!file || files.length > 1) throw new Refused('no-picture')
    const svg = await textInside(app, join(folder, file), MAX_SVG)
    if (!isSafeSvg(svg)) throw new Refused('unsafe-picture')
    return { svg }
  } catch (error) {
    return { missing: problemOf(error) }
  }
}

/** The code of a picture the owner uploaded: the first 16 hex digits of the file's SHA-256. */
export const uploadCode = (avatar: string | null): string | null => /^upload:([0-9a-f]{16})$/.exec(avatar ?? '')?.[1] ?? null

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]
/** By its first bytes: the signature, and the size in the header that has to follow. */
function isUpload(bytes: Uint8Array): boolean {
  if (bytes.length < 33 || PNG.some((byte, at) => bytes[at] !== byte)) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset)
  const side = view.getUint32(16)
  return side === view.getUint32(20) && side >= UPLOAD_SIDE[0] && side <= UPLOAD_SIDE[1]
}

/** The uploaded picture in this home, when it is the one with this code. */
export async function readUpload(home: string, code: string): Promise<{ png: Uint8Array } | { missing: AvatarProblem }> {
  try {
    const png = await readInside(home, join(home, UPLOAD), MAX_UPLOAD)
    if (!isUpload(png)) throw new Refused('unsafe-picture')
    if (createHash('sha256').update(png).digest('hex').slice(0, 16) !== code) throw new Refused('changed')
    return { png }
  } catch (error) {
    return { missing: problemOf(error) }
  }
}
