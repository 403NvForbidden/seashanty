// What every theme, layout and sidebar shares: escaping, the names that stand for no bot, faces,
// colours, and the plain parts a theme falls back to.
import { words, type Kind } from './words.ts'
import type { Face } from './faces.ts'
import type { Session } from './graph.ts'

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]!)

export { LOOSE, ME } from './words.ts'

/** The width of the line to a project that a bot is only responsible for. */
export const THIN = 1.5

/** A sample that is no real session has only a `kind`. */
export const kindOf = (session: Pick<Session, 'kind'>): Kind => session.kind
export const agentName = (agent: string): string => words.agent(agent)

// ---- Who is who, set before every drawing ----

let colours = new Map<string, string>()
let faces = new Map<string, Face>()
export function setBots(next: { colours: Map<string, string>; faces: Map<string, Face> }): void {
  ;({ colours, faces } = next)
}
/** The CSS variable with this bot's colour. */
export const botVar = (name: string | null): string => `--bot-${(name !== null && colours.get(name)) || 'none'}`
export const avatarOf = (name: string): Face | undefined => faces.get(name)
/** A picture address for `<img>` or `<image>`; empty for the owner and for "No bot". */
export const faceOf = (name: string, form: 'full' | 'clear' | 'wide' = 'full'): string => faces.get(name)?.[form] ?? ''

/** A name with a word wider than its place becomes one line that ends in "…"; all others stay as they are. `free`: empty room beside it, in px. */
export function cutNames(names: readonly HTMLElement[], free = 0): void {
  for (const name of names) name.classList.remove('cut')
  for (const name of names.filter((one) => one.scrollWidth > one.clientWidth + free)) name.classList.add('cut')
}

// ---- Signs of the page itself ----

export const LOCK =
  '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>'
export const GEAR =
  '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 6H9.5M14.5 6H17.5M2.5 14H5.5M10.5 14H17.5"/><circle cx="12" cy="6" r="2.3"/><circle cx="8" cy="14" r="2.3"/></svg>'
export const DOTS =
  '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="3" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="13" cy="8" r="1.5"/></svg>'
