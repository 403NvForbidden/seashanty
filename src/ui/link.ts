// The page's side of the contract in protocol.ts: says it is open, hears that something changed,
// asks for it, and catches up after it was hidden or the worker was gone.
import type { AvatarAnswer, ChangedWhat, Hello, Settings, SnapshotAnswer, StartsAnswer, Surface } from '../protocol.ts'
import type { Snapshot } from '../types.ts'
import type { Spoken } from './words.ts'

const HELLO_MS = 10_000
/** A worker that is starting again answers within seconds. */
const RETRY_MS = 2000
/** One failed answer may be a restart; two in a row are not. */
const FAILURES = 2
/** The worker reads every 10 s while a page is open: older than this, it is not reading. */
export const OLD_MS = 60_000
/** A start found longer ago than this keeps its mark, but is not lit any more. */
export const NEWS_MS = 30_000

/** What the pages use of `orca.plugin`. */
export type Plugin = Pick<typeof orca.plugin, 'request' | 'on'>

export interface Clock {
  now(): number
  later(run: () => void, ms: number): unknown
  cancel(timer: unknown): void
}

export interface News {
  /** Sessions to light as just started. */
  started: string[]
  /** The sidebar asked this page to go to a bot's view. */
  show?: { bot: string | null }
}

export interface Link {
  readonly snapshot: Snapshot | null
  readonly settings: Settings | null
  readonly lastViewed: Hello['lastViewed']
  /** Another map whenever the worker told them anew. */
  readonly avatars: ReadonlyMap<string, AvatarAnswer>
  /** Another one with every snapshot, also when the worker counts anew. */
  readonly version: string
  /** An uploaded picture as base64, or why there is none. Rejects when the worker does not answer. */
  upload(bot: string, code: string): Promise<{ png: string } | { missing: string }>
  /** The worker does not answer. */
  readonly lost: boolean
  /** It answers, but cannot read what it stored, so it hands out nothing. */
  readonly unreadable: boolean
  setVisible(visible: boolean): void
  /** Starts over with what is stored and cannot be read. Only after the owner confirmed. */
  reset(): Promise<void>
  /** Ask again at once, after something this page did. */
  refresh(): Promise<void>
  /** Has Orca read again, for a press. Resolves when what came of it is here. `false`: Orca did not answer. */
  renew(): Promise<boolean>
  change(patch: Partial<Settings>): Promise<void>
  close(): void
}

