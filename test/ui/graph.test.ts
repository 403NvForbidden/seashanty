// The adapter from the Snapshot, without a browser.
import { buildSnapshot } from '../../src/model.ts'
import { arrange, buildGraph, labels, slotsOf, tally, type View } from '../../src/ui/graph.ts'
import { Lights, LIT_MS } from '../../src/ui/lights.ts'
import { words } from '../../src/ui/words.ts'
import { assert, describe, test } from 'orca/testing'
import { busy, fixtures, large, overviewOf } from './worlds.ts'

const view = (more: Partial<View> = {}): View => ({ surface: 'one', bot: 'kite', focus: null, lit: new Set(), old: false, now: Date.now(), ...more })
const snapshot = buildSnapshot(overviewOf(busy))

describe('labels', () => {
  test('one for each, never a reserved word, never with the sign that splits keys', () => {
    const found = labels([{ id: '1', name: 'a|b' }, { id: '2', name: 'a|b' }, { id: '3', name: words.loose }, { id: '4', name: '' }], 18, [words.you, words.loose])
    assert.deepEqual([...found.values()], ['a｜b', 'a｜b (2)', `${words.loose} (2)`, '?'])
  })
  test('cut to the room, wide letters count twice', () => {
    const [latin, wide] = [...labels([{ id: '1', name: 'x'.repeat(40) }, { id: '2', name: '字'.repeat(40) }], 10).values()]
    assert.equal(latin, `${'x'.repeat(9)}…`)
    assert.equal(wide, `${'字'.repeat(4)}…`)
  })
})

