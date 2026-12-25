// Where a page runs, and the only thing that differs between the places. In Orca it is the global
// `orca`. Another place can show the same full page, and there the owner only looks.
import type { Plugin } from './link.ts'

export interface Host {
  /** Asks the background half, and hears from it. */
  plugin: Plugin
  /** The place around the page became light or dark; `html.dark` says which. */
  onTheme(run: () => void): void
  /** The language of that place, as a BCP 47 tag: what 'follow' means. */
  locale: string
  /**
   * `false`: the owner's adjustments, the private projects and the main bot are read here and chosen
   * in Orca. No menus, nothing opens, and the gear has only what this page keeps for itself.
   */
  canChange: boolean
}

export const inOrca = (): Host => ({
  plugin: orca.plugin,
  onTheme: (run) => void orca.on('theme', run),
  locale: orca.locale,
  canChange: true
})
