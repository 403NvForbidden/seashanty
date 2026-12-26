// When each session worked, over all days: an item may have waited for more than a week, and what its sessions did
// since then stands in as many files. Only in memory.
import type { Span } from '../protocol.ts'
import { lengthOf, merge, minus, type Giver, type RunningTurn } from './day.ts'
import { dayOf, type DispatchLine, type TurnLine } from './lines.ts'
import type { Store } from './store.ts'

const workIn = ({ start, waits = [] }: Pick<RunningTurn, 'start' | 'waits'>, end: number): Span[] =>
  minus([start, Math.max(start, end)], waits.map(([a, b]): Span => [a, b ?? end]))

export class Worked {
  /** By session, and by the start of the turn: a line can come twice. */
  private readonly spans = new Map<string, Map<number, Span[]>>()
  /** By session: when its last turn ended. */
  private readonly last = new Map<string, number>()
  /** By session: the last name in its lines, which only have one that may be written down. */
  private readonly names = new Map<string, string>()
  /** By session, and by the id of the hand-out: which bot it was, as the files say it. */
  private readonly given = new Map<string, Map<string, Giver>>()
  /** The days whose files are in here. */
  private readonly read = new Set<string>()

  clear(): void {
    this.spans.clear()
    this.last.clear()
    this.names.clear()
    this.given.clear()
    this.read.clear()
  }
  add(line: TurnLine): void {
    const turns = this.spans.get(line.session) ?? new Map<number, Span[]>()
    this.spans.set(line.session, turns.set(line.start, workIn(line, line.end)))
    if (line.name) this.names.set(line.session, line.name)
    this.last.set(line.session, Math.max(line.end, this.last.get(line.session) ?? 0))
  }
  /** Only when it says which bot: later lines of the same one may not know it any more. */
  give({ id, session, bot, start }: DispatchLine): void {
    if (session !== null && bot !== null) this.given.set(session, (this.given.get(session) ?? new Map<string, Giver>()).set(id, { id, bot, out: start }))
  }
  giversOf = (session: string): Giver[] => [...(this.given.get(session)?.values() ?? [])]
  nameOf = (session: string): string => this.names.get(session) ?? ''
  has = (session: string): boolean => this.spans.has(session)

  /** Takes in the files from that time on, each once. */
  async reach(from: number, store: Store): Promise<void> {
    for (const day of await store.listed()) {
      if (day < dayOf(from) || this.read.has(day)) continue
      this.read.add(day)
      for (const line of await store.lines(day)) {
        if (line.kind === 'turn' && !this.spans.get(line.session)?.has(line.start)) this.add(line)
        if (line.kind === 'dispatch') this.give(line)
      }
    }
  }

  /** With what goes on now. `null`: nothing is known of it. */
  of(session: string, running: readonly RunningTurn[], now: number): Span[] | null {
    const spans = [...(this.spans.get(session)?.values() ?? [])].flat()
    for (const turn of running) if (turn.session === session) spans.push(...workIn(turn, now))
    return spans.length > 0 && lengthOf(spans) > 0 ? merge(spans) : null
  }
  /** When the last turn of each ended. */
  ends = (sessions: Iterable<string>): Record<string, number> =>
    Object.fromEntries([...sessions].flatMap((session): [string, number][] => (this.last.has(session) ? [[session, this.last.get(session)!]] : [])))
}
