// Every word on screen in Simplified Chinese. This file is also the list of words there are: the type
// checker asks words-en.ts for the same ones.
import type { AdjustOp, Language, Layout, Mode, OpenAnswer, Settings, Side, SourceName, Theme, TurnBy } from '../protocol.ts'
import type { Cause } from './cause.ts'
import type { Range } from './time/clock.ts'
import { isAtLeast, tag, type Count, type Kind } from './word-parts.ts'

const num = (n: Count): string => (isAtLeast() && n !== '?' ? `至少 ${n}` : String(n))
/** Between a word and a count; "at least" reads better straight after the word. */
const gap = (): string => (isAtLeast() ? '' : ' ')

/** `unknown` is what the worker writes for a kind it does not trust. */
const agents: Record<string, string> = { unknown: 'agent', claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }
const adjusted: Record<AdjustOp, (name: string, bot: string) => string> = {
  assign: (name, bot) => `「${name}」已归给 ${bot}`,
  auto: (name) => `「${name}」已恢复自动`,
  hide: (name) => `已隐藏 ${name}`,
  show: (name) => `已恢复 ${name}`,
  pin: (name) => `已置顶 ${name}`,
  unpin: (name) => `已取消置顶 ${name}`,
  duty: (name, bot) => `已让 ${bot} 负责 ${name}`,
  offDuty: (name, bot) => `${bot} 不再负责 ${name}`
}
type NotOpened = Extract<OpenAnswer, { ok: false }>['why']

/** A name before or after a Chinese word: a space only beside a Latin letter or a digit. */
const then = (name: string): string => (/[\x21-\x7e]$/.test(name) ? `${name} ` : name)
const and = (name: string): string => (/^[\x21-\x7e]/.test(name) ? ` ${name}` : name)

