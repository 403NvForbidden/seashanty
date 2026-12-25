// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* Shelves: a project is a shelf with a cell for each workspace, a session a small dark square, and envelopes run along the lines. */
import type { ThemeParts } from '../drawing.ts'
import { agentName, botVar, esc, faceOf, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const T='.th-grid', ON='.th-grid[data-motion=on]', LOOP='.th-grid[data-motion=on]:not([data-live="0"])';
const r1=n=>Math.round(n*10)/10, clamp=(a,x,b)=>Math.max(a,Math.min(b,x));
const tint=n=>`--c:var(${botVar(n)})`;
const BARS='<svg class="sf-sign" width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.500 2v8M7.500 2v8" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>';
const PLAY='<svg class="sf-sign" width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M1.500 1.500v9l8-4.500Z" fill="currentColor"/></svg>';

/* ---------- Colours ---------- */
const css=`
${T}[data-mode=light]{
  --bg:#f3f5f8;--panel:#ffffff;--ink:#1c212a;--muted:#565e6b;--hover:#ebeef4;--hair:#ccd2db;
  --frame:#2a313d;--back:#d5dbe4;--deep:#bcc4d0;--bin:#f3f5f8;--binline:#8b95a4;--quiet:#7d8898;
  --run:#0d62c9;--stop:#d1242f;--wait:#8a5200;--done:#1c7f45;--watch:#3c4553;--err:#b3261e;
  --runback:#a9cdf8;--stopback:#f7c4c7;--tile:#2a313d;--mark:#ffffff;
  --bot-4:#a4508f;--bot-1:#5d48c2;--bot-3:#127568;--bot-2:#c22f66;--bot-main:#b0561d;
  --bot-5:#96544c;--bot-6:#77608f;--bot-7:#42707a;--bot-none:#67707e;
}
${T}[data-mode=dark]{
  --bg:#13161b;--panel:#1b1f26;--ink:#eef1f5;--muted:#a5adba;--hover:#222730;--hair:#39414d;
  --frame:#9aa5b5;--back:#272d37;--deep:#191d24;--bin:#4a5463;--binline:#8290a3;--quiet:#707b8b;
  --run:#6cb4ff;--stop:#ff6b6b;--wait:#f3b84a;--done:#5cc981;--watch:#d3d9e2;--err:#ff8f86;
  --runback:#1f5a9c;--stopback:#74282c;--tile:#e6eaf0;--mark:#13161b;
  --bot-4:#dd8cca;--bot-1:#a294fa;--bot-3:#45bdab;--bot-2:#f5779f;--bot-main:#ec9257;
  --bot-5:#d99a90;--bot-6:#bda6d6;--bot-7:#86b7c2;--bot-none:#a5adba;
}
/* ---------- Parts ---------- */
${T} .sf-av{display:block;box-sizing:border-box;border-radius:50%;border:var(--b,2.5px) solid var(--c);background:color-mix(in srgb,var(--c) 22%,var(--bg));--avatar-bg:transparent;overflow:hidden;flex:none}
${T} .sf-av.loose{border-color:var(--muted);background:none}
${T} .sf-av.me{border-color:var(--ink);background:none}
${T} .sf-box,${T} .sf-tile,${T} .sf-mark,${T} .sf-icon{display:block;flex:none}
${T} .sf-tile{overflow:visible}
${LOOP} .sf-spin{animation:sf-spin 1.6s linear infinite;transform-box:view-box;transform-origin:25px 25px}
${LOOP} .sf-tile.k-stop .sf-badge{animation:sf-nudge 4s cubic-bezier(.16,1,.3,1) infinite;transform-box:fill-box;transform-origin:center}
${LOOP} .sf-iris{animation:sf-look 5s ease-in-out infinite}
@keyframes sf-spin{to{transform:rotate(360deg)}}
@keyframes sf-nudge{0%,88%,100%{transform:none}92%{transform:translateY(-4px)}}
@keyframes sf-look{0%,20%,100%{transform:translateX(-1.4px)}45%,75%{transform:translateX(1.4px)}}
/* ---------- One bot ---------- */
${T} .sf-page{--ease:cubic-bezier(.16,1,.3,1);box-sizing:border-box;width:100%;display:flex;flex-direction:column;color:var(--ink);font:14px/20px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-variant-numeric:tabular-nums}
${T} .sf-page *{box-sizing:border-box}
${T} :where(.sf-page) :where(h1,h2,p,ul){margin:0;padding:0;list-style:none}
${T} :where(.sf-page) button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer}
${T} .sf-page button:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:6px}
${T} :is(.k-run,.k-fresh){color:var(--run)}${T} .k-stop{color:var(--stop)}${T} .k-unknown{color:var(--muted)}${T} .k-watch{color:var(--watch)}${T} .k-done{color:var(--done)}
${T} .sf-stage{position:relative;flex:1 0 auto;display:grid;grid-template-columns:230px minmax(0,1fr);column-gap:28px}
${T} .sf-wires{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
${T} .sf-wires path{fill:none}
${T} .sf-wires .trunk{stroke:var(--frame);stroke-width:12;stroke-linecap:round}
${T} .sf-wires .branch{stroke:var(--frame);stroke-width:7}
${T} .sf-wires .twig{stroke:var(--frame);stroke-width:4}
${T} .sf-wires :is(.k-done,.k-unknown){stroke:var(--quiet);stroke-width:3.5}
${T} .sf-wires .twig:is(.k-run,.k-fresh){stroke:var(--run);stroke-width:5}
${T} .sf-wires .twig.k-fresh{stroke-width:7}
${T} .sf-wires .twig.k-stop{stroke:var(--stop);stroke-width:5}
${T} .sf-wires .flow{stroke:var(--run);stroke-width:8}
${T} .sf-wires .twig.up{stroke-width:7}
/* The list of bots */
${T} .sf-rail{position:relative;align-self:start}
${T} .sf-pair{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:10px}
${T} .sf-bot{width:100%;height:42px;padding:0 8px;border-radius:8px;display:flex;align-items:center;gap:8px;color:var(--muted);min-width:0}
${T} .sf-bot .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
${T} .sf-bot .r{display:flex;gap:0 8px;font-size:12px;line-height:16px;white-space:nowrap;align-items:center;font-weight:600}
${T} .sf-bot .r>span{display:inline-flex;align-items:center;gap:3px;flex:none}
${T} .sf-bot .need{color:var(--wait)}${T} .sf-bot .cnt{font-weight:400;color:var(--muted)}${T} .sf-bot .r u{text-decoration:none;font-weight:400;margin-left:-1px}
${T} .sf-pair .need:not(:last-child) u,${T} .sf-bot.fresh .need u{display:none}
${T} .sf-sign{display:block;flex:none}
${T} button.sf-bot:hover{background:var(--hover);color:var(--ink)}
${T} .sf-bot[aria-current=true]{background:var(--hover);color:var(--ink);font-weight:700}
${T} .sf-bot[aria-current=true] .sf-av{--b:4px}
${T} .sf-bot.fresh{color:var(--ink);font-weight:700;background:color-mix(in srgb,var(--run) 12%,var(--bg))}
${T} .sf-pair .sf-bot{height:46px;padding:0 4px;gap:7px;color:var(--ink);font-weight:600}
${T} .sf-two{display:flex;flex-direction:column;min-width:0;line-height:18px}
${T} .sf-grp{font-size:12px;line-height:16px;color:var(--muted);padding:12px 8px 4px}
${T} .sf-tag{background:var(--run);color:var(--bg);font-size:12px;line-height:16px;font-weight:600;padding:0 5px;border-radius:4px;white-space:nowrap}
${T} .sf-new{border:1px solid var(--run);color:var(--run);font-size:12px;line-height:14px;font-weight:600;padding:0 4px;border-radius:4px}
/* The tree */
${T} .sf-main{position:relative;display:flex;flex-direction:column;min-width:0;--root:128px;--box:188px;--g1:68px;--g2:80px}
${T} .sf-heads,${T} .sf-unit{display:grid;grid-template-columns:var(--box) minmax(0,1fr);column-gap:var(--g2)}
${T} .sf-heads{margin-left:calc(var(--root) + var(--g1));position:relative;margin-bottom:10px}
${T} .sf-head{display:flex;align-items:center;gap:8px;height:28px;font-size:14px;line-height:20px;font-weight:600;white-space:nowrap}
${T} .sf-heads .sf-head:first-child{position:absolute;left:calc(-1*(var(--root) + var(--g1)));top:0}
${T} .sf-body{flex:1;display:grid;grid-template-columns:var(--root) minmax(0,1fr);column-gap:var(--g1)}
${T} .sf-rootcol{position:relative}
${T} .sf-root{position:absolute;left:0;top:0;width:var(--root);text-align:center}
${T} .sf-root .sf-av{margin:0 auto}
${T} .sf-root b{display:block;font-size:18px;line-height:24px;margin:8px -24px 0;white-space:nowrap}
${T} .sf-root .need{font-size:13px;line-height:18px;color:var(--wait)}
${T} .sf-rows{display:flex;flex-direction:column;justify-content:space-evenly;gap:22px}
${T} .sf-unit{align-items:start}
${T} .sf-name{display:block;font-size:16px;line-height:22px;font-weight:700;margin-bottom:5px;white-space:nowrap}
${T} .sf-meta{font-size:12px;line-height:18px;color:var(--muted);margin-top:6px;white-space:nowrap}
${T} .sf-meta b{color:var(--ink);font-weight:600}
${T} .sf-page .sf-link{display:inline-block;min-height:24px;line-height:24px;padding:0 4px;margin:-3px -4px}
${T} .sf-link{color:var(--muted);text-decoration:underline;text-decoration-color:var(--hair);text-underline-offset:3px}
${T} .sf-page .sf-link{color:var(--muted)}
${T} .sf-page .sf-link:hover{color:var(--ink);text-decoration-color:currentColor}
${T} .sf-leaves{display:flex;flex-direction:column;gap:6px;min-width:0}
${T} .sf-leaf{display:flex;align-items:center;gap:14px;min-height:50px;width:100%;min-width:0}
${T} .sf-ico{width:36px;flex:none;display:grid;place-items:center}
${T} .sf-txt{min-width:0;flex:1;display:block}
${T} .sf-txt .nm{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;line-height:22px;font-weight:600}
${T} .sf-leaf:hover .nm,${T} .sf-old button:hover .nm{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
${T} .sf-txt .ln{display:flex;align-items:center;gap:0 12px;font-size:12px;line-height:18px;color:var(--muted);white-space:nowrap}
${T} .sf-txt .ln b{font-weight:600}
${T} .sf-fold .nm{font-weight:500;color:var(--muted)}
${T} .sf-fold .nm b{color:var(--ink);font-weight:600}
${T} .sf-fold:hover .nm{text-decoration:none;color:var(--ink)}
${T} .sf-chev{display:inline-block;margin-left:8px;vertical-align:-1px}
${T} .sf-fold[aria-expanded=true] .sf-chev{transform:rotate(180deg)}
${T} .sf-old{margin-left:18px;border-left:3px solid var(--quiet);padding:0 0 0 24px}
${T} .sf-old button{display:flex;align-items:center;gap:10px;width:100%;min-height:30px;min-width:0}
${T} .sf-old .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${T} .sf-old .ago{font-size:12px;color:var(--muted);white-space:nowrap}
${T} .sf-page .sf-priv{align-self:flex-start;display:inline-flex;align-items:center;gap:7px;min-height:24px;margin-top:8px;font-size:12px;line-height:18px;color:var(--muted)}
${T} .sf-priv b{color:var(--ink);font-weight:600}
${T} .sf-none{color:var(--muted);line-height:22px;margin-top:12px}
/* Only one project: the tree is larger and in the middle */
${T} .solo .sf-main{--root:148px;--box:228px;--g1:72px;--g2:72px}
${T} .solo .sf-body{flex:none;margin-block:auto;padding-bottom:40px}
${T} .solo .sf-heads{margin-bottom:24px}
${T} .solo .sf-name{font-size:20px;line-height:28px;margin-bottom:8px}
${T} .solo .sf-root b{font-size:20px;line-height:28px}
${T} .solo .sf-meta{font-size:13px;line-height:20px;margin-top:10px}
${T} .solo .sf-ico{width:44px}
${T} .solo .sf-txt .nm{font-size:17px;line-height:24px}
${T} .solo .sf-txt .ln{font-size:13px;line-height:20px}
${T} .solo .sf-old{margin-left:22px}
/* Many projects: smaller shelves, with the name on the right */
${T} .dense .sf-main{--box:252px;--g2:40px;--g1:52px}
${T} .dense .sf-rows{gap:10px}
${T} .dense .sf-cell{display:grid;grid-template-columns:92px minmax(0,1fr);column-gap:14px;align-items:center}
${T} .dense .sf-cell .sf-box{grid-row:1/3}
${T} .dense .sf-name{align-self:end;margin:0;font-size:15px;line-height:20px;grid-column:2;grid-row:1;justify-self:start}
${T} .dense .sf-meta{align-self:start;margin:0;grid-column:2;grid-row:2;justify-self:start}
${T} .dense .sf-leaf{min-height:42px}
${T} .dense .sf-leaves{gap:0}
/* Middle width (the sidebar is open beside it): the list becomes two rows on top */
${T} .m-mid .sf-stage,${T} .m-small .sf-stage{grid-template-columns:minmax(0,1fr);row-gap:10px;grid-template-rows:auto 1fr}
${T} .m-mid .sf-rail,${T} .m-small .sf-rail{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px 4px;align-self:start;padding-bottom:10px;border-bottom:1px solid var(--hair)}
${T} :is(.m-mid,.m-small) .sf-pair{display:contents}
${T} :is(.m-mid,.m-small) .sf-grp{display:none}
${T} .m-mid .sf-rail .sf-bot{height:40px;padding:0 4px;gap:7px;font-size:13px}
${T} .m-mid .sf-main{--root:92px;--box:150px;--g1:48px;--g2:56px}
${T} .m-mid.solo .sf-main{--root:104px;--box:176px;--g1:52px;--g2:52px}
${T} .m-mid .sf-rows{gap:12px}
${T} .m-mid .sf-leaf{min-height:46px}
${T} .m-mid .sf-name{margin-bottom:3px}
${T} .m-mid .sf-meta{margin-top:4px}
${T} .m-mid .sf-heads{margin-bottom:4px}
${T} .m-mid .sf-root b{font-size:16px}
${T} .m-mid.dense .sf-main{--box:226px;--g2:32px;--g1:36px}
${T} .m-mid.dense .sf-rows{gap:3px}
${T} .m-mid.dense .sf-leaf{min-height:38px}
${T} .m-mid.dense :is(.sf-name,.sf-meta){margin:0}
${T} .m-mid.dense .sf-cell{grid-template-columns:76px minmax(0,1fr);column-gap:10px}
${T} .m-mid .sf-rail{grid-template-columns:repeat(5,minmax(104px,auto));justify-content:space-between;overflow-x:auto}
${T} .m-mid .sf-bot .r{gap:0 6px}${T} .m-mid .sf-bot .need:not(:last-child) u{display:none}
/* Phone: upright */
${T} .m-small .sf-rail{display:flex;gap:4px;overflow-x:auto}
${T} .m-small .sf-rail .sf-bot{width:auto;min-width:104px;height:48px;flex:none;padding:0 6px}
${T} .m-small .sf-main{--root:64px;padding:0!important}
${T} .m-small .sf-heads{display:none}
${T} .m-small .sf-body{display:block}
${T} .m-small .sf-root{position:relative;width:auto;display:grid;grid-template-columns:64px 1fr;column-gap:14px;text-align:left;align-content:center;margin-bottom:22px}
${T} .m-small .sf-root .sf-av{grid-row:1/3;margin:0}
${T} .m-small .sf-root b{margin:0;align-self:end}
${T} .m-small .sf-root b:last-child{grid-row:1/3;align-self:center}
${T} .m-small .sf-rows{gap:26px}
${T} .m-small .sf-unit{display:block;padding-left:62px}
${T} .m-small .sf-leaves{margin-top:10px;padding-left:32px}
${T} .m-small .sf-meta{padding-left:24px}
${T} .m-small .sf-none{margin-left:62px}
${T} .m-small :is(.sf-old button,.sf-priv){min-height:44px}
${T} .m-small .sf-link{min-height:44px;line-height:44px;margin:-10px -4px;padding:0 6px}
${T} .m-small .sf-bot .r{gap:0 6px}${T} .m-small .sf-bot .need:not(:last-child) u{display:none}
/* Just started: the rest fades (words only turn grey and can still be read) */
${T} :not(.settle)>.dim .sf-unit:not(.hot,.has-stop) .sf-box,${T} :not(.settle)>.dim .sf-leaf:not(.fresh,.is-stop) .sf-ico{opacity:.35}
${T} :not(.settle)>.dim .sf-unit:not(.hot,.has-stop) .sf-name,${T} :not(.settle)>.dim .sf-leaf:not(.fresh,.is-stop) :is(.nm,.nm b,.ln b){color:var(--muted);font-weight:400}
${T} :not(.settle)>.dim .sf-wires .cool{opacity:.25}
/* What runs once, and transitions: none of it when motion is off */
${ON} :is(.sf-wires .cool,.sf-box,.sf-ico){transition:opacity .5s ease-out}
${ON} .sf-ico>svg{transition:transform .2s cubic-bezier(.16,1,.3,1)}
${ON} .sf-leaf:hover .sf-ico>svg{transform:translateY(-2px)}
${ON} .sf-chev{transition:transform .2s cubic-bezier(.16,1,.3,1)}
${LOOP} .busy .sf-root .sf-av{animation:sf-breathe 2.8s ease-in-out infinite}
@keyframes sf-breathe{50%{transform:translateY(-3px)}}
${ON} :not(.settle)>.lit .sf-root .sf-av{animation:sf-send .5s cubic-bezier(.16,1,.3,1)}
@keyframes sf-send{35%{transform:translateX(9px) rotate(4deg)}}
${ON} :not(.settle)>.lit .sf-leaf.fresh .sf-ico{animation:sf-pop .4s cubic-bezier(.34,1.56,.64,1) 1s backwards}
${ON} :not(.settle)>.lit .sf-leaf.fresh .sf-txt{animation:sf-fade .25s linear 1.05s backwards}
@keyframes sf-pop{from{transform:scale(0)}}
@keyframes sf-fade{from{opacity:0}}
${ON} .enter .draw1{animation:sf-fade .18s linear backwards}
${ON} .enter .twig.draw1{animation-delay:.15s}
${ON} .enter .sf-root{animation:sf-fade .15s linear backwards}
${ON} .enter .sf-cell{animation:sf-rise .3s cubic-bezier(.16,1,.3,1) .12s backwards}
${ON} .enter .sf-leaf{animation:sf-rise .3s cubic-bezier(.16,1,.3,1) calc(.28s + var(--i)*14ms) backwards}
@keyframes sf-rise{from{opacity:0;transform:translateX(-10px)}}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
${T}:lang(en) .sf-bot .r u{margin-left:.28em}
${T}:lang(en) .sf-pair .need u{display:none}
${T}:lang(en) .m-mid .sf-root b{margin-inline:-14px;white-space:normal}
${T}:lang(en) .m-mid .sf-bot .cnt u{display:none}
${T}:lang(en) .m-mid .sf-name{max-width:var(--box);overflow:hidden;text-overflow:ellipsis}
@media (max-width:430px){${T}:lang(en) .m-small .sf-meta{white-space:normal}}
@media (max-width:350px){${T}:lang(en) .sf-txt .ln>span:nth-last-child(2):not(.sf-tag){display:none}}
`;

/* ---------- Parts ---------- */
function avatar(n,{size=32}={}){
  const b=r1(clamp(2,size*.052,7)), at=(c,vb,inner,label)=>`<svg class="sf-av ${c}" style="${tint(n)};--b:${b}px" width="${size}" height="${size}" viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
  if(n===ME) return at('me','0 0 27 27',`<circle cx="13.5" cy="10" r="4.5" fill="var(--ink)"/><path d="M5 22c1.200-4.600 4.400-6.500 8.500-6.500S20.800 17.400 22 22a12 12 0 0 1-17 0Z" fill="var(--ink)"/>`);
  if(n===LOOSE) return at('loose','0 0 64 64',`<g fill="var(--back)" stroke="var(--c)" stroke-width="3"><rect x="12" y="25" width="17" height="17" rx="5" transform="rotate(-10 20 33)"/><rect x="34" y="14" width="17" height="17" rx="5" transform="rotate(12 42 22)"/><rect x="33" y="37" width="17" height="17" rx="5"/></g>`);
  return at('','0 0 128 128',`<image href="${faceOf(n,'clear')}" width="128" height="128"/>`);
}
// A session: Claude is a dark square with a beam of light, Codex an outline with a command prompt
const glyph=a=>a!=='claude'?`<rect x="1.250" y="1.250" width="25.500" height="25.500" rx="7.500" fill="var(--bg)" stroke="var(--tile)" stroke-width="2.500"/><path d="${a==='codex'?'M8 9l4.500 4.500L8 18M14.500 18.500H20':'M14 8v12M8 14h12'}" fill="none" stroke="var(--tile)" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/>`
  :`<rect width="28" height="28" rx="8" fill="var(--tile)"/><path d="M13 5.500V20.500M6.500 9.250l13 7.500M19.500 9.250l-13 7.500" fill="none" stroke="var(--mark)" stroke-width="2.600" stroke-linecap="round"/>`;
const mark=(a,{size=16}={})=>`<svg class="sf-mark" width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true">${glyph(a)}</svg>`;
function badge(k){
  const disc=f=>`<circle cx="25" cy="25" r="8.500" fill="var(--bg)"/><circle cx="25" cy="25" r="7" fill="${f}"/>`, l='fill="none" stroke="var(--bg)" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"';
  if(k==='stop') return `<rect x="16.200" y="16.200" width="17.600" height="17.600" rx="5.500" fill="var(--bg)"/><rect x="17.700" y="17.700" width="14.600" height="14.600" rx="4" fill="var(--stop)"/><path d="M22.700 21.700v6.600M27.300 21.700v6.600" stroke="var(--bg)" stroke-width="2.600" stroke-linecap="round"/>`;
  if(k==='fresh') return disc('var(--run)')+`<path d="M25 21.500v7M21.500 25h7" ${l}/>`;
  if(k==='run') return `<circle cx="25" cy="25" r="9" fill="var(--bg)"/><circle cx="25" cy="25" r="5.900" fill="var(--run)"/><path class="sf-spin" d="M25 17.200a7.800 7.800 0 0 1 7.800 7.800" fill="none" stroke="var(--run)" stroke-width="1.800" stroke-linecap="round"/><path d="M23.300 21.900v6.200l5-3.100Z" fill="var(--bg)" stroke="var(--bg)" stroke-width=".8" stroke-linejoin="round"/>`;
  if(k==='watch') return `<rect x="14" y="17.500" width="22" height="15" rx="7.500" fill="var(--bg)"/><path d="M16 25c2.500-4 5.500-5.800 9-5.800s6.500 1.800 9 5.800c-2.500 4-5.500 5.800-9 5.800S18.500 29 16 25Z" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.800" stroke-linejoin="round"/><circle class="sf-iris" cx="25" cy="25" r="2.600" fill="var(--ink)"/>`;
  if(k==='unknown') return `<circle cx="25" cy="25" r="8.500" fill="var(--bg)"/><circle cx="25" cy="25" r="6.700" fill="var(--bg)" stroke="var(--muted)" stroke-width="1.600"/><path d="M22.900 23.300a2.100 2.100 0 1 1 3.100 1.900c-.8.400-1 .8-1 1.500M25 28.700v.1" fill="none" stroke="var(--ink)" stroke-width="1.700" stroke-linecap="round"/>`;
  return disc('var(--done)')+`<path d="M21.700 25.200l2.400 2.400 4.300-4.900" ${l}/>`;
}
// The badge is at least about 13px on the screen: larger in a small icon
const pin=(k,size)=>{const z=clamp(1,r1(320/size)/10,1.75);return `<g ${z>1?`transform="translate(33 33) scale(${z}) translate(-33 -33)"`:''}><g class="sf-badge">${badge(k)}</g></g>`};
function session(s,{size=30}={}){
  const k=kindOf(s);
  return `<svg class="sf-tile k-${k}" width="${size}" height="${size}" viewBox="0 0 34 34" aria-hidden="true">${glyph(s.agent)}${pin(k,size)}</svg>`;
}
// Done and unknown: a pile each of the same squares, paler, with a tick or a question mark in the corner
function pile(list,size,k='done'){
  const n=Math.min(3,list.length||1), up=[-4,-2,0][n-1], back=[...Array(n-1)].map((_,i)=>{const d=(n-1-i)*4;return `<rect x="${1.2+d}" y="${1.2+8-d}" width="22" height="22" rx="6.500" fill="var(--back)" stroke="var(--binline)" stroke-width="1.800"/>`}).join('');
  return `<svg class="sf-tile k-${k}" width="${size}" height="${size}" viewBox="0 0 34 34" aria-hidden="true"><g transform="translate(0 ${up})">${back}<rect x="1.200" y="9.200" width="22" height="22" rx="6.500" fill="var(--bin)" stroke="var(--binline)" stroke-width="1.800"/><path d="M7.500 20.200h9.500" stroke="var(--binline)" stroke-width="2.600" stroke-linecap="round"/>${pin(k,size)}</g></svg>`;
}
const lockArt=(m,y,k)=>`<g transform="translate(${r1(m)} ${r1(y)}) scale(${r1(k*100)/100})"><path d="M-5 -1v-3.500a5 5 0 0 1 10 0V-1" fill="none" stroke="var(--frame)" stroke-width="2.600"/><rect x="-8.500" y="-2" width="17" height="13" rx="3" fill="var(--frame)"/><path d="M0 3v3.500" stroke="var(--bg)" stroke-width="2.200" stroke-linecap="round"/></g>`;
// A shelf has a cell for each workspace. slots gives each 'stop' 'run' ''; without it, live says how many are lit. A cell only says that it is in use; what a session looks like is left to its icon
function box(p,{w=140,live=0,name=false,slots:sl=null}={}){
  const priv=!!p.private, tiny=w<72, n0=priv?1:Math.max(1,p.workspaces||0,sl?.length||0); let st=priv?[]:sl?[...sl]:Array(Math.min(n0,Array.isArray(live)?live.length:live||0)).fill('run');
  const slots=Math.min(n0,10), over=n0>10; if(over) st.sort((a,b)=>['','run','stop'].indexOf(b)-['','run','stop'].indexOf(a));
  const t=tiny?2:r1(clamp(2.5,w*.017,3.5)), lip=tiny?1.5:r1(clamp(2,w*.022,5)), foot=r1(tiny?2.5:clamp(3,w*.034,7));
  const cols=slots<=3?slots:slots<=6||slots===9?3:slots<=8?4:5, rows=Math.ceil(slots/cols);
  const W=r1(w-lip*2), H=r1(tiny?(rows>2?w*.18:rows>1?w*.25:w*.44):w*(rows>1?.215:slots===1?.3:.25)), sign=name&&!tiny?22:0, HH=r1(sign+rows*H+(rows+1)*t), all=r1(HH+foot);
  let g='',i=0;
  for(let r=0;r<rows;r++){
    const k=Math.min(cols,slots-r*cols), cw=(W-t*(k+1))/k;
    for(let c=0;c<k;c++,i++){
      const kd=st[i]||'', x=r1(t+c*(cw+t)), y=r1(sign+t+r*(H+t)), m=r1(x+cw/2), b=r1(y+H), cx=r1(cw);
      if(over&&i===slots-1){g+=`<rect x="${x}" y="${y}" width="${cx}" height="${H}" rx="1" fill="var(--back)"/><text x="${m}" y="${r1(y+H/2)}" dy=".36em" text-anchor="middle" font-size="${tiny?9:12}" font-weight="600" fill="var(--ink)">${n0}</text>`;continue}
      g+=`<rect x="${x}" y="${y}" width="${cx}" height="${H}" rx="${tiny?.8:1.5}" fill="var(--${kd?kd+'back':'back'})"/>`;
      if(kd){const o=tiny?1.2:2;g+=`<rect x="${r1(x+o/2)}" y="${r1(y+o/2)}" width="${r1(cx-o)}" height="${r1(H-o)}" rx=".8" fill="none" stroke="var(--${kd})" stroke-width="${o}"/>`}
      if(kd==='stop'){const h=r1(H*.27),q=r1(Math.min(H*.15,cw*.16)),sw=r1(clamp(1.6,H*.13,5));g+=`<path d="M${r1(m-q)} ${r1(y+H/2-h)}V${r1(y+H/2+h)}M${r1(m+q)} ${r1(y+H/2-h)}V${r1(y+H/2+h)}" stroke="var(--stop)" stroke-width="${sw}" stroke-linecap="round"/>`;continue}
      if(tiny){
        if(!priv&&cw>9&&H>9){const bh=r1(H*.48),bw=r1(cw*.68);g+=`<rect x="${r1(m-bw/2)}" y="${r1(b-bh-(kd?1:0))}" width="${bw}" height="${bh}" rx=".8" fill="var(--${kd||'bin'})" ${kd?'':'stroke="var(--binline)" stroke-width=".8"'}/>`}
        continue;
      }
      const d=r1(Math.min(6,H*.17)), e=r1(d*.85);
      if(!kd) g+=`<path d="M${x} ${y}h${cx}l${-e} ${d}H${r1(x+e)}V${b}H${x}Z" fill="var(--deep)"/>`;
      if(priv) continue;
      // A box: in a cell where something works it is blue, with a sheet of paper sticking out
      const small=H<24, bw=r1(Math.min(cw*.64,H*1.7)), bh=r1(H*.52), top=r1(b-bh-(kd?2:0));
      if(kd) g+=`<rect x="${r1(m-bw*.32)}" y="${r1(top-H*.2)}" width="${r1(bw*.64)}" height="${r1(H*.3)}" rx="1" fill="var(--panel)" stroke="var(--run)" stroke-width="1.200"/>`;
      g+=`<path d="M${r1(m-bw/2)} ${top}h${bw}l-2 ${bh}h${r1(4-bw)}Z" fill="var(--${kd||'bin'})" stroke="var(--${kd||'binline'})" stroke-width="${small?1:1.3}" stroke-linejoin="round"/>`;
      if(!small) g+=`<path d="M${r1(m-bw*.17)} ${r1(top+bh*.42)}h${r1(bw*.34)}" stroke="var(--${kd?'bg':'binline'})" stroke-width="2.500" stroke-linecap="round"/>`;
    }
  }
  if(priv) g+=lockArt(W/2,sign+(HH-sign)/2-(tiny?1.5:3),clamp(.6,w/110,1.7));
  if(sign){let z='',u=0;for(const ch of p.name){u+=ch.charCodeAt(0)>255?12:7;if(u>W-22){z+='…';break}z+=ch} g+=`<text x="${r1(W/2)}" y="17" text-anchor="middle" font-size="12" font-weight="600" fill="var(--bg)">${esc(z)}</text>`}
  const f=r1(W*.09), many=k=>st.filter(x=>x===k).length, say=esc(priv?words.comma+words.locked:' '+words.boxSay(n0,many('stop'),many('run')));
  return `<svg class="sf-box" width="${w}" height="${all}" viewBox="${-lip} 0 ${w} ${all}" role="img" aria-label="${esc(p.name||'')}${say}"><path d="M${f} ${r1(HH-1)}v${r1(foot+1)}M${r1(W-f)} ${r1(HH-1)}v${r1(foot+1)}" stroke="var(--frame)" stroke-width="${r1(foot*1.1)}"/><rect width="${W}" height="${HH}" rx="${tiny?2:4}" fill="var(--frame)"/><rect x="${-lip}" width="${w}" height="${r1(t*1.4)}" rx="${r1(t*.5)}" fill="var(--frame)"/>${g}</svg>`;
}
const ICON={
  bot:'<rect x="3" y="7" width="16" height="12" rx="5"/><path d="M11 7V3.500M8 12v1.500M14 12v1.500"/>',
  workspace:'<path d="M2 3h18M3.500 3v15h15V3M11 3v15M3.500 10.500h15M6 18v2M16 18v2"/>',
  session:'<path d="M19 11V7a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h4M7.500 8l3 3-3 3"/><circle cx="17.500" cy="17.500" r="2.500" fill="currentColor"/>'};
const icon=(k,{size=22}={})=>`<svg class="sf-icon" width="${size}" height="${size}" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]||ICON.session}</svg>`;
const mote=()=>`<g><rect x="-9" y="-7" width="18" height="14" rx="4" fill="var(--bg)"/><rect x="-7.500" y="-5.500" width="15" height="11" rx="2.500" fill="var(--run)"/><path d="M-4.500 -2.200L0 1l4.500 -3.200" fill="none" stroke="var(--bg)" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></g>`;

/* ---------- The page for one bot ---------- */
const modeOf=root=>{const w=root.clientWidth||innerWidth;return w>=900?'wide':w>=560?'mid':'small'};
function render(root,ctx){
  const {RAW,D,P}=ctx, {isOpen,counts,slots,totalOf}=ctx.h, mode=modeOf(root), free=P.bot===LOOSE, find=(a,n)=>a.find(x=>x.name===n);
  const b=free?{name:LOOSE,needs_you:0}:find(RAW.bots,P.bot)||RAW.bots[0];
  const es=D.view, locked=free?D.locked||[]:[];
  const live=es.flatMap(e=>e.list||[]), sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
  const lit=live.some(s=>s.fresh), busy=!lit&&live.some(s=>kindOf(s)==='run'), solo=es.length===1, dense=es.length>4&&mode!=='small', go=ctx.motion;
  // At most three numbers in a row of the list: items waiting for the owner (amber), a session that needs him (red, two bars), works (blue, a play sign), and only those above zero
  const nums=(c,neu,hot,n)=>{const w=c.needs, r=c.running;
    return {html:(hot?`<span class="sf-tag">${mode==='wide'?words.justStarted(hot):words.new(hot)}</span>`:neu?`<span class="sf-new" title="${words.unseen}">${words.new(neu)}</span>`:'')+(w?`<span class="need">${words.waiting(w,'u')}</span>`:'')+(c.waiting?`<span class="k-stop">${BARS}${words.short(c.waiting)}</span>`:'')+(r?`<span class="k-run">${PLAY}${words.short(r)}</span>`:'')+(n===LOOSE?`<span class="cnt">${words.sessions(c.total,'','u')}</span>`:''),
      say:[neu||hot?words.opened(neu||hot):'',w?words.decide(w):'',c.waiting?words.stopped(c.waiting):'',r?words.running(r):'',n===LOOSE?words.sessions(c.total):''].filter(Boolean).join(words.comma)}};
  const AZ=mode==='mid'?28:32;
  const rowOf=n=>{
    const c=counts(n), q=nums(c,c.unseen,c.fresh,n), lab=esc(n+(q.say?words.comma+q.say:''));
    return `<button class="sf-bot${c.fresh?' fresh':''}" title="${lab}" aria-label="${lab}" data-bot="${esc(n)}" data-key="b-${esc(n)}" aria-current="${n===P.bot}">${avatar(n,{size:AZ})}<span class="sf-two"><span class="n">${esc(n)}</span>${q.html?`<span class="r">${q.html}</span>`:''}</span></button>`;
  };
  const me=`<div class="sf-bot">${avatar(ME,{size:AZ})}<span class="sf-two"><span class="n">${esc(RAW.owner.name)}</span>${RAW.owner.needs_you_total?`<span class="r"><span class="need">${words.waiting(RAW.owner.needs_you_total,'u')}</span></span>`:''}</span></div>`;
  const rail=`<nav class="sf-rail" aria-label="${words.pickBot}"><div class="sf-pair">${me}${D.chief.map(rowOf).join('')}</div>${D.best.B.map(rowOf).join('')}${rowOf(LOOSE)}${D.idle.length?`<div class="sf-grp">${words.noProject}</div>`:''}${D.idle.map(rowOf).join('')}<p class="sf-grp">${ctx.h.botsRunning()}</p></nav>`;
  const bw=mode==='small'?132:dense?(mode==='mid'?76:92):solo?(mode==='mid'?176:228):mode==='mid'?136:188, big=mode!=='small'&&!dense, S=solo&&mode==='wide'?42:dense?32:36;
  let i=0;
  const rows=es.map(e=>{
    const p=find(RAW.projects,e.p), others=p.private?[]:p.bots.filter(x=>x!==b.name), now=e.list||[], done=e.done||[], k=P.bot+'|'+e.p, tot=totalOf(e.p);
    const leaf=s=>{const kd=kindOf(s);return `<li data-leaf data-kind="${kd}"><button class="sf-leaf${kd==='fresh'?' fresh':''} is-${kd}" style="--i:${i++}" title="${esc(ctx.h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}"><span class="sf-ico">${session(s,{size:S})}</span><span class="sf-txt"><span class="nm">${esc(s.name)}</span><span class="ln">${kd==='fresh'?`<span class="sf-tag">${words.state.fresh}</span>`:`<b class="k-${kd}">${words.state[kd]}</b>`}<span>${esc(agentName(s.agent))}</span><span>${words.ago(s.hours)}</span></span></span></button></li>`};
    const fold=(l,kd,key)=>{if(!l.length)return '';const open=isOpen(key);return `<li data-leaf data-kind="${kd}"><button class="sf-leaf sf-fold" style="--i:${i++}" data-old="${esc(key)}" data-key="old-${esc(key)}" aria-expanded="${open}"><span class="sf-ico">${pile(l,now.length?32:S,kd)}</span><span class="sf-txt"><span class="nm"><b>${words.folded(words.state[kd],l.length)}</b><svg class="sf-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 4.500L6 8l3.500-3.500" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="ln">${l.length>1?words.latestOne+' ':''}${words.ago(Math.min(...l.map(s=>s.hours)))}</span></span></button>${open?`<ul class="sf-old">${l.map(s=>`<li><button title="${esc(ctx.h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${mark(s.agent,{size:18})}<span class="nm">${esc(s.name)}</span><span class="ago">${words.ago(s.hours)}</span></button></li>`).join('')}</ul>`:''}</li>`};
    const share=others.map(o=>`<button class="sf-link" data-bot="${esc(o)}" data-key="o-${esc(e.p+o)}">${esc(o)}</button>`).join(words.and);
    const meta=e.thin?`${ctx.h.under(e)}${share?`<br>${words.also} ${share}`:''}`:dense?`${words.workspaces(p.workspaces,'b')}<br>${(free?words.looseOf:words.countOf)(e.n,tot,'b')}`:`${words.sessionsOf(e.n,tot,'b')}<br>${words.workspaces(p.workspaces,'b')}${share?`<br>${words.also} ${share}`:''}`;
    return `<section class="sf-unit${now.some(s=>s.fresh)?' hot':''}${now.some(s=>kindOf(s)==='stop')?' has-stop':''}${e.thin?' thin':''}" data-p="${esc(e.p)}"><div class="sf-cell"><span class="sf-name" title="${esc(ctx.h.why(e))}">${esc(e.p)}</span>${box(p,{w:bw,slots:slots(e.p,P.bot)})}<div class="sf-meta">${meta}</div></div><ul class="sf-leaves">${now.map(leaf).join('')+fold(e.unknown||[],'unknown',k+'|unknown')+fold(done,'done',k)}</ul></section>`;
  }).join('');
  const none=`<section class="sf-unit"><div class="sf-cell"><svg class="sf-ghost" width="${bw}" height="${r1(bw*.4)}" viewBox="0 0 200 80" aria-hidden="true"><g fill="none" stroke="var(--quiet)" stroke-width="2.500" stroke-dasharray="7 6" stroke-linecap="round"><path d="M2 3h196M8 3v66h184V3M69 3v66M131 3v66M26 69v9M174 69v9"/></g></svg><p class="sf-none">${words.noProjectYet}<br>${words.willGrow}<br>${ctx.h.hang(b.name)}</p></div></section>`;
  const head=(k,t)=>`<h2 class="sf-head">${icon(k,{size:22})}${t}</h2>`;
  const AVZ=mode==='small'?64:mode==='mid'?(solo?104:92):solo||!es.length?148:128;
  root.innerHTML=`<div class="sf-page m-${mode}${solo||!es.length?' solo':''}${dense?' dense':''}${busy&&go?' busy':''}${lit?' dim':''}${lit&&go?' lit':''}" data-m="${mode}"><div class="sf-stage"><svg class="sf-wires" aria-hidden="true"></svg>${rail}<div class="sf-main"><div class="sf-heads">${head('bot',words.bots)}${head('workspace',words.projects)}${head('session',words.agentSessions)}</div><div class="sf-body"><div class="sf-rootcol"><div class="sf-root" data-bot="${esc(b.name)}">${avatar(b.name,{size:AVZ})}<b>${esc(b.name)}</b>${b.needs_you?`<span class="need">${words.waiting(b.needs_you)}</span>`:''}</div></div><div class="sf-rows">${rows||none}</div></div>${locked.map(e=>`<button class="sf-priv" data-proj="${esc(e.p)}" data-key="p-${esc(e.p)}"><svg width="16" height="16" viewBox="0 0 28 28" aria-hidden="true">${lockArt(14,13,1.35)}</svg><b>${esc(e.p)}</b><span>${words.sessions(e.n)}</span></button>`).join('')}</div></div></div>`;
  const st=root.querySelector('.sf-stage');
  st.addEventListener('pointerover',ev=>{const w=ctx.motion&&ev.target.closest?.('[data-leaf]')?.dataset.w;st.querySelectorAll('.twig').forEach(t=>t.classList.toggle('up',!!w&&t.dataset.w===w))});
}
// A level, upright, level line with round corners; a few pixels of difference become straight, not a small bend
function elbow(x1,y1,tx,x2,y2,r){
  const dy=y2-y1; if(Math.abs(dy)<1) return `M${r1(x1)} ${r1(y1)}H${r1(x2)}`;
  const s=Math.sign(dy); r=Math.min(r,Math.abs(dy)/2,Math.abs(tx-x1),Math.abs(x2-tx));
  return `M${r1(x1)} ${r1(y1)}H${r1(tx-r)}Q${r1(tx)} ${r1(y1)} ${r1(tx)} ${r1(y1+s*r)}V${r1(y2-s*r)}Q${r1(tx)} ${r1(y2)} ${r1(tx+r)} ${r1(y2)}H${r1(x2)}`;
}
const drop=(x,y1,x2,y2,r=12)=>`M${r1(x)} ${r1(y1)}V${r1(y2-r)}Q${r1(x)} ${r1(y2)} ${r1(x+r)} ${r1(y2)}H${r1(x2)}`;
const join=(a,b)=>a+b.replace(/^M/,'L');
function wires(root,ctx){
  let page=root.querySelector('.sf-page'); if(!page) return;
  if(page.dataset.m!==modeOf(root)){render(root,ctx);page=root.querySelector('.sf-page')}
  const $=s=>page.querySelector(s), P=ctx.P, go=ctx.motion, small=page.dataset.m==='small', st=$('.sf-stage'), svg=$('.sf-wires'), node=$('.sf-root');
  // Fills the height of the page, and the tree spreads out in it
  page.style.minHeight=''; if(!small) page.style.minHeight=root.clientHeight+'px';
  // The sessions are level with the middle of the shelf: a single leaf has a straight line
  const mid=el=>{const r=el.getBoundingClientRect();return(r.top+r.bottom)/2};
  page.querySelectorAll('.sf-unit[data-p]').forEach(u=>{
    const cell=u.querySelector('.sf-cell'), ul=u.querySelector('.sf-leaves'), lv=[...ul.querySelectorAll('.sf-leaf')]; cell.style.marginTop=ul.style.marginTop=''; if(small||!lv.length) return;
    const d=mid(u.querySelector('.sf-box'))-(mid(lv[0])+mid(lv.at(-1)))/2; (d>0?ul:cell).style.marginTop=r1(Math.abs(d))+'px';
  });
  const sb=st.getBoundingClientRect(), at=el=>{const r=el.getBoundingClientRect();return{x:r.left-sb.left,y:r.top-sb.top,r:r.right-sb.left,b:r.bottom-sb.top,m:(r.top+r.bottom)/2-sb.top}};
  const secs=[...page.querySelectorAll('.sf-unit[data-p]')], av=$('.sf-root>.sf-av'), Z=+av.getAttribute('width'), col=at($('.sf-rootcol'));
  if(!secs.length){ if(!small) node.style.top=r1(Math.max(0,at($('.sf-ghost')).m-col.y-Z/2))+'px'; svg.innerHTML=''; return }
  const thinOnly=secs.every(s=>s.classList.contains('thin'));
  const U=secs.map(s=>({s,b:at(s.querySelector('.sf-box')),dense:page.classList.contains('dense'),name:at(s.querySelector('.sf-name')),meta:at(s.querySelector('.sf-meta'))}));
  let y; const cool=[],hot=[],red=[],runs=[],lit0=page.classList.contains('dim');
  if(!small){
    y=(U[0].b.m+U.at(-1).b.m)/2; const near=U.map(u=>u.b.m).sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0]; if(Math.abs(near-y)<64) y=near;
    // With only thin lines, when the bot cannot go up the shelf goes down, and the line stays straight
    const low=col.y+Z/2-U[0].b.m; if(thinOnly&&U.length===1&&low>0){secs[0].querySelector('.sf-cell').style.marginTop=low+'px';U[0].b=at(secs[0].querySelector('.sf-box'));y=U[0].b.m}
    y=Math.max(y,col.y+Z/2); node.style.top=r1(y-col.y-Z/2)+'px';
  }
  const ab=at(av), x0=small?ab.x+Z/2:ab.r-3, bus=small?x0:(ab.r+U[0].b.x)/2+4, y0=small?ab.b-2:y;
  const thin=`stroke:var(${ctx.h.botVar(P.bot)});stroke-width:${ctx.h.THIN}`;
  for(const u of U){
    const {s,b}=u, leaves=[...s.querySelectorAll('[data-leaf]')], kinds=leaves.map(l=>l.dataset.kind), flow=kinds.some(k=>k==='run'||k==='fresh'), isHot=(lit0?kinds.includes('fresh'):flow)||s.classList.contains('has-stop'), bx=b.x+4;
    const lead=small?drop(x0,y0,bx,b.m,14):join(`M${r1(x0)} ${r1(y)}H${r1(bus-14)}`,elbow(bus-14,y,bus,bx,b.m,14)), br=small?lead:elbow(bus-14,y,bus,bx,b.m,14);
    if(s.classList.contains('thin')){cool.unshift(`<path class="branch draw1" style="${thin}" d="${lead}"/>`);continue}
    (isHot?hot:cool).push(`<path class="branch draw1${flow?' flow':''}" d="${br}"/>`);
    leaves.forEach((li,i)=>{
      const btn=li.querySelector('.sf-leaf'), lb=at(btn), k=li.dataset.kind, w=s.dataset.p+i; li.dataset.w=w;
      const x1=small?b.x+10:u.dense?Math.max(u.name.r,u.meta.r)+10:b.r-4, y1=small?b.b-6:b.m, x2=lb.x-7, my=Math.abs(lb.m-y1)<5?y1:lb.m, d=small?drop(x1,y1,x2,my,10):elbow(x1,y1,lb.x-28,x2,my,12);
      (k==='stop'?red:k==='fresh'||k==='run'&&!lit0?hot:cool).push(`<path class="twig k-${k} draw1" data-w="${esc(w)}" d="${d}"/>`);
      if(k==='run'||k==='fresh'){
        const inner=small?`L${r1(x1)} ${r1(b.m)}`:`H${r1(x1)}`;
        runs.push({d:lead+inner+d.replace(/^M[\d.-]+ [\d.-]+/,small?m=>'':''),fresh:k==='fresh'});
      }
    });
  }
  svg.innerHTML=`<g class="cool">${cool.join('')}</g>${hot.join('')}${red.join('')}${small||thinOnly?'':`<path class="trunk" d="M${r1(x0)} ${r1(y)}H${r1(bus-16)}"/>`}<g class="sf-motes"></g>`;
  const nav=$('.sf-rail'), cur=nav.querySelector('[aria-current=true]'); if(nav.scrollWidth>nav.clientWidth&&cur) nav.scrollLeft=cur.offsetLeft-nav.clientWidth/2+52;
  // The entrance starts after measuring; with a start, only the start plays
  const lit=page.classList.contains('lit');
  if(go&&ctx.enter&&!lit){page.classList.add('enter');ctx.later(()=>page.classList.remove('enter'),800)}
  if(go&&ctx.travel){const fresh=runs.filter(r=>r.fresh), fly=fresh.length?fresh.slice(0,3):runs.slice(0,3);
    fly.forEach((r,i)=>ctx.travel(svg,r.d,fresh.length?{loop:false,dur:900,delay:120+i*160}:{loop:true,dur:3200,delay:-i*1100}))}
}
const drawing: ThemeParts = {id:'grid',css,icon,avatar,box,session,mark,mote,lines:{trunk:12,branch:7,twig:3,radius:14,ends:null},single:{render,wires}};
export default drawing;
