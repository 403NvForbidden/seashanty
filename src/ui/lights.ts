// Which sessions have just started. The page keeps the 8 s itself, from the first frame it drew the
// start in: the worker's next read may already have moved on.
export const LIT_MS = 8000
/** The last part of it, in which the drawings fade back. */
export const SETTLE_MS = 500

export class Lights {
  /** By session key; `null` until the first frame. */
  private ends = new Map<string, number | null>()

  /** The same session may start again while it is lit: that is a new 8 s. */
  start(sessionKeys: Iterable<string>): void {
    for (const key of sessionKeys) this.ends.set(key, null)
  }

  /** Called once a frame with them has been painted. */
  painted(now: number): void {
    for (const [key, end] of this.ends) if (end === null) this.ends.set(key, now + LIT_MS)
  }

  clear(): void {
    this.ends.clear()
  }

  /** Drops what is over. */
  lit(now: number): ReadonlySet<string> {
    for (const [key, end] of this.ends) if (end !== null && end <= now) this.ends.delete(key)
    return new Set(this.ends.keys())
  }

  /** When something changes next: the first end, or the start of the fade when all end together. */
  next(now: number): { at: number; settle: boolean } | null {
    const ends = [...this.ends.values()].filter((end) => end !== null)
    if (!ends.length || ends.length < this.ends.size) return null
    const first = Math.min(...ends)
    const fade = Math.max(...ends) - SETTLE_MS
    return fade > now && fade < first ? { at: fade, settle: true } : { at: first, settle: false }
  }
}
