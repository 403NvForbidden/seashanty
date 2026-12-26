// Made-up days with items, for the sidebar at a glance and the timeline: what the drawings are looked at with. Told in a few
// words, and put together by the code the worker uses. No name here belongs to anybody.
import type { FocusAnswer, TimelineDay, WaitEnd } from '../../src/protocol.ts'
import { buildDay, type DayInput, type LinkedWork } from '../../src/timeline/day.ts'
import { moveDay, type Line } from '../../src/timeline/lines.ts'
import type { Change } from '../../src/types.ts'
import { at, job, reads, turns } from './days.ts'
import { fixtureOf, overviewOf, type Fixture, type World } from './worlds.ts'

/** A time of today, "08:30", or of a day before it: "-3 13:00". */
export type When = string
export interface DeckSession {
  project: string
  bot?: string | null
  name: string
  state?: 'stop' | 'run' | 'watch' | 'fail' | 'done' | 'unknown'
  /** From and to. The last one of a session that works has no end. */
  work?: [When, When?][]
  /** When its state began. Without it: with the last of its work. */
  since?: When
  /** Orca does not have it any more. */
  gone?: true
  /** The bots that handed it its work. */
  from?: string[]
  /** Its work was only seen, not recorded. */
  about?: true
}
export interface DeckItem {
  title: string | null
  bot: string
  since: When
  /** When it was over, and by whom. */
  end?: When
  by?: WaitEnd
  /** The names of the sessions its work went to. */
  to?: string[]
  /** The owner took it out. */
  ignored?: true
}
export interface Deck {
  day: string
  now: When
  bots: { id: string; name: string; needsYou?: number | null; chats?: [When, number][]; isTalking?: true }[]
  main?: string
  /** By key: the name. Without it the key is the name. */
  projects?: Record<string, string>
  sessions: DeckSession[]
  items?: DeckItem[]
  locked?: Record<string, number>
  duty?: [project: string, bot: string][]
  /** For the day: what else goes in. */
  more?: Partial<DayInput>
  /** Read in these hours only. */
  read?: [When, When]
}

export const keyOf = (deck: Deck, name: string): string => {
  const session = deck.sessions.find((one) => one.name === name)!
  return `${session.project}:${deck.sessions.filter((one) => one.project === session.project && !one.gone).indexOf(session)}:${name}`
}
const HOUR = 3_600_000

