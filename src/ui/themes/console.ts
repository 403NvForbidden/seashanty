// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* Theme: the dark console. Class names begin with ck-, selectors with .th-console. */
import type { ThemeParts } from '../drawing.ts'
import { agentName, avatarOf, botVar, esc, faceOf, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const R = '.th-console', ON = '.th-console:is([data-motion=on],[data-motion=on] *)';
const cvar = b => `--c:var(${botVar(b)})`;
const num = x => Array.isArray(x) ? x.length : +x || 0;
const f1 = v => +v.toFixed(1);
const LIVE = ['stop','fresh','run','watch'];
// One cell for each workspace: those that wait on top, then the working ones
const cells = (p, slots, live) => {
  const n = p.private ? 1 : Math.max(1, p.workspaces || 1), raw = p.private ? [] : Array.isArray(slots) ? slots : Array.isArray(live) ? live : Array(num(live)).fill('run');
  const a = raw.map(x => { const k = x && typeof x === 'object' ? x.kind || x.state : x; return k === 'stop' ? 'stop' : k === 'run' || k === 'fresh' ? 'run' : '' }).sort((x, y) => (y === 'stop') - (x === 'stop') || !!y - !!x);
  return Array.from({length: n}, (_, i) => a[i] || '');
};

/* ---------- Shapes ---------- */
const ln = (d, x = '', w = 1.6) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const BUBBLE = 'M5 2.8H19A2.6 2.6 0 0 1 21.6 5.4V14A2.6 2.6 0 0 1 19 16.6H11L6.6 20.2V16.6H5A2.6 2.6 0 0 1 2.4 14V5.4A2.6 2.6 0 0 1 5 2.8Z';
const EYE = 'M1.4 8C3 5 5.3 3.6 8 3.6S13 5 14.6 8C13 11 10.7 12.4 8 12.4S3 11 1.4 8Z';
const GHOST = 'M3 17V10A7 7 0 0 1 17 10V17C15.4 17 15.4 15.6 13.7 15.6S12 17 10 17S8 15.6 6.3 15.6S4.600 17 3 17Z';
const LOCK = '<rect x="-6" y="-2" width="12" height="9" rx="2"/><path d="M-3.5 -2V-5A3.5 3.500 0 0 1 3.5 -5V-2"/>';
const BRANCH = '<path d="M-7 -5V5M-7 3C-7 -1 7 3 7 -4"/><circle cx="-7" cy="-8" r="3"/><circle cx="-7" cy="8" r="3"/><circle cx="7" cy="-7" r="3"/>';
const MARKS = {
  claude: ln('M11.6 4.2A5.2 5.2 0 1 0 11.6 9.8') + '<circle cx="7.4" cy="7" r="1.6" fill="currentColor"/>',
  codex: ln('M4.6 2.6L1.4 7L4.6 11.4M9.4 2.6L12.6 7L9.4 11.4') + '<circle cx="7" cy="7" r="1.3" fill="currentColor"/>',
};
const PROMPT = ln('M4 3L8 7L4 11M9 11H12');
const mark = (agent, {size = 14} = {}) => `<svg class="ck-mark" width="${size}" height="${size}" viewBox="0 0 14 14" aria-hidden="true">${MARKS[agent] || PROMPT}</svg>`;

function icon(kind, {size = 20} = {}) {
  const open = `<svg class="ck-icon" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">`;
  if (kind === 'bot') return `${open}${ln(GHOST)}<circle cx="7.6" cy="9.6" r="1.2" fill="currentColor"/><circle cx="12.4" cy="9.6" r="1.2" fill="currentColor"/></svg>`;
  if (kind === 'workspace') return `${open}${ln('M10 2.500L17.500 6.200L10 9.900L2.500 6.200Z')}${ln('M2.500 10L10 13.700L17.500 10')}${ln('M2.500 13.800L10 17.500L17.500 13.800')}</svg>`;
  return `${open}<g transform="translate(-1.1 -.9) scale(.93)">${ln(BUBBLE)}${ln('M7 7L10 9.700L7 12.400M12.800 12.400H16.600')}</g></svg>`;
}

const art = b => { const src = faceOf(b); return src ? `<img class="ck-art" src="${src}" alt="">` : '' };
function avatar(b, {size = 40} = {}) {
  const line = size < 28 ? 1.5 : size < 60 ? 2 : size < 90 ? 3 : 4, gap = size < 32 ? 0 : size < 60 ? 1 : size < 90 ? 2 : 4;
  const s = `width:${size}px;height:${size}px;border-width:${line}px;padding:${gap}px`, k = Math.round(size * .5);
  if (b === LOOSE) return `<span class="ck-av ck-none" style="${s}"><svg width="${k}" height="${k}" viewBox="0 0 24 22" aria-hidden="true">${ln(BUBBLE, '', size > 60 ? 1.3 : 1.8)}</svg></span>`;
  const a = art(b);
  return `<span class="ck-av${a ? avatarOf(b)?.photo ? ' ck-photo' : '' : ' ck-noart'}" style="${s};${cvar(b)}">${a || (b === ME ? `<b style="font-size:${Math.round(size * .42)}px">${esc([...ME][0])}</b>` : icon('bot', {size: k}))}</span>`;
}

/* A project is a stack of boards, one for each workspace (at most 10 are drawn, and then the total is on the top one; when the top one waits it has only the two bars and no total, or it would read "N wait"). Blue = a session works there, red with two bars = one waits for you */
const HW = 38, HH = 16;
function rhomb(cx, cy, w, h) {
  const q = .16, V = [[cx - w, cy], [cx, cy - h], [cx + w, cy], [cx, cy + h]], m = (a, b) => `${f1(a[0] + (b[0] - a[0]) * q)} ${f1(a[1] + (b[1] - a[1]) * q)}`;
  return V.map((v, i) => `${i ? 'L' : 'M'}${m(v, V[(i + 3) % 4])}Q${f1(v[0])} ${f1(v[1])} ${m(v, V[(i + 1) % 4])}`).join('') + 'Z';
}
function box(project, {w = 84, live = 0, slots, name = false, ghost = false} = {}) {
  const p = project || {}, st = cells(p, slots, live), n = st.length, small = w <= 56;
  // The small icon has at most 4 thick boards
  const k = Math.min(n, small ? 4 : 10), g = small ? 13 : k > 7 ? 7.5 : 9.5, th = small ? 6 : 4;
  const sw = f1(Math.max(1.1, 84 / w * (small ? .95 : .8))), h = (k - 1) * g, y0 = HH + 2 + h, H = y0 + HH + th + 2, BARS = 'M-4 -6V6M4 -6V6';
  let o = '';
  for (let i = 0; i < k; i++) {
    const y = y0 - i * g, top = i === k - 1, cx = 42 + (small || k < 2 ? 0 : i % 2 ? 1.2 : -1.2), sl = st[k - 1 - i], l = !!sl;
    const at = t => `${f1(cx - HW + HW * t)} ${f1(y + HH * t + th / 2 + 1)}`;
    o += `<g class="ck-pl${l ? ' ck-lit' : ''}${sl === 'stop' ? ' ck-red' : ''}" style="--i:${i}"><path class="ck-side" d="${rhomb(cx, y + th, HW, HH)}"/><path class="ck-front" d="M${cx - HW + 5} ${y + 2.500}L${cx} ${y + HH}V${f1(y + HH + th - sw * .8)}L${cx - HW + 5} ${f1(y + th + 2.500 - sw * .8)}Z"/><path class="ck-face${top ? ' ck-top' : ''}" d="${rhomb(cx, y, HW, HH)}"/>`
      + (small && !l ? '' : `<path class="ck-led" d="M${at(.26)}L${at(l ? .56 : .4)}" stroke-width="${small ? 4 : 2.200}"/>`)
      + (!top ? '' : n > k && sl !== 'stop' ? `<text class="ck-n" x="${f1(cx)}" y="${f1(y + 4.4 * 84 / w)}" text-anchor="middle" font-size="${f1(12.5 * 84 / w)}">${n}</text>` : !small || p.private || sl === 'stop' ? `<g class="ck-glyph" transform="matrix(.92 .39 -.92 .39 ${cx} ${y}) scale(${small ? 1.25 : 1})" stroke-width="${sl === 'stop' ? 4 : small ? 2.6 : 1.9}">${p.private ? LOCK : sl === 'stop' ? `<path d="${BARS}"/>` : BRANCH}</g>` : '') + '</g>';
  }
  const fs = f1(12.5 * 84 / w), full = String(p.name || ''), wide = s => [...s].reduce((a, c) => a + (c > '⺀' ? 1 : .58), 0);
  let label = full; while (name && label.length > 2 && wide(label) * 12.5 > Math.max(w, 112)) label = label.slice(0, -1);
  const T = name ? fs * 1.5 : 0;
  return `<svg class="ck-box${ghost ? ' ck-ghost' : ''}" width="${w}" height="${Math.round((H + T) * w / 84)}" viewBox="0 0 84 ${f1(H + T)}" aria-hidden="true" style="--sw:${sw}">${n > k ? `<title>${words.workspaces(n)}</title>` : ''}${o}${name ? `<text x="42" y="${f1(H + fs)}" text-anchor="middle" font-size="${fs}">${esc(label === full ? full : label.trimEnd() + '…')}</text>` : ''}</svg>`;
}

/* A session is a terminal bubble with the agent's mark in it and the state at the bottom right. In any size that badge is at least 13px, clear without its colour */
function session(s, {size = 28} = {}) {
  const st = kindOf(s), small = size < 26, C = 'cx="24" cy="23.500"', disc = `<circle class="ck-disc" ${C} r="8"/>`, k = Math.max(1, 13.500 * 34 / size / 16), z = f1(Math.min(24, 35 - 8 * k)), zy = f1(z - .5);
  const at = (inner, q) => `<g transform="translate(${f1(24 - 8 * q)} ${f1(23.5 - 8 * q)}) scale(${q})">${inner}</g>`;
  const badge = {
    run: `${disc}<path class="ck-cut" d="M21.500 19.200L28.600 23.500L21.500 27.800Z"/>${small ? '' : `<g class="ck-spin"><path d="M24 13.700A9.800 9.800 0 0 1 33.800 23.500" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></g>`}`,
    stop: '<g class="ck-hand"><rect class="ck-disc" x="16" y="15.500" width="16" height="16" rx="3.500"/><path d="M21.300 19.700V27.300M26.700 19.700V27.300" stroke="var(--panel)" stroke-width="3" stroke-linecap="round"/></g>',
    watch: at(`${ln(EYE, '', 1.8)}<circle class="ck-pup" cx="8" cy="8" r="2.300" fill="currentColor"/>`, 1.1),
    fresh: `${disc}<path class="ck-cut" d="M24 17.200Q24.700 22.800 30.300 23.500Q24.700 24.200 24 29.800Q23.300 24.200 17.700 23.500Q23.300 22.800 24 17.200Z"/>`,
    unknown: `<circle ${C} r="7.200" fill="none" stroke="currentColor" stroke-width="1.700"/>${ASK}`,
    done: `<path class="ck-ok" d="M18.600 24L22.500 27.800L29.600 19.800" stroke-width="${small ? 3.200 : 2.600}"/>`,
  }[st];
  return `<svg class="ck-ses" data-kind="${st}" width="${size}" height="${size}" viewBox="0 0 34 34" aria-hidden="true"><g transform="translate(-1.500 -1.600) scale(1.320)"><path class="ck-bub" d="${BUBBLE}" stroke-width="${small ? 2 : 1.500}"/><g transform="translate(6.400 4.100) scale(.8)">${MARKS[s.agent] || PROMPT}</g></g><g transform="translate(${z} ${zy}) scale(${f1(k * 10) / 10}) translate(-24 -23.500)"><circle class="ck-gap" ${C} r="10"/>${badge}</g></svg>`;
}
const ASK = '<path d="M21.900 21.800A2.200 2.200 0 1 1 24.900 23.900Q24 24.300 24 25.300M24 27.500V27.600" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/>';
const PLAY = '<svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true"><path d="M1 .8L8.400 5L1 9.200Z" fill="currentColor"/></svg>', BAR2 = '<svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true"><path d="M1.700 1V9M6.300 1V9" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>';

// The dot is the same up, down, left and right, so it looks right although the shell does not turn it; only the page for one bot gives it a tail, where it turns with the line
const mote = () => '<g class="ck-mote"><circle r="8" opacity=".28"/><circle r="4.200"/></g>';
const tail = g => g?.querySelector?.('.ck-mote')?.insertAdjacentHTML('afterbegin', '<path d="M-12 0H0" stroke-width="3" opacity=".35"/><path d="M-7 0H0" stroke-width="4.500" opacity=".55"/>');

/* ---------- The page for one bot ---------- */
let last = '';
const isOpen = (ctx, k) => ctx.h.isOpen(k);
// Three numbers in the list: items waiting for the owner (amber), a session that needs him (red, two bars), works (blue, a play sign), and only those above zero
function nums(ctx, name) {
  const c = ctx.h.counts(name), neu = c.fresh ? 0 : c.unseen, all = name === LOOSE ? c.total : 0;
  const out = [[neu, 'ck-now', words.new(neu), words.opened(neu)], [c.needs, 'ck-need', c.needs, words.decide(c.needs)], [c.waiting, 'ck-stop', BAR2 + words.short(c.waiting), words.stopped(c.waiting)], [c.busy, 'ck-now', PLAY + words.short(c.busy), words.running(c.busy)], [all, 'ck-all', words.some(all), words.sessions(all)]].filter(x => x[0]);
  return {fresh: c.fresh, say: out.map(x => x[3]).join(words.comma), html: `<span class="ck-rt">${out.map(x => `<span class="${x[1]}" title="${x[3]}">${x[2]}</span>`).join('')}</span>`};
}
function railRow(ctx, name) {
  const q = nums(ctx, name);
  return `<button class="ck-bot${q.fresh ? ' ck-new' : ''}" data-bot="${esc(name)}" data-key="b-${esc(name)}" aria-current="${name === ctx.P.bot}" aria-label="${esc([name, q.fresh && words.state.fresh, q.say].filter(Boolean).join(words.comma))}">${avatar(name, {size: 30})}<span class="ck-bn" title="${esc(name)}">${esc(name)}</span>${q.html}</button>`;
}
// A start plays once: not again when drawn anew, folded or resized
const played = new Set();
const launchKey = s => s.id;

function render(root, ctx) {
  const {RAW, D, P} = ctx, name = P.bot, free = name === LOOSE, bot = RAW.bots.find(b => b.name === name), K = kindOf;
  const proj = n => RAW.projects.find(x => x.name === n) || {name: n, bots: []}, rank = p => { const i = (D.pOrder || []).indexOf(p); return i < 0 ? 99 : i };
  const es = (free ? D.loose : D.edges.filter(e => e.b === name));
  if (!free) es.sort((a, b) => rank(a.p) - rank(b.p));
  const locked = free ? D.locked || [] : [];
  const dense = es.length > 4, solo = es.length === 1, bw = dense ? 70 : solo ? 168 : 116, all = e => [...new Set([...(e.list || []), ...(e.unknown || []), ...(e.done || [])])];
  const mine = es.flatMap(all), news = mine.filter(s => K(s) === 'fresh'), fresh = !!news.length, count = k => mine.filter(s => K(s) === k).length;
  if (!D.ses.some(s => K(s) === 'fresh')) played.clear();
  const launch = ctx.motion && news.some(s => !played.has(launchKey(s))); news.forEach(s => played.add(launchKey(s)));
  const rail = `<nav class="ck-rail" aria-label="${words.pickBot}"><div class="ck-pair"><div class="ck-bot ck-me">${avatar(ME, {size: 30})}<span class="ck-bn">${esc(RAW.owner.name)}</span>${nums(ctx, ME).html}</div>${D.chief.map(n => railRow(ctx, n)).join('')}</div>${D.best.B.map(n => railRow(ctx, n)).join('')}${railRow(ctx, LOOSE)}${D.idle.length ? `<h2>${words.noProject}</h2>` : ''}${D.idle.map(n => railRow(ctx, n)).join('')}</nav>`;
  let i = 0;
  const leaf = (s, k) => { const st = K(s);
    return `<li><button class="ck-leaf${st === 'fresh' ? ' ck-fresh' : ''}" style="--i:${i++}" data-kind="${st}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(k + (s.id ?? s.name))}" title="${esc(ctx.h.tip(s))}">${session(s, {size: 34})}<span class="ck-nm">${esc(s.name)}</span><span class="ck-ln"><b>${words.state[st]}</b><span>${mark(s.agent, {size: 13})}<i>${esc(agentName(s.agent))}</i></span><span class="ck-ago">${words.ago(s.hours)}</span></span></button></li>` };
  const pile = (a, k, word, sign) => { if (!a.length) return ''; const open = isOpen(ctx, k), last = Math.min(...a.map(s => s.hours));
    return `<li><button class="ck-pile" style="--i:${i++}" data-old="${esc(k)}" data-key="old-${esc(k)}" aria-expanded="${open}"><svg class="ck-tick${sign ? '' : ' ck-unk'}" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9.200"/>${sign ? '<path d="M6.800 11.300L9.800 14.300L15.400 8"/>' : '<path d="M8.300 8.800A2.700 2.700 0 1 1 12 11.300Q11 11.800 11 12.900M11 15.700V15.800"/>'}</svg><span class="ck-nm">${words.folded(word, a.length)}</span><span class="ck-ago">${a.length > 1 ? words.latest : ''}${words.ago(last)}</span><svg class="ck-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">${ln('M4 2L8 6L4 10')}</svg></button>${open ? `<ul class="ck-old">${a.map(s => `<li><button data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(k + (s.id ?? s.name))}" title="${esc(ctx.h.tip(s))}"><span class="ck-nm">${esc(s.name)}</span>${mark(s.agent, {size: 13})}<span class="ck-ago">${words.ago(s.hours)}</span></button></li>`).join('')}</ul>` : ''}</li>` };
  const rows = es.map((e, j) => {
    const p = proj(e.p), k = name + '|' + e.p, a = all(e), live = a.filter(s => LIVE.includes(K(s))), of = q => a.filter(s => K(s) === q), others = p.private ? [] : (p.bots || []).filter(b => b !== name), total = ctx.h.totalOf(e.p);
    const body = live.map(s => leaf(s, k)).join('') + pile(of('unknown'), k + '|unknown', words.state.unknown, 0) + pile(of('done'), k, words.state.done, 1) || (e.thin ? '' : `<li class="ck-lock">${words.noSessions}</li>`);
    const chips = others.length ? `<div class="ck-also">${others.map(o => `<button data-bot="${esc(o)}" data-key="o-${esc(e.p + o)}" aria-label="${esc(words.alsoHere(o))}" title="${esc(words.alsoHere(o))}">${avatar(o, {size: 24})}${dense ? '' : `<span>${esc(o)}</span>`}</button>`).join('')}</div>` : '';
    return `<section class="ck-row${of('fresh').length ? ' ck-hot' : ''}${of('stop').length ? ' ck-stuck' : ''}${e.thin ? ' ck-thin' : ''}" style="--i:${j}" data-p="${esc(e.p)}"><div class="ck-proj" data-proj="${esc(e.p)}">${box(p, {w: bw, slots: ctx.h.slots(p.name, name)})}<div class="ck-txt"><h2 title="${esc(ctx.h.why(e))}">${esc(e.p)}</h2><div class="ck-meta">${e.thin ? `<span>${ctx.h.under(e)}</span>` : `<span>${words.workspaces(p.workspaces, 'i')}</span><span>${words.sessionsOf(e.n, total, 'i')}</span>`}${chips}</div></div></div><ul class="ck-list">${body}</ul></section>`;
  }).join('');
  const none = `<section class="ck-row ck-empty"><div class="ck-proj">${box({workspaces: 3}, {w: 168, ghost: true})}<div class="ck-txt"><h2>${words.noProjectYet}</h2><div class="ck-meta"><span>${words.willGrow}</span>${ctx.h.hang(name)}</div></div></div></section>`;
  // A private project stands apart from the tree: a lock, a name, a total
  const priv = locked.map(e => `<button class="ck-priv" data-key="p-${esc(e.p)}" data-proj="${esc(e.p)}"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><g transform="translate(8 9) scale(.86)">${LOCK}</g></svg><b>${esc(e.p)}</b><span>${words.sessions(e.n)}</span></button>`).join('');
  const enter = ctx.motion && !fresh && (ctx.enter ?? last !== name), keep = last === name && root.dataset.ckRail; last = name;
  const say = [bot?.needs_you ? `<em>${words.waiting(bot.needs_you)}</em>` : '', ctx.h.counts(name).waiting ? `<strong>${BAR2}${words.halted(ctx.h.counts(name).waiting)}</strong>` : ''].filter(Boolean).join('') || (free ? words.sessions(es.reduce((n, e) => n + e.n, 0)) : words.nothingWaits);
  root.innerHTML = `<div class="ck"><div class="ck-in${enter ? ' ck-enter' : ''}${launch ? ' ck-launch' : ''}${fresh ? ' ck-dim' : ''}${solo || !es.length ? ' ck-solo' : ''}${dense ? ' ck-dense' : ''}">${rail}<div class="ck-tree"><svg class="ck-wires" aria-hidden="true"></svg><div class="ck-heads"><span>${icon('bot')}${words.bots}</span><span>${icon('workspace')}${words.projects}</span><span>${icon('session')}${words.agentSessions}</span></div><div class="ck-body"><div class="ck-root${count('run') ? ' ck-busy' : ''}" data-bot="${esc(name)}" style="${cvar(name)}">${avatar(name, {size: 112})}<div class="ck-who"><b title="${esc(name)}">${esc(name)}</b><span>${say}</span></div></div><div class="ck-rows">${rows || none}</div></div>${priv}</div></div></div>`;
  const one = root.firstElementChild.firstElementChild, bar = one.firstElementChild, cur = bar.querySelector('[aria-current=true]');
  if (bar.scrollWidth > bar.clientWidth + 1 && cur) bar.scrollLeft = keep ? +keep - 1 : cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2;
  root.dataset.ckRail = bar.scrollLeft + 1; bar.addEventListener('scroll', () => { root.dataset.ckRail = bar.scrollLeft + 1 }, {passive: true});
  if (launch || enter) ctx.later(() => one.classList.remove('ck-launch', 'ck-enter'), 1500);
}
function elbow(x1, y1, tx, x2, y2, r) {
  const dy = y2 - y1; if (Math.abs(dy) < 1.5) return `M${f1(x1)} ${f1(y1)}H${f1(x2)}`;
  r = Math.min(r, Math.abs(dy) / 2, Math.abs(tx - x1), Math.abs(x2 - tx)); const s = Math.sign(dy);
  return `M${f1(x1)} ${f1(y1)}H${f1(tx - r)}Q${f1(tx)} ${f1(y1)} ${f1(tx)} ${f1(y1 + s * r)}V${f1(y2 - s * r)}Q${f1(tx)} ${f1(y2)} ${f1(tx + r)} ${f1(y2)}H${f1(x2)}`;
}
const drop = (x, y1, x2, y2, r) => `M${f1(x)} ${f1(y1)}V${f1(y2 - r)}Q${f1(x)} ${f1(y2)} ${f1(x + r)} ${f1(y2)}H${f1(x2)}`;

function wires(root, ctx) {
  const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const tree = $('.ck-tree'), svg = $('.ck-wires'), hub = $('.ck-root'); if (!tree) return;
  const at = el => { const o = tree.getBoundingClientRect(), r = el.getBoundingClientRect(); return {x: r.left - o.left, r: r.right - o.left, y: r.top - o.top, b: r.bottom - o.top, m: (r.top + r.bottom) / 2 - o.top} };
  const tall = getComputedStyle($('.ck-in')).getPropertyValue('--ck-tall').trim() === '1', rows = $$('.ck-row');
  hub.style.transform = '';
  const mids = rows.map(r => at($('.ck-box', r)).m), face = () => at($('.ck-av', hub));
  if (!tall && mids.length) { // The root is level with the middle; near to a project it is level with that, and the trunk is straight
    let y = (mids[0] + mids.at(-1)) / 2; const near = [...mids].sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0]; if (Math.abs(near - y) < 90) y = near;
    hub.style.transform = `translateY(${f1(y - face().m)}px)`;
  }
  // With the root in the middle, the picture must not cover the column's name
  const f = face(), x0 = tall ? (f.x + f.r) / 2 : f.r - 2, y0 = tall ? f.b - 2 : f.m, back = [], hv = [], over = [], red = [], loops = [];
  const T = (d, w, wait) => back.push(`<path class="ck-t" d="${d}" stroke-width="${w}" style="--w:${wait}s"/>`);
  if (!$('.ck-empty')) rows.forEach((row, ri) => {
    const bx0 = $('.ck-box', row), b = at(bx0), y = mids[ri], tx = at($('.ck-txt', row)), first = $('.ck-list', row);
    const px = b.x + (b.r - b.x) * .5, bx = tx.r + 6, lx = at(first).x, edge = (b.r - b.x) * 4 / 84;
    const trunk = tall ? drop(x0, y0, b.x + edge - 5, y, 14) : elbow(x0, y0, x0 + (at($('.ck-rows')).x - x0) * .5, b.x + edge - 5, y, 18), inR = b.r - edge + 4;
    if (row.classList.contains('ck-thin')) return T(trunk, ctx.h.THIN, 0);
    T(trunk, tall ? 4 : lines.trunk, 0);
    if (!tall) T(`M${f1(inR)} ${f1(y)}H${f1(bx)}`, lines.branch, .08);
    $$('.ck-leaf,.ck-pile', row).forEach(li => {
      const m0 = at(li).m, m = !tall && Math.abs(m0 - y) < 12 ? y : m0, st = li.dataset.kind;
      const twig = tall ? drop(px, b.b + 2, lx, m, 10) : elbow(bx, y, bx + (lx - bx) * .5, lx, m, lines.radius);
      // The bright line has gaps at the boards, like the trunk; the dot runs on the whole line
      const seg = trunk + (tall ? twig : `M${f1(inR)} ${f1(y)}H${f1(bx)}` + twig.replace(/^M[\d.-]+ [\d.-]+/, '')), full = trunk + (tall ? `H${f1(px)}V${f1(b.b + 2)}` + twig.replace(/^M[\d.-]+ [\d.-]+/, '') : twig.replace(/^M([\d.-]+) ([\d.-]+)/, 'H$1'));
      if (st !== 'fresh') T(twig, lines.twig, .16);
      hv.push(`<path class="ck-hv" data-k="${esc(li.dataset.key)}" d="${seg}"/>`);
      if (st === 'stop') red.push(`<path class="ck-red" d="${seg}"/>`);
      if (st === 'run' || st === 'fresh') { over.push(`<path class="ck-on${st === 'fresh' ? ' ck-once' : ''}" d="${seg}"/>`); loops.push({full, fr: st === 'fresh'}) }
    });
  });
  svg.innerHTML = `<g style="${cvar(ctx.P.bot)}"><g class="ck-cool">${back.join('')}</g>${hv.join('')}${over.join('')}${red.join('')}</g>`;
  // At most three dots on the lines at a time; a start runs once, when first drawn
  if (ctx.motion && ctx.travel) {
    const hot = $('.ck-launch') ? loops.filter(l => l.fr).slice(0, 3) : [];
    hot.forEach((l, n) => tail(ctx.travel(svg, l.full, {loop: false, dur: 800, delay: 150 + n * 120, rotate: 'auto', color: 'var(--ck-spark)'})));
    if (!$('.ck-dim')) loops.slice(0, 3 - hot.length).forEach((l, n) => tail(ctx.travel(svg, l.full, {loop: true, dur: 2800, delay: n * 930, rotate: 'auto', color: 'var(--ck-spark)'})));
  }
  const tell = e => { const t = e.target.closest?.('.ck-leaf,.ck-pile'), p = !t && e.target.closest?.('.ck-proj')?.closest('.ck-row'), on = e.type === 'pointerleave' || e.type === 'focusout' ? [] : t ? [t.dataset.key] : p ? $$('.ck-leaf,.ck-pile', p).map(x => x.dataset.key) : [];
    $$('.ck-hv', svg).forEach(x => x.classList.toggle('ck-see', on.includes(x.dataset.k))) };
  tree.onpointerover = tree.onpointerleave = tell; if (!tree.dataset.on) { tree.dataset.on = 1; tree.addEventListener('focusin', tell); tree.addEventListener('focusout', tell) }
}

