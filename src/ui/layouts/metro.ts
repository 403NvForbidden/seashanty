// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The metro layout: bots are the first stops, each bot has a line, and shared projects are where lines meet.
   Bots and projects that are connected make one block: its projects in a column, each stop with a row to itself, the bots on both sides, so that no line crosses another stop.
   The stops go in first and are measured, then get their places. Without room the page scrolls, and no session is left out. Uses only the parts and colours of ctx.theme. */
import type { LayoutDrawing } from '../drawing.ts'
import { esc, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const STYLE=`
.mt{--mt-line:color-mix(in srgb,var(--muted) 55%,var(--hair));--mt-stop:var(--stop,var(--err))}
.mt-map{position:relative;margin:0 auto}
.mt-map>*{position:absolute}
.mt-net{left:0;top:0;width:100%;height:100%;z-index:1;pointer-events:none;overflow:visible}
.mt-net path{fill:none;stroke-linejoin:round}
.mt-sum{left:0;top:0;font-size:13px;line-height:20px;color:var(--muted);max-width:100%}
.mt-sum b{font-weight:600;color:var(--ink)}
.mt-key{left:0;right:0;display:flex;flex-wrap:wrap;gap:2px 20px;font-size:12px;line-height:18px;color:var(--muted);white-space:nowrap}
.mt-key span{display:inline-flex;align-items:center;gap:7px}.mt-key svg{flex:none}
.mt-top{left:0;right:0;top:30px;z-index:3;display:flex;flex-wrap:wrap;align-items:flex-start;gap:16px 0}
.mt-chief{flex:none;display:flex;justify-content:space-between;gap:28px;padding:9px;border:1.5px solid var(--mt-line);background:var(--panel)}
.mt-mem{display:grid;gap:12px;padding-left:64px}
.mt-idle{margin-left:auto;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px 0;flex:1 1 300px;padding-left:24px}
.mt-bot{z-index:3;display:flex;flex-direction:column;align-items:center;gap:5px;white-space:nowrap}
.mt-av{flex:none;display:grid;place-items:center;line-height:0}
[data-motion=on] .mt-av{transition:transform .2s cubic-bezier(.16,1,.3,1)}
[data-motion=on] button.mt-bot:hover .mt-av{transform:scale(1.04)}
button.mt-bot:hover b{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.mt-bot .tx{display:block;text-align:center}
.mt-bot b{display:block;font-size:15px;line-height:21px;font-weight:600}
.mt-bot i{display:block;font-size:12px;line-height:17px;color:var(--wait)}
.mt-bot.row{flex-direction:row;gap:12px}.mt-bot.row .tx{text-align:left}.mt-bot.row.rev{flex-direction:row-reverse}.mt-bot.row.rev .tx{text-align:right}
.mt-bot.row b{font-size:17px;line-height:24px}
.mt-bot.idle{gap:3px}.mt-bot.idle b{font-size:13px;line-height:18px;font-weight:400;color:var(--muted)}.mt-bot.idle i.q{color:var(--muted)}
.mt-st{z-index:3;min-width:0}
.mt-st.sh{padding:8px 16px 14px;border:1.5px solid var(--mt-line);border-radius:18px;z-index:0;background:var(--panel)}
.mt-st.sh>*{position:relative;z-index:3}
.mt-hd{display:flex;align-items:flex-start;gap:12px;min-width:0}.mt-st.sh .mt-hd{align-items:center}
.mt-hd.rev{flex-direction:row-reverse}.mt-hd.rev .mt-tw{align-items:flex-end}.mt-hd.rev button{text-align:right}
.mt-pic{flex:none;display:grid;place-items:center;line-height:0}.mt-pic svg{display:block;overflow:visible}
.mt-tw{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.mt-tw>button{min-height:24px;max-width:100%}
.mt-st .nm{display:block;font-size:15px;line-height:21px;font-weight:600;overflow-wrap:anywhere}
.mt-st.sh .nm{font-size:21px;line-height:28px}.mt-nar .mt-st.sh .nm{font-size:18px;line-height:24px}
.mt-st .mt{display:block;font-size:12px;line-height:17px;color:var(--muted)}.mt-st .mt.n{color:var(--ink);font-weight:600}.mt-st .mt u{text-decoration:none;white-space:nowrap}
.mt-st button:hover .nm{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.mt-lane{margin-left:30px;display:flex;align-items:flex-start;gap:3px 10px;font-size:12px;line-height:24px}
.mt-lane+.mt-lane{margin-top:12px}.mt-hd+.mt-lane{margin-top:6px}
.mt-lane.off{margin-top:18px!important;color:var(--muted)}
.mt-nar .mt-lane{flex-direction:column}
.mt-lh{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:0 10px;white-space:nowrap}.mt-lh .who{font-weight:600}.mt-lane.off .who{font-weight:400}
.mt-chs{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;max-width:100%}
.mt-hd.rev .mt-chs{align-items:flex-end}
.mt-more{display:inline-flex;align-items:center;gap:4px;height:24px;font-size:12px;line-height:24px;color:var(--muted);white-space:nowrap}
.mt-more:hover{color:var(--ink);text-decoration:underline;text-underline-offset:4px}.mt-more svg{flex:none}
.mt-ses{--s:var(--muted);display:inline-flex;align-items:center;gap:5px;min-height:24px;padding:0 8px 0 3px;border:1px solid var(--s);border-radius:7px;background:color-mix(in srgb,var(--s) 10%,var(--panel));color:var(--ink);font-size:12px;line-height:18px;font-weight:600;white-space:nowrap;max-width:100%}
.mt-ses:is([data-kind=run],[data-kind=fresh]){--s:var(--run)}.mt-ses[data-kind=stop]{--s:var(--mt-stop);border-width:2px;padding:0 7px 0 2px}.mt-ses[data-kind=watch]{--s:var(--watch)}.mt-ses[data-kind=fail]{--s:var(--ink)}
.mt-ses:is([data-kind=done],[data-kind=unknown]){border-color:var(--hair);background:none;font-weight:400}
.mt-ses .ic{flex:none;line-height:0}.mt-ses .t{overflow:hidden;text-overflow:ellipsis}.mt-ses em{flex:none;font-style:normal;font-weight:400}
.mt-ses[data-kind=stop]{background:color-mix(in srgb,var(--mt-stop) 6%,var(--panel))}
.mt-ses[data-kind=stop] em{font-weight:600;color:var(--mt-stop)}
.mt-ses:hover .t{text-decoration:underline;text-underline-offset:3px}
.mt-none{z-index:3}.mt-gl{font-size:12px;line-height:18px;color:var(--muted);margin-bottom:8px}
.mt-ng{display:grid;gap:20px 20px;align-items:start}
.mt-ng .mt-st{position:static}
.mt-lock{display:inline-flex;align-items:center;gap:8px;min-height:32px;white-space:nowrap;margin-top:18px}.mt-lock svg{flex:none;color:var(--muted)}.mt-lock .nm{font-size:14px;line-height:20px;font-weight:600}.mt-lock .ct{font-size:12px;color:var(--muted)}
[data-motion=on] .mt-f{transition:opacity .2s}
.mt.dim .mt-f:not(.hot,.stop){opacity:.38}
.mt.dim .ov-mote.mt-f:not(.hot){visibility:hidden}
.mt-halo{opacity:.3;stroke:var(--run)}
@keyframes mt-in{from{opacity:0}}
@keyframes mt-pop{from{opacity:0;transform:scale(.8)}}
[data-motion=on] .mt-enter .mt-av{animation:mt-pop .3s cubic-bezier(.16,1,.3,1) backwards}
[data-motion=on] .mt-enter :is(.mt-net,.mt-st,.mt-none){animation:mt-in .18s ease-out .12s backwards}
[data-motion=on] .mt-ses.fresh{animation:mt-pop .4s cubic-bezier(.34,1.5,.5,1) .9s backwards}
@media (max-width:640px){.mt-ses .t{white-space:normal;line-height:16px;overflow-wrap:anywhere}.mt-st .nm{font-size:14px}.mt-lane{margin-left:26px}.mt-st.sh{padding:8px 8px 12px 14px}.mt-st.sh .mt-hd{gap:8px}.mt-ses,.mt-more,.mt-tw>button,.mt-lock{min-height:44px}.mt-mem{padding-left:0;width:100%}.mt-idle{padding-left:0;justify-content:flex-start}}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
:lang(en) .mt-st .mt u{display:inline-block;margin-right:.28em}
:lang(en) .mt-chief .mt-bot:first-child{flex:none}
:lang(en) :is(.mt-chief .mt-bot,.mt-chief .tx){min-width:0}
:lang(en) .mt-chief b{overflow:hidden;text-overflow:ellipsis}
:lang(en) .mt-chief{gap:14px}
@media (max-width:440px){:lang(en) .stage:has(>.mt-map){overflow:auto hidden}}
:lang(en) .mt-bot:is(.idle,.st) :is(.tx,b){max-width:100%;overflow:hidden;text-overflow:ellipsis}
`;
// English needs this width; on less, the picture scrolls sideways by itself. On a phone a long name is cut
const LEAST={en:356},isTight=W=>words.lang==='en'&&W<440;
const mix=(a,b,t)=>a+(b-a)*t,cap=(v,a,b)=>Math.max(a,Math.min(b,v)),n1=v=>Math.round(v*10)/10,add=(a,f)=>a.reduce((s,x)=>s+f(x),0),avg=a=>add(a,x=>x)/(a.length||1);
const RANK=['stop','fresh','fail','run','watch'];
const hasStop=(h,a)=>a.some(s=>kindOf(s)==='stop'),hasFresh=(h,a)=>a.some(s=>kindOf(s)==='fresh');
const LOCK='<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"><rect x="2.800" y="7" width="10.400" height="7" rx="1.500"/><path d="M5 7V4.800a3 3 0 0 1 6 0V7"/></svg>';

/* Data: D.edges alone says who is connected to what, choices by hand included. Private projects are taken out first */
function gather({RAW,D,h}){
  const all=RAW.projects,pub=all.filter(p=>!p.apart),names=new Set(pub.map(p=>p.name)),E=D.edges.filter(e=>names.has(e.p));
  const pin=p=>+p.pinned,ord=n=>{const i=D.pOrder.indexOf(n);return i<0?999:i};
  const S=pub.map((p,i)=>{const es=E.filter(e=>e.p===p.name),lo=D.loose.find(e=>e.p===p.name)||null;return{p,n:p.name,i,es,lo,pin:pin(p)}});
  const boss=RAW.bots.filter(b=>b.chief&&S.every(s=>!s.es.some(e=>e.b===b.name)||s.es.length===1)),isBoss=n=>boss.some(b=>b.name===n);
  const mem=S.filter(s=>s.es.length&&isBoss(s.es[0].b)),none=S.filter(s=>!s.es.length),main=S.filter(s=>s.es.length&&!mem.includes(s));
  const work=RAW.bots.filter(b=>!isBoss(b.name)&&E.some(e=>e.b===b.name)),idle=RAW.bots.filter(b=>!isBoss(b.name)&&!work.includes(b));
  const byPin=(a,b)=>b.pin-a.pin||(a.pin&&b.pin?a.i-b.i:0),live=s=>add([...s.es,s.lo].filter(Boolean),e=>e.list.length);
  none.sort((a,b)=>byPin(a,b)||live(b)-live(a)||a.i-b.i);
  // Those that are connected make one block
  const left=new Set(main),comps=[],bo=n=>{const i=D.order.indexOf(n);return i<0?99:i};
  while(left.size){const st=[],bs=new Set(),q=[[...left][0]];left.delete(q[0]);
    while(q.length){const s=q.pop();st.push(s);for(const e of s.es)if(!bs.has(e.b)){bs.add(e.b);for(const t of [...left])if(t.es.some(x=>x.b===e.b)){left.delete(t);q.push(t)}}}
    st.sort((a,b)=>byPin(a,b)||(b.es.length>1)-(a.es.length>1)||ord(a.n)-ord(b.n)||a.i-b.i);
    const deg=b=>add(st,s=>+s.es.some(e=>e.b===b)),B=[...bs].sort((a,b)=>deg(b)-deg(a)||bo(a)-bo(b)),side={L:[],R:[]},load={L:0,R:0};
    for(const b of B){const k=load.L<=load.R?'L':'R';side[k].push(b);load[k]+=deg(b)}
    comps.push({st,side,B})}
  comps.sort((a,b)=>Math.max(...b.st.map(s=>s.pin))-Math.max(...a.st.map(s=>s.pin))||b.st.length-a.st.length||b.B.length-a.B.length);
  return{S,E,boss,mem,none,work,idle,comps,priv:all.filter(p=>p.apart)};
}

function render(root,ctx){
  if(!document.getElementById('mt-css'))document.head.insertAdjacentHTML('beforeend',`<style id="mt-css">${STYLE}</style>`);
  root.style.minHeight='';root.innerHTML='';
  const {RAW,D,theme:T,h}=ctx,{esc}=h,W=Math.min(Math.max(root.clientWidth,LEAST[words.lang]||0),1400),SH=Math.max(root.clientHeight,560),M=gather(ctx),two=W>=940,phone=W<620,u=cap((W-980)/360,0,1),nar=u<.5;
  const r=Math.round(phone?26:mix(31,42,u)),thick=n=>n>=5?T.lines.trunk:n>=2?T.lines.branch:n?T.lines.twig:h.THIN,step=2*r+58;
  if(phone)for(const c of M.comps){c.side.L=c.B;c.side.R=[]}

  /* Columns: each block goes to the shorter one; projects without a line fill up the shorter one at the end */
  const rough=c=>Math.max(add(c.st,s=>90+(s.es.length>1?s.es.length*36:0)+add(s.es,e=>e.list.length)*27),Math.max(c.side.L.length,c.side.R.length)*step);
  const cols=[{c:[],h:0}];if(two&&(M.comps.length>1||M.none.length+M.priv.length))cols.push({c:[],h:0});
  const low=()=>cols.reduce((a,b)=>b.h<a.h-1?b:a);
  for(const c of M.comps){const k=low();k.c.push(c);k.h+=rough(c)+40}
  const loose=M.none.length||M.priv.length?low():null,GAP=cols.length>1?mix(16,52,u):0;
  const gauge=root.appendChild(document.createElement('span'));gauge.style.cssText='position:absolute;visibility:hidden;white-space:nowrap;font-size:15px;font-weight:600';
  const inset=nar?10:16,lab=a=>Math.max(2*r+8,...a.map(b=>(gauge.textContent=b,isTight(W)?Math.min(108,gauge.offsetWidth+4):gauge.offsetWidth+4))),gut=n=>n?mix(18,34,u)+9*(Math.min(n,8)-1):0;
  for(const k of cols){k.L=Math.max(0,...k.c.map(c=>c.side.L.length));k.R=Math.max(0,...k.c.map(c=>c.side.R.length));k.ll=lab(k.c.flatMap(c=>c.side.L));k.rl=lab(k.c.flatMap(c=>c.side.R));k.l=k.L?k.ll+gut(k.L):0;k.r=k.R?k.rl+gut(k.R):0}
  gauge.remove();
  const room=W-GAP*(cols.length-1)-add(cols,k=>k.l+k.r),cw=Math.min(cols.length>1?470:620,room/cols.length),spare=(room-cw*cols.length)/(cols.length>1?1:2);
  let x=cols.length>1?0:spare;for(const k of cols){k.x=x;k.w=k.l+cw+k.r;k.sx=x+k.l;x+=k.w+GAP+spare}

  /* Parts */
  const ruler=root.appendChild(document.createElement('div'));ruler.style.cssText='position:absolute;visibility:hidden;line-height:0';
  const pic=(s,mw,mh)=>{const g=h.slots(s.n,null),live=g.filter(Boolean).length;let w=mw,o='',q;
    for(let i=0;i<4;i++){ruler.innerHTML=o=T.box(s.p,{w:Math.round(w),live,slots:g,name:false});q=ruler.firstElementChild.getBoundingClientRect();if(q.height<=mh+1)break;w=Math.max(36,w*mh/q.height-.5)}
    return `<span class="mt-pic mt-f${[...s.es,s.lo].some(e=>e&&hasStop(h,e.list))?' stop':''}" data-p="${esc(s.n)}" style="width:${n1(q.width)}px" aria-hidden="true">${o}</span>`};
  const seg=(b,p)=>b?`data-b="${esc(b)}" data-p="${esc(p)}"`:`data-free data-p="${esc(p)}"`;
  const chip=s=>{const k=kindOf(s),quiet=k==='done'||k==='unknown';return `<button class="mt-ses mt-f ${k==='stop'||k==='fresh'?k:''}" ${seg(s.bot,s.project)} data-kind="${k}" data-ses="${esc(s.name)}" data-sid="${esc(s.id||'')}" data-key="ms-${esc(s.id||s.project+'|'+s.name)}" title="${esc(h.tip(s))}" aria-label="${esc(h.tip(s))}"><span class="ic">${T.session(s,{size:20})}</span><span class="t">${esc(s.name)}</span>${quiet?'':`<em>${words.state[k]}</em>`}</button>`};
  const TICK='<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.500L5 9.300L10 3" fill="none" stroke="var(--done)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // The sessions of es together: those going on in the order waiting, just started, working, watching; done and unknown in one fold each
  const pack=(es,key,b,p)=>{const g=f=>es.flatMap(f),rest=g(e=>[...e.done,...(e.unknown||[])]),at=(a,z)=>a.sort((m,n)=>m.hours-n.hours),live=g(e=>[...e.list]).sort((m,n)=>RANK.indexOf(kindOf(m))-RANK.indexOf(kindOf(n))||m.hours-n.hours);
    const done=at(rest.filter(s=>kindOf(s)==='done')),unk=at([...new Set(rest)].filter(s=>kindOf(s)==='unknown'));
    const more=(a,k,w)=>a.length?`<button class="mt-more mt-f" ${seg(b,p)} data-old="${esc(k)}" data-key="mo-${esc(k)}" aria-expanded="${!!h.isOpen(k)}" aria-label="${esc([p,b,words.folded(words.state[w],a.length)].filter(Boolean).join(words.comma))}">${w==='done'?TICK:''}${words.folded(words.state[w],a.length)}</button>`:'';
    const ko=key,ku=key+'|unknown';return{more:more(done,ko,'done')+more(unk,ku,'unknown'),chips:[...live,...(h.isOpen(ko)?done:[]),...(h.isOpen(ku)?unk:[])].map(chip).join('')}};
  const meta=s=>{const n=s.lo?.n||0;return s.p.private?`<u>${words.sessions(h.totalOf(s.n))}</u>`:[words.workspaces(s.p.workspaces),words.sessions(h.totalOf(s.n)),...(s.es.length&&n?[words.freeOnes(n)]:[])].map((t,i,a)=>`<u>${t}${i<a.length-1?words.comma:''}</u>`).join('')};
  const head=(s,sh)=>`<button class="mt-f" title="${esc(h.whyAll(s.n))}" data-p="${esc(s.n)}" data-proj="${esc(s.n)}" data-key="mp-${esc(s.n)}"><span class="nm">${esc(s.n)}</span>${sh&&!s.p.private?`<span class="mt n">${words.botCount(s.es.length)}</span>`:''}<span class="mt">${meta(s)}</span></button>`;
  const solo=(s,rev,mw,mh)=>{const q=pack([...s.es,s.lo].filter(Boolean),'mt|'+s.n,null,s.n);return `<div class="mt-hd${rev?' rev':''}">${pic(s,mw,mh)}<div class="mt-tw">${head(s)}${q.chips?`<div class="mt-chs">${q.chips}</div>`:''}${q.more?`<div class="mt-lh">${q.more}</div>`:''}</div></div>`};
  const rank=Object.create(null);M.comps.forEach(c=>[...c.side.L,...c.side.R].forEach((b,i)=>rank[b]=i));
  const shared=s=>{const lane=(e,b)=>{const q=pack([e],(b||'mt-free')+'|'+s.n,b,s.n);return `<div class="mt-lane${b?'':' off'}"${b?` data-lane="${esc(b)}"`:''}><div class="mt-lh"><span class="who mt-f${b&&hasStop(h,e.list)?' stop':''}" ${seg(b,s.n)}>${esc(b||LOOSE)}</span>${q.more||(e.n||s.p.private?'':`<span class="mt-f" ${seg(b,s.n)}>${words.noSessions}</span>`)}</div>${q.chips?`<div class="mt-chs">${q.chips}</div>`:''}</div>`};
    return `<div class="mt-hd">${pic(s,mix(84,118,u),mix(62,84,u))}<div class="mt-tw">${head(s,true)}</div></div>${[...s.es].sort((a,b)=>rank[a.b]-rank[b.b]).map(e=>lane(e,e.b)).join('')}${s.lo?.n?lane(s.lo,null):''}`};
  const need=n=>n?`<i>${words.waiting(n)}</i>`:'',av=(n,R)=>`<span class="mt-av" style="width:${2*R}px;height:${2*R}px">${T.avatar(n,{size:2*R})}</span>`;
  const bot=(b,cls,R,css='')=>`<button class="mt-bot mt-f ${cls}" data-b="${esc(b.name)}" data-bot="${esc(b.name)}" data-key="mb-${esc(b.name)}" style="${css}">${av(b.name,R)}<span class="tx"><b>${esc(b.name)}</b>${need(b.needs_you)}</span></button>`;
  const pw=phone?W:Math.round(mix(326,400,u)),ir=Math.round(r*.74),lg=w=>`<svg width="28" height="14" aria-hidden="true"><path d="M0 7H28" stroke="var(--muted)" stroke-width="${w}"/></svg>`;
  const nst=Math.max(1,Math.min(M.none.length,Math.floor(((loose?.w||W)+20)/(phone?300:215))));
  const o=['<p class="mt-sum"></p>',
    `<div class="mt-top"><div class="mt-chief" style="width:${pw}px;border-radius:${r+10}px"><div class="mt-bot row mt-f${RAW.owner.stopped?' stop':''}" data-b="">${av(ME,r)}<span class="tx"><b>${esc(RAW.owner.name)}</b>${RAW.owner.stopped?`<i style="color:var(--stop)">${words.stopped(RAW.owner.stopped)}</i>`:''}${need(RAW.owner.needs_you_total)}</span></div>${M.boss.map(b=>bot(b,'row rev',r)).join('')}</div>`
    +(M.mem.length?`<div class="mt-mem">${M.mem.map(s=>`<section class="mt-st" data-st="${esc(s.n)}">${solo(s,false,mix(56,80,u),mix(50,62,u))}</section>`).join('')}</div>`:'')
    +(M.idle.length?`<div class="mt-idle" role="group" aria-label="${words.idleBots}">${M.idle.map(b=>bot(b,'idle',ir,`width:${n1(phone?92:mix(92,120,u))}px`)).join('')}</div>`:'')+'</div>'];
  for(const k of cols)for(const c of k.c){for(const s of c.st){const sh=s.es.length>1;o.push(`<section class="mt-st${sh?' sh':''}" data-st="${esc(s.n)}" style="left:${n1(k.sx+(sh?0:c.side.R.includes(s.es[0].b)?0:inset))}px;width:${n1(cw-(sh?0:inset))}px">${sh?shared(s):solo(s,c.side.R.includes(s.es[0].b),phone?40:mix(48,96,u),mix(46,74,u))}</section>`)}
    for(const z of 'LR')for(const b of c.side[z])o.push(bot(RAW.bots.find(q=>q.name===b),'st',r,`width:${n1(z==='L'?k.ll:k.rl)}px;left:${n1(z==='L'?k.x:k.sx+cw+k.r-k.rl)}px`))}
  if(loose)o.push(`<div class="mt-none" style="left:${n1(loose.x)}px;width:${n1(loose.w)}px">${M.none.length?`<div class="mt-gl mt-f" data-p="">${words.looseProjects}</div><div class="mt-ng" style="grid-template-columns:repeat(${nst},minmax(0,1fr))">${M.none.map(s=>`<section class="mt-st" data-st="${esc(s.n)}">${solo(s,false,mix(52,72,u),mix(46,58,u))}</section>`).join('')}</div>`:''}${M.priv.map(p=>`<button class="mt-lock mt-f" data-p="${esc(p.name)}" data-proj="${esc(p.name)}" data-key="mp-${esc(p.name)}">${LOCK}<span class="nm">${esc(p.name)}</span><span class="ct">${words.sessions(h.totalOf(p.name))}</span></button>`).join('')}</div>`);
  o.push(`<div class="mt-key">${words.steps.map(([,t],i)=>`<span>${lg([T.lines.twig,T.lines.branch,T.lines.trunk][i])}${t}</span>`).join('')}<span><svg width="30" height="14" aria-hidden="true"><rect x="1.500" y="1.500" width="27" height="11" rx="5.500" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><circle cx="9" cy="7" r="3" fill="var(--muted)"/><circle cx="21" cy="7" r="3" fill="var(--muted)"/></svg>${words.sharedOne}</span></div>`);
  ruler.remove();
  root.classList.add('mt');root.classList.toggle('mt-nar',nar);
  root.innerHTML=`<div class="mt-map" style="width:${W}px;height:${SH}px"><svg class="mt-net" aria-hidden="true"></svg>${o.join('')}</div>`;
  const map=root.firstElementChild,$=s=>map.querySelector(s),el=(k,v)=>$(`[data-${k}="${CSS.escape(v)}"]`),box=e=>h.box(e,map);

  /* Measure the heights, set what is above what */
  $('.mt-top').style.top=Math.max(30,$('.mt-sum').offsetHeight+10)+'px';
  // The main bot's first project is level with its picture, so that the line is straight
  {const a=$('.mt-chief button .mt-av'),q=$('.mt-mem .mt-pic');if(a&&q&&!phone)$('.mt-mem').style.marginTop=n1(Math.max(-24,box(a).m-box(q).m))+'px'}
  const top=box($('.mt-top')).b+mix(18,30,u),keyH=$('.mt-key').offsetHeight,lbox=$('.mt-none'),G0=nar?18:24;
  for(const k of cols)for(const c of k.c)for(const s of c.st){s.el=el('st',s.n);const b=box(s.el);s.h=b.h;s.t=Object.create(null);
    if(s.es.length>1)s.el.querySelectorAll('[data-lane]').forEach(l=>s.t[l.dataset.lane]=box(l).b-b.y+3+Math.max(2.5,thick(s.es.find(e=>e.b===l.dataset.lane).n)/2));else{const q=box(s.el.querySelector('.mt-pic'));s.t[s.es[0].b]=q.m-b.y}}
  const place=(c,y0,g)=>{let y=y0;for(const s of c.st){s.y=y;y+=s.h+g}let end=y-g;c.at=Object.create(null);
    for(const z of 'LR'){const li=c.side[z].map(b=>({b,ys:c.st.filter(s=>b in s.t).map(s=>s.y+s.t[b])})).map(q=>({...q,y:c.st.length>2&&q.ys.length>2?q.ys.sort((m,n)=>m-n)[q.ys.length>>1]:avg(q.ys)})).sort((m,n)=>m.y-n.y||rank[m.b]-rank[n.b]);
      // As near to their own stops as possible without touching: those that touch become one group at the average
      const grp=[];li.forEach((q,i)=>{grp.push({n:1,v:q.y-i*step});while(grp.length>1&&grp.at(-1).v<=grp.at(-2).v){const b=grp.pop(),a=grp.pop();grp.push({n:a.n+b.n,v:(a.n*a.v+b.n*b.v)/(a.n+b.n)})}});
      let i=0;for(const q of grp)for(let j=0;j<q.n;j++,i++){const v=Math.max(q.v,y0+r)+i*step;c.at[li[i].b]={x:0,y:v,z};end=Math.max(end,v+r+44)}}
    return end};
  const fill=(k,g)=>{let y=top;k.c.forEach((c,i)=>{y=place(c,y,g)+(i<k.c.length-1?G0+16:0)});return y};
  const LH=loose?lbox.offsetHeight+34:0,avail=SH-keyH-14;let H=SH;
  for(const k of cols){const extra=k===loose?LH:0,n=add(k.c,c=>c.st.length-1);let e=fill(k,G0);const free=avail-extra-e;if(free>0&&n)e=fill(k,G0+Math.min(free/n,46));
    k.end=e;H=Math.max(H,e+extra+keyH+14)}
  // The space left: blocks move a little to the middle, projects without a line stay at the bottom
  for(const k of cols){const rest=H-keyH-14-(k===loose?LH:0)-k.end,d=Math.max(0,Math.min(rest/2,90));for(const c of k.c){for(const s of c.st)s.y+=d;for(const b in c.at)c.at[b].y+=d}k.end+=d}
  if(loose){loose.ly=Math.min(H-keyH-14-lbox.offsetHeight,k0(loose)+110);lbox.style.top=n1(loose.ly)+'px'}
  function k0(k){return k.c.length?k.end+34:top}
  map.style.height=root.style.minHeight=n1(H)+'px';$('.mt-key').style.top=n1(H-keyH)+'px';
  const lines=[];
  for(const k of cols)for(const c of k.c){for(const s of c.st)s.el.style.top=n1(s.y)+'px';
    for(const b in c.at){const q=c.at[b],e=[...map.querySelectorAll('.mt-bot.st')].find(z=>z.dataset.b===b);e.style.top=n1(q.y-r)+'px';q.x=q.z==='L'?k.x+k.ll/2:k.sx+cw+k.r-k.rl/2}
    // Each bot has its own upright lane; lanes only move apart where they overlap
    for(const z of 'LR'){const li=c.side[z].map(b=>{const ys=c.st.filter(s=>b in s.t).map(s=>s.y+s.t[b]);return{b,a:Math.min(c.at[b].y,...ys)-12,z:Math.max(c.at[b].y,...ys)+12}}).sort((m,n)=>m.a-n.a),tr=[];
      for(const q of li){let i=tr.findIndex(e=>e<q.a);if(i<0)i=tr.length;tr[i]=q.z;q.i=i}
      const g=z==='L'?k.l-k.ll:k.r-k.rl,sp=Math.min(9,(g-20)/Math.max(1,tr.length-1));for(const q of li){const d=g/2+(tr.length-1)*sp/2-q.i*sp;c.at[q.b].gate=z==='L'?k.sx-d:k.sx+cw+d}}
    for(const s of c.st)for(const e of s.es){const a=c.at[e.b];lines.push({e,s,sh:s.es.length>1,a,left:a.z==='L',cx:a.x,cy:a.y,y:s.y+s.t[e.b],gate:a.gate,x:k.sx})}}
  root._mt={W:root.clientWidth,H,r,map,thick,lines,M};
  map.classList.toggle('mt-enter',!!ctx.enter);if(ctx.enter)ctx.later(()=>map.classList.remove('mt-enter'),700);
  light(root,ctx);
}

/* Routes: level, upright, 45 degrees */
function route(x0,y0,x1,y1,gate){const s=Math.sign(x1-x0),d=y1-y0;if(Math.abs(d)<.6)return`M${n1(x0)} ${n1(y1)}H${n1(x1)}`;
  const v=Math.sign(d),c=Math.min(12,Math.abs(d)/2,Math.abs(gate-x0));return`M${n1(x0)} ${n1(y0)}H${n1(gate-s*c)}L${n1(gate)} ${n1(y0+v*c)}V${n1(y1-v*c)}L${n1(gate+s*c)} ${n1(y1)}H${n1(x1)}`}

function wires(root,ctx){
  const m=root._mt;if(!m||!m.map.isConnected)return;
  if(m.W!==root.clientWidth){render(root,ctx);return wires(root,ctx)}
  const {map,thick,r}=m,{h,theme:T}=ctx,{esc}=h,svg=map.querySelector('.mt-net'),st=n=>map.querySelector(`[data-st="${CSS.escape(n)}"]`),box=e=>{const b=h.box(e,map);return b};
  const nets=[],caps=[],once=[],loop=[],list=m.lines.map(l=>({...l}));
  // The main bot's own project: straight out to the right of its base
  for(const s of m.M.mem){const e=s.es[0],a=[...map.querySelectorAll('.mt-chief .mt-bot')].find(z=>z.dataset.b===e.b)?.querySelector('.mt-av'),p=st(s.n).querySelector('.mt-pic');if(!a||!p)continue;
    const cx=a.offsetLeft+r,q=box(p),c=box(map.querySelector('.mt-chief'));let x=0,y=0;for(let z=a;z&&z!==map;z=z.offsetParent){x+=z.offsetLeft;y+=z.offsetTop}
    list.push({e,s,sh:false,left:true,cx:x+r,cy:y+r,y:Math.abs(q.m-y-r)<8?y+r:q.m,gate:(c.r+q.x)/2,down:q.x<x+r})}
  const by=Object.create(null);for(const l of list){l.w=thick(l.e.n)+(hasFresh(h,l.e.list)?2:0);(by[l.e.b]||=[]).push(l)}
  // Lines out of one picture run side by side, not on top of each other
  for(const g of Object.values(by)){const mid=g.find(l=>Math.abs(l.y-l.cy)<4);for(const l of g){l.o=0;if(l===mid)l.cy=l.y}
    for(const s of [-1,1]){let o=mid?mid.w/2:-3;for(const l of g.filter(l=>l!==mid&&Math.sign(l.y-l.cy)===s).sort((a,b)=>s*(a.y-b.y))){if(!mid&&g.length===1)break;o+=l.w/2+3.5;l.o=cap(s*o,-r*.7,r*.7);o+=l.w/2}}}
  for(const l of list){const {e,s,sh,left,y,w}=l,dx=Math.sqrt(Math.max(0,r*r-l.o*l.o))-3-w/2,x0=l.cx+(left?dx:-dx),c=`var(${h.botVar(e.b)})`,stop=hasStop(h,e.list),tag=`data-b="${esc(e.b)}" data-p="${esc(e.p)}"`,cls=`mt-f${stop?' stop':''}`;
    let end,q;if(sh)end=l.x+26;else{q=box(st(s.n).querySelector('.mt-pic'));end=left?q.x-12:q.r+12}
    const tip=!sh&&!stop&&T.lines.ends?.(end,y,left?'right':'left'),d=l.down?`M${n1(l.cx)} ${n1(l.cy+r)}V${n1(y-r)}`:route(x0,l.cy+l.o,end-(tip?(left?12:-12):0),y,l.gate);
    if(l.down)continue;
    nets.push({w,s:`<g class="${cls} mt-edge" ${tag}>${hasFresh(h,e.list)?`<path class="mt-halo" d="${d}" stroke-width="${w+9}"/>`:''}<path class="mt-ln" d="${d}" stroke="${c}" stroke-width="${w}"/></g>`});
    caps.push(stop?`<g class="${cls}" ${tag}><circle cx="${n1(end)}" cy="${n1(y)}" r="8.500" fill="var(--mt-stop)" stroke="var(--bg)" stroke-width="1.500"/><path d="M${n1(end-2.4)} ${n1(y-3.6)}v7.200m4.800 -7.200v7.200" stroke="var(--bg)" stroke-width="2"/></g>`
      :sh?`<circle class="${cls}" ${tag} cx="${n1(end)}" cy="${n1(y)}" r="5.500" fill="${c}"/>`:tip?`<g class="${cls}" ${tag} style="--c:${c};color:${c}">${tip}</g>`:`<circle class="${cls}" ${tag} cx="${n1(end)}" cy="${n1(y)}" r="6" fill="var(--bg)" stroke="${c}" stroke-width="3.500"/>`);
    // One small thing for each session, only on the line: from the left as far as the stop, from the right under the plate and as far as the plate
    for(const a of e.list){const k=kindOf(a);if(k!=='fresh'&&k!=='run')continue;let x=end;if(sh&&!left){const i=[...st(s.n).querySelectorAll('.mt-ses')].find(z=>(a.id?z.dataset.sid===a.id:z.dataset.ses===a.name));if(i){const b=box(i);x=b.x+Math.min(b.w/2,60)}}(k==='fresh'?once:loop).push({d:route(x0,l.cy+l.o,x,y,l.gate),e})}
  }
  for(const s of new Set(list.filter(l=>l.sh).map(l=>l.s))){const t=list.filter(l=>l.s===s).map(l=>l.y),x=list.find(l=>l.s===s).x;caps.unshift(`<rect class="mt-f" data-p="${esc(s.n)}" x="${n1(x+16)}" y="${n1(Math.min(...t)-12)}" width="20" height="${n1(Math.max(...t)-Math.min(...t)+24)}" rx="10" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.500"/>`)}
  svg.innerHTML=`${nets.sort((a,b)=>b.w-a.w).map(x=>x.s).join('')}<g>${caps.join('')}</g>`;
  // At most 3 on the lines at a time: starts first, three by three; the places left are for working ones
  const tag=(g,e)=>{if(g){g.classList.add('mt-f');g.dataset.b=e.b;g.dataset.p=e.p}};
  once.forEach((x,i)=>tag(ctx.travel(svg,x.d,{dur:900,delay:200+Math.floor(i/3)*1100}),x.e));
  loop.slice(0,Math.max(0,3-once.length)).forEach((x,i)=>tag(ctx.travel(svg,x.d,{loop:true,dur:2800,delay:i*800}),x.e));
  light(root,ctx);
}

/* A choice or a hover lights only its lines and stops; a line with a start is lit too; what waits (.stop) never fades */
function light(root,ctx){
  const {h,D}=ctx,c=ctx.hover||ctx.pin,E=D.edges,calm=root.classList.contains('settle'),fr=calm?[]:[...E,...D.loose].filter(e=>hasFresh(h,e.list)),on=[...(c?E.filter(e=>c.bot?e.b===c.bot:e.p===c.proj):[]),...fr];
  const B=new Set(on.map(e=>e.b)),Q=new Set(on.map(e=>e.p)),K=new Set(on.map(e=>e.b+'|'+e.p));if(c?.bot)B.add(c.bot);if(c?.proj)Q.add(c.proj);
  const sum=root.querySelector('.mt-sum');if(sum)sum.innerHTML=c?h.splitOf(c):'';
  root.classList.toggle('dim',!!(c||fr.length));
  root.querySelectorAll('.mt-f').forEach(x=>{const {b,p}=x.dataset;x.classList.toggle('hot',x.classList.contains('fresh')||('free' in x.dataset?!!c?.proj&&c.proj===p||Q.has(p)&&!root.querySelector(`[data-st="${CSS.escape(p)}"].sh`):b!=null&&p!=null?K.has(b+'|'+p)||c?.proj===p:b!=null?B.has(b):Q.has(p)))});
  root.querySelectorAll('[data-bot],[data-proj]').forEach(x=>x.setAttribute('aria-pressed',!!ctx.pin&&(x.dataset.bot?x.dataset.bot===ctx.pin.bot:x.dataset.proj===ctx.pin.proj)));
}
const drawing: LayoutDrawing = {id:'metro',render,wires,light};
export default drawing;