export function deckOf(deck: Deck): Partial<Fixture> {
  const { day, bots, sessions, items = [], locked = {}, duty = [] } = deck
  const time = (when: When): number => {
    const [, back = '0', hour, minute] = /^(?:-(\d+) )?(\d+):(\d+)$/.exec(when)!
    return at(moveDay(day, -Number(back)), Number(hour), Number(minute))
  }
  const now = time(deck.now)
  const nameOf = (project: string) => deck.projects?.[project] ?? project
  const keys = [...new Set([...sessions.map(({ project }) => project), ...duty.map(([project]) => project), ...Object.keys(locked)])]
  const world: World = {
    bots: bots.map(({ id, name, needsYou }) => ({ id, name, needsYou: needsYou === undefined ? items.filter((item) => item.bot === id && !item.end).length : needsYou })),
    ...(deck.main ? { main: deck.main } : {}),
    projects: keys.map((project) => ({
      key: project, name: nameOf(project),
      sessions: project in locked
        ? Array.from({ length: locked[project]! }, (_, n) => ({ name: `MUST-NOT-SHOW ${n}`, state: 'run' as const }))
        : sessions.filter((one) => one.project === project && !one.gone).map(({ name, bot, state = 'done', since, work = [] }) => {
            const last = work.at(-1)
            const began = since ?? (state === 'run' ? last?.[0] : (last?.[1] ?? last?.[0])) ?? '0:00'
            return { name, state, ...(bot ? { bot } : {}), hours: (now - time(began)) / HOUR }
          })
    })),
    locked: Object.keys(locked),
    changes: duty.map(([project, bot]): Change => ({ kind: 'duty', key: project, botId: bot, on: true }))
  }
  const idOf = (session: DeckSession) => (session.gone ? `gone:${session.name}` : keyOf(deck, session.name))
  const spansOf = (session: DeckSession) => (session.work ?? []).map(([a, b]): [number, number] => [time(a), b === undefined ? now : time(b)])
  const lines: Line[] = sessions.flatMap((session): Line[] => {
    const { project, bot = null, name, work = [], from = [], about } = session
    const done = spansOf(session).filter((_, i) => work[i]![1] !== undefined).map(([start, end]): Line => ({ ...turns(day, idOf(session), bot, project, name, [[[0, 0], 1]])[0]!, start, end, exact: !about } as Line))
    return [...done, ...from.map((giver, n): Line => ({ ...job(day, idOf(session), giver, project, [0, 1], [0, 2], { id: `${idOf(session)}-${n}` }), start: spansOf(session)[0]?.[0] ?? now - HOUR, end: spansOf(session).at(-1)?.[1] ?? now } as Line))]
  })
  for (const { id, chats = [] } of bots) lines.push(...chats.map(([when, minutes]): Line => ({ ...turns(day, `chat-${id}`, id, null, '', [[[0, 0], minutes]])[0]!, start: time(when), end: time(when) + minutes * 60_000 } as Line)))
  for (const [n, { bot, since, end, by }] of items.entries()) if (end) lines.push({ v: 1, kind: 'wait', item: n + 1, bot, start: time(since), end: time(end), ...(by ? { by } : {}) })
  for (const [project, count] of Object.entries(locked)) lines.push({ v: 1, kind: 'private', project, sessions: count })
  const links = new Map(items.flatMap(({ to }, n): [number, LinkedWork[]][] => (to ? [[n + 1, to.map((name) => {
    const session = sessions.find((one) => one.name === name)!
    return { session: idOf(session), project: session.project, name, spans: session.work ? spansOf(session) : null }
  })]] : [])))
  const overview = overviewOf(world, now)
  const make = (which: string): TimelineDay => {
    const isToday = which === day
    const made = buildDay({
      day: which, now, keptSince: at(moveDay(day, -30), 0), first: moveDay(day, -5), lines, near: deck.read ? reads(day, clock(deck.read[0]), clock(deck.read[1])) : reads(which, [0, 0], [23, 59]),
      running: isToday ? [
        ...sessions.flatMap((session) => (session.work ?? []).flatMap(([start, end]) => (end === undefined ? [{ v: 1 as const, kind: 'turn' as const, session: idOf(session), bot: session.bot ?? null, project: session.project, name: session.name, agent: 'claude', start: time(start), exact: !session.about, by: 'mail' as const }] : []))),
        ...bots.flatMap(({ id, isTalking }) => (isTalking ? [{ v: 1 as const, kind: 'turn' as const, session: `chat-${id}`, bot: id, project: null, start: now - 120_000, exact: true, by: 'owner' as const }] : []))
      ] : [],
      open: { dispatches: [], waits: items.flatMap(({ bot, since, end }, n) => (end ? [] : [{ v: 1 as const, kind: 'wait' as const, item: n + 1, bot, start: time(since) }])) },
      bots: new Map(bots.map(({ id, name }) => [id, name])), projects: new Map(keys.map((project) => [project, nameOf(project)])), locked: new Map(Object.keys(locked).map((project) => [project, nameOf(project)])),
      links, ignored: new Map(items.flatMap(({ ignored, since }, n) => (ignored ? [[n + 1, time(since)] as const] : []))), ...deck.more
    })
    for (const item of made.waiting.items) item.title = items[item.item - 1]!.title
    return made
  }
  const fixture = fixtureOf(world, {}, overview)
  return {
    ...fixture, settings: { ...fixture.settings, theme: 'sea' }, now, lastViewed: { bot: bots[0]?.id ?? null },
    days: Object.fromEntries([0, 1, 2].map((back) => [moveDay(day, -back), make(moveDay(day, -back))]))
  }
}
const clock = (when: When): [number, number] => when.split(':').map(Number) as [number, number]

export const inBot = (bot: string): { focus: FocusAnswer } => ({ focus: { kind: 'bot', bot } })
export const inSession = (deck: Deck, name: string | null, project: string, bot: string | null): { focus: FocusAnswer } => ({ focus: { kind: 'project', project, bot, session: name === null ? null : keyOf(deck, name) } })

