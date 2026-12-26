// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The left to right layout: bots on the left, projects on the right, sessions beside their project.
   render only puts things in; wires measures them, sets their places and draws the lines, so the containers of all six themes fit. All class names begin with ol-. */
import { isFew, type LayoutDrawing } from '../drawing.ts'
import { esc, kindOf } from '../parts.ts'
import { words } from '../words.ts'

const css=`
.ol{position:relative;width:100%;height:100%;overflow:auto hidden}
.ol-in{position:relative;min-width:960px}.ol.few .ol-in{min-width:600px}
/* With little to draw it fits a narrow page: names under the bots, and long ones cut */
.ol.slim :is(.ol-nm,.ol-b.under) b{max-width:140px;overflow:hidden;text-overflow:ellipsis}
.ol-w{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.ol-w path{fill:none}
.ol-w .halo{stroke:var(--bg)}
.ol-w .wire,.ol-w .glow{stroke:var(--c)}
.ol-w .glow{opacity:.26}
.ol-w .tail{stroke:var(--muted);opacity:.6;stroke-width:1.5}
.ol-w .stop{stroke:var(--stop);opacity:1}
.ol-in>:not(svg):not(.ov-mote){position:absolute}
.ol button{color:var(--ink)}
.ol svg{display:block;flex:none}
.ol b{display:block;font-weight:600;white-space:nowrap}
.ol i{display:block;font-size:12px;line-height:17px;color:var(--muted);white-space:nowrap}
.ol .nd{color:var(--wait);font-weight:600}.ol .st{color:var(--stop)}
.ol .sh{color:var(--ink);font-weight:600}
.ol-g{flex:none;display:block;line-height:0}
.ol-b{display:flex;align-items:center;gap:12px;font-size:16px;line-height:22px;text-align:right}
.ol-b.under{flex-direction:column;gap:3px;text-align:center}
.ol-b.after{text-align:left;gap:8px;font-size:14px;line-height:19px}
.ol-idle{display:flex;flex-wrap:wrap;align-items:flex-start;row-gap:10px}
.ol-idle .ol-b{font-size:14px;line-height:19px}.ol-idle b{font-weight:500}.ol-idle .under{min-width:88px}
.ol-t{text-align:left}
.ol button:hover b{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.ol-lab{font-size:12px;line-height:16px;color:var(--muted);white-space:nowrap}
.ol-alone{display:flex;flex-wrap:wrap;align-items:flex-start;gap:14px 28px}
.ol-o{display:flex;align-items:flex-start;gap:10px}
.ol-o>div{display:flex;flex-direction:column;align-items:flex-start}
.ol-o b{font-size:14px;line-height:19px}
.ol-o .ol-c{height:var(--h);max-width:224px;margin:4px 0 2px;gap:6px}
.ol-lock{display:flex;align-items:center;gap:8px;min-height:28px;font-size:14px;line-height:19px}
.ol-lock b{font-weight:500}
.ol [data-kind]{--st:var(--done)}.ol :is([data-kind=run],[data-kind=fresh]){--st:var(--run)}.ol [data-kind=stop]{--st:var(--stop)}.ol [data-kind=watch]{--st:var(--watch)}.ol [data-kind=fail]{--st:var(--ink)}
.ol-c{display:flex;align-items:center;gap:8px;padding:0 10px 0 8px;border:1px solid color-mix(in srgb,var(--st) 55%,var(--hair));border-radius:9px;background:color-mix(in srgb,var(--st) 6%,var(--panel))}
.ol-c em{font-style:normal;font-size:12px;font-weight:600;color:var(--st);white-space:nowrap;flex:none}
.ol-c b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:14px}
.ol-c[data-kind=stop]{border:2px solid var(--stop);padding:0 9px 0 7px}
.ol button.ol-c:hover b{text-decoration:none}.ol-c:hover{border-color:var(--st)}
.ol-d{display:flex;flex-direction:column}
.ol-f{align-self:flex-start;display:flex;align-items:center;gap:6px;min-height:24px;font-size:13px;white-space:nowrap}
.ol .ol-f{color:var(--muted)}.ol-f:hover{text-decoration:underline;text-underline-offset:4px}
.ol-f>svg:first-child{color:var(--done)}.ol-f[data-kind=unknown]>svg:first-child{color:var(--muted)}
.ol-f .cv{transform:rotate(90deg)}.ol-f[aria-expanded=true] .cv{transform:rotate(-90deg)}
.ol-s{display:flex;align-items:center;gap:8px;min-height:28px;max-width:100%;font-size:13px}
.ol-s span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ol-s i{margin-left:auto}
.ol-s:hover span{text-decoration:underline;text-underline-offset:4px}
.ol-k{left:0;right:0;bottom:0;height:20px;display:flex;align-items:center;gap:18px;font-size:12px;color:var(--muted);white-space:nowrap}
.ol-k span{display:inline-flex;align-items:center;gap:7px}
.ol-k p{margin-left:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--ink);font-size:13px}
@media (max-width:640px){.ol :is(.ol-f,.ol-s,.ol-lock,.ol-idle .ol-b,.ol-o>button,.ol-o>div>button){min-height:44px}.ol-box::after{content:'';position:absolute;inset:-5px 0}}
/* Fades under a filter; with only a start it comes back just before the 8 s end. .keep = the path of one that waits, which never fades */
.ol.ready .x{transition:opacity .2s}
:is(.ol.foc,.stage:not(.settle) .ol.lit) .x:not(.hot,.keep){opacity:.4}
:is(.ol.foc,.stage:not(.settle) .ol.lit) .ol-w .x:not(.hot,.keep){opacity:.14}
[data-motion=on] .ol.enter .ol-b .ol-g{animation:ol-pop .3s cubic-bezier(.16,1,.3,1) backwards}
[data-motion=on] .ol.enter .edge>*{animation:ol-fade .18s ease-out .12s backwards}
[data-motion=on] .ol.enter :is(.ol-box,.ol-t,.ol-plug,.ol-c,.ol-d,.ol-alone,.ol-lock){animation:ol-fade .18s ease-out .2s backwards}
[data-motion=on] .ol .ol-c.fresh{animation:ol-pop .35s cubic-bezier(.16,1,.3,1) .75s backwards}
[data-motion=on] .ol .ol-b.new .ol-g{animation:ol-nudge .45s cubic-bezier(.16,1,.3,1)}
@keyframes ol-pop{from{opacity:0;transform:scale(.8)}}
@keyframes ol-fade{from{opacity:0}}
@keyframes ol-nudge{40%{transform:scale(1.1)}}
`;
const $=(s,r)=>r.querySelector(s), $$=(s,r)=>[...r.querySelectorAll(s)];
const lerp=(a,b,k)=>a+(b-a)*k, clamp=(a,x,b)=>Math.max(a,Math.min(b,x)), sum=a=>a.reduce((x,y)=>x+y,0);
const bez=(x0,y0,x1,y1)=>{const d=(x1-x0)*.5;return `C${x0+d} ${y0} ${x1-d} ${y1} ${x1} ${y1}`};
const RANK=['stop','fresh','fail','run','watch'], STEP_Y=5;
let last=null;

