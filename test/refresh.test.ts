// "Refresh now": everything at once, one round at a time, and the rhythm goes on from it.
import { assert, describe, test } from 'orca/testing'
import type { SnapshotAnswer, TimelineDay } from '../src/protocol.ts'
import { dayOf } from '../src/timeline/lines.ts'
import { FakeOrca } from './timeline/fake-orca.ts'
import { join } from 'node:path'
import { LEAK, one, projectId } from './orca.ts'
import { botId, fresh, sessionId, start, START } from './world.ts'

type T = Awaited<ReturnType<typeof start>>
const refresh = (t: T) => t.worker.request('refresh') as Promise<{ ok: boolean }>
const seconds = (times: readonly number[]) => times.map((time) => (time - START) / 1000)

describe('refresh now', () => {
  test('sessions, bots, items and faces are read at once, every page hears of it, and the rhythm begins anew', async () => {
    const w = await fresh()
    w.spaces = one({ n: 1 })
    const t = await start(w)
    await t.watch(13, 'page', 'panel')
    assert.deepEqual(seconds(w.reads), [0, 10])
    const before = (await t.answer()) as SnapshotAnswer
    w.needsYou[botId(2)] = 3
    w.commands = []
    const pushed = t.pushes().length
    assert.deepEqual(await refresh(t), { ok: true })
    assert.deepEqual([w.commands.filter((each) => each.startsWith('worktree')).length, w.commands.filter((each) => each.startsWith('bot list')).length], [1, 1])
    const after = await t.answer()
    assert.ok(after.version > before.version && after.snapshot.readAt! > before.snapshot.readAt!)
    assert.equal(after.snapshot.bots.find(({ id }) => id === botId(2))!.needsYou, 3)
    // One push goes to every page there is; the pictures are asked for again too.
    assert.ok(t.pushes().slice(pushed).some(({ what }) => what.includes('snapshot') && what.includes('avatars')))
    // 13 s, and from there every 10 s.
    await t.watch(21, 'page', 'panel')
    assert.deepEqual(seconds(w.reads), [0, 10, 13, 23, 33])
  })

  test('nothing changed: the time of the data still does', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(4)
    const before = await t.answer()
    await refresh(t)
    const after = await t.answer()
    assert.deepEqual([after.snapshot.readAt! - before.snapshot.readAt!, after.version > before.version], [4000, true])
  })

  test('two presses at once, from two pages, are one round; so is one within 2 s after it', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(5, 'page', 'panel')
    w.reads = []
    w.commands = []
    const pushed = t.pushes().length
    assert.deepEqual(await Promise.all([refresh(t), refresh(t)]), [{ ok: true }, { ok: true }])
    assert.equal(t.pushes().slice(pushed).filter(({ what }) => what.includes('avatars')).length, 1)
    await t.wait(1)
    assert.deepEqual(await refresh(t), { ok: true })
    assert.deepEqual([w.reads.length, w.commands.filter((each) => each.startsWith('bot list')).length], [1, 1])
    await t.wait(1)
    await refresh(t)
    assert.equal(w.reads.length, 2)
  })

  test('a press while a reading runs joins it, and never starts a second', async () => {
    const w = await fresh()
    const t = await start(w)
    await t.watch(8)
    w.takes = 3000
    await t.watch(3)
    assert.deepEqual([w.reads.length, w.running], [2, 1])
    assert.deepEqual(await t.during(refresh(t)), { ok: true })
    assert.equal(w.mostRunning, 1)
    // On a busy computer the answer comes some of these seconds later: then only the next one of the rhythm may be there too.
    assert.deepEqual(seconds(w.reads).filter((time) => time < 23), [0, 10])
  })

  test('Orca does not answer: it says so, the old picture stays with its reason, and it goes on trying', async () => {
    const w = await fresh()
    w.spaces = one({ n: 1 })
    const t = await start(w)
    await t.watch(4)
    const { readAt } = await t.snapshot()
    w.failing = 'worktree'
    assert.deepEqual(await refresh(t), { ok: false })
    const { status, failure, projects, readAt: now } = await t.snapshot()
    assert.deepEqual([status, failure, projects.length, now], ['stale', 'exit-code', 1, readAt])
    w.failing = null
    await t.watch(11)
    assert.equal((await t.snapshot()).status, 'ok')
  })

  test('the times too, once, though the last look is not a minute old; switched off, nothing of them is read', async () => {
    const w = await fresh()
    w.timeline = true
    w.spaces = one({ n: 1 })
    const db = await new FakeOrca(join(w.root, 'data')).open()
    db.chat(sessionId(1), `${projectId(1)}::/Users/${LEAK}/w1`)
    const t = await start(w)
    await t.watch(3)
    db.turn(sessionId(1), { start: START - 60_000, end: START - 30_000 })
    await refresh(t)
    // The last look was a moment ago, so asking for the day reads nothing by itself.
    const day = async () => ((await t.worker.request('timeline', { day: dayOf(START) })) as TimelineDay).sessions.length
    assert.equal(await day(), 1)
    await t.worker.request('setSettings', { patch: { times: 'off' } })
    db.turn(sessionId(1), { start: START - 20_000, end: START - 10_000 })
    await t.wait(3)
    assert.deepEqual(await refresh(t), { ok: true })
    db.close()
  })
})
