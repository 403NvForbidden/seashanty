// The settings behind the gear: theme, layout, sidebar, motion, light or dark, language, hidden projects,
// and below them the two choices that start out unset: the main bot and the private projects.
import type { Language, Layout, Mode, Settings, Side } from '../protocol.ts'
import type { Snapshot } from '../types.ts'
import { DEEP_SEA, isDeepSea } from './deep-sea.ts'
import { all } from './dom.ts'
import type { ThemeParts } from './drawing.ts'
import { botName } from './graph.ts'
import { esc } from './parts.ts'
import { botColours } from './shell-css.ts'
import { words } from './words.ts'

type Points = readonly (readonly [number, number])[]
/** Small pictures: a circle is a bot, a box a project, a short line a session. */
const PICTURES: Record<Layout | Side, readonly [line: string, bots: Points, projects: Points]> = {
  wires: ['M8 7H14V5H22M8 14H14V13H22M8 21H14V22H22M32 5H38M32 13H38M32 22H38', [[5, 7], [5, 14], [5, 21]], [[22, 2], [22, 10], [22, 19]]],
  hub: ['M22 14L9 6M22 14L35 6M22 14L9 22M22 14L35 22', [[22, 14]], [[4, 3], [30, 3], [4, 19], [30, 19]]],
  topdown: ['M22 6V10M8 14V10H36V14M22 10V14M8 20V25M22 20V25M36 20V25', [[22, 5]], [[3, 14], [17, 14], [31, 14]]],
  metro: ['M3 6H16L24 14H41M3 22H16L24 14M3 14H41', [[4, 6], [4, 14], [4, 22]], [[20, 11], [33, 11]]],
  islands: ['M11 9L16 9M33 19L28 19M11 20L15 20', [[8, 9], [36, 19], [8, 20]], [[16, 6], [18, 16], [30, 5]]],
  tree: ['M19 6H34M19 14H34M19 23H34', [[12, 6], [12, 14]], [[7, 20]]],
  icons: ['M22 8L10 19M22 8L22 19M22 8L34 19', [[22, 7]], [[5, 18], [17, 18], [29, 18]]],
  line: ['M22 4V24', [[22, 5]], [[17, 11], [17, 20]]],
  timeline: ['M14 3V25M10 7H14M10 14H14M10 21H14M14 6V11M14 16V22', [[14, 4]], [[22, 6], [22, 16]]]
}
function picture(id: Layout | Side): string {
  const [line, bots, projects] = PICTURES[id]
  const boxes = projects.map(([x, y]) => `<rect x="${x}" y="${y}" width="10" height="6" rx="1.5" fill="var(--panel)" stroke="var(--ink)" stroke-width="1.4"/>`)
  const dots = bots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="var(--ink)"/>`)
  return `<svg width="44" height="28" viewBox="0 0 44 28" aria-hidden="true"><path d="${line}" fill="none" stroke="var(--muted)" stroke-width="1.5"/>${boxes.join('')}${dots.join('')}</svg>`
}

export interface GearState {
  settings: Settings
  /** What `motion: null` comes to on this computer. */
  motion: 'on' | 'off'
  dark: boolean
  snapshot: Snapshot | null
}

export interface Gear {
  /** Draws it again when it is open. */
  refresh(): void
  close(back?: boolean): void
  toggle(button: HTMLElement, more?: boolean): void
  isOpen(): boolean
  /** Before the times are switched off: whether those kept so far go too. `false` takes the question away. */
  askTimes(open: boolean): void
  readonly element: HTMLElement
  /** The button that opened it, or the one in view. */
  button(): HTMLElement | null
  /** Marks the buttons after a drawing. */
  mark(): void
  place(): void
}

/** `canChange`: see host.ts. */
export function createGear(themes: readonly ThemeParts[], canChange: boolean, state: () => GearState | null): Gear {
  const pop = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ov-pop', className: 'ov-pop', hidden: true }))
  pop.setAttribute('role', 'dialog')
  let opener: HTMLElement | null = null
  let more = false
  let asking = false

  const button = () =>
    opener?.isConnected
      ? opener
      : (all('button[data-set="open"],button[data-more]').find((one) => one.getClientRects().length > 0) ?? null)

  type Choice = readonly [value: string, label: string, picture?: string]
  const group = (title: string, key: string, now: string, choices: readonly Choice[]) =>
    `<div class="ov-g" role="group" aria-label="${title}"><h2>${title}</h2><div class="ov-${key}">${choices
      .map(([value, label, image = '']) => `<button data-set="${key}:${value}" data-key="set-${key}-${value}" aria-pressed="${value === now}">${image}<span>${label}</span></button>`)
      .join('')}</div></div>`
  const choices = <K extends string>(names: Record<K, string>, image?: (id: NoInfer<K>) => string): Choice[] =>
    (Object.keys(names) as K[]).map((id) => [id, names[id], image?.(id)])

  /** The themes, and Deep sea behind the one it is drawn in. */
  function looks(): Choice[] {
    const preview = '<span class="ov-pv" aria-hidden="true"></span>'
    return choices(words.themes, () => preview).flatMap((theme) => (theme[0] === 'sea' ? [theme, [DEEP_SEA, words.deepSea, preview] as const] : [theme]))
  }

  function times(settings: Settings): string {
    const ask = (['delete', 'leave', 'cancel'] as const).map((answer) => `<button data-times="${answer}" data-key="times-${answer}">${words.timesAnswers[answer]}</button>`)
    const question = `<div class="ov-q"><p>${words.timesAsk}</p>${ask.join('')}</div>`
    return group(words.times, 'times', settings.times, choices(words.timesChoices)).replace(/<\/div>$/, `${asking ? question : ''}</div>`)
  }

  function hiddenOnes(snapshot: Snapshot | null): string {
    const hidden = snapshot?.projects.filter((project) => project.hidden) ?? []
    if (!hidden.length) return ''
    const rows = hidden.map((project) => `<div class="ov-hid"><span>${esc(project.name)}</span><button data-show="${esc(project.key)}" data-key="show-${esc(project.key)}">${words.restore}</button></div>`)
    return `<div class="ov-g" role="group" aria-label="${words.hiddenProjects}"><h2>${words.hiddenProjects}</h2>${rows.join('')}</div>`
  }

  function unsetOnes({ settings, snapshot }: GearState): string {
    if (!snapshot) return ''
    const row = (attribute: string, value: string, label: string, on: boolean) =>
      `<button data-${attribute}="${esc(value)}" data-key="${attribute}-${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`
    const bots = snapshot.bots.map((bot) => row('main', bot.id, botName(bot), bot.id === settings.mainBot))
    // One that is gone from Orca stays in the list, so that it can be taken out.
    const known = new Set(snapshot.projects.map((project) => project.key))
    const projects = [...settings.privateProjects.filter(({ key }) => !known.has(key)), ...snapshot.projects]
    const chosen = new Set(settings.privateProjects.map(({ key }) => key))
    const list = (title: string, rows: string[]) =>
      `<div class="ov-g" role="group" aria-label="${title}"><h2>${title}</h2><div class="ov-list">${rows.join('')}</div></div>`
    return `<details class="ov-more-set"${more ? ' open' : ''}><summary data-key="more-set">${words.moreSettings}</summary>${list(words.mainBot, [row('main', '', words.mainBotNone, settings.mainBot === null), ...bots])}${list(words.privateOnes, projects.map(({ key, name }) => row('private', key, name, chosen.has(key))))}</details>`
  }

  function refresh(): void {
    const now = state()
    if (pop.hidden) return
    // Nothing can be read, so nothing may be named either.
    if (!now) return close(pop.contains(document.activeElement))
    const { settings, motion, dark, snapshot } = now
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.key
    const scroll = pop.scrollTop
    pop.setAttribute('aria-label', words.settings)
    const lists = all('.ov-list', pop).map((list) => list.scrollTop)
    pop.innerHTML = [
      group(words.theme, 'theme', isDeepSea(settings) ? DEEP_SEA : settings.theme, looks()),
      settings.view === 'timeline' ? '' : group(words.layout, 'layout', settings.layout, choices(words.layouts, picture)),
      canChange ? group(words.side, 'side', settings.side, choices(words.sides, picture)) : '',
      group(words.motion, 'motion', motion, choices(words.motions)),
      group(words.mode, 'mode', settings.mode, choices<Mode>(canChange ? words.modes : { ...words.modes, follow: words.followPlace })),
      group(words.language, 'language', settings.language ?? 'follow', choices<Language>(canChange ? words.languages : { ...words.languages, follow: words.followPlace })),
      canChange ? times(settings) : '',
      canChange ? hiddenOnes(snapshot) + unsetOnes(now) : ''
    ].join('')
    // Every theme draws its own preview, in a shadow root, so that their styles do not meet.
    for (const holder of all('.ov-pv', pop)) {
      const look = holder.closest('button')!.dataset.set!.slice('theme:'.length)
      const isDeep = look === DEEP_SEA
      const theme = themes.find((one) => one.id === (isDeep ? 'sea' : look))!
      // In the dark its box would be the one of Sea: what else it sets tells them apart.
      const box = isDeep ? picture('topdown') : theme.box({ name: '', workspaces: 3 }, { w: 44, live: 1, slots: ['run', '', ''], name: false })
      holder.attachShadow({ mode: 'open' }).innerHTML = `<style>${botColours}${theme.css}
.th-${theme.id}.pv{all:initial;display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:var(--bg);color:var(--ink)}.pv svg{max-width:44px;max-height:32px}*{animation:none!important;transition:none!important}</style><div class="th-${theme.id} pv" data-mode="${dark || isDeep ? 'dark' : 'light'}" data-motion="off">${box}</div>`
    }
    pop.querySelector('details')?.addEventListener('toggle', (event) => {
      more = (event.target as HTMLDetailsElement).open
      place()
    })
    for (const [i, list] of all('.ov-list', pop).entries()) list.scrollTop = lists[i] ?? 0
    pop.scrollTop = scroll
    if (focused) pop.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true })
    place()
  }

  function place(): void {
    const at = button()?.getBoundingClientRect()
    if (pop.hidden || !at) return
    pop.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - pop.offsetWidth - 8, at.right - pop.offsetWidth))}px`
    pop.style.top = `${Math.max(8, Math.min(innerHeight - pop.offsetHeight - 8, at.bottom + 6))}px`
  }

  function mark(): void {
    for (const one of all('button[data-set="open"]')) {
      one.setAttribute('aria-expanded', String(!pop.hidden))
      one.setAttribute('aria-haspopup', 'dialog')
    }
  }

  function close(back = false): void {
    if (pop.hidden) return
    pop.hidden = true
    asking = false
    pop.innerHTML = ''
    mark()
    if (back) button()?.focus({ preventScroll: true })
  }

  return {
    element: pop,
    refresh,
    close,
    mark,
    place,
    button,
    isOpen: () => !pop.hidden,
    askTimes(open) {
      asking = open
      refresh()
      pop.querySelector<HTMLElement>(open ? '[data-times=cancel]' : '[data-set^=times][aria-pressed=true]')?.focus({ preventScroll: true })
      if (open) pop.querySelector('.ov-q')?.scrollIntoView({ block: 'end' })
    },
    toggle(by, openMore = false) {
      if (!pop.hidden && !openMore) return close(true)
      if (!state()) return
      opener = by
      more ||= openMore
      pop.hidden = false
      refresh()
      ;(openMore ? pop.querySelector<HTMLElement>('summary') : pop.querySelector<HTMLElement>('[aria-pressed=true]'))?.focus()
      mark()
    }
  }
}
