// Made-up bots, projects and sessions, run through the real model, so that a page gets exactly what
// the worker would send. No name here belongs to anybody.
import { applyAdjustments, applyBots, applyWorktrees, buildSnapshot, createOverview, emptyAdjustments, adjust, startsAfter, type Overview } from '../../src/model.ts'
import type { AvatarAnswer, FocusAnswer, Hello, Settings, TimelineDay } from '../../src/protocol.ts'
import type { Change, ReadResult, SessionRow, Snapshot, StartEvent, WorkspaceRow } from '../../src/types.ts'

export interface Fixture {
  snapshot: Snapshot
  events: StartEvent[]
  settings: Settings
  lastViewed: Hello['lastViewed']
  show?: Hello['show']
  avatars: Record<string, AvatarAnswer>
  /** Uploaded pictures as base64, by code. */
  uploads?: Record<string, string>
  focus: FocusAnswer
  /** For pictures: what the clock of the page says when it opens. */
  now?: number
  /** So long the first answer takes. */
  helloMs?: number
  /** What the worker says of a day. Of any other it says that there is nothing. */
  days?: Record<string, TimelineDay>
}

type State = 'stop' | 'run' | 'watch' | 'done' | 'unknown'
interface Session {
  name: string
  state: State
  /** Of the bot whose workspace it is in. */
  bot?: string
  agent?: string
  hours?: number
  /** Sessions with the same one share a workspace. */
  space?: string
}
export interface World {
  bots: { id: string; name: string; needsYou?: number | null }[]
  main?: string
  projects: { key: string; name: string; sessions: Session[]; empty?: number }[]
  /** Project keys. */
  locked?: string[]
  /** Read a second time with these, so they have just started. */
  started?: Record<string, Session[]>
  changes?: Change[]
}

const HOUR = 3_600_000
export const settings: Settings = {
  theme: 'console',
  mode: 'follow',
  language: 'follow',
  times: 'on',
  beforeDeepSea: null,
  motion: 'off',
  layout: 'wires',
  side: 'tree',
  view: 'map',
  mainBot: null,
  privateProjects: []
}

const MAIN: Record<State, Pick<SessionRow, 'mainState' | 'monitoring'>> = {
  stop: { mainState: 'blocked', monitoring: false },
  run: { mainState: 'working', monitoring: false },
  watch: { mainState: 'done', monitoring: true },
  done: { mainState: 'done', monitoring: false },
  unknown: { mainState: null, monitoring: false }
}

function rowsOf({ projects }: World, now: number): WorkspaceRow[] {
  return projects.flatMap(({ key, name, sessions, empty = 0 }) => {
    const spaces = new Map<string, WorkspaceRow>()
    const space = (id: string, owner: string | null) => {
      const spaceKey = `${key}/${id}`
      if (!spaces.has(spaceKey)) {
        spaces.set(spaceKey, {
          key: spaceKey, name: id, hostId: 'local', kind: 'git', botHome: false,
          projectKey: key, projectName: name, ownerBotId: owner, sessions: []
        })
      }
      return spaces.get(spaceKey)!
    }
    for (const [i, session] of sessions.entries()) {
      const sessionKey = `${key}:${i}:${session.name}`
      space(session.space ?? `w${i}`, session.bot ?? null).sessions.push({
        key: sessionKey, paneKey: sessionKey, parentPaneKeys: [], name: session.name, agent: session.agent ?? 'claude',
        ...MAIN[session.state], stateStartedAt: now - (session.hours ?? 0) * HOUR
      })
    }
    for (let i = 0; i < empty; i++) space(`empty${i}`, null)
    return [...spaces.values()]
  })
}

const complete = <T>(data: T): ReadResult<T> => ({ status: 'complete', data })