describe('one adapter', () => {
  test('who is responsible is looked up, not searched for in all projects again for each bot', () => {
    const { includes } = Array.prototype
    const { snapshot } = fixtures.duty()
    const ids = new Set(snapshot.projects.flatMap((project) => (project.private ? project.responsible : [])))
    assert.ok(ids.size > 0)
    let searched = 0
    Array.prototype.includes = function (this: unknown[], ...what: [unknown]) {
      if (this.length > 0 && this.every((one) => ids.has(one as string))) searched++
      return includes.apply(this, what)
    }
    try {
      buildGraph(snapshot, view())
    } finally {
      Array.prototype.includes = includes
    }
    assert.equal(searched, 0)
  })
  test('every open main session is in one place only, and none of a private project anywhere', () => {
    const { D, RAW } = buildGraph(snapshot, view())
    const placed = [...D.edges, ...D.loose].flatMap((edge) => [...edge.list, ...edge.done, ...edge.unknown]).map((session) => session.id)
    assert.equal(new Set(placed).size, placed.length)
    assert.equal(placed.length, busy.projects.filter(({ key }) => key !== 'p-vault').flatMap((project) => project.sessions).length)
    assert.deepEqual(D.locked, [{ p: 'vault', n: 3 }])
    assert.ok(!JSON.stringify([D.ses, D.edges, D.loose, D.pOrder, RAW.sessions]).includes('vault'))
    const vault = RAW.projects.find((project) => project.name === 'vault')!
    assert.deepEqual([vault.workspaces, vault.bots], [0, []])
  })
  test('only responsible: a thin line, in the tree with the others; hidden stays hidden', () => {
    const { snapshot: some } = fixtures.duty()
    const { D, RAW, botId } = buildGraph(some, view({ bot: 'ember' }))
    assert.deepEqual(D.view.map(({ b, p, n, thin }) => [b, p, n, thin]), [['小火', 'orchard-cms', 0, true]])
    assert.deepEqual([D.idle, D.locked], [[], []])
    const edge = (b: string, p: string) => D.edges.find((one) => one.b === b && one.p === p)!
    assert.deepEqual([edge('纸鸢工坊', 'shoreline').thin, edge('纸鸢工坊', 'shoreline').responsible], [false, true])
    assert.ok(edge('Quill & Ink', 'vault').thin && D.best.T.includes('vault'))
    assert.deepEqual(D.best.S, ['shoreline', 'compass', 'lantern-notes'].sort((a, b) => D.best.S.indexOf(a) - D.best.S.indexOf(b)))
    assert.deepEqual(RAW.projects.find((project) => project.key === 'p-vault')!.responsible, [botId('Quill & Ink')])
    // The private project is on the page of its bot, and none of its sessions anywhere.
    assert.ok(!JSON.stringify(D.ses).includes('vault'))
    const hidden = structuredClone(some)
    for (const project of hidden.projects) if (project.private) project.hidden = true
    const after = buildGraph(hidden, view({ bot: 'quill' })).D
    assert.deepEqual([after.view, after.idle], [[], ['Quill & Ink']])
  })
  test('the last finished sessions: three, of this bot, only in its own sidebar and while nothing goes on', () => {
    const side = view({ surface: 'side' })
    const recent = (some: typeof snapshot, more: Partial<View> = {}) => buildGraph(some, { ...side, ...more }).D.recent.map((session) => session.id)
    const { snapshot: rests } = fixtures.resting()
    // By time over all its projects; the one of 3 hours ago is the fourth.
    assert.deepEqual(recent(rests), ['p-shore:0:潮汐表 改版', 'p-lantern:0:搜索 排序', 'p-shore:1:首页 加载慢'])
    assert.deepEqual(recent(fixtures.few().snapshot, { bot: 'moss' }), ['p-lantern:1:离线缓存', 'p-lantern:2:周报 模板'])
    // Working, watching, stopped or just started: none.
    assert.deepEqual(recent(snapshot), [])
    for (const state of ['working', 'stopped', 'watching'] as const) {
      const one = structuredClone(rests)
      const project = one.projects.find((each) => each.key === 'p-almanac')!
      if (!project.private) project.active.push({ ...project.done.pop()!, state })
      assert.deepEqual(recent(one), [], state)
    }
    assert.deepEqual(recent(rests, { lit: new Set(['p-almanac:1:节气 校对']) }), [])
    // Nobody's sessions, a bot whose only ones are private, the other pages, and a session's own sidebar.
    const { snapshot: quiet } = fixtures.quiet()
    assert.deepEqual([recent(quiet, { bot: null }), recent(quiet, { bot: 'quill' }), recent(quiet, { surface: 'one' }), recent(quiet, { surface: 'all' })], [[], [], [], []])
    assert.deepEqual(recent(rests, { focus: { kind: 'project', project: 'p-shore', bot: 'kite', session: null } }), [])
    assert.ok(recent(quiet, { bot: 'moss' }).every((id) => id.startsWith('p-lantern')))
    // Rows were left out: a working one may be among them.
    assert.deepEqual(recent({ ...rests, atLeast: true }), [])
  })
  test('one that goes on in a hidden project counts, and the project stays hidden; a private one tells nothing', () => {
    const { snapshot: rests } = fixtures.resting()
    const graphOf = (change: (project: (typeof rests.projects)[number]) => (typeof rests.projects)[number]) =>
      buildGraph({ ...rests, projects: rests.projects.map((project) => (project.key === 'p-almanac' ? change(project) : project)) }, view({ surface: 'side' }))
    for (const state of ['working', 'watching', 'done'] as const) {
      for (const owner of ['kite', 'owl']) {
        const { D, RAW } = graphOf((project) => {
          if (project.private) return project
          const [first, ...done] = project.done
          return { ...project, hidden: true, done, active: [{ ...first!, state, owner: { botId: owner, source: 'orca' } }] }
        })
        assert.equal(D.recent.length, state !== 'done' && owner === 'kite' ? 0 : 3, `${state} ${owner}`)
        assert.ok(!RAW.projects.some((project) => project.key === 'p-almanac'))
      }
    }
    // Stopped, it brings the project back by itself.
    const stopped = graphOf((project) => (project.private ? project : { ...project, hidden: true, surfacedBy: ['stopped'], active: [{ ...project.done[0]!, state: 'stopped' }] }))
    assert.deepEqual([stopped.D.recent, stopped.RAW.projects.some((project) => project.key === 'p-almanac')], [[], true])
    // The private project of this world has three stopped ones: the worker sends only their number.
    assert.equal(graphOf((project) => project).D.recent.length, 3)
  })
  test('counts: unknown when the data is old, unknown when one bot cannot be asked', () => {
    const graph = buildGraph(snapshot, view())
    assert.equal(tally(graph, snapshot, false, '纸鸢工坊').waiting, 1)
    assert.equal(tally(graph, snapshot, true, '纸鸢工坊').waiting, '?')
    const { snapshot: unknown } = fixtures.needsUnknown()
    assert.equal(tally(buildGraph(unknown, view()), unknown, false, words.you).needs, '?')
  })
  test('one slot for each workspace, red before blue, only this bot’s', () => {
    const graph = buildGraph(snapshot, view())
    assert.equal(slotsOf(graph, 'shoreline', null).length, 8)
    assert.deepEqual(slotsOf(graph, 'shoreline', 'Night Owl').filter(Boolean), ['run'])
    assert.deepEqual(slotsOf(graph, 'vault', null), [])
  })
  test('lit is 刚启动 in the kind, but waiting for the owner stays first', () => {
    const lit = new Set(['p-shore:0:潮汐表 改版', 'p-shore:1:首页 加载慢'])
    const { D } = buildGraph(snapshot, view({ lit }))
    assert.deepEqual(D.view.find((edge) => edge.p === 'shoreline')!.list.map((session) => session.kind), ['stop', 'fresh'])
    assert.ok(buildGraph(snapshot, view({ lit, old: true })).D.ses.every((session) => !session.fresh))
  })
  test('hidden: gone, back while something waits, is lit or is looked at; a private one never', () => {
    const hide = (key: string) => ({ kind: 'hidden', key, on: true }) as const
    const hidden = buildSnapshot(overviewOf({ ...busy, changes: [hide('p-shore'), hide('p-almanac'), hide('p-vault')] }))
    const shown = (more: Partial<View> = {}) => buildGraph(hidden, view(more)).RAW.projects.map((project) => project.key)
    assert.ok(shown().includes('p-shore') && !shown().includes('p-almanac') && !shown().includes('p-vault'))
    assert.ok(shown({ lit: new Set(['p-almanac:0:节气 数据']) }).includes('p-almanac'))
    assert.ok(shown({ surface: 'side', focus: { kind: 'project', project: 'p-almanac', bot: null, session: null } }).includes('p-almanac'))
    assert.ok(!shown({ surface: 'side', focus: { kind: 'private', project: 'p-vault' } }).includes('p-vault'))
  })
  test('the sidebar names only a session that was named to it', () => {
    const at = (session: string | null) => buildGraph(snapshot, view({ surface: 'side', focus: { kind: 'project', project: 'p-shore', bot: 'kite', session } })).here
    assert.equal(at(null)?.ses, null)
    assert.equal(at('p-shore:0:潮汐表 改版')?.ses?.name, '潮汐表 改版')
    assert.equal(at('somebody else')?.ses, null)
  })
})

