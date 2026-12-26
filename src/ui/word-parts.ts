// What the words of every language share, and which languages there are.

/** What a session shows. `fresh` is just started: lit by the page for 8 s, over its real state. */
export type Kind = 'stop' | 'fresh' | 'fail' | 'run' | 'watch' | 'unknown' | 'done'
/** "?": not known now. It is truthy, so "only write what is not zero" keeps it. */
export type Count = number | '?'

let atLeast = false
/** Orca left rows out: every count of sessions and workspaces reads "at least N", or N+, until set back. */
export const setAtLeast = (on: boolean): void => void (atLeast = on)
export const isAtLeast = (): boolean => atLeast

export const tag = (name: string | undefined, text: string): string => (name ? `<${name}>${text}</${name}>` : text)