/* From top to bottom in the order of the shell (shared ones on top, few crossings, pinned ones first in their group); projects of only the main bot are in the top row */
function arrange({RAW,D}){
  const B=D.best.B,P=[...D.best.S,...D.best.T],rest=D.pOrder.filter(n=>!P.includes(n)),has=n=>RAW.projects.find(p=>p.name===n).bots.length>0;
  return {B,P,own:rest.filter(has),alone:rest.filter(n=>!has(n)),chief:D.chief};
}
/* For each project: who it is connected to, what goes on, what is done, what is unknown */
function gather(ctx,n){
  const {D,h}=ctx,es=D.edges.filter(e=>e.p===n),lo=D.loose.find(e=>e.p===n),all=[...es,lo].filter(Boolean),pick=k=>all.flatMap(e=>e[k]);
  return {p:h.project(n),n,es,live:pick('list').sort((a,b)=>RANK.indexOf(kindOf(a))-RANK.indexOf(kindOf(b))),done:pick('done').sort((a,b)=>a.hours-b.hours),unknown:pick('unknown'),loose:lo?lo.done.length:0,total:h.totalOf(n)};
}
const size=(root,ctx)=>({W:Math.max(isFew(ctx)?600:960,root.clientWidth),H:root.clientHeight});
const slimOf=(W,ctx)=>W<960&&isFew(ctx);
const tightOf=H=>H<690, touch=()=>innerWidth<=640;

