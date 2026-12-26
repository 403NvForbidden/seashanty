// Today's times for the sidebar at a glance: asked for once with each new snapshot, and only while somebody sees it.
import type { TimelineDay } from '../protocol.ts'
import type { Snapshot } from '../types.ts'
import type { Graph } from './graph.ts'
import { dayOf } from './time/clock.ts'
import { show, type Shown } from './time/shown.ts'

export interface TodayHost {
  day(day: string): Promise<TimelineDay>
  draw(): void
  now(): {
    /** This sidebar is on screen, and the times are kept. */
    isSeen: boolean
    snapshot: Snapshot | null
    version: string
    /** By which nobody may still see what was private a moment ago. */
    privates: string
  }
}
export interface Today {
  /** `off`: the times are not kept. `loading`: no answer yet. `failed`: nor will there be one with this snapshot. */
  state: 'ok' | 'loading' | 'failed' | 'off'
  shown: Shown | null
}

export function createToday(host: TodayHost) {
  let data: TimelineDay | null = null
  let stamp = ''
  let asked = ''
  let count = 0
  let hasFailed = false
  let privates = ''

  return {
    follow(): void {
      const { isSeen, snapshot, version, privates: now } = host.now()
      if (now !== privates) {
        privates = now
        data = null
        stamp = asked = ''
        count++
      }
      if (!isSeen || !snapshot || (snapshot.status !== 'ok' && snapshot.status !== 'stale')) return
      const day = dayOf(Date.now())
      if (asked === `${version} ${day}`) return
      asked = `${version} ${day}`
      const mine = ++count
      host.day(day).then(
        (found) => {
          if (mine !== count) return
          hasFailed = false
          data = found
          // Lengths are in minutes: what only grew by some seconds is no other picture.
          const { now: at, ...rest } = found
          const minute = Math.floor(at / 60_000)
          stamp = JSON.stringify([rest, minute], (key, value) => (typeof value === 'number' && value === at ? minute : ['work', 'chat', 'worked', 'mine', 'since'].includes(key) && typeof value === 'number' ? Math.round(value / 60_000) : value))
          // With the same `key` it draws nothing.
          host.draw()
        },
        () => {
          if (mine !== count) return
          hasFailed = true
          host.draw()
        }
      )
    },
    /** What the drawing depends on. */
    key: () => `${stamp} ${hasFailed}`,
    /** `isKept`: what the settings say. */
    look(snapshot: Snapshot, graph: Graph, old: boolean, isKept: boolean): Today {
      if (!isKept) return { state: 'off', shown: null }
      if (!data) return { state: hasFailed ? 'failed' : 'loading', shown: null }
      if (!data.keeping) return { state: 'off', shown: null }
      // Yesterday's, until the first answer after midnight.
      if (data.day !== dayOf(Date.now())) return { state: 'loading', shown: null }
      return { state: 'ok', shown: show({ day: data, snapshot, graph, old, range: 'day', zoom: null }) }
    }
  }
}
export type TodayAsker = ReturnType<typeof createToday>
