// A day of long ago: only what each bot did in each project is left, without its hours.
import { esc } from '../parts.ts'
import { words } from '../words.ts'
import { face, secrets } from './all.ts'
import { notes, type Paint } from './pieces.ts'
import { boxOf, colour, heightOf } from './sheet.ts'

/** `bot`: only this one's. */
export function drawSums(paint: Paint, bot?: string | null): void {
  const { sheet, ctx, shown, isNarrow } = paint
  const { W } = sheet
  const names = new Map(shown.day.projects.map(({ key }) => [key, shown.projectLabel(key)]))
  const sums = shown.day.sums.filter((one) => (bot === undefined || one.bot === bot) && !shown.isSecret(shown.botLabel(one.bot)) && (one.project === null || names.get(one.project) !== null))
  const most = Math.max(1, ...sums.map(({ work }) => work))
  const BW = isNarrow ? 48 : 84
  const x0 = isNarrow ? 36 : 340
  const x1 = W - (isNarrow ? 0 : 130)
  sheet.add(`<p class="m" style="margin:0">${words.time.sumsHint}</p>`, { x: 0, y: 12, w: W })
  sheet.el('--queue', '0px')
  let y = isNarrow ? 60 : 52
  const projects = [...new Set(sums.map(({ project }) => project))].sort((p, q) => Number(p === null) - Number(q === null) || total(q) - total(p))
  function total(project: string | null): number {
    return sums.reduce((all, one) => all + (one.project === project ? one.work : 0), 0)
  }
  for (const project of projects) {
    const lines = sums.filter((one) => one.project === project).sort((p, q) => q.work - p.work)
    const name = project === null ? words.time.ownChat : (names.get(project) ?? words.time.goneProject)
    const box = project === null ? '' : boxOf(ctx, name, BW, false)
    const high = box ? heightOf(box) : 24
    const need = Math.max(isNarrow ? high + 6 + lines.length * 48 : lines.length * 46, high)
    if (box) sheet.add(`<span class="pic">${box}</span>`, { x: 0, y: isNarrow ? y : y + (need - high) / 2 })
    sheet.add(`<b style="font-size:15px">${esc(name)}</b>`, { x: box ? BW + 12 : 0, y: isNarrow ? y + high / 2 - 9 : y + need / 2 - 9, ...(isNarrow ? {} : { w: 280 - BW }) })
    lines.forEach((line, i) => {
      const ly = isNarrow ? y + high + 6 + i * 48 + 26 : y + need / 2 + (i - (lines.length - 1) / 2) * 46
      const label = shown.botLabel(line.bot)
      face(paint, label, line.bot, isNarrow ? 26 : 34, isNarrow ? 0 : 290, ly, name)
      sheet.add(`<span class="m" style="white-space:nowrap" aria-hidden="true">${esc(label)}</span>`, { x: x0, y: ly - 25 })
      const say = `${words.time.len(line.work)}${words.comma}${words.sessions(line.sessions)}`
      sheet.add(`<div class="bar" role="img" style="${colour(ctx, label)}" aria-label="${esc(`${label}${words.comma}${name}${words.colon}${say}`)}"></div>`, { x: x0, y: ly - 5, w: Math.max(8, ((x1 - x0) * line.work) / most) })
      sheet.add(`<span class="m" style="white-space:nowrap" aria-hidden="true"><b style="color:var(--ink)">${words.time.len(line.work)}</b>${words.comma}${words.sessions(line.sessions)}</span>`, { right: 0, y: isNarrow ? ly - 25 : ly - 8 })
    })
    y += need + 16
  }
  sheet.end(y, `<div class="tl-foot">${bot === undefined ? secrets(paint) : ''}</div><div class="tl-key">${notes(shown)}</div>`)
}
