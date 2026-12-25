// "Deep sea" in the row of themes: no theme of its own, but one press for three settings there are. What
// it replaced comes back with the next theme.
import type { Settings } from '../protocol.ts'

const DEEP = { theme: 'sea', mode: 'dark', layout: 'topdown' } as const
/** Its name in the row, beside those of the themes. */
export const DEEP_SEA = 'deep'

export const isDeepSea = ({ theme, mode, layout }: Settings): boolean => theme === DEEP.theme && mode === DEEP.mode && layout === DEEP.layout

/**
 * What a press in the gear changes. `beforeDeepSea` has what Deep sea replaced, and only that: whoever then
 * chooses a layout, or light or dark, himself keeps it with the next theme.
 */
export function patchFor(settings: Settings, setting: keyof Settings, value: string): Partial<Settings> {
  const { layout, mode, beforeDeepSea: before = null } = settings
  if (setting === 'theme' && value === DEEP_SEA) return isDeepSea(settings) ? {} : { ...DEEP, beforeDeepSea: { layout, mode, ...before } }
  const patch: Partial<Settings> = { [setting]: value }
  if (!before) return patch
  if (setting === 'theme') return { ...before, ...patch, beforeDeepSea: null }
  if (setting !== 'layout' && setting !== 'mode') return patch
  const { [setting]: _chosen, ...rest } = before
  return { ...patch, beforeDeepSea: Object.keys(rest).length ? rest : null }
}
