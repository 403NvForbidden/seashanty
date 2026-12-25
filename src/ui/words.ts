// Every word a person reads or hears, in the language in use: `words`, `ME` and `LOOSE` change with
// it, so read them when drawing and never keep one. The words themselves are in one file per
// language. Names from Orca are never there; whoever puts a name into HTML escapes it. Functions that
// take a tag name return HTML with the numbers (or the words around them) in that tag, and take
// numbers only.
import type { Settings } from '../protocol.ts'
import { en } from './words-en.ts'
import { zh, type Words } from './words-zh.ts'

export { setAtLeast, type Count, type Kind } from './word-parts.ts'

export type Spoken = Exclude<Settings['language'], 'follow'>
const LANGUAGES: Record<Spoken, Words> = { zh, en }
export const wordsIn = (language: Spoken): Words => LANGUAGES[language]

/** Any Chinese is 'zh', everything else English. `locale`: a BCP 47 tag, as in `orca.locale`. */
export const spokenIn = (locale: string | undefined): Spoken => (/^zh\b/i.test(locale ?? '') ? 'zh' : 'en')

export let words: Words = zh
/** The owner, where a drawing asks for a bot's name. */
export let ME = words.you
/** Stands for "no bot" wherever a drawing asks for a bot's name. No bot can be called this: see graph.ts. */
export let LOOSE = words.loose

/** Says whether that is another one than before. Everything on screen has to be written again then. */
export function setLanguage(language: Spoken): boolean {
  if (words === LANGUAGES[language]) return false
  words = LANGUAGES[language]
  ME = words.you
  LOOSE = words.loose
  return true
}
