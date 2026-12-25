// Where the owner is: hears that another workspace came to the front, and asks the worker what is
// there. The old answer goes at once, and one that comes late is dropped.
import type { FocusAnswer } from '../protocol.ts'

/** What this file uses of `orca`. */
export interface Where {
  onMove(handler: (context: Place) => void): unknown
  read(): Promise<Place>
  ask(workspaceId: string | null): Promise<FocusAnswer>
}
export type Place = { workspaceId?: string } | null

/** `undefined`: moved, and not known yet where to. Returns a function that asks again for the same place. */
export function follow(where: Where, onFocus: (answer: FocusAnswer | undefined) => void): () => void {
  let workspace: string | null | undefined
  let asked = 0

  async function ask(): Promise<void> {
    if (workspace === undefined) return
    const mine = ++asked
    const answer = await where.ask(workspace).catch(() => null)
    // A failed question changes nothing: the next snapshot asks again.
    if (mine === asked && answer) onFocus(answer)
  }

  function move(context: Place): void {
    const next = context?.workspaceId ?? null
    // The same event also reports terminals that open, close or are renamed.
    if (next !== workspace) onFocus(undefined)
    workspace = next
    void ask()
  }

  let heard = false
  where.onMove((context) => {
    heard = true
    move(context)
  })
  // A new subscriber is told the current workspace too, but no time is promised for it.
  where.read().then(
    (context) => heard || move(context),
    () => heard || move(null)
  )
  return () => void ask()
}
