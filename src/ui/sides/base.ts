// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* What the sidebars that draw a tree share: where you are, containers, dots, the buttons at the top right. */
import { esc, kindOf, renewButton } from '../parts.ts'
import { words } from '../words.ts'

const CSS=`
.sdx{--stop:#d1242f;--wait:var(--stop)}[data-mode=dark] .sdx{--stop:#ff6b6b}
.sdx-top{position:absolute;z-index:5;top:8px;right:8px;display:flex;opacity:.6}
.sdx-top:is(:hover,:focus-within),.sdx-top:has([aria-expanded=true]){opacity:1}
.sdx .sdx-top button{width:32px;height:32px;display:grid;place-items:center;border-radius:6px;color:var(--muted)}
.sdx .sdx-top button:hover{color:var(--ink)}
/* Another session: a dot without a name. One that waits is a red 10px mark with two bars, clear without motion too */
.sdx .sdx-d{--k:color-mix(in srgb,var(--muted) 55%,var(--bg));position:relative;display:grid;place-items:center;flex:none;width:24px;height:24px;padding:0;border-radius:50%}
.sdx-d::before{content:"";width:9px;height:9px;border-radius:50%;background:var(--k)}
.sdx-d:is([data-k=run],[data-k=fresh]){--k:color-mix(in srgb,var(--run) 70%,var(--bg))!important}
.sdx-d[data-k=fresh]::before{background:var(--run);box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--run)}
.sdx-d:is([data-k=stop],[data-k=fail])::before{display:none}
.sdx-d>svg{position:relative;display:block}
.sdx-d[data-k=stop]::after{content:"";position:absolute;inset:7px;border-radius:50%;border:2px solid var(--stop);opacity:0}
.sdx-d:is(:hover,:focus-visible):not([data-k=stop])::before{background:var(--ink)}
[data-motion=on] .sdx-d[data-k=stop]::after{animation:sdx-ping 1.6s ease-out infinite}
/* The name of one that waits stands beside its mark; its place is measured from what the marks stand in */
.sdx .sdx-n{position:absolute;left:28px;top:50%;transform:translateY(-50%);width:max-content;max-width:calc(100cqw - 32px);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-size:13px;line-height:16px;font-weight:600;text-align:left;color:var(--stop)}
.sdx .sdx-n i{font-weight:400;color:var(--muted)}.sdx-d:hover .sdx-n{text-decoration:underline;text-underline-offset:3px}
/* A session here is a filled shape: it takes a lighter one to look pale grey */
:is(.th-grid,.th-workshop[data-mode=light]) .sdx :is(.t2-s,.t3-s:not(.t3-me))[data-k=done] :is(.t2-ic,.t3-i)>svg{opacity:.35}
@keyframes sdx-ping{0%{transform:scale(1);opacity:1}80%,100%{transform:scale(2.3);opacity:0}}
.sdx-lone{position:relative;min-height:100%;display:grid;place-items:center;padding:56px 24px;color:var(--muted);text-align:center;background:var(--bg)}
`;
export const sideCss=CSS;
const FULL='<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 3.5H16.5V8.5M16.5 3.5L11 9M8.5 16.5H3.5V11.5M3.5 16.5L9 11"/></svg>';
const BARS='<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="var(--stop)"/><path d="M3.6 2.8V7.2M6.4 2.8V7.2" stroke="var(--bg)" stroke-width="1.5"/></svg>';
const CROSS='<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/></svg>';
const lock=()=>`<svg width="40" height="40" viewBox="0 0 20 20" role="img" aria-label="${words.privateProject}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M6.8 9V6.2a3.2 3.2 0 0 1 6.4 0V9"/></svg>`;
let played=new Set();
const S={
  kind:(c,s)=>kindOf(s),
  say:(c,s,state='')=>esc(c.h.tip(s,state)),
  id:s=>s.id,
  attrs:(c,s,more='',name='',state='')=>`data-ses="${c.h.esc(s.name)}" data-sid="${c.h.esc(S.id(s))}" data-key="sd-${c.h.esc(S.id(s))}" data-k="${S.kind(c,s)}" title="${S.say(c,s,state)}${esc(more)}" aria-label="${name?esc(name):`${S.say(c,s)}${esc(more)}`}"`,
  dot:(c,s,x='',where='')=>`<button class="sdx-d" ${S.attrs(c,s)} ${x}>${S.kind(c,s)==='stop'?`${BARS}<b class="sdx-n">${esc(s.name)}${where&&` <i>${esc(where)}</i>`}</b>`:S.kind(c,s)==='fail'?CROSS:''}</button>`,
  // One cell for each workspace; the shell works out its state
  box:(c,p,bot,w)=>{const slots=c.h.slots(p,bot||null);return c.theme.box(c.h.project(p),{w,name:false,live:slots.filter(Boolean).length,slots})},
  top:(c,bot)=>`<div class="sdx-top">${c.h.canRenew?renewButton(c.h.isRenewing):''}<button data-full="${bot?esc(bot):''}" data-key="sd-full" aria-label="${words.fullPage}" title="${words.fullPage}">${FULL}</button><button data-set="open" data-key="gear-side" aria-label="${words.settings}" title="${words.settings}">${c.h.gear}</button></div>`,
  // A project the bot is only responsible for: just its name in the picture, the rest is in the hint
  duty:(c,e)=>e.thin?`data-thin title="${esc(c.h.why(e.edge||e))}" aria-label="${esc(c.h.why(e.edge||e))}"`:'',
  // A bot's picture: right click and Shift+F10 open the projects it is responsible for
  who:bot=>`data-bot="${esc(bot)}" data-key="sd-bot" tabindex="0" role="group" aria-label="${esc(bot)}"`,
  // The tree in a bot's chat. When nothing goes on, the last finished ones, which the shell chose
  tree:c=>c.D.view.map(e=>({...e,list:[...e.list,...c.D.recent.filter(s=>s.project===e.p)]})),
  // A start plays once
  first(c,list){const f=list.filter(s=>S.kind(c,s)==='fresh').map(S.id),n=f.some(k=>!played.has(k));played=new Set(f);return n},
  /* In a bot's chat it returns null. In a session it returns {me,project,bot,private,es:[{p,mine,sibs}]}.
     The shell works out who is who (ctx.here): `me` only when one session matches; when that is not clear, only the project; no bot when the owners differ. */
  spot(c){
    const {D,P,RAW,here:H}=c;if(P.focus!=='session')return null;
    const me=H?.ses||null,bot=H?.bot||null;
    const project=H?.project||null,o=x=>{const i=D.pOrder.indexOf(x);return i<0?99:i};
    // Without a bot: the project's sessions that have none
    const mine={p:project,mine:true,sibs:bot?[]:(D.loose.find(e=>e.p===project)?.list||[]).filter(s=>s!==me)},es=bot?D.edges.filter(e=>e.b===bot).sort((a,b)=>o(a.p)-o(b.p)).map(e=>({p:e.p,mine:e.p===project,sibs:e.list.filter(s=>s!==me),thin:e.thin,edge:e})):[mine];
    // The bot opened a workspace here, but has no session and is not responsible: the person is here, so it is drawn
    if(!es.some(e=>e.mine)) es.splice(es.filter(e=>o(e.p)<o(project)).length,0,mine);
    return {me,project,bot,private:!!H?.private,es};
  },
  // In a low panel, or with many dots before it, your own place is in view from the start
  reveal(root,c){if(c.enter)c.later(()=>{const m=root.querySelector('.sdx [aria-current=true]'),f=root.closest('.frame');if(!m||!f)return;
    const d=m.getBoundingClientRect().bottom-f.getBoundingClientRect().bottom+16;if(d>0)f.scrollTop+=d},0)},
  lone(root,c,at){root.innerHTML=`<div class="sdx sdx-lone">${S.top(c)}${at.private?lock():''}</div>`}
};
export default S;