const lines = {trunk: 6, branch: 4, twig: 2, radius: 12, ends: null};

/* ---------- Styles ---------- */
const css = `
${R}[data-mode=light]{color-scheme:light;
  --bg:oklch(97.2% .004 250);--panel:oklch(99.6% .002 250);--ink:oklch(24% .012 250);--muted:oklch(46% .014 250);--hair:oklch(87.5% .008 250);
  --stop:#d1242f;--run:oklch(50% .14 250);--wait:oklch(48% .105 70);--done:oklch(47% .1 152);--watch:oklch(42% .02 250);
  --bot-4:#b0589a;--bot-1:#7a55c7;--bot-2:#7d7413;--bot-3:#1f7d78;--bot-main:#b8582a;--bot-5:#b0584e;--bot-6:#7b61b0;--bot-7:#2c7276;--bot-none:#69717c;
  --ck-sel:oklch(93.4% .008 250);--ck-hover:oklch(95% .006 250);--ck-hair2:oklch(66% .014 250);--ck-steel:oklch(66% .02 250);--ck-mix:78%;
  --ck-run-soft:oklch(94.5% .028 245);--ck-stop-soft:#fff0f0;--ck-red:#ffdcdc;--ck-red2:#e58a90;--ck-spark:oklch(58% .18 250);
  --ck-top:oklch(98.5% .004 250);--ck-face:oklch(94.5% .007 250);--ck-front:oklch(84% .012 250);--ck-side:oklch(77% .014 250);--ck-line:oklch(50% .02 250);--ck-well:oklch(90.5% .012 250);
  --ck-lit:oklch(90% .05 245);--ck-lit2:oklch(72% .11 248);--ck-lift:0 1px 2px oklch(30% .02 250 / .08)}
${R}[data-mode=dark]{color-scheme:dark;
  --bg:oklch(17% .008 250);--panel:oklch(21.5% .009 250);--ink:oklch(95% .005 250);--muted:oklch(72% .01 250);--hair:oklch(31% .01 250);
  --stop:#ff6b6b;--run:oklch(77% .12 245);--wait:oklch(82% .15 80);--done:oklch(76% .12 150);--watch:oklch(84% .012 250);
  --bot-4:#d893c4;--bot-1:#a98bf0;--bot-2:#c3bb62;--bot-3:#4fb0a8;--bot-main:#e08a5a;--bot-5:#dd8a7e;--bot-6:#a78fd0;--bot-7:#5aa3a4;--bot-none:#8d96a2;
  --ck-sel:oklch(25.5% .012 250);--ck-hover:oklch(22.5% .01 250);--ck-hair2:oklch(51% .012 250);--ck-steel:oklch(56% .02 250);--ck-mix:74%;
  --ck-run-soft:oklch(26.5% .04 245);--ck-stop-soft:#3a2022;--ck-red:#64282c;--ck-red2:#4d2226;--ck-spark:oklch(90% .075 235);
  --ck-top:oklch(47% .022 250);--ck-face:oklch(35% .016 250);--ck-front:oklch(27% .013 250);--ck-side:oklch(22% .011 250);--ck-line:oklch(70% .018 250);--ck-well:oklch(28% .018 250);
  --ck-lit:oklch(45% .075 245);--ck-lit2:oklch(38% .07 245);--ck-lift:none}

/* Parts */
${R} .ck-icon,${R} .ck-mark,${R} .ck-ses,${R} .ck-box{display:block;flex:none}
${R} .ck-av{box-sizing:border-box;flex:none;display:grid;place-items:center;border:2px solid var(--c);border-radius:50%;background:var(--ck-well);color:var(--ink);overflow:hidden}
${R} .ck-art{display:block;width:100%;height:100%;border-radius:50%}
${R} .ck-av b{font-weight:600;line-height:1}
${R} .ck-none{border-color:var(--ck-hair2);color:var(--muted);background:none}
${R} .ck-noart{border-color:var(--ck-hair2)}
${R} .ck-box{overflow:visible}
${R} .ck-box path{stroke-linejoin:round}
${R} .ck-side{fill:var(--ck-side);stroke:var(--ck-line);stroke-width:var(--sw)}
${R} .ck-front{fill:var(--ck-front)}
${R} .ck-face{fill:var(--ck-face);stroke:var(--ck-line);stroke-width:var(--sw)}
${R} .ck-top{fill:var(--ck-top)}
${R} .ck-led{fill:none;stroke:var(--ck-line);stroke-linecap:round;opacity:.45}
${R} .ck-glyph{fill:none;stroke:var(--ck-line);stroke-linecap:round;stroke-linejoin:round}
${R} .ck-lit .ck-face{fill:var(--ck-lit);stroke:var(--run)}
${R} .ck-lit .ck-front,${R} .ck-lit .ck-side{fill:var(--ck-lit2)}
${R} .ck-lit .ck-side{stroke:var(--run)}
${R} .ck-lit .ck-led{stroke:var(--ck-spark);opacity:1}
${R} .ck-lit .ck-glyph{stroke:var(--run)}
${R} .ck-red .ck-face{fill:var(--ck-red);stroke:var(--stop)}
${R} .ck-red :is(.ck-front,.ck-side){fill:var(--ck-red2)}
${R} .ck-red :is(.ck-side,.ck-led,.ck-glyph){stroke:var(--stop)}
${R} .ck-box text{fill:var(--ink);font-weight:600}
${R} .ck-ghost{opacity:.6}
${R} .ck-ghost .ck-led,${R} .ck-ghost .ck-glyph,${R} .ck-ghost .ck-front{display:none}
${R} .ck-ghost .ck-face,${R} .ck-ghost .ck-side{fill:var(--bg)}
${R} .ck-ghost .ck-side{stroke:none}
${R} .ck-ses{color:var(--muted);overflow:visible}
${R} .ck-ses:is([data-kind=run],[data-kind=fresh]){color:var(--run)}
${R} .ck-ses[data-kind=stop]{color:var(--stop)}
${R} .ck-ses[data-kind=watch]{color:var(--watch)}
${R} .ck-bub{fill:var(--panel);stroke:currentColor;stroke-linejoin:round}
${R} .ck-gap,${R} .ck-cut{fill:var(--panel)}
${R} .ck-disc{fill:currentColor}
${R} .ck-ok{fill:none;stroke:var(--done);stroke-linecap:round;stroke-linejoin:round}
${R} .ck-mote{fill:var(--run);stroke:var(--run);stroke-linecap:round}
${R} .ck-mote circle{stroke:none}

/* The whole page */
${R} .ck{container-type:inline-size;width:100%;max-width:1180px;margin:0 auto;color:var(--ink);font:14px/20px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-variant-numeric:tabular-nums}
${R} .ck *{box-sizing:border-box}
${R} :where(.ck) :where(h2,ul,p){margin:0;padding:0;list-style:none}
${R} :where(.ck button){font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer}
${R} .ck button:focus-visible{outline:2px solid var(--run);outline-offset:2px}
${R} .ck-in{--h:clamp(540px,100vh - 144px,720px);display:grid;grid-template-columns:234px minmax(0,1fr);column-gap:20px;min-height:var(--h)}
${R} .ck-rail{display:flex;flex-direction:column;gap:2px;padding-right:12px;border-right:1px solid var(--hair)}
${R} .ck-rail h2{font-size:12px;line-height:16px;font-weight:400;color:var(--muted);padding:14px 8px 4px}
${R} .ck-bot{display:flex;align-items:center;gap:8px;width:100%;height:44px;border-radius:8px;color:var(--muted);font-size:13px}
${R} .ck button.ck-bot{padding:0 8px 0 6px;color:var(--muted)}
${R} .ck button.ck-bot:hover{background:var(--ck-hover);color:var(--ink)}
${R} .ck button.ck-bot[aria-current=true]{background:var(--ck-sel);color:var(--ink);font-weight:600}
${R} .ck button.ck-new{background:var(--ck-run-soft);color:var(--ink);font-weight:600}
${R} .ck-bn{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${R} .ck-rt{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:0 8px;max-width:78px;font-size:13px;line-height:17px;font-weight:600;white-space:nowrap}
${R} .ck-rt span{display:inline-flex;align-items:center;gap:3px}
${R} .ck-pair .ck-rt{justify-content:flex-start;max-width:none}
${R} .ck-all{color:var(--muted);font-size:12px;font-weight:400}${R} .ck-need{color:var(--wait)}${R} .ck-now{color:var(--run)}${R} .ck-stop{color:var(--stop)}
${R} .ck-pair{display:grid;grid-template-columns:88px minmax(0,1fr);gap:4px;padding-bottom:8px;margin-bottom:8px;border-bottom:1px solid var(--hair)}
${R} .ck-pair .ck-bot{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 7px;align-content:center;height:52px;color:var(--ink)}
${R} .ck .ck-pair button.ck-bot{padding:0 4px;color:var(--ink)}
${R} .ck-pair .ck-av{grid-row:1/3}
${R} .ck-pair .ck-me{padding-left:6px}
${R} .ck-pair .ck-bn{line-height:18px;align-self:end}

${R} .ck-tree{position:relative;display:flex;flex-direction:column;--root:132px;--g1:52px;--txt:144px;--g2:44px;--bx:116px;--leaf:52px}
${R} .ck-solo .ck-tree{--bx:168px;--txt:140px;--g1:44px;--leaf:60px}
${R} .ck-dense .ck-tree{--bx:70px;--txt:138px;--leaf:44px}
${R} .ck-wires{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
${R} .ck-heads{display:grid;grid-template-columns:var(--root) calc(var(--bx) + 14px + var(--txt)) minmax(0,1fr);column-gap:0;height:32px;align-items:center;font-size:13px;font-weight:600;color:var(--muted)}
${R} .ck-heads span{display:flex;align-items:center;gap:7px;white-space:nowrap}
${R} .ck-heads span:first-child{justify-content:center}
${R} .ck-heads span:nth-child(2){margin-left:var(--g1)}${R} .ck-heads span:nth-child(3){margin-left:calc(var(--g1) + var(--g2))}
${R} .ck-body{flex:1;display:grid;grid-template-columns:var(--root) minmax(0,1fr);column-gap:var(--g1);position:relative}
${R} .ck-root{align-self:start;display:flex;flex-direction:column;align-items:center;position:relative}
${R} .ck-root>.ck-av{min-width:var(--root);min-height:var(--root);max-width:var(--root);max-height:var(--root)}
${R} .ck-who{position:absolute;z-index:1;top:calc(100% + 10px);left:-10px;right:-10px;text-align:center}
${R} .ck-who b{font-size:18px;line-height:24px;font-weight:600;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word;padding:0 4px}
${R} .ck-who span{display:block;font-size:12px;line-height:18px;color:var(--muted)}
${R} .ck-who i{font-style:normal;display:inline-block}
${R} .ck-who em{font-style:normal;color:var(--wait)}
${R} .ck-who strong{color:var(--stop);font-weight:600;white-space:nowrap}${R} .ck-who strong svg{display:inline-block;margin-right:3px;vertical-align:-1px}${R} .ck-who em+strong{margin-left:8px}
${R} .ck-rows{display:flex;flex-direction:column;justify-content:center;gap:24px;padding:8px 0}
${R} .ck-in.ck-dense .ck-rows{gap:7px;padding:0}
${R} .ck-dense .ck-pile{min-height:38px}
${R} .ck-row{display:grid;grid-template-columns:calc(var(--bx) + 14px + var(--txt)) minmax(0,1fr);column-gap:var(--g2);align-items:center}
${R} .ck-proj{display:grid;grid-template-columns:var(--bx) var(--txt);column-gap:14px;align-items:center}
/* The name is above the line and the numbers below, equally high, so the line passes between them */
${R} .ck-txt{display:grid;grid-template-rows:1fr 1fr;grid-template-columns:minmax(0,1fr);align-self:center}
${R} .ck-txt h2{align-self:end;font-size:17px;line-height:22px;font-weight:600;padding-bottom:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${R} .ck-solo .ck-txt h2{font-size:20px;line-height:26px}
${R} .ck-meta{padding-top:7px;font-size:12px;line-height:18px;color:var(--muted)}
${R} .ck-meta>span{display:block;white-space:nowrap}
${R} .ck-meta i{font-style:normal;font-weight:600;color:var(--ink)}
${R} .ck-also{display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:4px}
${R} .ck-also button{display:inline-flex;align-items:center;gap:5px;min-height:26px;white-space:nowrap;border-radius:6px}
${R} .ck-also button:hover{color:var(--ink);text-decoration:underline;text-underline-offset:3px}
${R} .ck-dense .ck-txt h2{font-size:14px;line-height:18px;padding-bottom:5px}${R} .ck-dense .ck-meta{padding-top:5px;line-height:16px}
${R} .ck-dense .ck-also{position:absolute;display:none}

${R} .ck-list{display:grid;gap:8px;position:relative}
${R} .ck-leaf{position:relative;display:grid;grid-template-columns:34px minmax(0,1fr);grid-template-rows:auto auto;align-content:center;column-gap:10px;width:100%;min-height:var(--leaf);overflow:hidden}
${R} .ck button.ck-leaf{--s:var(--ck-hair2);--t:var(--muted);padding:4px 12px 4px 15px;border:1px solid var(--hair);border-radius:10px;background:var(--panel);box-shadow:var(--ck-lift)}
${R} .ck-leaf::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--s)}
${R} .ck button.ck-leaf:hover,${R} .ck button.ck-pile:hover{border-color:var(--ck-hair2);color:var(--ink)}
${R} .ck-leaf .ck-ses{grid-row:1/3;align-self:center}
${R} .ck-nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${R} .ck-leaf .ck-nm{font-size:15px;line-height:21px;font-weight:600}
${R} .ck-ln{display:flex;align-items:center;gap:8px;font-size:12px;line-height:17px;color:var(--muted);white-space:nowrap}
${R} .ck-ln b{font-weight:600;color:var(--t)}
${R} .ck-ln i{font-style:normal}
${R} .ck-ln span{display:inline-flex;align-items:center;gap:4px}
${R} .ck-ago{font-size:12px;color:var(--muted);white-space:nowrap}
${R} .ck-ln .ck-ago{margin-left:auto}
${R} .ck button.ck-leaf:is([data-kind=run],[data-kind=fresh]){--s:var(--run);--t:var(--run);background:var(--ck-run-soft);border-color:color-mix(in oklab,var(--run) 50%,var(--hair))}
${R} .ck button.ck-leaf[data-kind=stop]{--s:var(--stop);--t:var(--stop);background:var(--ck-stop-soft);border-color:color-mix(in oklab,var(--stop) 60%,var(--hair))}
${R} .ck button.ck-leaf[data-kind=watch]{--s:var(--watch);--t:var(--watch);border-color:var(--ck-hair2)}
/* A pile of done ones: two edges of paper behind */
${R} .ck-pile{position:relative;display:flex;align-items:center;gap:10px;width:100%;min-height:42px}
${R} .ck button.ck-pile{padding:0 14px 0 12px;border:1px solid var(--hair);border-radius:10px;background:var(--panel);color:var(--ink);margin-bottom:9px;box-shadow:0 7px 0 -4px var(--panel),0 7px 0 -3px var(--hair),0 14px 0 -8px var(--panel),0 14px 0 -7px var(--hair)}
${R} .ck-tick{flex:none;fill:none;stroke:var(--done);stroke-width:1.700;stroke-linecap:round;stroke-linejoin:round}
${R} .ck-tick circle{opacity:.4}${R} .ck-unk{stroke:var(--muted)}${R} .ck-unk circle{opacity:1}
${R} .ck-pile .ck-nm{flex:1;font-weight:500}
${R} .ck-solo .ck-pile .ck-nm{font-size:16px}${R} .ck-solo button.ck-pile{min-height:56px}
${R} .ck-chev{flex:none;color:var(--muted)}
${R} .ck-pile[aria-expanded=true] .ck-chev{transform:rotate(90deg)}
${R} .ck-old{margin:10px 0 0 22px;border-left:1px solid var(--ck-hair2);padding-left:6px}
${R} .ck-old button{display:flex;align-items:center;gap:10px;width:100%;height:28px;border-radius:6px;font-size:13px}
${R} .ck .ck-old button{padding:0 8px}
${R} .ck .ck-old button:hover{background:var(--ck-hover)}
${R} .ck-old .ck-nm{flex:1}${R} .ck-old .ck-mark{color:var(--muted)}
${R} .ck-old .ck-ago{min-width:66px;text-align:right}
${R} .ck-nil{display:grid;place-items:center;min-height:52px;border:1px solid var(--hair);border-radius:10px;font-size:13px;color:var(--muted)}
${R} .ck-lock{font-size:13px;color:var(--muted);padding-left:12px}
${R} .ck-priv{display:flex;align-items:center;gap:8px;align-self:flex-start;min-height:28px;margin:6px 0 0 calc(var(--root) + var(--g1));font-size:13px;color:var(--muted);white-space:nowrap}
${R} .ck-priv b{font-weight:600;color:var(--ink)}${R} .ck-priv svg{fill:none;stroke:currentColor;stroke-width:1.900;stroke-linecap:round;stroke-linejoin:round}

/* Lines: trunk 6, branch 4, twig 2 */
${R} .ck-wires path{fill:none;stroke-linecap:round;stroke-linejoin:round}
${R} .ck-t{stroke:color-mix(in oklab,var(--c) var(--ck-mix),var(--ck-steel))}
${R} .ck-on{stroke:var(--run);stroke-width:2.500}
${R} .ck-wires .ck-red{stroke:var(--stop);stroke-width:3}
${R} .ck-hv{stroke:var(--c);stroke-width:6;opacity:0}
${R} .ck-hv.ck-see{opacity:1}
${R} .ck-once{stroke-width:3.500}
${R} :not(.settle)>.ck> .ck-dim :is(.ck-cool,.ck-on:not(.ck-once)){opacity:.32}
${R} :not(.settle)>.ck> .ck-dim :is(.ck-row:not(.ck-hot,.ck-stuck) .ck-proj,.ck-leaf:not(.ck-fresh,[data-kind=stop]),.ck-pile){opacity:.42}

/* With the sidebar open (about 680) */
@container (max-width:859px){
${R} .ck-in{--h:clamp(480px,100vh - 208px,640px);display:flex;flex-direction:column;gap:6px}
${R} .ck-rail{flex-direction:row;gap:4px;padding:0 0 6px;border-right:0;border-bottom:1px solid var(--hair);overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--hair) transparent;overscroll-behavior-x:contain}
${R} .ck-rail h2{display:none}${R} .ck-pair{display:contents}
${R} .ck-rail .ck-bot,${R} .ck-pair .ck-bot{flex:none;display:grid;grid-template-columns:30px auto;grid-template-rows:17px 17px;align-content:center;gap:0 7px;width:auto;min-width:104px;height:48px;font-size:12px}
${R} .ck .ck-rail button.ck-bot,${R} .ck-pair .ck-me{padding:0 8px 0 4px}
${R} .ck-rail .ck-av{grid-row:1/3}
${R} .ck-rail .ck-bn{line-height:17px;max-width:150px}${R} .ck-rail .ck-bn:has(+.ck-rt:empty){grid-row:1/3;align-self:center}
${R} .ck-rail .ck-rt{flex-wrap:nowrap;justify-content:flex-start;max-width:none}${R} .ck-rail .ck-rt:empty{display:none}
${R} .ck button:focus-visible{outline-offset:-2px}
${R} .ck-tree{flex:1;--root:92px;--g1:28px;--bx:84px;--txt:124px;--g2:28px;--leaf:46px}
${R} .ck-heads{height:28px}${R} .ck-rows{gap:9px;padding:2px 0}
${R} .ck-also:has(button+button) button>span:not(.ck-av){display:none}
${R} .ck-who{left:0;right:0}
${R} .ck-solo .ck-tree{--root:104px;--bx:96px;--txt:128px;--g1:26px;--leaf:54px}
${R} .ck-dense .ck-tree{--bx:56px;--txt:124px}${R} .ck-in.ck-dense .ck-rows{gap:2px}${R} .ck-dense .ck-pile{min-height:34px}${R} .ck-dense .ck-txt h2{padding-bottom:3px}${R} .ck-dense .ck-meta{padding-top:3px;line-height:15px}
${R} .ck-tree .ck-box{width:100%;height:auto}
${R} .ck-proj{column-gap:10px}
${R} .ck-heads{grid-template-columns:var(--root) calc(var(--bx) + 10px + var(--txt)) minmax(0,1fr)}
${R} .ck-row{grid-template-columns:calc(var(--bx) + 10px + var(--txt)) minmax(0,1fr)}
${R} .ck-txt h2{font-size:15px}${R} .ck-solo .ck-txt h2{font-size:17px}
${R} .ck-who b{font-size:16px}
${R} .ck button.ck-leaf{padding:4px 10px 4px 12px;column-gap:9px}
${R} .ck button.ck-pile{padding:0 10px}
${R} .ck-ln{gap:8px}
${R} .ck-ln i{display:none}
}
/* Phone: upright, with the trunk on the left */
@container (max-width:559px){
${R} .ck-in{--ck-tall:1}
${R} .ck-heads{display:none}
${R} .ck-body{display:block;padding-top:6px}
${R} .ck-in .ck-tree{--root:64px;--bx:64px}
${R} .ck-root{flex-direction:row;gap:12px}${R} .ck-who{position:static;text-align:left}
${R} .ck-rows{padding:14px 0 0 52px;gap:26px}${R} .ck-in.ck-dense .ck-rows{padding:14px 0 0 52px;gap:20px}${R} .ck-root .ck-none svg{width:32px;height:32px}
${R} .ck-also:has(button+button) button>span:not(.ck-av){display:inline}
${R} .ck-thin .ck-meta>span{white-space:normal}${R} .ck-txt{grid-template-rows:auto auto}${R} .ck-txt h2{padding-bottom:0}${R} .ck-meta{padding-top:0}
${R} .ck-row{display:block}
${R} .ck-proj{grid-template-columns:var(--bx) minmax(0,1fr)}
${R} .ck-list{padding:12px 0 0;margin-left:52px}
${R} .ck .ck-old button{height:44px}${R} .ck button.ck-pile,${R} .ck-also button{min-height:44px}${R} .ck-priv{margin-left:52px;min-height:44px}
}

/* Motion: only there when it is on. What repeats uses only transform and opacity */
@keyframes ck-bob{50%{transform:translateY(-3px)}}
/* A picture that fills the frame would leave a gap in it */
@keyframes ck-swell{50%{transform:scale(1.05)}}
@keyframes ck-spin{to{transform:rotate(1turn)}}
@keyframes ck-look{0%,20%,100%{transform:translateX(-1.600px)}50%,70%{transform:translateX(1.600px)}}
@keyframes ck-wave{0%,80%,100%{transform:none}86%,94%{transform:translateY(-3px)}90%{transform:none}}
@keyframes ck-in{from{opacity:0;transform:translateX(-10px)}}
@keyframes ck-fade{from{opacity:0}}
@keyframes ck-pop{from{opacity:0;transform:scale(.86)}}
@keyframes ck-lift{40%{transform:translateY(calc(var(--i)*-2px))}}
@keyframes ck-nudge{25%{transform:translateX(-5px) rotate(-5deg)}60%{transform:translateX(8px) rotate(4deg)}}
${ON} .ck-ses[data-kind=run] .ck-spin{animation:ck-spin 1.800s linear infinite;transform-origin:24px 23.500px}
${ON} .ck-ses[data-kind=stop] .ck-hand{animation:ck-wave 4s ease-in-out infinite}
${ON} .ck-ses[data-kind=watch] .ck-pup{animation:ck-look 5s ease-in-out infinite}
${ON} .ck-busy .ck-art{animation:ck-bob 3.600s ease-in-out infinite}
${ON} .ck-busy .ck-photo .ck-art{animation-name:ck-swell}
/* Just started: once */
${ON} .ck-launch .ck-root .ck-av{animation:ck-nudge .5s cubic-bezier(.16,1,.3,1)}
${ON} .ck-launch .ck-once{animation:ck-fade .18s ease-out .15s backwards}
${ON} .ck-launch .ck-fresh{animation:ck-pop .36s cubic-bezier(.34,1.500,.5,1) .82s backwards;transform-origin:0 50%}
${ON} .ck-launch .ck-hot .ck-pl{animation:ck-lift .5s cubic-bezier(.16,1,.3,1) .42s}
/* Another bot: the lines come in within 180 ms */
${ON} .ck-enter .ck-proj{animation:ck-fade .24s ease-out calc(.06s + var(--i)*.04s) backwards}
${ON} .ck-enter :is(.ck-leaf:not(.ck-fresh),.ck-pile){animation:ck-in .26s cubic-bezier(.16,1,.3,1) calc(.14s + var(--i)*.03s) backwards}
${ON} .ck-enter .ck-wires path:not(.ck-hv){animation:ck-fade .18s ease-out var(--w,.16s) backwards}
${ON} :is(.ck-leaf,.ck-pile){transition:transform .2s cubic-bezier(.16,1,.3,1),opacity .4s}
${ON} :is(.ck-leaf,.ck-pile):hover{transform:translateX(3px)}
${ON} :is(.ck-cool,.ck-proj){transition:opacity .4s}
${ON} .ck-hv{transition:opacity .15s}
${ON} .ck-chev{transition:transform .2s}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
@media (min-width:900px) and (max-width:1030px){${R}:lang(en) .ck-tree{--root:118px;--g1:30px;--g2:26px;--txt:128px}${R}:lang(en) .ck-ln i{display:none}}
@media (max-width:350px){${R}:lang(en) .ck-ln{flex-wrap:wrap;gap:0 8px}${R}:lang(en) .ck-ln .ck-mark,${R}:lang(en) .ck-ln span:has(>svg){display:none}${R}:lang(en) .ck-ln .ck-ago{margin-left:0}${R}:lang(en) .ck-pile .ck-ago{display:none}}
`;

const drawing: ThemeParts = {id: 'console', css, icon, avatar, box, session, mark, mote, lines, single: {render, wires}};
export default drawing;