// ---- The day of the approved proposal ----

const DAY = '2026-01-14'
/** Eight bots in four projects, nine items, five of them of the first bot or shown first. */
export const proposal: Deck = {
  day: DAY, now: '17:00', main: 'release',
  bots: [
    { id: 'release', name: 'Release bot', chats: [['08:20', 3], ['09:12', 4], ['13:36', 5]] }, { id: 'bugs', name: 'Bug hunter' }, { id: 'design', name: 'Designer' }, { id: 'pilot', name: 'Test pilot' },
    { id: 'api', name: 'API scout' }, { id: 'ledger', name: 'Ledger bot' }, { id: 'docs', name: 'Docs writer' }, { id: 'words', name: 'Translator' }
  ],
  sessions: [
    { project: 'web-shop', bot: 'release', name: 'Store rollout', state: 'stop', since: '-3 13:00', work: [['-3 11:00', '-3 13:00']] },
    { project: 'web-shop', bot: 'release', name: 'Checkout switch', work: [['07:59', '08:26'], ['08:38', '09:12']] },
    { project: 'web-shop', bot: 'release', name: 'Store badges', work: [['08:10', '08:50'], ['13:40', '14:30']] },
    { project: 'web-shop', bot: 'release', name: 'Email copy', work: [['08:22', '08:55'], ['14:25', '15:15']] },
    { project: 'web-shop', bot: 'release', name: 'Build preview', state: 'run', work: [['15:04', '15:53'], ['15:58']] },
    { project: 'web-shop', bot: 'bugs', name: 'Retry policy', work: [['-1 14:10', '-1 16:15']] },
    { project: 'mobile-app', bot: 'design', name: 'Navigation', work: [['07:06', '07:46']] },
    { project: 'mobile-app', bot: 'pilot', name: 'Smoke tests', state: 'run', work: [['07:40', '08:43'], ['09:00', '10:22'], ['11:58', '13:56'], ['14:34', '15:41'], ['15:54']] },
    { project: 'payments-api', bot: 'api', name: 'Refund rules', work: [['08:10', '09:04'], ['09:38', '11:12']] },
    { project: 'payments-api', bot: 'ledger', name: 'Balance checks', work: [['07:26', '08:18'], ['09:26', '10:35'], ['11:17', '12:07'], ['12:43', '13:25'], ['14:22', '16:06']] },
    { project: 'docs-site', bot: 'docs', name: 'Setup guide', work: [['08:00', '08:55'], ['09:23', '10:07']] },
    { project: 'docs-site', bot: 'words', name: 'French pages', state: 'run', work: [['08:41', '09:37'], ['10:50', '12:24'], ['13:24', '15:06'], ['15:30']] }
  ],
  items: [
    { title: 'Choose a launch date', bot: 'release', since: '-3 13:00', to: ['Store rollout'] }, { title: 'Retry failed charges?', bot: 'bugs', since: '-1 16:15', to: ['Retry policy'] },
    { title: 'Pick a tab layout', bot: 'design', since: '7:46', to: ['Navigation'] }, { title: 'Keep the old checkout?', bot: 'release', since: '9:12', to: ['Checkout switch'] },
    { title: 'Choose a guide title', bot: 'docs', since: '10:07', to: ['Setup guide'] }, { title: 'Refund after 30 days?', bot: 'api', since: '11:12', to: ['Refund rules'] },
    { title: 'Choose a badge colour', bot: 'release', since: '14:30', to: ['Store badges'] }, { title: 'Include gift cards?', bot: 'release', since: '15:15', to: ['Email copy'] }, { title: 'Which French variant?', bot: 'words', since: '16:10' },
    { title: 'Ship the hotfix?', bot: 'release', since: '8:05', end: '8:40', by: 'owner' }, { title: 'Rename the button?', bot: 'design', since: '9:00', end: '11:10', by: 'owner' }, { title: 'Old question', bot: 'bugs', since: '10:00', end: '10:20', by: 'bot' }
  ]
}
/** The sidebar of the proposal, two days later. */
export const proposalSide: Deck = {
  day: '2026-01-16', now: '16:00', main: 'release',
  bots: [{ id: 'release', name: 'Release bot', chats: [['08:12', 6], ['12:20', 9]] }, { id: 'bugs', name: 'Bug hunter' }],
  sessions: [
    { project: 'web-shop', bot: 'release', name: 'Build release notes', state: 'run', work: [['08:08', '09:10'], ['14:20']] }, { project: 'web-shop', bot: 'release', name: 'Verify coupons', state: 'run', work: [['15:35']] },
    { project: 'web-shop', bot: 'release', name: 'Update prices', work: [['14:55', '15:28']] },
    { project: 'mobile-app', bot: 'release', name: 'Signing key', state: 'stop', since: '13:48', work: [['12:44', '13:48']] }, { project: 'mobile-app', bot: 'release', name: 'Check dark mode', state: 'run', work: [['14:55']] },
    { project: 'mobile-app', bot: 'release', name: 'Watch rollout', state: 'watch', work: [['09:44', '10:20']] }, { project: 'mobile-app', bot: 'release', name: 'Fix tab order', work: [['13:30', '14:15']] },
    { project: 'payments-api', bot: 'release', name: 'Compare fees', state: 'run', work: [['15:42']] }, { project: 'payments-api', bot: 'release', name: 'Export receipts', state: 'fail', work: [['10:40', '11:00']] },
    { project: 'payments-api', bot: 'release', name: 'Check refunds', work: [['11:30', '12:30']] }, { project: 'web-shop', bot: 'release', name: 'Holiday banner', work: [['-1 14:00', '-1 15:10']] }, { project: 'web-shop', bot: 'release', name: 'Sitemap', work: [['-2 09:00', '-2 10:00']] }
  ],
  items: [
    { title: 'Pick a release window', bot: 'release', since: '-3 12:00', to: ['Build release notes'] }, { title: 'Use the new icon?', bot: 'release', since: '7:45', to: ['Fix tab order'] },
    { title: 'Keep trial pricing?', bot: 'release', since: '12:28', to: ['Check refunds'] }, { title: 'Round fees up?', bot: 'release', since: '15:15' }
  ],
  locked: { 'client-work': 2 }, duty: [['client-work', 'release'], ['web-shop', 'release']]
}

