// Why Orca's data cannot be read, in the few ways that are different for the owner. The words are `words.cannot`.
import type { FailureReason } from '../types.ts'

/** `silent`: the plugin's own background half does not answer. */
export type Cause = 'not-mac' | 'no-orca' | 'late' | 'error' | 'not-started' | 'changed' | 'silent'

const CAUSES: Record<FailureReason, Cause> = {
  'not-mac': 'not-mac',
  'no-orca': 'no-orca',
  timeout: 'late',
  'exit-code': 'error',
  'orca-error': 'error',
  'not-started': 'not-started',
  'too-large': 'changed',
  'not-json': 'changed',
  'missing-field': 'changed',
  'host-not-covered': 'changed'
}
export const causeOf = (failure: FailureReason | null): Cause => (failure === null ? 'error' : CAUSES[failure])
/** Another try may go better, without anybody doing something. */
export const mayPass = (cause: Cause): boolean => ['late', 'error', 'not-started', 'silent'].includes(cause)