describe('order', () => {
  test('the large size is ordered at once, the same way twice, pinned ones first', () => {
    const from = performance.now()
    const first = buildGraph(buildSnapshot(overviewOf(large)), view({ surface: 'all', bot: null })).D
    assert.ok(performance.now() - from < 200)
    arrange([], [], [], [])
    assert.deepEqual(buildGraph(buildSnapshot(overviewOf(large)), view({ surface: 'all', bot: null })).D.pOrder, first.pOrder)
    const pinned = buildSnapshot(overviewOf({ ...large, changes: [{ kind: 'pinned', key: 'p-9', on: true }] }))
    assert.equal(buildGraph(pinned, view({ bot: null })).D.best.S[0], 'project-10')
  })
  test('states that change move nothing', () => {
    const quiet = { ...busy, projects: busy.projects.map((project) => ({ ...project, sessions: project.sessions.map((session) => ({ ...session, state: 'done' as const })) })) }
    assert.deepEqual(buildGraph(buildSnapshot(overviewOf(quiet)), view()).D.order, buildGraph(snapshot, view()).D.order)
  })
})

describe('the eight seconds', () => {
  test('count from the first frame, for each start on its own', () => {
    const lights = new Lights()
    lights.start(['a'])
    assert.deepEqual([...lights.lit(1_000_000)], ['a'])
    assert.equal(lights.next(1_000_000), null)
    lights.painted(1000)
    lights.start(['b'])
    lights.painted(3000)
    assert.deepEqual(lights.next(3000), { at: 1000 + LIT_MS, settle: false })
    assert.deepEqual([...lights.lit(1000 + LIT_MS)], ['b'])
    assert.equal(lights.next(1000 + LIT_MS)?.settle, true)
    lights.start(['b'])
    lights.painted(5000)
    assert.deepEqual([...lights.lit(3000 + LIT_MS)], ['b'])
  })
})