export function overviewOf(world: World, now = Date.now()): Overview {
  const names = new Map(world.projects.map(({ key, name }) => [key, name]))
  const config = {
    mainBotId: world.main ?? null,
    privateProjects: (world.locked ?? []).map((key) => ({ key, name: names.get(key) ?? key }))
  }
  let state = createOverview(config, {})
  const needs = Object.fromEntries(
    world.bots.map(({ id, needsYou = 0 }): [string, ReadResult<number>] => [
      id,
      needsYou === null ? { status: 'failed', reason: 'timeout' } : complete(needsYou)
    ])
  )
  state = applyBots(state, complete(world.bots.map(({ id, name }) => ({ id, name }))), needs, 1)
  state = applyWorktrees(state, complete(rowsOf(world, now)), { round: 1, readAt: now - 10_000, intervalMs: 10_000 })
  if (world.started) {
    const more = world.projects.map((project) => ({ ...project, sessions: [...project.sessions, ...(world.started![project.key] ?? [])] }))
    state = applyWorktrees(state, complete(rowsOf({ ...world, projects: more }, now)), { round: 2, readAt: now, intervalMs: 10_000 })
  }
  let adjustments = emptyAdjustments()
  for (const change of world.changes ?? []) ({ adjustments } = adjust(adjustments, change))
  return applyAdjustments(state, adjustments)
}

