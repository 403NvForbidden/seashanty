// Which starts a page lights after it was hidden or cut off, on a clock the test moves.
import { assert, describe, test } from 'orca/testing'
import type { ChangedWhat } from '../../src/protocol.ts'
import { connect, type Plugin } from '../../src/ui/link.ts'
import { fixtures } from './worlds.ts'

const soon = () => new Promise((resolve) => setTimeout(resolve, 5))

function setUp() {
  const { snapshot, settings } = fixtures.busy()
  const START = snapshot.readAt!
  let now = START
  let cut = false
  let heard: (change: { run: string; version: number; what: ChangedWhat[] }) => void = () => {}
  const events: { id: number; sessionKey: string }[] = []
  const lit: string[] = []
  const answers: Record<string, (input: { after: number }) => unknown> = {
    hello: () => ({ pageId: 'p', run: 'r', version: snapshot.version, settings, lastViewed: null }),
    snapshot: () => ({ run: 'r', version: snapshot.version, snapshot: structuredClone(snapshot), starts: { lastId: events.length } }),
    starts: ({ after }) => ({ events: events.filter(({ id }) => id > after), lastId: events.length }),
    avatars: () => ({})
  }
  const plugin = {
    request: async (name: string, input: { after: number }) => {
      if (cut) throw new Error('unavailable')
      return answers[name]!(input)
    },
    on: (_event: string, handler: typeof heard) => ((heard = handler), { dispose() {} })
  } as unknown as Plugin
  const link = connect(plugin, 'page', ({ started }) => lit.push(...started), { now: () => now, later: () => 0, cancel: () => {} })
  const sessions = snapshot.projects.flatMap((project) => (project.private ? [] : project.active))
  return {
    link,
    lit,
    /** A read at this second, which finds these sessions. */
    async read(second: number, ...found: number[]) {
      now = START + second * 1000
      snapshot.readAt = now
      snapshot.version++
      for (const [i, session] of sessions.entries()) session.justStarted = found.includes(i)
      for (const i of found) events.push({ id: events.length + 1, sessionKey: sessions[i]!.key })
      if (!cut) heard({ run: 'r', version: snapshot.version, what: ['snapshot', 'starts'] })
      await soon()
    },
    async see(second: number, visible: boolean) {
      now = START + second * 1000
      link.setVisible(visible)
      await soon()
    },
    cutOff: (on: boolean) => (cut = on),
    key: (i: number) => sessions[i]!.key
  }
}

describe('starts a page has missed', () => {
  test('open all the time: each is lit once', async () => {
    const at = setUp()
    await at.see(0, true)
    await at.read(10, 0)
    await at.read(20, 1)
    assert.deepEqual(at.lit, [at.key(0), at.key(1)])
  })
  test('hidden for minutes: only what the latest read found, and that less than 30 s ago', async () => {
    const at = setUp()
    await at.see(0, true)
    await at.see(1, false)
    await at.read(30, 0)
    await at.read(300, 1)
    await at.see(320, true)
    assert.deepEqual(at.lit, [at.key(1)])
    await at.read(330)
    assert.deepEqual(at.lit, [at.key(1)])
  })
  test('the latest read is 30 s old itself: nothing', async () => {
    const at = setUp()
    await at.see(0, true)
    await at.see(1, false)
    await at.read(300, 0)
    await at.see(330, true)
    assert.deepEqual(at.lit, [])
  })
  test('hidden for less than 30 s: all of them, also from an earlier read', async () => {
    const at = setUp()
    await at.see(0, true)
    await at.see(1, false)
    await at.read(10, 0)
    await at.read(20, 1)
    await at.see(25, true)
    assert.deepEqual(at.lit, [at.key(0), at.key(1)])
  })
  test('cut off from the worker for minutes: the same rule', async () => {
    const at = setUp()
    await at.see(0, true)
    at.cutOff(true)
    await at.read(30, 0)
    await at.read(300, 1)
    at.cutOff(false)
    await at.link.refresh()
    assert.deepEqual(at.lit, [at.key(1)])
  })
  test('just opened: what the latest read found, not what waits since long ago', async () => {
    const at = setUp()
    await at.read(30, 0)
    await at.read(60, 1)
    await at.see(70, true)
    assert.deepEqual(at.lit, [at.key(1)])
  })
})