function render(root,ctx){
  const {RAW,D,theme:T,h}=ctx,{W,H}=size(root,ctx),slim=slimOf(W,ctx),tight=slim||tightOf(H),t=clamp(0,(W-1010)/300,1);
  const A=arrange(ctx),R=tight?31:Math.round(lerp(34,41,t));
  const need=n=>n?`<i class="nd">${words.waiting(n)}</i>`:'', fresh=b=>D.edges.some(e=>e.b===b&&e.hot);
  const g=(n,s)=>`<span class="ol-g">${T.avatar(n,{size:s})}</span>`;
  const bot=(n,s,cls,count)=>{const b=RAW.bots.find(b=>b.name===n),tx=`<span><b>${esc(n)}</b>${count&&h.counts(n).total?`<i>${words.sessions(h.counts(n).total)}</i>`:''}${need(b.needs_you)}</span>`;
    return `<button class="ol-b x ${cls} ${fresh(n)?'new':''}" data-bot="${esc(n)}" data-key="b-${esc(n)}" aria-pressed="false">${cls?g(n,s)+tx:tx+g(n,s)}</button>`};
  const chiefs=A.chief.map(n=>{const b=RAW.bots.find(b=>b.name===n);
    return tight?`<button class="ol-b x" data-chief data-bot="${esc(n)}" data-key="b-${esc(n)}" aria-label="${esc(n)}" aria-pressed="false">${g(n,2*R)}</button><span class="ol-t ol-ct x" data-b="${esc(n)}"><b style="font-size:15px;line-height:20px">${esc(n)}</b></span><span class="ol-t ol-cn x" data-b="${esc(n)}">${need(b.needs_you)}</span>`:bot(n,2*R,'under').replace('data-bot','data-chief data-bot')}).join('');
  const me=`<div class="ol-b x ol-me ${tight?'':'under'}">${tight?'':g(RAW.owner.name,2*R)}<span><b>${esc(RAW.owner.name)}</b>${RAW.owner.stopped?`<i class="nd st">${words.stopped(RAW.owner.stopped)}</i>`:''}${RAW.owner.needs_you_total?`<i class="nd">${words.waitingAll(RAW.owner.needs_you_total)}</i>`:''}</span>${tight?g(RAW.owner.name,2*R):''}</div>`;
  // Containers: shared ones all have one width, and the tallest stays under the limit; one of a single bot is a size smaller
  const rows=[...A.own,...A.P].map(n=>gather(ctx,n)),box=(r,w)=>T.box(r.p,{w,live:r.live.length,slots:h.slots(r.n,null)}),maxH=tight?94:clamp(96,94+(H-700)*.15,122),hOf=(r,w)=>{const m=/^\s*<svg[^>]*?\sheight="([\d.]+)/.exec(box(r,w));return m?+m[1]:w*.8};
  let bw=Math.round(tight?116:lerp(124,146,t));const top=w=>Math.max(...rows.filter(r=>r.es.length>1).map(r=>hOf(r,w)),1);
  for(let i=0;i<4&&top(bw)>maxH;i++) bw=Math.floor(bw*maxH/top(bw));
  const card=(s,p)=>`<button class="ol-c x ${s.fresh?'fresh':''}" data-kind="${kindOf(s)}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}" data-p="${esc(p)}" data-b="${esc(s.bot||'')}" title="${esc(h.tip(s))}">${T.session(s,{size:24})}<b>${esc(s.name)}</b><em>${words.state[kindOf(s)]}</em></button>`;
  // Done and unknown: one line each, which opens
  const fold=(r,k,label,note)=>{const a=r[k];if(!a.length) return '';const key=`all-${k}|${r.n}`,open=h.isOpen(key);
    return `<button class="ol-f" data-kind="${k}" data-old="${esc(key)}" data-key="old-${esc(key)}" aria-expanded="${open}">${T.icon('session',{size:18})}${words.folded(label,a.length)}${note||''}<svg class="cv" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M2 .8L6 4L2 7.200" fill="none" stroke="currentColor" stroke-width="1.500"/></svg></button>${open?a.map(s=>`<button class="ol-s" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}" title="${esc(h.tip(s))}">${T.session(s,{size:20})}<span>${esc(s.name)}</span><i>${words.ago(s.hours)}</i></button>`).join(''):''}`};
  const old=r=>`<div class="ol-d x" data-p="${esc(r.n)}">${fold(r,'done',words.state.done,r.es.length&&r.loose?words.ofThemLoose(r.loose,r.done.length):'')}${fold(r,'unknown',words.state.unknown)}</div>`;
  const size2=r=>(r.p.private?'':words.workspaces(r.p.workspaces)+words.comma)+words.sessions(r.total), about=r=>(r.es.length>1&&!r.p.private?words.botCount(r.es.length)+words.comma:'')+size2(r);
  const proj=rows.map(r=>{const sh=r.es.length>1,w=sh?bw:Math.round(bw*.8),N=esc(r.n);
    return `<button class="ol-box x" data-w="${w}" data-proj="${N}" data-key="p-${N}" title="${esc(h.whyAll(r.n))}" aria-label="${N}${words.comma}${esc(about(r))}" aria-pressed="false">${box(r,w)}</button>
<div class="ol-t ol-nm x" data-p="${N}"><b style="font-size:${sh?(tight?17:Math.round(lerp(18,21,t))):15}px;line-height:${sh?26:20}px">${N}</b></div><div class="ol-t ol-mt x" data-p="${N}">${sh&&!r.p.private?`<i class="sh">${words.botCount(r.es.length)}</i>`:''}${tight&&!slim||r.p.private?`<i>${size2(r)}</i>`:`<i>${words.workspaces(r.p.workspaces)}</i><i>${words.sessions(r.total)}</i>`}</div>`
    +(sh?r.es.map(e=>`<span class="ol-plug ol-g x" data-b="${esc(e.b)}" data-p="${N}" title="${esc(e.b)}">${T.avatar(e.b,{size:tight?26:30})}</span>`).join(''):'')
    +r.live.map(s=>card(s,r.n)).join('')+old(r)}).join('');
  const aw=tight?58:Math.round(lerp(62,76,t));
  const lone=A.alone.map(n=>gather(ctx,n)).map(r=>{const N=esc(r.n);return `<div class="ol-o"><button class="x" data-proj="${N}" data-key="p-${N}" title="${esc(h.whyAll(r.n))}" aria-label="${N}${words.comma}${esc(about(r))}" aria-pressed="false">${box(r,aw)}</button><div><button class="x" data-proj="${N}" tabindex="-1" aria-pressed="false"><b>${N}</b><i>${size2(r)}</i></button>${r.live.map(s=>card(s,r.n)).join('')}${old(r)}</div></div>`}).join('');
  // Private: a lock, a name, a total, and nothing else
  const lock=D.locked.map(e=>`<button class="ol-lock x" data-proj="${esc(e.p)}" data-key="p-${esc(e.p)}" aria-pressed="false">${h.lock}<b>${esc(e.p)}</b><i>${words.sessions(e.n)}</i></button>`).join('');
  const k=thick(T),line=w=>`<svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><path d="M0 6H26" stroke="currentColor" stroke-width="${w}"/></svg>`;
  root.innerHTML=`<style>${css}</style><div class="ol ${isFew(ctx)?'few ':''}${slim?'slim ':''}${ctx.motion&&ctx.enter?'pre':''}"><div class="ol-in"><svg class="ol-w" aria-hidden="true"></svg>${me}${chiefs}${A.B.map(n=>bot(n,2*R,slim?'under':'',true)).join('')}
${D.idle.length?`<p class="ol-lab x ol-l1">${words.idleBots}</p>`:''}<div class="ol-idle">${D.idle.map(n=>bot(n,tight?42:58,tight?'after':'under')).join('')}</div>
${proj}${lone?`<p class="ol-lab x ol-l2">${words.looseProjects}</p>`:''}<div class="ol-alone">${lone}</div><div class="ol-lk">${lock}</div>
<div class="ol-k">${h.STEP.map(s=>`<span>${line(s[1]*k)}${s[2]}</span>`).join('')}<p></p></div></div></div>`;
  last={root,ctx,H:0};
}
const thick=T=>clamp(.85,(T.lines.branch||4)/4.5,1.2);

function wires(root,ctx){
  const ol=$('.ol',root);if(!ol) return;
  const inn=$('.ol-in',ol);root.style.minHeight='';inn.style.height='';
  const {D,theme:T,h}=ctx,svg=$('.ol-w',ol),{W,H:H0}=size(root,ctx),few=isFew(ctx),slim=slimOf(W,ctx),tight=!$('.ol-me.under',ol),t=clamp(0,(W-1010)/300,1),A=arrange(ctx),q=s=>CSS.escape(s);
  ol.classList.remove('enter'); // Nothing may be scaled by an entrance while it is measured
  const put=(el,x,y)=>{if(el){el.style.left=x+'px';el.style.top=y+'px'}}, wh=el=>[el.offsetWidth,el.offsetHeight];
  const pic=el=>{const s=$('svg',el);return s?[s.width.baseVal.value,s.height.baseVal.value]:wh(el)};
  const R=$('.ol-me .ol-g',ol).offsetHeight/2;
  // The height of a row: the tallest of container, sessions and name
  const cardH=touch()?44:tight?30:34,gap=tight?4:6,pgap=16,cw=slim?Math.round(clamp(150,W*.3,214)):tight?214:Math.round(lerp(222,268,t));
  ol.style.setProperty('--h',(touch()?44:28)+'px');
  $$('.ol-in>.ol-d',ol).forEach(e=>e.style.width=cw+'px');
  const at=b=>{const i=[...A.chief,...A.B].indexOf(b);return i<0?99:i};
  const parts=new Map;$$('.ol-in>[data-p],.ol-in>.ol-box',ol).forEach(e=>{const n=e.dataset.p??e.dataset.proj;parts.has(n)?parts.get(n).push(e):parts.set(n,[e])});
  const row=n=>{const el=parts.get(n),get=c=>el.filter(e=>e.classList.contains(c)),[box]=get('ol-box'),[done]=get('ol-d'),[nm]=get('ol-nm'),[mt]=get('ol-mt'),plugs=get('ol-plug'),cards=get('ol-c'),[w,hh]=pic(box),cyb=+$('svg',box)?.dataset.cy||hh/2;
    const dh=done.offsetHeight,n1=cards.length+(dh?1:0),lead=Math.min(STEP_Y,hh*.6/Math.max(1,n1-1)),off=(n1*lead)/2+5,items=cards.length*(cardH+gap)+dh,ps=plugs[0]?plugs[0].offsetHeight:0,label=2*Math.max(off+nm.offsetHeight,off+mt.offsetHeight);
    return {n,box,w,hh,cyb,plugs,cards,done,dh,n1,lead,nm,mt,bots:D.edges.filter(e=>e.p===n).map(e=>e.b).sort((a,b)=>at(a)-at(b)),off,items,ps,need:Math.max(tight?0:88,2*Math.max(cyb,hh-cyb),items,label,plugs.length*(ps+pgap)-pgap)}};
  const own=A.own.map(row),mid=A.P.map(row),rows=[...own,...mid],colW=Math.max(0,...rows.map(r=>r.w));
  const topH=Math.max(2*R,...own.map(r=>r.need)),topN=Math.max(1,own.length,A.chief.length),stepT=topH+14,yTop=2+topH/2,yEnd=yTop+(topN-1)*stepT,y0=tight?yEnd+topH/2+12:Math.max(yEnd+R+58,yEnd+topH/2+14);
  // The bottom row: bots without a project, projects without a bot, private projects
  const idle=$('.ol-idle',ol),alone=$('.ol-alone',ol),lk=$('.ol-lk',ol),g2=tight?20:lerp(12,24,t),natural=el=>{el.style.width='max-content';const w=el.offsetWidth;el.style.width='';return w};
  idle.style.columnGap=g2+'px';alone.style.columnGap=(tight?18:28)+'px';
  const lkW=lk.children.length?lk.offsetWidth+(tight?20:32):0,room=W-lkW-(tight?24:44),least=c=>$(c,ol)?.offsetWidth||0,l1=least('.ol-l1'),wi=Math.max(natural(idle),l1),wa=Math.max(natural(alone),least('.ol-l2'));let iw=wi,al=wa;
  if(wi+wa>room){iw=Math.min(wi,Math.max(room*.42,room-wa));idle.style.width=Math.ceil(iw)+1+'px';
    // Once they wrap, only the width really used counts, and the rest goes to the right
    iw=Math.max(l1,...[...idle.children].map(e=>e.offsetLeft+e.offsetWidth));al=Math.min(wa,room-iw)}
  idle.style.width=Math.ceil(iw)+1+'px';alone.style.width=Math.ceil(al)+1+'px';
  const band=Math.max(idle.offsetHeight,alone.offsetHeight,lk.offsetHeight),tail=band+22+(tight?28:32),sp=8,used=sum(mid.map(r=>r.need))+sp*Math.max(0,mid.length-1),under=slim?Math.max(0,...$$('.ol-b.under>span:last-child',ol).map(e=>e.offsetHeight)):0,bg=2*R+(tight?8:12)+under;
  const H=Math.max(H0,Math.ceil(y0+Math.max(used,A.B.length*bg)+tail+8));
  inn.style.height=H+'px';if(H>H0) root.style.minHeight=H+'px';
  // What little there is stays together at the top; only the key is at the bottom
  const Hb=few?Math.min(H,Math.ceil(y0+Math.max(used,A.B.length*bg)+tail+(mid.length?96:24))):H;
  const y1=Hb-tail-8,slack=(y1-y0-used)/Math.max(1,mid.length);
  own.forEach((r,i)=>r.y=yTop+i*stepT);
  // Height that is left goes to the rows, half above and half below
  let y=y0+slack/2;mid.forEach(r=>{r.y=y+r.need/2;y+=r.need+slack+sp});
  // Across: the columns of bots, projects and sessions
  const mw=Math.max(...$$('.ol-b:not(.under):not(.after):not(.ol-me) > span:first-child:not(.ol-g)',ol).map(e=>e.offsetWidth),0),bx=slim?Math.max(R,...$$('.ol-b.under',ol).map(e=>e.offsetWidth/2))+2:tight?Math.max(mw+16+R,$('.ol-me',ol).offsetWidth+R+24):Math.max(lerp(178,222,t),mw+12+R);
  const cx=W-cw,nameW=Math.max(0,...rows.flatMap(r=>[r.nm.offsetWidth,r.mt.offsetWidth])),fan=slim?22:lerp(34,52,t),tx=cx-fan-10-nameW-lerp(0,26,t),sx=tx-14-colW;
  // A bot: in the middle of its projects, not too near to another
  const BP=Object.create(null),rowY=n=>rows.find(r=>r.n===n)?.y??y0;
  A.chief.forEach((n,i)=>BP[n]=[bx,yTop+i*stepT]);
  {const want=A.B.map(n=>{const l=D.edges.filter(e=>e.b===n).map(e=>rowY(e.p));return clamp(y0+bg/2,sum(l)/Math.max(1,l.length),y1-bg/2)}),dn=[],up=[],N=want.length;
   for(let i=0;i<N;i++) dn[i]=Math.min(Math.max(want[i],i?dn[i-1]+bg:-1e9),y1-bg/2-(N-1-i)*bg);
   for(let i=N-1;i>=0;i--) up[i]=Math.max(Math.min(want[i],i<N-1?up[i+1]-bg:1e9),y0+bg/2+i*bg);
   A.B.forEach((n,i)=>BP[n]=[bx,(dn[i]+up[i])/2])}
  for(const n in BP){const el=$(`.ol-b[data-bot="${q(n)}"]`,ol),[w,hh]=wh(el),[X,Y]=BP[n];put(el,el.classList.contains('under')?X-w/2:X+R-w,el.classList.contains('under')?Y-R:Y-hh/2)}
  const me=$('.ol-me',ol),mx=bx-2*R-(tight?24:lerp(26,40,t));put(me,slim?0:tight?mx+R-me.offsetWidth:mx-me.offsetWidth/2,yTop-(tight?me.offsetHeight/2:R));
  $$('.ol-ct',ol).forEach(e=>put(e,bx+R+12,BP[e.dataset.b][1]-26));$$('.ol-cn',ol).forEach(e=>put(e,bx+R+12,BP[e.dataset.b][1]+7));
  const yb=Hb-tail+22,yl=Hb-tail+(tight?2:0),beside=iw+(iw?(tight?24:44):0),ix=few&&!rows.length?Math.max(0,(W-lkW-beside-al)/2):0,ax=ix+(few&&!rows.length?beside:Math.max(beside,Math.min(sx,W-lkW-al-1)));
  put($('.ol-l1',ol),ix,yl);put($('.ol-l2',ol),ax,yl);put(idle,ix,yb);put(alone,ax,yb);put(lk,W-lk.offsetWidth,yb);
  /* ---------- Lines ---------- */
  const k=thick(T),out=[],run=[],order=rows.map(r=>r.n),port={},ends=[];
  const col=b=>`--c:var(${h.botVar(b)})`;
  for(const b in BP){const es=D.edges.filter(e=>e.b===b).sort((a,c)=>order.indexOf(a.p)-order.indexOf(c.p)),g=Math.min(tight?13:16,(1.5*R)/Math.max(1,es.length));
    es.forEach((e,i)=>{const dy=(i-(es.length-1)/2)*g;port[b+'|'+e.p]=[BP[b][0]+Math.sqrt(R*R-dy*dy)-2,BP[b][1]+dy]})}
  if(A.chief.length) out.push(`<g class="x"><path d="M${mx+R-1} ${yTop}H${bx-R+1}" stroke="var(--muted)" stroke-width="${3*k}"/></g>`);
  // Everything is put in first and then measured together, or each row would cost a layout
  for(const r of rows){r.bxL=sx+(colW-r.w)/2;put(r.box,r.bxL,r.y-r.cyb);r.box.style.width=r.w+'px';r.box.style.height=r.hh+'px';
    put(r.nm,tx,r.y-r.off-r.nm.offsetHeight);put(r.mt,tx,r.y+r.off)}
  const O=svg.getBoundingClientRect();
  for(const r of rows){
    const bxL=r.bxL,Y=r.y,inside=shape($('svg',r.box),O),rim=(y,dir)=>edge(inside,dir>0?bxL:bxL+r.w,y,dir,r.w)+dir*3;
    const plugX=sx-r.ps-12;
    r.bots.forEach((b,i)=>{const e=D.edges.find(e=>e.b===b&&e.p===r.n),[x0,yy]=port[b+'|'+r.n],pl=r.plugs.find(p=>p.dataset.b===b),py=Y+(i-(r.bots.length-1)/2)*(r.ps+pgap),w=h.widthOf(e.n)*k+(e.hot?2:0);
      let d,x1;
      if(pl){put(pl,plugX,py-r.ps/2);x1=plugX+3;d=`M${x0} ${yy}${bez(x0,yy,x1,py)}`}
      else{x1=rim(Y,1);d=`M${x0} ${yy}${bez(x0,yy,bxL-8,Y)}H${x1}`}
      // The short piece from plug to container: ends at the container's waist, behind the shape
      const ty=Y+clamp(-r.hh*.25,(py-Y)*.25,r.hh*.25),tx1=pl&&rim(ty,1),stub=pl?`M${plugX+r.ps-2} ${py}${bez(plugX+r.ps-2,py,Math.min(bxL+4,tx1),ty)}H${tx1}`:'';
      e.to=pl?`${d}L${plugX+r.ps-2} ${py}${stub.slice(stub.indexOf('C'))}`:d;
      out.push(`<g class="edge x ${e.hot?'fr':''}" data-b="${esc(b)}" data-p="${esc(r.n)}" style="${col(b)}"><path class="halo" d="${d}" stroke-width="${w+7}"/>${e.hot?`<path class="glow" d="${d}" stroke-width="${w+9}"/>`:''}<path class="wire" d="${d}" stroke-width="${w}"/>${stub?`<path class="wire" d="${stub}" stroke-width="${Math.min(w,4)}"/>`:''}${!pl&&T.lines.ends?`<g fill="var(--c)">${T.lines.ends(bxL-2,Y,'right')||''}</g>`:''}</g>`)});
    let y=Y-r.items/2;const lead=r.lead,thin=w=>Math.min(w,Math.max(1,lead*.8));
    [...r.cards,...(r.dh?[r.done]:[])].forEach((el,i)=>{const c=i<r.cards.length,cyi=y+(c?cardH:$('.ol-f',el).offsetHeight)/2,ly=Y+(i-(r.n1-1)/2)*lead,fx=cx-fan,mxb=rim(ly,-1),b=c&&el.dataset.b,kind=c&&el.dataset.kind,e=b&&D.edges.find(e=>e.b===b&&e.p===r.n);
      const d=`M${mxb} ${ly}H${fx}${bez(fx,ly,c?cx:cx-6,cyi)}`;put(el,cx,y);if(c){el.style.width=cw+'px';el.style.height=cardH+'px'}
      out.push(`<g class="edge x" data-p="${esc(r.n)}" ${c?`data-sid="${esc(el.dataset.sid)}"`:''} ${b?`data-b="${esc(b)}"`:''} style="${b?col(b):''}"><path class="${kind==='stop'?'stop':b?'wire':'tail'}" d="${d}" stroke-width="${thin(kind==='stop'?3*k:b?(kind==='fresh'?4.2:2.2)*k:1.5)}"/></g>`);
      if(e&&(kind==='fresh'||kind==='run')) run.push({d:`${e.to}L${mxb} ${ly}${d.slice(d.indexOf('H'))}`,hot:kind==='fresh'});
      y+=c?cardH+gap:r.dh});
  }
  svg.innerHTML=out.join('');
  if(ol.classList.contains('pre')){ol.classList.remove('pre');ol.classList.add('enter')}
  // Dots: each start runs once, three by three; without a start the working ones repeat, at most three
  const hot=run.filter(r=>r.hot),send=()=>hot.splice(0,3).forEach(r=>ctx.travel(svg,r.d,{dur:800,delay:150}));
  if(hot.length){const next=()=>{send();if(hot.length) ctx.later(next,1050)};next()}
  else run.slice(0,3).forEach((r,i)=>ctx.travel(svg,r.d,{loop:true,dur:3400,delay:700+i*900}));
  last={root,ctx,H:root.clientHeight};
  light(root,ctx);
  // Faded from the first frame when it is drawn again, not fading out from full
  ol.classList.remove('ready');requestAnimationFrame(()=>requestAnimationFrame(()=>ol.classList.add('ready')));
}
/* From one side of the container inwards to the edge that is really drawn: a line only touches the edge, so it does not show through a faded shape */
function shape(svg,O){
  const sh=svg?$$('path,rect,circle,ellipse,polygon',svg).filter(e=>!e.closest('clipPath,defs,mask')&&getComputedStyle(e).fill!=='none').map(e=>[e,e.getScreenCTM()?.inverse()]).filter(a=>a[1]):[];
  return sh.length?(x,y)=>{const P=new DOMPoint(x+O.left,y+O.top);return sh.some(([e,m])=>{try{return e.isPointInFill(P.matrixTransform(m))}catch{return false}})}:null;
}
function edge(inside,x,y,dir,w){
  if(!inside) return x;
  for(let i=0;i<w/2;i++) if(inside(x+dir*i,y)) return x+dir*i;
  return x+dir*w*.3;
}
/* Lights only its lines and what they lead to. Starts are lit with what is being looked at; the path of one that waits never fades */
function light(root,ctx){
  const ol=$('.ol',root);if(!ol) return;
  const {D,h}=ctx,hot=D.edges.filter(e=>e.hot),f=ctx.hover||ctx.pin,on=f?D.edges.filter(e=>f.bot?e.b===f.bot:e.p===f.proj):[],byId=new Map(D.ses.map(s=>[s.id,s])),stuck=D.ses.filter(s=>kindOf(s)==='stop').map(s=>({b:s.bot,p:s.project}));
  ol.classList.toggle('foc',!!f);ol.classList.toggle('lit',!!hot.length);
  const any=(a,b,p)=>a.some(e=>(!b||e.b===b)&&(!p||e.p===p));
  for(const n of $$('.x',ol)){const d=n.dataset;let v=false,keep=!!ctx.RAW.owner.stopped&&n.matches('.ol-me');
    if(d.sid){const s=byId.get(d.sid);v=!!s&&(s.fresh||(f?.bot?s.bot===f.bot:f?.proj===s.project));keep=!!s&&kindOf(s)==='stop'}
    else{const b=d.bot||d.b,p=d.proj||d.p;
      if(b||p){keep=!n.matches('.ol-d')&&!(!b&&n.matches('.edge'))&&any(stuck,b,p);
        v=b&&p?any(on,b,p)||any(hot,b,p):b?b===f?.bot||any(on,b)||any(hot,b):p===f?.proj||(!n.matches('.edge,.ol-d')&&(any(on,0,p)||any(hot,0,p)))}}
    n.classList.toggle('hot',!!v);n.classList.toggle('keep',keep);
    if(d.bot||d.proj) n.setAttribute('aria-pressed',!!ctx.pin&&(d.bot?ctx.pin.bot===d.bot:ctx.pin.proj===d.proj));}
  // Lit lines come to the top
  if(!ol.classList.contains('enter')) $$('.ol-w>.edge.hot',ol).forEach(n=>n.parentNode.append(n));
  const news=D.ses.filter(s=>s.fresh),p=$('.ol-k p',ol);
  p.innerHTML=f?h.splitOf(f):news.length?news.map(s=>esc(words.launched(s.bot,s.project))).join(words.semi):'';
  p.title=p.textContent;
}
// The shell draws again only when the width changes; a change of height is handled here
let raf;addEventListener('resize',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{
  if(!last||!last.root.isConnected||!$('.ol',last.root)) return;const {root,ctx:c}=last,inn=$('.ol-in',root),kept=[root.style.minHeight,inn.style.height];
  // The height has to be free to be measured; put back when nothing changed, or the picture would be empty
  root.style.minHeight=inn.style.height='';
  if(root.clientHeight===last.H){[root.style.minHeight,inn.style.height]=kept;return}c.enter=false;$$('.ov-mote',root).forEach(m=>m.remove());render(root,c);wires(root,c)})});
const drawing: LayoutDrawing = {id:'wires',render,wires,light};
export default drawing;