// ---- Hard cases ----

const HARD = '2026-03-18'
const one = (more: Partial<Deck> = {}): Deck => ({ day: HARD, now: '15:30', bots: [{ id: 'kite', name: 'Kite Workshop', chats: [['09:02', 3], ['13:20', 6]] }], sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', work: [['09:05', '09:43'], ['13:40', '14:25']] }], ...more })
const TITLES = ['Pick three covers', 'Change the font on every page, or only on the first one and in the menu', 'Approve the release', 'Which map tiles', 'Pay for the larger plan', 'Rename the harbour page']
/** So many items: the first began days ago, the rest through today. */
const waits = (n: number, to?: string[]): DeckItem[] =>
  Array.from({ length: n }, (_, i) => ({ title: `${TITLES[i % TITLES.length]}${i < TITLES.length ? '' : ` ${i}`}`, bot: 'kite', since: i === 0 ? '-9 08:12' : i < n / 2 ? `-${(i % 5) + 1} ${8 + (i % 9)}:15` : `${7 + (i % 8)}:${10 + (i % 40)}`, ...(i === 0 && to ? { to } : {}) }))
const many = (n: number): DeckSession[] =>
  Array.from({ length: n }, (_, i) => ({ project: ['shoreline', 'lantern-notes', 'almanac'][i % 3]!, bot: 'kite', name: `${['Tide table', 'Dark palette', 'Search ranking', 'Offline cache'][i % 4]} ${i + 1}`, state: (['run', 'done', 'watch', 'done'] as const)[i % 4]!, work: (i % 4 ? [[`${8 + (i % 6)}:10`, `${8 + (i % 6)}:55`]] : [[`${8 + (i % 5)}:20`, `${8 + (i % 5)}:50`], ['15:02']]) as [When, When?][] }))
export const LONG_NAME = '一个名字特别特别长的会话要把潮汐表和灯塔页面还有离线缓存全部重做一遍并且补上测试再写说明然后发给所有人看过以后才算做完这一件事情啊'

/** Names of 20 to 30 Chinese characters, as people write them, and a short one of each. All that is finished is of one project. */
const wordy = (more: Partial<Deck> = {}): Deck => one({
  sessions: [
    { project: 'shoreline', bot: 'kite', name: '潮汐表换成新的数据源以后核对三个港口的时间', state: 'stop', since: '13:18', work: [['12:10', '13:18']] },
    { project: 'shoreline', bot: 'kite', name: '灯塔页面在窄屏上把地图和文字排成上下两段', state: 'run', work: [['14:05']] },
    { project: 'shoreline', bot: 'kite', name: '离线缓存做完以后盯着测试环境跑满两个小时再说', state: 'watch', work: [['09:20', '10:40']] },
    { project: 'shoreline', bot: 'kite', name: '把首页的大图换成三种尺寸并且检查加载的先后', work: [['11:10', '12:02']] },
    { project: 'shoreline', bot: 'kite', name: '重写说明文档里关于安装和更新的两章并配上新图片', work: [['10:05', '11:00']] },
    { project: 'shoreline', bot: 'kite', name: '搜索结果按距离和更新时间重新排序再补上五个边界测试', work: [['08:30', '09:55']] },
    { project: 'shoreline', bot: 'kite', name: '改配色', work: [['08:02', '08:20']] }
  ],
  items: [
    { title: '新的潮汐数据源每个月要付费，是先用三个月还是直接买一年', bot: 'kite', since: '-1 21:13', to: ['灯塔页面在窄屏上把地图和文字排成上下两段'] },
    { title: '首页大图用傍晚的那张还是清晨的那张', bot: 'kite', since: '10:02', to: ['把首页的大图换成三种尺寸并且检查加载的先后'] },
    { title: '用哪种蓝', bot: 'kite', since: '12:40', to: ['离线缓存做完以后盯着测试环境跑满两个小时再说'] }
  ],
  ...more
})

export const hard = {
  /** Names of 20 to 30 Chinese characters; what is finished is of one project, or of three. */
  wordy: wordy(),
  wordyMixed: wordy({ sessions: wordy().sessions.map((session, i) => (session.state ? session : { ...session, project: ['shoreline', 'lantern-notes', 'almanac'][i % 3]! })) }),
  /** Nothing waits, nobody works. */
  none: one(),
  item1: one({ items: waits(1, ['Tide table']) }),
  items5: one({ items: waits(5, ['Tide table']) }),
  items25: one({ items: waits(25, ['Tide table']) }),
  /** All from today, and one without a title that may be shown. */
  todayOnly: one({ items: [{ title: 'Approve the release', bot: 'kite', since: '09:10' }, { title: null, bot: 'kite', since: '11:40' }, { title: 'Which map tiles', bot: 'kite', since: '14:58', to: ['Tide table'] }] }),
  /** Orca counts three, and the items could not be read. */
  notRead: one({ bots: [{ id: 'kite', name: 'Kite Workshop', needsYou: 3 }], more: { off: ['items'] } }),
  sessions1: one({ sessions: many(1) }),
  sessions5: one({ sessions: many(5), items: waits(2, ['Dark palette 2']) }),
  sessions12: one({ sessions: many(12), items: waits(3, ['Dark palette 2']) }),
  /** Twenty pieces of two minutes. */
  bits: one({ sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', work: Array.from({ length: 20 }, (_, i): [When, When] => [`${8 + Math.floor((i * 21) / 60)}:${String((i * 21) % 60).padStart(2, '0')}`, `${8 + Math.floor((i * 21) / 60)}:${String(((i * 21) % 60) + 2).padStart(2, '0')}`]).filter(([, to]) => Number(to.split(':')[1]) < 60) }] }),
  /** Work from midnight to midnight, looked at just before it is over. */
  allDay: one({ now: '23:58', sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', state: 'run', work: [['-1 22:30', '03:10'], ['03:20', '09:00'], ['09:04', '16:40'], ['17:00']] }], items: [{ title: 'Approve the release', bot: 'kite', since: '02:00' }] }),
  /** Four minutes into a new day. */
  midnight: one({ now: '00:04', sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', state: 'run', work: [['-1 20:00', '-1 21:00'], ['-1 23:40']] }], items: [{ title: 'Approve the release', bot: 'kite', since: '-1 23:50', to: ['Tide table'] }] }),
  /** Yesterday it was asked, and still nobody answered. */
  stillOpen: one({ sessions: [{ project: 'shoreline', bot: 'kite', name: 'Tide table', work: [['-1 09:00', '-1 12:00'], ['08:30', '09:10']] }], items: [{ title: 'Approve the release', bot: 'kite', since: '-1 12:05', to: ['Tide table'] }, { title: 'Pick three covers', bot: 'kite', since: '-1 10:00', end: '-1 11:30', by: 'owner' }] }),
  /** Asked last evening, answered this morning, and asked again. */
  asksAgain: one({
    bots: [{ id: 'kite', name: 'Kite Workshop', needsYou: 1 }], items: [{ title: 'Approve the release', bot: 'kite', since: '-1 20:00', end: '09:30', by: 'owner' }],
    more: { open: { dispatches: [], waits: [{ v: 1, kind: 'wait', item: 1, bot: 'kite', start: at(HARD, 11, 30) }] } }
  }),
  /** All it did was talk. */
  onlyChat: one({ sessions: [], bots: [{ id: 'kite', name: 'Kite Workshop', chats: [['09:02', 13], ['11:20', 6], ['14:10', 22]], isTalking: true }], items: waits(1) }),
  /** A session with a name of 60 Chinese letters, and two bots that have the same first letter and no picture. */
  names: one({
    bots: [{ id: 'kite', name: 'Kite Workshop' }, { id: 'x1', name: 'Nora' }, { id: 'n1', name: 'Nell' }, { id: 'x2', name: 'Otto' }, { id: 'x3', name: 'Ines' }, { id: 'n2', name: 'Nils' }],
    sessions: [{ project: 'shoreline', bot: 'kite', name: [...LONG_NAME].slice(0, 60).join(''), state: 'run', work: [['09:05', '09:43'], ['14:40']] }, { project: 'shoreline', bot: 'n1', name: 'Dark palette', work: [['10:00', '10:50']] }, { project: 'shoreline', bot: 'n2', name: 'Offline cache', work: [['11:00', '11:50']] }],
    items: [{ title: [...LONG_NAME].slice(0, 60).join(''), bot: 'kite', since: '-2 09:00' }]
  }),
  /** A private project of two bots, and a bot that is only for it. */
  secret: one({ bots: [{ id: 'kite', name: 'Kite Workshop' }, { id: 'moss', name: 'Moss', needsYou: 2, chats: [['10:00', 9]] }], locked: { vault: 3 }, duty: [['vault', 'kite'], ['shoreline', 'kite'], ['vault', 'moss']], items: waits(1) }),
  /** One of each state, also twice. */
  states: one({ sessions: [
    { project: 'shoreline', bot: 'kite', name: 'Home page', state: 'stop', since: '12:20', work: [['11:50', '12:20']] }, { project: 'almanac', bot: 'kite', name: 'Season data', state: 'stop', since: '-1 18:00', work: [['-1 17:00', '-1 18:00']] },
    { project: 'shoreline', bot: 'kite', name: 'Certificate', state: 'fail', work: [['10:00', '10:09']] }, { project: 'shoreline', bot: 'kite', name: 'Import tests', state: 'unknown', since: '08:00' },
    { project: 'lantern-notes', bot: 'kite', name: 'Search ranking', state: 'watch', work: [['12:40', '13:00']] }, { project: 'lantern-notes', bot: 'kite', name: 'Offline cache', state: 'run', work: [['15:02']] }, { project: 'almanac', bot: 'kite', name: 'Proofreading', work: [['09:00', '09:30']] }
  ], items: waits(2) }),
  /** A session of no bot. */
  loose: one({ sessions: [{ project: 'shoreline', name: 'By hand', state: 'run', work: [['14:00', '14:30'], ['15:10']] }, { project: 'shoreline', name: 'Older one', work: [['09:00', '09:30']] }, { project: 'shoreline', bot: 'kite', name: 'Tide table', work: [['09:05', '09:43']] }] })
} satisfies Record<string, Deck>