/** A round animal with feet and a tail, in the way Orca draws its own: a ground, then a scaled body. */
export const picture = (colour: string): AvatarAnswer => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><g id="x_bg"><rect width="128" height="128" style="fill:var(--avatar-bg,#b3dbf4)"/></g><g transform="scale(0.31) translate(-50 -40)"><g id="x_body"><path d="M60 470C40 260 130 90 240 90S450 260 420 470C420 540 380 536 360 500C330 540 290 540 260 505C230 540 190 540 160 500C130 536 60 540 60 470Z" fill="${colour}" stroke="#20282e" stroke-width="14"/><circle cx="185" cy="250" r="26" fill="#20282e"/><circle cx="305" cy="250" r="26" fill="#20282e"/><path d="M420 400C520 420 520 300 470 300" fill="none" stroke="#20282e" stroke-width="26" stroke-linecap="round"/></g></g></svg>`
})
const COLOURS = ['#e2a05f', '#8fb7e0', '#c99be0', '#8ccf9b', '#e58f8f', '#d9cf74', '#9fd3d6', '#c7b299']

export function fixtureOf(world: World, more: Partial<Fixture> = {}, state = overviewOf(world)): Fixture {
  const { events } = startsAfter(state.starts, 0)
  return {
    snapshot: buildSnapshot(state),
    events,
    settings: { ...settings, mainBot: world.main ?? null, privateProjects: [...state.config.privateProjects] },
    lastViewed: null,
    // Every third bot has no picture.
    avatars: Object.fromEntries(world.bots.flatMap(({ id }, i) => (i % 3 === 2 ? [] : [[id, picture(COLOURS[i % COLOURS.length]!)]]))),
    focus: { kind: 'none' },
    ...more
  }
}

// ---- The worlds ----

/** Two shared projects, every state, a private project, long names, a bot and a project with no line. */
export const busy: World = {
  bots: [
    { id: 'harbor', name: '灯塔', needsYou: 3 },
    { id: 'kite', name: '纸鸢工坊', needsYou: 6 },
    { id: 'owl', name: 'Night Owl', needsYou: 0 },
    { id: 'moss', name: '青苔', needsYou: 1 },
    { id: 'quill', name: 'Quill & Ink', needsYou: 0 },
    { id: 'ember', name: '小火', needsYou: 0 }
  ],
  main: 'harbor',
  projects: [
    {
      key: 'p-shore', name: 'shoreline', empty: 2,
      sessions: [
        { name: '潮汐表 改版', state: 'run', bot: 'kite', space: 'a' },
        { name: '首页 加载慢', state: 'stop', bot: 'kite', space: 'b', hours: 2 },
        { name: '夜间模式 配色', state: 'run', bot: 'owl', agent: 'codex', space: 'c' },
        { name: '旧接口 清理', state: 'done', bot: 'kite', space: 'd', hours: 5 },
        { name: '图片压缩', state: 'done', bot: 'owl', space: 'e', hours: 30 },
        { name: 'README 改写', state: 'done', space: 'f', hours: 80 }
      ]
    },
    {
      key: 'p-lantern', name: 'lantern-notes',
      sessions: [
        { name: '搜索 排序', state: 'watch', bot: 'kite', space: 'a', hours: 1 },
        { name: '离线缓存', state: 'run', bot: 'moss', space: 'b', agent: 'antigravity' },
        { name: '周报 模板', state: 'done', bot: 'moss', space: 'b', hours: 9 },
        { name: '导入 测试', state: 'unknown', bot: 'kite', space: 'c', hours: 12 }
      ]
    },
    {
      key: 'p-almanac', name: 'almanac',
      sessions: [
        { name: '节气 数据', state: 'done', bot: 'kite', space: 'a', hours: 3 },
        { name: '节气 校对', state: 'done', bot: 'kite', space: 'a', hours: 4 }
      ]
    },
    { key: 'p-compass', name: 'compass', sessions: [{ name: '路线 规划', state: 'run', bot: 'harbor', space: 'a' }] },
    {
      key: 'p-orchard', name: 'orchard-cms',
      sessions: [
        { name: '表单 校验', state: 'stop', space: 'a', hours: 6 },
        { name: '权限 梳理', state: 'done', space: 'b', hours: 50 }
      ]
    },
    { key: 'p-vault', name: 'vault', sessions: [1, 2, 3].map((n) => ({ name: `不该出现 ${n}`, state: 'stop' as const, bot: 'moss' })) }
  ],
  locked: ['p-vault']
}
/** The same, and bots that are responsible: without sessions there, for a private project, and with sessions. */
const duty = (key: string, botId: string): Change => ({ kind: 'duty', key, botId, on: true })
const duties: Change[] = [duty('p-orchard', 'ember'), duty('p-vault', 'quill'), duty('p-compass', 'kite'), duty('p-shore', 'kite')]
const NEW: Session = { name: '新开的会话', state: 'run', bot: 'kite', space: 'new' }

/** The large size: 15 bots, 20 projects, 40 sessions in one, 20 of them waiting. */
export const large: World = (() => {
  const states: State[] = ['done', 'done', 'stop', 'run', 'watch', 'unknown']
  const bots = Array.from({ length: 15 }, (_, i) => ({ id: `bot-${i}`, name: `机器人 ${i + 1}`, needsYou: i % 4 }))
  const projects = Array.from({ length: 20 }, (_, p) => ({
    key: `p-${p}`,
    name: `project-${p + 1}`,
    sessions:
      p === 0
        ? Array.from({ length: 40 }, (_, i): Session => ({
            name: `会话 1-${i + 1}`, state: i < 20 ? 'stop' : i < 29 ? 'run' : i % 2 ? 'done' : 'unknown',
            bot: `bot-${i % 5}`, agent: i % 3 ? 'claude' : 'codex', hours: i, space: `s${i % 15}`
          }))
        : Array.from({ length: p === 19 ? 5 : 4 }, (_, i): Session => ({
            name: `会话 ${p + 1}-${i + 1}`, state: states[(p + i) % 6]!,
            ...(i === 3 ? {} : { bot: `bot-${(p * 2 + i * 5) % 14}` }), agent: i % 3 ? 'claude' : 'codex', hours: i, space: `s${i}`
          }))
  }))
  return { bots, projects, main: 'bot-0', locked: ['p-19'] }
})()

const quiet: World = {
  ...busy,
  projects: busy.projects.map((project) => ({ ...project, sessions: project.sessions.map((session) => ({ ...session, state: 'done' as const })) }))
}
/** The bot kite rests: five finished sessions in three projects, one unknown. The others go on. */
const resting: World = {
  ...busy,
  projects: busy.projects.map((project) => ({
    ...project,
    sessions: project.sessions.map((session) => (session.bot === 'kite' && session.state !== 'unknown' ? { ...session, state: 'done' as const } : session))
  }))
}
/** The bot moss has two finished ones and nothing else; ember opened a workspace and has no session anywhere. */
const few: World = {
  ...busy,
  projects: busy.projects.map((project) => ({
    ...project,
    sessions: project.sessions.map((session) => (session.bot === 'moss' ? { ...session, state: 'done' as const } : session))
  }))
}
const failed: ReadResult<WorkspaceRow[]> = { status: 'failed', reason: 'timeout' }
const at = (round: number) => ({ round, readAt: Date.now(), intervalMs: 10_000 })
const viewing = (bot: string | null) => ({ lastViewed: { bot } })

export const fixtures = {
  busy: () => fixtureOf(busy, viewing('kite')),
  started: () => fixtureOf({ ...busy, started: { 'p-almanac': [NEW] } }, viewing('kite')),
  first: () => fixtureOf(busy),
  /** A bot with no session anywhere, responsible for one project. */
  duty: () => fixtureOf({ ...busy, changes: duties }, viewing('ember')),
  /** The same, seen from the bot that is responsible for the private project. */
  dutyPrivate: () => fixtureOf({ ...busy, changes: duties }, viewing('quill')),
  dutyWithSessions: () => fixtureOf({ ...busy, changes: [duty('p-shore', 'kite'), duty('p-lantern', 'moss'), duty('p-compass', 'harbor')] }, viewing('kite')),
  /** From a bot with sessions in three projects, which is only responsible for a fourth. */
  dutyMixed: () => fixtureOf({ ...busy, changes: duties }, viewing('kite')),
  loose: () => fixtureOf(busy, viewing(null)),
  large: () => fixtureOf(large, viewing('bot-1')),
  quiet: () => fixtureOf(quiet, viewing('kite')),
  resting: () => fixtureOf(resting, viewing('kite')),
  few: () => fixtureOf(few, viewing('moss')),
  /** Its last three are in one project, with names as long as they can get. */
  restingLong: () =>
    fixtureOf(
      {
        ...resting,
        projects: resting.projects.map((project) => ({
          ...project,
          sessions: project.sessions.map((session) => ({
            ...session,
            name: `${session.name} 以及其他一些无论如何都写不下的事情`.slice(0, 24),
            hours: project.key === 'p-shore' ? 0.5 : 9
          }))
        }))
      },
      viewing('kite')
    ),
  restingOld: () => fixtureOf(resting, viewing('kite'), applyWorktrees(overviewOf(resting, Date.now() - 5 * 60_000), failed, at(3))),
  loading: () => fixtureOf(busy, {}, createOverview({ mainBotId: null, privateProjects: [] }, {})),
  failed: () => fixtureOf(busy, {}, applyWorktrees(createOverview({ mainBotId: null, privateProjects: [] }, {}), failed, at(1))),
  unreadable: () => fixtureOf(busy, {}, applyWorktrees(overviewOf(busy), { status: 'failed', reason: 'missing-field', field: 'agents' }, at(3))),
  empty: () => fixtureOf({ bots: [], projects: [] }),
  noBots: () => fixtureOf({ bots: [], projects: busy.projects.slice(0, -1).map((project) => ({ ...project, sessions: project.sessions.map(({ bot: _bot, ...session }) => session) })) }),
  noProjects: () => fixtureOf({ bots: busy.bots, projects: [] }, viewing('kite')),
  /** The owner starts every session by hand: bots, projects, and no line between them. */
  byHand: () => fixtureOf({ bots: busy.bots, projects: busy.projects.slice(0, -1).map((project) => ({ ...project, sessions: project.sessions.map(({ bot: _bot, ...session }) => session) })) }),
  /** The first time, and the bot with most items waiting has no line. The next one has only a private project. */
  firstIdle: () => fixtureOf({ ...busy, bots: busy.bots.map((bot) => ({ ...bot, needsYou: { ember: 9, quill: 8, moss: 7 }[bot.id] ?? 1 })) }),
  /** The last read failed five minutes after the one on screen. */
  old: () => fixtureOf(busy, viewing('kite'), applyWorktrees(overviewOf(busy, Date.now() - 5 * 60_000), failed, at(3))),
  partial: () => {
    const now = Date.now()
    return fixtureOf(busy, viewing('kite'), applyWorktrees(overviewOf(busy, now), { status: 'partial', reason: 'truncated', data: rowsOf(busy, now) }, at(3)))
  },
  needsUnknown: () => fixtureOf({ ...busy, bots: busy.bots.map((bot) => ({ ...bot, needsYou: null })) }, viewing('kite')),
  privateLost: () => {
    const fixture = fixtureOf(busy, viewing('kite'), overviewOf({ ...busy, locked: ['p-vault', 'p-gone'] }))
    return fixture
  },
  /** As long as names from Orca can get. */
  long: () =>
    fixtureOf(
      {
        ...busy,
        bots: busy.bots.map((bot, i) => ({ ...bot, name: i % 2 ? `${bot.name} the keeper of many long running errands` : `${bot.name}和一个写不下的很长很长的名字` })),
        projects: busy.projects.map((project) => ({
          ...project,
          name: `${project.name}-with-a-really-long-repository-name`,
          sessions: project.sessions.map((session) => ({ ...session, name: `${session.name} 以及其他一些写不下的事情`.slice(0, 24) }))
        }))
      },
      viewing('kite')
    ),
  /** Every session is so new that Orca has not named it yet. */
  unnamed: () => fixtureOf({ ...busy, projects: busy.projects.map((project) => ({ ...project, sessions: project.sessions.map((session) => ({ ...session, name: '' })) })) }, viewing('kite')),
  /** Half an emoji, as a worker that let it through would send it. */
  halfEmoji: () => {
    const fixture = fixtureOf(busy, viewing('kite'))
    for (const bot of fixture.snapshot.bots) bot.name = `\ud83d ${bot.name}`
    return fixture
  },
  /** Names that plain JavaScript objects already have. */
  builtIn: () => {
    const names = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']
    return fixtureOf(
      {
        bots: names.map((name, i) => ({ id: `b${i}`, name, needsYou: i })),
        main: 'b2',
        projects: names.map((name, i) => ({
          key: `p${i}`,
          name,
          sessions: [0, 1, 2].map((n) => ({ name: `s${i}${n}`, state: 'run' as const, bot: `b${(i + n) % 5}`, agent: name }))
        }))
      },
      viewing('b0')
    )
  },
  /** Names that would break a page that does not escape them, and two bots with one name. */
  nasty: () =>
    fixtureOf(
      {
        bots: [
          { id: 'a', name: '<img src=x onerror=alert(1)>', needsYou: 2 },
          { id: 'b', name: '同名', needsYou: 1 },
          { id: 'c', name: '同名' },
          { id: 'd', name: '没挂机器人' }
        ],
        projects: [
          { key: 'p1', name: `"><script>window.hacked=1</script>`, sessions: [{ name: `'"><b>x</b>&amp;`, state: 'stop', bot: 'a' }, { name: 'one', state: 'run', bot: 'b' }] },
          { key: 'p2', name: 'a|b', sessions: [{ name: 'two', state: 'done', bot: 'b', agent: '<i>agent</i>' }, { name: 'three', state: 'run', bot: 'c' }, { name: 'four', state: 'watch', bot: 'd' }] },
          { key: 'p3', name: 'a|b', sessions: [{ name: 'five', state: 'run', bot: 'a' }] }
        ]
      },
      viewing('a')
    )
} satisfies Record<string, () => Fixture>
export type FixtureName = keyof typeof fixtures

// ---- The same with English names, for pictures without a Chinese character ----

const NAMES: Record<string, string> = {
  灯塔: 'Lighthouse', 纸鸢工坊: 'Kite Workshop', 青苔: 'Moss', 小火: 'Ember', 机器人: 'Bot', 会话: 'Session', 同名: 'Same name', 没挂机器人: 'No bot',
  '潮汐表 改版': 'Tide table redesign', '首页 加载慢': 'Home page loads slowly', '夜间模式 配色': 'Dark mode palette', '旧接口 清理': 'Old API clean-up',
  图片压缩: 'Image compression', 'README 改写': 'README rewrite', '搜索 排序': 'Search ranking', 离线缓存: 'Offline cache', '周报 模板': 'Weekly report template',
  '导入 测试': 'Import tests', '节气 数据': 'Season data', '节气 校对': 'Season proofreading', '路线 规划': 'Route planning', '表单 校验': 'Form validation',
  '权限 梳理': 'Permission review', 不该出现: 'MUST-NOT-SHOW', 新开的会话: 'Brand new session', 和一个写不下的很长很长的名字: ' with a very long name that never fits'
}
const CHINESE = new RegExp(Object.keys(NAMES).sort((a, b) => b.length - a.length).join('|'), 'g')
/** Any text with these names in it: a name, a key, a selector. */
export const inEnglish = (text: string): string =>
  text.replace(CHINESE, (name) => NAMES[name]!).replace(/ 以[\u4e00-\u9fff]*/g, ' and other things that never fit')
export function withEnglishNames(fixture: Fixture): Fixture {
  const english = JSON.parse(inEnglish(JSON.stringify(fixture))) as Fixture
  for (const project of english.snapshot.projects) {
    if (project.private) continue
    // As read.ts cuts them.
    for (const session of [...project.active, ...project.done, ...project.unknown]) {
      if ([...session.name].length > 24) session.name = `${session.name.slice(0, 23).trimEnd()}…`
    }
  }
  return english
}