/** `locale`: the language of the place this page is in. The worker cannot ask for it. */
export function connect(plugin: Plugin, surface: Surface, onNews: (news: News) => void, clock: Clock, locale?: Spoken): Link {
  let snapshot: Snapshot | null = null
  let settings: Settings | null = null
  let lastViewed: Hello['lastViewed'] = null
  let avatars = new Map<string, AvatarAnswer>()
  /** They changed, and asking for them failed. */
  let avatarsDue = false
  let uploads: Promise<unknown> = Promise.resolve()
  /** Versions only compare within one run of the worker. */
  let run = ''
  let version = -1
  /** The last start this page knows of; `null` before the first answer. */
  let seen: number | null = null
  /** When it asked for them: a start it does not know was found after this. */
  let askedAt = -Infinity
  let failures = 0
  let unreadable = false
  let visible = false
  let closed = false
  let timer: unknown
  /** What has changed and is not asked for yet. */
  let wanted = new Set<ChangedWhat>()
  let loading: Promise<void> | null = null
  /** Counts the settings this page sent, so an older answer does not undo a newer press. */
  let settingsSent = 0

  const isLost = () => failures >= FAILURES
  const tell = (news: Partial<News> = {}) => {
    if (!closed) onNews({ started: [], ...news })
  }

  async function hello(): Promise<void> {
    clock.cancel(timer)
    const sent = settingsSent
    try {
      const answer = await plugin.request('hello', { surface, visible: true, ...(locale ? { locale } : {}) })
      const wasLost = isLost()
      failures = 0
      if (closed) return
      if ('unreadable' in answer) forget()
      else await heard(answer, sent, wasLost)
    } catch {
      failures++
      tell()
    }
    if (visible && !closed) {
      clock.cancel(timer)
      timer = clock.later(() => void hello(), failures ? RETRY_MS : HELLO_MS)
    }
  }

  /** What was drawn goes too: nobody knows now which projects are private. */
  function forget(): void {
    unreadable = true
    snapshot = settings = null
    version = -1
    tell()
  }

  async function heard(answer: Hello, sent: number, wasLost: boolean): Promise<void> {
    unreadable = false
    lastViewed = answer.lastViewed
    if (sent === settingsSent) settings = answer.settings
    if (answer.run !== run || answer.version !== version || wasLost) {
      wanted.add('snapshot').add('starts')
      // Another worker: what changed between the two, nobody has said.
      if (answer.run !== run) wanted.add('avatars')
      await load()
    } else {
      // Also without news: the page looks at the time again.
      tell()
    }
    if (answer.show) tell({ show: answer.show })
  }

  /** One at a time; what changes meanwhile is asked for right after. */
  function load(): Promise<void> {
    loading ??= (async () => {
      try {
        while (wanted.size && visible && !closed) {
          const now = wanted
          wanted = new Set()
          await fetch(now).catch((error: unknown) => {
            for (const what of now) wanted.add(what)
            throw error
          })
        }
      } finally {
        loading = null
      }
    })()
    return loading
  }

  async function fetch(what: ReadonlySet<ChangedWhat>): Promise<void> {
    if (what.has('settings') && !(what.has('snapshot') && settings === null)) {
      const sent = settingsSent
      const answer = await plugin.request('settings')
      if (sent === settingsSent) settings = answer
    }
    const after = seen ?? 0
    const now = clock.now()
    const [next, asked] = await Promise.allSettled([plugin.request('snapshot'), plugin.request('starts', { after })])
    if (next.status === 'rejected') throw next.reason
    if ('unreadable' in next.value) return forget()
    if (asked.status === 'rejected') throw asked.reason
    await take(next.value, asked.value, what, now)
  }

  async function take(next: SnapshotAnswer, starts: StartsAnswer, what: ReadonlySet<ChangedWhat>, now: number): Promise<void> {
    const ids = next.snapshot.bots.map((bot) => bot.id)
    const missing = what.has('avatars') || avatarsDue ? ids : ids.filter((id) => !avatars.has(id))
    if (missing.length) {
      // A picture is never worth waiting for twice: without one, the letter is drawn.
      const found = await plugin.request('avatars', { botIds: missing }).catch(() => null)
      avatarsDue = found === null
      if (found) {
        const known = new Map([...avatars, ...Object.entries(found)])
        avatars = new Map(ids.flatMap((id) => (known.has(id) ? [[id, known.get(id)!] as const] : [])))
      }
    }
    if (closed || (next.run === run && next.version < version)) return
    snapshot = next.snapshot
    run = next.run
    version = next.version
    const started = starts.events.map((event) => event.sessionKey).filter(isNews(snapshot, now))
    seen = starts.lastId
    askedAt = now
    tell({ started })
  }

  async function wholeUpload(bot: string, code: string): Promise<{ png: string } | { missing: string }> {
    let png = ''
    for (let part = 0, parts = 1; part < parts; part++) {
      const answer = await plugin.request('upload', { bot, code, part })
      if ('missing' in answer) return answer
      png += answer.png
      parts = answer.parts
    }
    return { png }
  }

  /**
   * Which starts were found less than 30 s ago. A start does not say when, so: all of them when
   * this page asked that recently, else those of the latest read, if that is recent itself.
   */
  function isNews({ projects, readAt }: Snapshot, now: number): (sessionKey: string) => boolean {
    if (now - askedAt < NEWS_MS) return () => true
    if (readAt === null || now - readAt >= NEWS_MS) return () => false
    const latest = new Set(
      projects.flatMap((project) =>
        project.private ? [] : project.active.filter((session) => session.justStarted).map((session) => session.key)
      )
    )
    return (sessionKey) => latest.has(sessionKey)
  }

  const stopChanged = plugin.on('changed', (change) => {
    // Without settings nothing else can be asked for; `hello` brings them.
    if (visible && (change.what.includes('show') || settings === null)) return void hello()
    for (const what of change.what) wanted.add(what)
    if (change.run !== run || change.version !== version) wanted.add('snapshot')
    // Hidden: `hello` compares the versions when the page is seen again.
    if (visible) load().catch(() => void hello())
  })

  return {
    get snapshot() {
      return snapshot
    },
    get settings() {
      return settings
    },
    get lastViewed() {
      return lastViewed
    },
    get avatars() {
      return avatars
    },
    get version() {
      return `${run} ${version}`
    },
    get lost() {
      return isLost()
    },
    get unreadable() {
      return unreadable
    },
    // One after the other: together they can be 20 MB.
    upload(bot, code) {
      const next = uploads.then(() => wholeUpload(bot, code))
      uploads = next.catch(() => {})
      return next
    },
    async reset() {
      await plugin.request('reset')
      // Whatever the version says: what is on screen was drawn without it.
      run = ''
      await hello()
    },
    setVisible(next) {
      if (closed || next === visible) return
      visible = next
      clock.cancel(timer)
      if (visible) void hello()
      else plugin.request('hello', { surface, visible: false }).catch(() => {})
    },
    async refresh() {
      wanted.add('snapshot').add('starts')
      await load()
    },
    async renew() {
      const isOk = await plugin.request('refresh').then(({ ok }) => ok, () => false)
      wanted.add('snapshot').add('starts')
      if (visible) await load().catch(() => undefined)
      return isOk
    },
    async change(patch) {
      const sent = ++settingsSent
      const before = settings
      if (settings) settings = { ...settings, ...patch }
      tell()
      try {
        const answer = await plugin.request('setSettings', { patch })
        if (sent === settingsSent) settings = answer
        tell()
      } catch (error) {
        if (sent === settingsSent) settings = before
        tell()
        throw error
      }
    },
    close() {
      if (visible) plugin.request('hello', { surface, visible: false }).catch(() => {})
      closed = true
      clock.cancel(timer)
      ;(stopChanged as { dispose?: () => void } | undefined)?.dispose?.()
    }
  }
}