export const zh = {
  lang: 'zh-CN',
  comma: '，',
  colon: '：',
  semi: '；',
  /** Between two sentences. */
  gap: '',
  and: '、',

  // ---- Things and states ----
  you: '你',
  loose: '没挂机器人',
  bots: '机器人',
  project: '项目',
  projects: '项目 workspace',
  agentSessions: 'agent 会话',
  state: {
    stop: '停下等你',
    fresh: '刚启动',
    fail: '失败',
    run: '在跑',
    watch: '监视中',
    unknown: '未知',
    done: '做完'
  } satisfies Record<Kind, string>,
  agent: (kind: string): string => (Object.hasOwn(agents, kind) ? agents[kind]! : kind || 'agent'),
  privateProject: '私密项目',
  locked: '上锁',

  // ---- Counts ----
  /** Beside a sign in the bot list, where "at least" has no room. */
  short: (n: Count): string => (isAtLeast() && n !== '?' ? `≥${n}` : String(n)),
  some: (n: Count): string => `${isAtLeast() && n !== '?' ? '≥' : ''}${n} 个`,
  sessions: (n: Count, numbers?: string, rest?: string): string => `${tag(numbers, num(n))}${tag(rest, ' 个会话')}`,
  workspaces: (n: Count, numbers?: string): string => `${tag(numbers, num(n))} 个 workspace`,
  sessionsOf: (n: Count, total: Count, numbers?: string): string =>
    `${tag(numbers, num(n))} 个会话，项目共${gap()}${tag(numbers, num(total))}`,
  looseOf: (n: Count, total: Count, numbers?: string): string =>
    `没挂${gap()}${tag(numbers, num(n))} 个，项目共${gap()}${tag(numbers, num(total))}`,
  countOf: (n: Count, total: Count, numbers?: string): string =>
    `${tag(numbers, num(n))} 个，项目共${gap()}${tag(numbers, num(total))}`,
  /** The tightest form, for a bot with many projects; `cls` marks the word that goes first when narrow. */
  manyMeta: (n: Count, total: Count, loose: boolean, cls: string): string =>
    `${loose ? '没挂 ' : ''}${num(n)}${loose ? '' : ' 个'}，<span class="${cls}">项目</span>共${gap()}${num(total)}`,
  projectTotal: (n: Count): string => `项目共${gap()}${num(n)}`,
  totalOnly: (n: Count): string => `共${gap()}${num(n)}`,
  botCount: (n: number): string => `${n} 个机器人`,
  freeOnes: (n: Count): string => `${num(n)} 个没挂`,
  notHung: '没挂',
  ofThemLoose: (n: number, all: number): string => `（${n === all ? '都' : `${n} 个`}没挂机器人）`,
  folded: (state: string, n: Count): string => `${state}${gap()}${num(n)} 个`,
  part: (name: string, n: Count): string => `${name}${gap()}${num(n)} 个`,
  running: (n: Count): string => `${num(n)} 个在跑`,
  watching: (n: Count): string => `${num(n)} 个监视中`,
  stopped: (n: Count): string => `${num(n)} 个停下等你`,
  halted: (n: Count): string => `${num(n)} 个停下`,
  decide: (n: Count): string => `${n} 件等你`,
  waiting: (n: Count, rest?: string): string => `${n}${tag(rest, ' 件等你')}`,
  waitingAll: (n: Count): string => `共 ${n} 件等你`,
  boxSay: (all: number, stopped: number, running: number): string =>
    `${num(all)} 个 workspace` +
    (stopped ? `，${stopped} 个里有停下等你的` : '') +
    (running ? `，${running} 个里有在跑的` : ''),
  steps: [
    [1, '1 个会话'],
    [2, '2 到 4 个'],
    [5, '5 个以上']
  ] as [number, string][],

  // ---- Starts ----
  new: (n: number): string => `新 ${n}`,
  opened: (n: number): string => `新开 ${n} 个`,
  justStarted: (n: number): string => `刚启动 ${n} 个`,
  unseen: '启动后还没打开看过',
  discovered: (n: number): string => `新发现 ${n} 个`,
  launched: (bot: string | null, project: string): string => `${bot ? `${bot} 在 ` : ''}${project} 刚启动 1 个会话`,

  // ---- Time ----
  ago: (hours: number): string =>
    hours < 1 ? '刚刚' : hours < 48 ? `${Math.floor(hours)} 小时前` : `${Math.floor(hours / 24)} 天前`,
  latest: '最近 ',
  latestOne: '最近一个',
  readAt: (at: Date): string =>
    `${at.getMonth() + 1} 月 ${at.getDate()} 日 ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')} 的数据`,
  old: (minutes: number): string => `${Math.max(1, minutes)} 分钟前的数据`,

  // ---- One bot ----
  pickBot: '选机器人',
  noProject: '没挂项目',
  noProjectYet: '还没挂项目',
  willGrow: '挂上以后，会话就出现在这里',
  hang: '挂项目',
  /** Under a project the bot is only responsible for. */
  noneOfIt: (total: Count): string => `还没有它的会话，项目共${gap()}${num(total)} 个`,
  noSessions: '还没有会话',
  nothingWaits: '现在没有事等你',
  allDone: '现在都做完了',
  botsRunning: (n: Count): string => (n ? `机器人有 ${num(n)} 个会话在跑` : '现在没有机器人的会话在跑'),
  /** Of a project: the others stay folded until somebody asks. `alsoHere` is the hint, with their names. */
  moreBots: (n: number): string => `还有 ${n} 个机器人`,
  alsoHere: (name: string): string => `也在这个项目：${name}`,
  look: (name: string): string => `看${and(name)}`,
  fold: '收起',
  unfold: '展开',
  titleBot: (name: string, projects: number, sessions: Count): string =>
    projects ? `${then(name)}在 ${projects} 个项目里，开了${gap()}${num(sessions)} 个会话` : `${then(name)}还没有挂项目`,
  /** All its projects are only its responsibility. */
  titleDuty: (name: string, projects: number): string => `${then(name)}负责 ${projects} 个项目`,
  titleLoose: (projects: number, sessions: Count, isAll: boolean): string =>
    projects ? `${num(sessions)} 个会话没挂机器人，分在 ${projects} 个项目里` : isAll ? '会话都挂在机器人下面了' : '这里能显示的会话都挂了机器人',

  // ---- The sidebar at a glance ----
  glance: {
    chat: '机器人聊天',
    quiet: '没在跑',
    works: '在跑',
    /** The button with three dots. */
    more: '更多：整页、设置、负责的项目',
    forYou: (n: Count): string => `${num(n)} 件等你`,
    nothing: '现在没有等你的事。',
    moreItems: (n: number): string => `还有 ${n} 件等你`,
    moreStops: (n: number): string => `还有 ${n} 个停下等你`,
    needs: (long: string): string => `停下等你 · ${long}`,
    now: '现在',
    noneWorks: '没有在跑的',
    lastEnded: (when: string): string => `最后一个会话 ${then(when)}结束。`,
    here: '你在这里',
    since: (when: string): string => `${when} 起`,
    stateSince: (kind: 'watch' | 'fail', when: string): string => (kind === 'fail' ? `${then(when)}失败` : `${when} 起在监视`),
    duty: '负责',
    finished: '最近做完',
    moreFinished: (n: number): string => `还有 ${n} 个做完的`,
    moreUnknown: (n: number): string => `还有 ${n} 个未知`,
    today: (work: string): string => `今天 · 干了 ${work}`,
    todayNone: '今天 · 还没干活',
    timeline: '时段',
    toTimeline: '打开这一天的时段',
    timesOff: '「会话的时间」保留着，才有标题和几点到几点',
    secret: '只负责私密项目，不显示标题和时间',
    itemsNotRead: '标题没有读出来',
    /** Items that wait and have no row. `isMore`: beside others that have one. */
    onlyPrivate: (n: number, isMore: boolean): string => `${isMore ? '还有 ' : ''}${n} 件，私密`,
    onlyPrivateHint: '和私密项目有关，只显示件数',
    cannotShow: (n: number, isMore: boolean): string => `${isMore ? '还有 ' : ''}${n} 件没法显示`,
    cannotShowHint: 'Orca 没说它是什么事，或者可能和私密项目有关。在 Orca 里能找到',
    timesNotRead: '今天的时间没有读出来'
  },

  // ---- All bots ----
  titleAll: (bots: number, projects: number, shared: number): string =>
    `${bots ? `${bots} 个机器人，` : ''}${projects} 个项目${shared ? `，${shared} 个项目是共用的` : ''}`,
  idleBots: '还没挂项目的机器人',
  looseProjects: '没挂机器人的项目',
  idleHere: (n: number): string => `这 ${n} 个还没有项目`,
  alsoAt: (bot: string, project: string, n: Count): string => `${bot} 也在 ${project}，${num(n)} 个会话`,
  faces: '大头像：会话最多的项目。小头像：也在这个项目',
  sharedOne: '几个机器人共用一个项目',
  lineColour: '线的颜色和机器人的头像圈一样',
  looseAll: (n: Count): string => `${num(n)} 个都没挂机器人`,
  looseSome: (n: Count): string => `没挂${gap()}${num(n)} 个`,
  only: (name: string): string => `只看 ${name}`,
  alone: '单独看它',
  /** Ends "Only ...". */
  showAll: '取消',
  cancel: '取消',

  // ---- Where an owner comes from ----
  source: { orca: 'Orca 记录', manual: '你指定的', none: '没挂机器人' },
  ownedBy: (bot: string, source: string): string => `归 ${bot}（${source}）`,
  why: (project: string, orca: number, manual: number, responsible: boolean, then = ''): string =>
    `${project}：` +
    [orca && `${orca} 个按 Orca 记录`, manual && `${manual} 个是你指定的`, responsible && '你选的负责', then].filter(Boolean).join('，'),
  /** Beside a name, where a count would be. */
  onDuty: (bot: string): string => `${bot} 负责`,
  /** The same beside a bot's name. */
  dutyFor: (project: string): string => `负责 ${project}`,
  dutyAt: (bot: string, project: string): string => `${bot} 负责 ${project}`,

  // ---- Page ----
  title: '机器人和项目',
  look2: '视图',
  tabOne: '单个机器人',
  tabAll: '全部机器人',
  settings: '设置',
  more: '更多',
  moreKey: '更多（按 M，或者 Shift+F10）',
  openBot: '打开这个机器人',
  fullPage: '打开整页',
  /** The round arrow beside the time of the data. */
  refresh: '立即刷新（R）',
  dataFrom: (time: string): string => `${time} 的数据`,
  /** The picture is wider than the page. `n`: how many that wait are out of sight. */
  moreRight: (n: number): string => (n ? `右边还有，其中 ${n} 个停下等你 →` : '右边还有 →'),
  thisMac: '只含这台 Mac 上 Orca 里的会话',

  // ---- When something is missing ----
  loading: '正在读',
  /** `title` and `hint` on a page, `short` where there is one line: a hint, the status bar. */
  cannot: {
    'not-mac': { title: '只支持 Mac', hint: '这个插件只能在 Mac 上读 Orca，在这里什么都不会运行。', short: '只支持 Mac' },
    'no-orca': { title: '找不到 Orca', hint: 'Orca 要放在“应用程序”文件夹里：/Applications，或者你个人文件夹里的 Applications。放好以后，重新打开 Orca。', short: 'Orca 不在“应用程序”文件夹里' },
    late: { title: '读不到 Orca 的数据', hint: 'Orca 太久没有回答。', short: 'Orca 太久没有回答' },
    error: { title: '读不到 Orca 的数据', hint: 'Orca 回答说出错了。', short: 'Orca 回答说出错了' },
    'not-started': { title: '读不到 Orca 的数据', hint: 'Orca 的命令没有启动。', short: 'Orca 的命令没有启动' },
    changed: { title: '读不懂 Orca 的数据', hint: 'Orca 更新后格式变了，这一版还认不得，所以不画。请更新这个插件。', short: 'Orca 的数据格式变了' },
    silent: { title: '读不到 Orca 的数据', hint: '插件没有回答。', short: '插件没有回答' }
  } satisfies Record<Cause, { title: string; hint: string; short: string }>,
  /** Only where another try can help. */
  again: '过几秒会自己再读一次。',
  notStored: '存下来的东西读不出来，先不画',
  notStoredHint: '哪些项目是私密的也写在里面，读到以前不画，免得露出来。它会自己再试。',
  reset: '清空重来',
  resetSure: '确定清空？',
  resetAll: '设置、手动调整、没看过的标记都会没有。私密项目要重新选，选好以前会照常显示。',
  resetAdjustments: '归属、隐藏、置顶和负责都会没有。',
  resetYes: '清空',
  empty: '还没有机器人，也没有项目',
  emptyHint: '在项目里启动一个 agent，它就会出现在这里。',
  emptyAll: '还没有项目',
  emptyAllHint: '在项目里启动一个 agent，它就会出现在这里。',
  noBots: '还没有机器人，会话都先放在这里',
  partial: '没读全',
  botsOld: '机器人名单可能不是最新的',
  adjustmentsMissing: '手动调整没读到',
  /** Between that and what can be done about it. */
  afterMissing: '，',
  privateNotFound: '私密项目要重新选一次',
  here: '不在机器人或项目里',
  pickOne: '选一个机器人，看它的项目和会话',

  // ---- In another place, where the owner only looks ----
  /** The other place that is light or dark, and has a language, instead of Orca. */
  followPlace: '自动',
  notRead: '读不到插件的设置',
  notReadHint: '哪些项目是私密的写在里面，读到以前不画，免得露出来。它会自己再试；也可以在 Orca 里打开这一页看看。',
  chooseInOrca: '在 Orca 里选',
  inWorkspace: (name: string): string => `在 workspace「${name}」`,
  whereIs: (session: string, project: string, workspace: string): string => `「${session}」在 ${project} 的 workspace「${workspace}」`,

  // ---- Adjusting ----
  give: (session: string): string => `「${session}」归给`,
  auto: '恢复自动',
  projectNamed: (name: string): string => `项目 ${name}`,
  dutiesOf: (bot: string): string => `${bot} 负责的项目`,
  goneDuty: '已删的项目',
  pin: '置顶',
  unpin: '取消置顶',
  hide: '隐藏',
  unhide: '不再隐藏',
  undo: '撤销',
  restore: '恢复',
  hiddenProjects: '已隐藏的项目',
  adjusted: (op: AdjustOp, name: string, bot = ''): string => adjusted[op](name, bot),
  notSaved: '没存上，请再试一次',
  notUndone: '这一条后来又改过，没有还原',

  // ---- Opening ----
  notOpened: {
    gone: '这个会话已经不在了',
    'only-workspace': '已打开它的 workspace，定位不到这个会话',
    failed: '没打开，请再试一次'
  } satisfies Record<NotOpened, string>,

  // ---- Settings ----
  theme: '主题',
  /** Not a theme: see deep-sea.ts. */
  deepSea: '深海',
  themes: {
    console: '控制台',
    sea: '海底',
    folder: '文件夹',
    grid: '格子架',
    workshop: '工坊',
    footprint: '足迹盒'
  } satisfies Record<Theme, string>,
  layout: '全部机器人的排法',
  layouts: { wires: '左右接线', hub: '中心枢纽', topdown: '自上而下', metro: '线路图', islands: '群岛' } satisfies Record<Layout, string>,
  side: '右侧边栏画法',
  sides: { tree: '一览', icons: '图标树', line: '一条线', timeline: '时段' } satisfies Record<Side, string>,
  motion: '动画',
  motions: { on: '开', off: '关' },
  mode: '深浅',
  modes: { follow: '跟随 Orca', light: '浅', dark: '深' } satisfies Record<Mode, string>,
  mainBot: '主管机器人',
  mainBotNone: '不设',
  privateOnes: '私密项目（只显示个数）',
  /** What the two above are folded under. */
  moreSettings: '主管机器人、私密项目',
  language: '语言',
  /** A language is called by its own name, in every language. */
  languages: { follow: '跟随 Orca', zh: '中文', en: 'English' } satisfies Record<Language, string>,
  times: '会话的时间',
  timesChoices: { on: '保留', off: '不保留' },
  timesAsk: '以后不再保留时间。已经留下的怎么办？',
  timesAnswers: { delete: '删掉', leave: '留着', cancel: '取消' },
  timesDeleted: '时间已经删掉了',
  timesNotDeleted: '以后不再保留时间，但以前的没有删掉，请再试一次',

  // ---- The timeline ----
  time: {
    look: '看关系还是看时间',
    views: { map: '关系', timeline: '时段' } satisfies Record<Settings['view'], string>,
    day: (at: Date): string => `${at.getMonth() + 1} 月 ${at.getDate()} 日`,
    today: '今天',
    toToday: '回到今天',
    dayBefore: '前一天',
    dayAfter: '后一天',
    range: '看多长',
    ranges: { busy: '有活的时段', day: '全天', work: '工作时段', h6: '近 6 小时', h3: '近 3 小时' } satisfies Record<Range, string>,
    /** Where there is little room. */
    rangesShort: { busy: '有活', day: '全天', work: '工作', h6: '6 时', h3: '3 时' } satisfies Record<Range, string>,
    len: (ms: number): string => {
      const minutes = Math.round(ms / 60_000)
      const hours = Math.floor(minutes / 60)
      if (ms <= 0) return '0 分'
      if (minutes < 1) return '不到 1 分'
      return hours ? `${hours} 小时${minutes % 60 ? ` ${minutes % 60} 分` : ''}` : `${minutes} 分`
    },
    seconds: (n: number): string => `${n} 秒`,
    /** Days and hours: how long something has waited. */
    long: (days: number, hours: number): string => `${days} 天${hours ? ` ${hours} 小时` : ''}`,
    fromTo: (from: string, to: string): string => `${from} 到 ${to}`,
    now: '现在',
    // What stands on top
    titleLoose: (when: string, projects: number, work: string): string => `${when ? `${when}，` : ''}没挂机器人的会话在 ${projects} 个项目里干了 ${work}`,
    titleNone: (when: string): string => `${when}没有在项目里干活`,
    titleLooseNone: (when: string): string => `${when}，没挂机器人的会话都没干活`,
    titleSums: (when: string): string => `${when}，只留了总数`,
    titleSession: (work: string, wait: string): string => `这个会话干了 ${work}，等了 ${wait}`,
    titleSessionBlank: '这个会话几点在干，没有记录',
    titleSecret: (bot: string, n: number | null): string => (n === null ? bot : `${bot}，${n} 个会话`),
    where: '看到哪一层',
    unread: (n: number): string => `${n} 个回答没看`,
    unreadDot: '有回答还没看',
    chatOf: (bot: string): string => `${then(bot)}的聊天`,
    // Lines and what stands at them
    none: '没干活',
    lineOf: (bot: string, project: string, work: string, n: number): string => `${then(bot)}在 ${then(project)}：${work}，${n} 个会话`,
    burstSessions: (n: number, names: string[], more: boolean): string => `${n} 个会话${names.length ? `：${names.join('、')}${more ? '…' : ''}` : ''}`,
    given: (out: number, back: number, failed: number): string => `派出 ${out} 次，交回 ${back} 次${failed ? `，没做成 ${failed} 次` : ''}`,
    zoomTo: (from: string, to: string, work: string): string => `放大 ${from} 到 ${to}，干了 ${work}`,
    ownChat: '自己的聊天',
    withYou: '和你聊',
    withYouOf: (bot: string, work: string): string => `你和 ${bot} 聊：${work}`,
    youSaid: (n: number): string => `你说了 ${n} 次`,
    restOf: (n: number): string => `另有 ${n} 条`,
    restPlain: '另有别的',
    restSay: '机器人之间的、定时的',
    by: { mail: '机器人之间的信', schedule: '定时的', command: '命令', other: '没写明是谁发的', owner: '你' } satisfies Record<TurnBy, string>,
    byCount: (say: string, n: number | null, work: string): string => `${say}${n === null ? '' : ` ${n} 条`}，${work}`,
    privateSay: (n: number): string => `${n} 个会话，不画时段`,
    goneBot: '已删的机器人',
    goneProject: '已删的项目',
    startedAt: (agent: string, time: string): string => (agent ? `${then(agent)}${time} 开的` : `${time} 开的会话`),
    seeSession: (name: string, work: string, rounds: number): string => `看「${name}」：${work}，${rounds} 轮`,
    /** Of a session that was handed work, and whose agent gives no times. */
    blank: '几点在干，没有记录',
    notKnown: '不知道',
    // Cuts, gaps, estimates
    cutTitle: (from: string, to: string): string => `这段剪短了：${from} 到 ${to}`,
    notSeen: '没记到',
    notSeenFor: (time: string): string => `没记到 ${time}`,
    // At one moment
    atOnce: (n: number): string => (n > 1 ? `${n} 个会话同时在干活` : n ? '1 个会话在干活' : '没在干活'),
    stillRuns: '现在，还在跑',
    about: (time: string): string => `大约 ${time}`,
    scale: '时间刻度：+ 和 - 缩放，左右键移动，0 回到原样',
    // The key under it
    keyWork: '在干活',
    keyRuns: '在跑',
    keyWait: '等着',
    keyCutWait: '剪短的等待，写着真的多长',
    keyAbout: '空心：大约，按消息的时间估的',
    // What it does not know
    before: '这天是后来从 Orca 补的：当时已经删掉的会话不在里面',
    off: (names: string): string => `没读到${names}，所以少算了`,
    sources: { turns: '聊天的时间', terminals: '终端里 agent 的时间', dispatches: '派活', items: '等你的事' } satisfies Record<SourceName, string>,
    notKept: '现在不保留时间，这里是以前留下的',
    empty: '还没有记到时间',
    emptyHint: '会话做完一轮，几点到几点就出现在这里。',
    emptyOff: '没有在保留时间',
    emptyOffHint: '在右上角的设置里打开「会话的时间」，以后的就会留下来。',
    nothing: '这段时间没有干活',
    failed: '时间没有读出来',
    failedHint: '下一次读到新数据时会自己再试。',
    failedDay: '那一天没有读出来，请再试一次',
    sumsHint: '太早的日子只留每个机器人在每个项目里的总数，没有几点到几点',
    // What waits for the owner
    // The sentence on top. `long` and `title` come as they stand there, as HTML.
    waitedOn: (bot: string, long: string, title: string): string => `${then(bot)}等你 ${long} 了：「${title}」`,
    hadWaitedOn: (when: string, bot: string, long: string, title: string): string => `${when}，${then(bot)}已经等了你 ${long}：「${title}」`,
    /** For the two above, and this one. */
    dayOver: '这天结束时',
    atTime: (time: string): string => `${time} 的时候`,
    nothingThen: (when: string): string => `${when}，没有等你的事。`,
    onlyStops: (n: number): string => `没有等你的事，但有 ${n} 个会话停下等你。`,
    /** Only such as have no row. `n`: as HTML. */
    onlyCount: (n: string): string => `${n} 件等你。`,
    /** `isPartly`: others may have waited too, and nobody knows. */
    onlyCountThen: (when: string, n: string, isPartly: boolean): string => `${when}，${isPartly ? '至少' : ''}有 ${n} 件等你。`,
    noneNamedThen: (when: string): string => `${when}，有标题的事项里没有等你的。`,
    named: (n: number): string => `有标题的 ${n} 件`,
    itemsUnread: (n: Count): string => (n === '?' ? '等你的事没有读出来。' : `${num(n)} 件等你，标题没有读出来。`),
    fromBefore: (n: number, all: number, isToday: boolean): string => `${n === all ? `这 ${all} 件都是` : `${all} 件里有 ${n} 件是`}${isToday ? '今天' : '这天'}以前就在等的。`,
    hasMost: (bot: string, n: number): string => `${then(bot)}最多，${n} 件。`,
    headWaited: '等了',
    headThen: (time: string): string => `到 ${time}`,
    split: (early: number, late: number, isToday: boolean): string => [early && `${isToday ? '今天' : '这天'}以前的 ${early} 件`, late && `${isToday ? '今天' : '这天'}的 ${late} 件`].filter(Boolean).join('，'),
    answered: (n: number, isToday: boolean): string => `${isToday ? '今天' : ''}答了 ${n} 件`,
    median: (long: string): string => `中位数 ${long}`,
    closedByYou: (n: number): string => `你关掉 ${n} 件`,
    byBot: (n: number, isMore: boolean): string => `${isMore ? '另有 ' : ''}${n} 件机器人自己了结`,
    byNobody: (n: number, isMore: boolean): string => `${isMore ? '另有 ' : ''}${n} 件已了结`,
    overAt: { owner: (time: string): string => `${time} 答了`, closed: (time: string): string => `${time} 你关掉`, bot: (time: string): string => `${time} 机器人了结`, nobody: (time: string): string => `${time} 了结` },
    /** `isPart`: only some hours of the day are in view. */
    workIn: (projects: number, isPart: boolean): string => `${isPart ? '这段时间' : ''}在 ${projects} 个项目里`,
    ofWork: (work: string, isPart: boolean): string => `${isPart ? '这段时间' : ''}干了 ${work}`,
    did: (work: string, n: number): string => `${work} · ${n} 个会话`,
    last: (time: string): string => `最后 ${time}`,
    noWorkYet: (isToday: boolean): string => (isToday ? '今天没干活' : '没干活'),
    noWorkHere: '这段时间没干活',
    /** With the bots and their projects after it. */
    scantBots: (n: number, isPart: boolean): string => `${n} 个机器人${isPart ? '这段时间' : ''}在项目里不到 1 分`,
    /** With the projects after it. */
    scantLoose: (isPart: boolean): string => `${isPart ? '这段时间' : ''}没挂机器人的活不到 1 分`,
    inProject: (bot: string, project: string): string => `${then(bot)}在${and(project)}`,
    awayBots: (n: number): string => `${n} 个机器人这段时间没在项目里干活`,
    restBots: (n: number, isToday: boolean, isMore: boolean): string => `${isMore ? '还有 ' : ''}${n} 个机器人${isToday ? '今天' : ''}没在项目里干活`,
    chatted: (long: string): string => `聊天 ${long}`,
    didNothing: '没动静',
    smallOnes: (n: number): string => `还有 ${n} 个会话`,
    ofItems: (n: number): string => `等你的事里还有 ${n} 个会话`,
    forItem: (title: string): string => `为「${title}」`,
    nameless: '没有名字的会话',
    choose: '换一个机器人，或看全部',
    scaleHint: '滚轮缩放，按住 Shift 左右移动',
    keyItem: '等你',
    keyGap: '之后没干活',
    keyChat: '自己的聊天',
    keyNight: '没有活的几个小时，画窄了',
    /** What the sessions of an item did since it waits. */
    workSince: (work: string): string => `之后干了 ${work}`,
    noWorkSince: (when: string): string => `${then(when)}后没干活`,
    since: (from: string, long: string, open: boolean): string => `${from} 起，${open ? '已等' : '等了'} ${long}`,
    ignoredOne: (title: string): string => `「${title}」在这张图里忽略了`,
    ignoredSome: (n: number): string => `忽略了 ${n} 件`,
    ignore: '忽略',
    ignoreOne: (title: string): string => `忽略「${title}」`,
    isIgnored: '已忽略',
    restore: '恢复',
    restoreOne: (title: string): string => `恢复「${title}」`,
    ignoreHint: '忽略只改这张图，Orca 里的事项不变',
    noTitle: '不显示标题的事项',
    // In the sidebar
    sideIn: (when: string): string => `${when}在项目里`,
    sideWork: (when: string): string => `${when} 8–20 点在项目里`,
    sideMore: (n: number): string => `还有 ${n} 个会话，打开整页`,
    sideRest: (n: number): string => `另有 ${n} 条机器人之间的、定时的`,
    sideGiven: (out: number, back: number, failed: number): string => `派出 ${out}，交回 ${back}${failed ? `，没做成 ${failed}` : ''}`,
    // One session
    /** `shown`: the name as it stands there, as HTML. */
    sentBy: (bot: string, shown: string): string => `${shown}${then(bot).slice(bot.length)}派的`,
    sentEarlier: '更早就派了',
    sentByNobody: '没记录是谁开的',
    works: '干活',
    waitsFor: '等着',
    parts: (n: number): string => `${n} 段`,
    share: (percent: number): string => `占 ${percent}%`,
    againTimes: (n: number): string => `又派了 ${n} 次`,
    askedTimes: (n: number): string => `问了 ${n} 次`,
    notBack: '还没交回',
    inOneGo: '一次做完',
    out: '派来',
    again: '又派',
    back: '交回',
    failedOne: '没做成',
    asked: (after: string | null): string => (after === null ? '问了，还没回答' : `问，${after}后有回答`),
    closed: '关掉',
    waitedFor: (time: string): string => `等 ${time}`,
    round: (n: number): string => `第 ${n} 轮`,
    worked: (time: string): string => `干了 ${time}`,
    runsFor: (time: string): string => `在跑，已干 ${time}`,
    moreRounds: (n: number): string => `更早的 ${n} 轮`,
    saysOut: (time: string, bot: string | null): string => `${time}${bot ? ` ${then(bot)}` : ' '}派来`,
    saysAgain: (time: string, bot: string | null): string => `${time}${bot ? ` ${then(bot)}` : ' '}又派一次`,
    saysBegan: (time: string): string => `${time} 开始`,
    saysAsked: (time: string, after: string | null): string => `${time} 问了一次，${after === null ? '还没回答' : `${after}后有回答`}`,
    saysBack: (time: string): string => `${time} 交回`,
    saysFailed: (time: string): string => `${time} 没做成`,
    saysStopped: (time: string): string => `${time} 停下`,
    saysClosed: (time: string): string => `${time} 关掉`,
    meanwhile: (bot: string, n: number): string => `同一时间，${then(bot)}还有 ${n} 个会话`,
    otherDays: '别的日子的没画',
    alsoIn: (project: string): string => `这一天也在 ${project}`,
    goTo: '去这个会话',
    goneSession: '这个会话已经不在 Orca 里了，时间还留着'
  },

  // ---- From the worker ----
  /** `needs`: sessions that need the owner. They come first. */
  statusBar: (label: string, needs: Count, unseen: number): string =>
    [label, needs && `${num(needs)} 个停下等你`, unseen > 0 && `新开 ${unseen} 个`].filter(Boolean).join(' · '),
  /** English begins with the plugin's name, as Orca's lists show it. */
  statusBarTip: (_name: string, label: string, why?: string): string => (why ? `${label}：${why}` : `打开${and(label)}：哪个机器人在哪个项目里`),
  pageFailed: (label: string): string => `${then(label)}没有打开，请再试一次`,
  /** One that owns something and is not in Orca's list of bots, which could not be read in full. */
  unknownBot: '未知机器人'
}
export type Words = typeof zh
