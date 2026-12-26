// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The top down layout: you and the main bot at the top, a row of bots, a row of projects, and all sessions going on under their project.
   Uses only the parts and colours of ctx.theme. The parts go in first and are measured, then get their places and lines. Without room it scrolls both ways, it is not squeezed. */
import type { LayoutDrawing } from '../drawing.ts'
import { esc, kindOf, ME } from '../parts.ts'
import { words } from '../words.ts'

const ST={stop:'--stop',fresh:'--run',run:'--run',watch:'--watch',fail:'--ink'}, RANK=['stop','fresh','fail','run','watch'];
const CSS=`
.at{position:relative;margin:0 auto;font-size:14px;line-height:20px}
.at-ln{position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;pointer-events:none;overflow:visible}
.at-ln path{stroke-linejoin:round}
.at-l{fill:none;stroke:var(--c)}.at-halo{fill:none;stroke:var(--bg)}.at-tree{fill:none;stroke:color-mix(in srgb,var(--muted) 45%,var(--bg));stroke-width:1.5}
.at-core{fill:none;stroke:color-mix(in srgb,var(--run) 60%,var(--bg))}
.at-abs{position:absolute;z-index:2}
[data-motion=on] :is(.at-nd,.at-e){transition:opacity .25s}
.at-stop{fill:none;stroke:var(--stop);stroke-width:3.5;stroke-linecap:round}
.at-sum{position:absolute;left:0;top:0;font-size:13px;color:var(--muted);z-index:2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.at-key{position:absolute;left:0;bottom:0;display:flex;gap:18px;font-size:12px;line-height:18px;color:var(--muted);white-space:nowrap}
.at-key span{display:flex;align-items:center;gap:7px}
.at-bot{display:flex;flex-direction:column;align-items:center;transform:translateX(-50%);text-align:center;white-space:nowrap}
.at-av{display:block;line-height:0;}
[data-motion=on] .at-av{transition:transform .25s cubic-bezier(.16,1,.3,1)}
[data-motion=on] button.at-bot:hover .at-av{transform:scale(1.04)}
.at-bot .n{font-size:15px;font-weight:600;margin-top:5px;width:max-content;max-width:140px;overflow-wrap:anywhere;white-space:normal}
.at-bot .q{font-size:12px;line-height:16px;color:var(--wait)}
.at-idle .n{font-size:14px;font-weight:400;color:var(--muted);max-width:100px}
.at-pj{display:block;text-align:left;white-space:nowrap}
.at-box{position:relative;display:block;line-height:0;margin-bottom:8px;width:max-content}
.at-box svg{display:block}
.at-pj .n,.at-pj .m{display:block;width:max-content}
.at-pj .n{font-size:15px;line-height:22px;font-weight:600}
.at-pj.sh .n{font-size:18px;line-height:24px}.at-pj.lone .n{font-size:14px;font-weight:500}
.at-pj .m{font-size:12px;line-height:18px;color:var(--muted)}.at-pj .m.j{color:var(--ink);font-weight:600}
.at-pj:hover .n{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.at-pj .n{max-width:var(--cw);overflow-wrap:anywhere;white-space:normal}
.at-cap{font-size:12px;line-height:18px;color:var(--muted);white-space:nowrap}
.at-priv{display:flex;align-items:center;gap:9px;min-height:36px;text-align:left;white-space:nowrap;font-size:13px;line-height:18px}
.at-priv>svg{display:block;color:var(--muted)}.at-priv .m{display:block;font-size:12px;color:var(--muted)}
.at-col{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.at-ss{width:100%;min-height:46px;display:grid;grid-template-columns:26px minmax(0,1fr);column-gap:8px;align-content:center;align-items:center;padding:4px 9px;border:1px solid color-mix(in srgb,var(--st) 55%,var(--hair));border-radius:9px;background:color-mix(in srgb,var(--st) 6%,var(--panel))}
.at-ss[data-k=watch]{border-color:var(--hair);background:var(--panel)}
.at-ss[data-k=stop]{border:2px solid var(--stop);padding:3px 8px}
.at-ss .i{grid-row:1/3;line-height:0;display:grid;place-items:center}
.at-ss .n{font-size:13px;line-height:18px;font-weight:600;overflow-wrap:anywhere}
.at-ss .s{font-size:12px;line-height:16px;font-weight:600;color:var(--st)}
[data-motion=on] .at-ss{transition:opacity .25s,border-color .15s}.at-ss:hover{border-color:var(--st)}
.at-fold{width:100%;display:flex;align-items:center;gap:6px;min-height:24px;font-size:12px;line-height:18px;color:var(--muted);white-space:nowrap}
.at-fold::after{content:'';width:5px;height:5px;margin-top:-3px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}.at-fold[aria-expanded=true]::after{margin-top:3px;transform:rotate(225deg)}
.at-fold:hover{color:var(--ink)}
.at-old{width:100%;min-height:24px;display:grid;grid-template-columns:18px minmax(0,1fr);gap:7px;align-items:center;font-size:12px;line-height:16px;color:var(--muted);overflow-wrap:anywhere}.at-old:hover{color:var(--ink)}.at-old .i{line-height:0}
.at-nar .at-bot .n{font-size:14px;max-width:118px}.at-nar .at-idle .n{font-size:13px;line-height:16px;max-width:80px}
.at-nar .at-pj .n{font-size:14px}.at-nar .at-pj.sh .n{font-size:17px}
.at-slim .at-ss{padding:4px 8px;column-gap:5px;grid-template-columns:18px minmax(0,1fr)}.at-slim .at-ss[data-k=stop]{padding:3px 7px}.at-slim .at-ss .n{grid-column:1/3;grid-row:1;font-size:12px;line-height:17px}.at-slim .at-ss .i{grid-row:2}.at-slim .at-ss .i svg{width:18px;height:18px}
:lang(en) .at-priv .n{display:block;max-width:104px;overflow:hidden;text-overflow:ellipsis}
@media (max-width:640px){:lang(en) .at-bot.at-chief .n{max-width:88px}}
@media (pointer:coarse),(max-width:640px){.at-fold,.at-old,.at-priv{min-height:44px}}
.at-foc .at-nd:not(.lit,[data-k=stop]){opacity:.38}.at-foc .at-e:not(.lit,[data-k=stop]){opacity:.14}.at-foc .at-tree{opacity:.4}.at-foc .ov-mote.loop{visibility:hidden}
@keyframes at-hand{0%,82%,100%{transform:none}87%,95%{transform:translateY(-3px)}91%{transform:none}}
@keyframes at-fade{from{opacity:0}}
@keyframes at-pop{0%{opacity:0;transform:scale(.8)}100%{opacity:1;transform:none}}
@keyframes at-nudge{25%{transform:translateY(6px) scale(1.04)}60%{transform:translateY(-3px)}}
[data-motion=on] .at-ss[data-k=stop] .i{animation:at-hand 4s ease-in-out infinite}
[data-motion=on] .at-enter .at-bot{animation:at-fade .25s backwards}
[data-motion=on] .at-enter .at-pj{animation:at-fade .2s .1s backwards}
[data-motion=on] .at-enter .at-ss{animation:at-fade .2s .2s backwards}
[data-motion=on] .at-enter .at-ln{animation:at-fade .18s .15s backwards}
[data-motion=on] .at-go .at-ss.hot:not([data-k=stop]){animation:at-pop .36s cubic-bezier(.34,1.5,.5,1) 1.1s backwards}
[data-motion=on] .at-go .at-bot.hot .at-av{animation:at-nudge .5s cubic-bezier(.16,1,.3,1)}`;

const mid=(a,b,u)=>a+(b-a)*u, clamp=(a,v,b)=>Math.max(a,Math.min(v,b)), r1=v=>Math.round(v*10)/10;
/* A line with square corners, slightly rounded */
function bend(pts,r){let d=`M${pts[0].map(r1).join(' ')}`;
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],c=pts[i+1];if(!c){d+=`L${b.map(r1).join(' ')}`;break}
    const p=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.hypot(c[0]-b[0],c[1]-b[1]),q=Math.min(r,p/2,n/2);if(q<.5){d+=`L${b.map(r1).join(' ')}`;continue}
    d+=`L${r1(b[0]+(a[0]-b[0])/p*q)} ${r1(b[1]+(a[1]-b[1])/p*q)}Q${b.map(r1).join(' ')} ${r1(b[0]+(c[0]-b[0])/n*q)} ${r1(b[1]+(c[1]-b[1])/n*q)}`}
  return d}
/* A shape's real outline: from (x,y) in one direction, to the first thing with a colour. In window coordinates */
function edgeOf(svg,x,y,dx,dy,max){
  const el=[...svg.querySelectorAll('path,rect,circle,ellipse,polygon')].filter(e=>!e.closest('defs,clipPath,mask,symbol,pattern')&&e.getScreenCTM()&&getComputedStyle(e).fill!=='none').map(e=>({e,m:e.getScreenCTM().inverse()}));
  for(let s=0;s<=max;s+=1.5){const p=new DOMPoint(x+dx*s,y+dy*s);if(el.some(({e,m})=>{try{return e.isPointInFill(p.matrixTransform(m))}catch{return false}}))return s}
  return max}
/* Things in a row, each with a wanted place and a smallest gap: keeps their order, moves them as little as possible, and stays within [lo,hi] */
function spread(want,gap,lo,hi){
  const off=[0];gap.forEach((g,i)=>off.push(off[i]+g));const S=[];
  want.forEach((v,i)=>{let s={v:v-off[i],n:1};while(S.length&&S.at(-1).v>s.v){const q=S.pop();s={v:(q.v*q.n+s.v*s.n)/(q.n+s.n),n:q.n+s.n}}S.push(s)});
  const end=hi-off[want.length-1];return S.flatMap(s=>Array(s.n).fill(s.v)).map((v,i)=>Math.max(lo,Math.min(v,Math.max(lo,end)))+off[i])}
/* Order from left to right: the two rows in turn, by the average place of the other, at most 4 rounds, and the one with fewest crossings stays. A tie keeps the order; a pinned project is the first of its group.
   Only owners count, not states, so nothing jumps when a state changes */
function arrange(RAW,D){
  const chief=b=>D.chief.includes(b),own=RAW.projects.filter(p=>!p.apart).map(p=>({p,pin:!!p.pinned,bots:[...new Set(D.edges.filter(e=>e.p===p.name).map(e=>e.b))]}));
  const pinFirst=a=>[...a.filter(o=>o.pin),...a.filter(o=>!o.pin)], names=RAW.bots.map(b=>b.name).filter(b=>!chief(b));
  let B=names.filter(b=>own.some(o=>o.bots.includes(b)));const top=pinFirst(own.filter(o=>o.bots.length&&o.bots.every(chief))),lone=pinFirst(own.filter(o=>!o.bots.length)),idle=names.filter(b=>!B.includes(b));
  let Q=pinFirst(own.filter(o=>o.bots.some(b=>B.includes(b)))),best=null;const avg=(a,z)=>a.length?a.reduce((x,y)=>x+y,0)/a.length:z;
  const sortBy=(a,f)=>a.map((x,i)=>[x,f(x),i]).sort((x,y)=>x[1]-y[1]||x[2]-y[2]).map(x=>x[0]);
  const cost=()=>{const E=Q.flatMap((o,j)=>o.bots.filter(b=>B.includes(b)).map(b=>[B.indexOf(b),j]));let c=0;for(let i=0;i<E.length;i++)for(let j=0;j<i;j++)if((E[i][0]-E[j][0])*(E[i][1]-E[j][1])<0)c++;return c};
  for(let k=0;k<4;k++){
    Q=pinFirst(sortBy(Q,o=>avg(o.bots.map(b=>B.indexOf(b)).filter(i=>i>=0),0)));
    const c1=cost();if(!best||c1<best.c)best={c:c1,B,Q};
    B=sortBy(B,b=>avg(Q.flatMap((o,j)=>o.bots.includes(b)?[j]:[]),0));
    const c2=cost();if(c2<best.c)best={c:c2,B,Q};if(!best.c)break}
  return {B:best?.B||[],top,use:best?.Q||[],lone,cols:[...top,...(best?.Q||[]),...lone],idle,priv:RAW.projects.filter(p=>p.apart)}}

let G=null; // The last placing, for wires
function render(root,ctx){
  const {RAW,D,theme:t,h}=ctx,{esc}=h,A=arrange(RAW,D),aw=root.clientWidth,ah=root.clientHeight,cols=A.cols;
  const nar=aw<1180,u=clamp(0,(ah-610)/150,1),fresh=D.ses.some(s=>s.fresh)&&!root.classList.contains('settle');
  const Z={pair:Math.round(mid(54,76,u)),bot:Math.round(mid(64,92,u)),idle:Math.round(mid(52,62,u))};
  const hotB=b=>D.ses.some(s=>s.fresh&&s.bot===b), hotP=p=>D.ses.some(s=>s.fresh&&s.project===p), need=n=>h.by(RAW.bots,n)?.needs_you||0;
  // For each project: all that wait, just started, work or watch; done and unknown get one line each, which opens
  cols.forEach(o=>{const a=D.ses.filter(s=>s.project===o.p.name).map(s=>({s,k:kindOf(s)})),old=k=>a.filter(x=>x.k===k).map(x=>x.s).sort((x,y)=>x.hours-y.hours);
    o.live=a.filter(x=>RANK.includes(x.k)).sort((x,y)=>RANK.indexOf(x.k)-RANK.indexOf(y.k)||A.B.indexOf(x.s.bot)-A.B.indexOf(y.s.bot));o.done=old('done');o.unknown=old('unknown');
    o.lines=[...new Set(o.live.map(x=>x.s.bot).filter(Boolean))].length;o.pad=(nar?14:18)+Math.max(0,o.lines-1)*Math.min(6.5,40/o.lines)});
  // Column widths: the smallest first, the rest in proportion; too wide leaves margins, wider than the window scrolls
  const wt=o=>o.bots.length>1?1.25:o.bots.length?1.1:1;cols.forEach(o=>o.w=(o.bots.length>1?166:A.top.includes(o)?138:o.bots.length?144:128)+o.pad-(nar?14:18));
  const base=cols.reduce((a,o)=>a+o.w,0),free=Math.max(aw,A.B.length*118+A.idle.length*84)-base,wts=cols.reduce((a,o)=>a+wt(o),0);
  if(free>0)cols.forEach(o=>o.w=Math.min(o.w+free*wt(o)/wts,Math.max(o.w,250*wt(o))));
  // Container size: first the proportions of each theme. Shared ones are the largest, and one of a single bot is never taller than those
  const probe=root.appendChild(document.createElement('div'));probe.style.cssText='position:absolute;visibility:hidden';
  const ratio=new Map(cols.map(o=>{probe.innerHTML=t.box(o.p,{w:100,live:0,name:false});const r=probe.firstElementChild.getBoundingClientRect();return[o,r.height/r.width]}));probe.remove();
  const sh=cols.filter(o=>o.bots.length>1),big=sh.length?sh:cols,wBig=Math.min(...big.map(o=>o.w-o.pad-14),138,mid(88,126,u)/Math.max(...big.map(o=>ratio.get(o)))),low=Math.min(...big.map(o=>ratio.get(o)))*wBig;
  const widthOf=o=>Math.round(o.bots.length>1?wBig:Math.max(58,Math.min(wBig*(o.bots.length?.84:.74),low*.92/ratio.get(o))));
  const bot=(b,size,cls)=>`<button class="at-abs at-nd at-bot ${cls}${hotB(b)?' hot':''}" data-bot="${esc(b)}" data-key="b-${esc(b)}" data-b="${esc(b)}"><span class="at-av" data-g="${esc(b)}">${t.avatar(b,{size})}</span><span class="n" data-t>${esc(b)}</span>${need(b)?`<span class="q" data-t>${words.waiting(need(b))}</span>`:''}</button>`;
  const pj=(o,i)=>{const p=o.p,k=o.bots.length,loose=D.loose.find(e=>e.p===p.name)?.n||0,all=h.totalOf(p.name);
    const m=p.private?[words.sessions(all)]:[k>1&&words.botCount(k),words.workspaces(p.workspaces),words.sessions(all)+(k&&loose?words.comma+words.freeOnes(loose):'')].filter(Boolean);
    return `<button class="at-abs at-nd at-pj${k>1?' sh':k?'':' lone'}${hotP(p.name)?' hot':''}" data-i="${i}"${o.live.some(x=>x.k==='stop')?' data-k="stop"':''} data-proj="${esc(p.name)}" data-key="p-${esc(p.name)}" data-p="${esc(p.name)}" title="${esc(h.whyAll(p.name))}" style="--cw:${Math.floor(o.w-o.pad-8)}px"><span class="at-box" data-g="${esc(p.name)}">${t.box(p,{w:widthOf(o),live:h.slots(p.name,null).filter(Boolean).length,slots:h.slots(p.name,null),name:false})}</span><span class="n" data-t>${esc(p.name)}</span>${m.map((v,j)=>`<span class="m${k>1&&!j&&!p.private?' j':''}" data-t>${v}</span>`).join('')}</button>`};
  const card=(o,{s,k},j)=>`<button class="at-nd at-ss${s.fresh?' hot':''}" data-j="${j}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}" data-b="${esc(s.bot||'')}" data-p="${esc(s.project)}" data-k="${k}" title="${esc(h.tip(s))}" style="--st:var(${ST[k]})"><span class="i">${t.session(s,{size:nar?22:26})}</span><span class="n" data-t>${esc(s.name)}</span><span class="s" data-t>${words.state[k]}</span></button>`;
  const fold=(o,a,w)=>{if(!a.length)return'';const key=`top-${w}|${o.p.name}`,open=h.isOpen(key),p=esc(o.p.name);
    return `<button class="at-nd at-fold" data-old="${esc(key)}" data-key="old-${esc(key)}" data-p="${p}" aria-expanded="${open}" aria-label="${p}${words.comma}${words.folded(words.state[w],a.length)}"><span data-t>${words.folded(words.state[w],a.length)}</span></button>`+(open?a.map(s=>`<button class="at-nd at-old" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}" data-p="${p}" data-b="${esc(s.bot||"")}"><span class="i">${t.session(s,{size:18})}</span><span data-t>${esc(s.name)}</span></button>`).join(''):'')};
  const stack=(o,i)=>`<div class="at-abs at-col${o.w-o.pad-10<165?' at-slim':''}" data-i="${i}" style="width:${r1(Math.min(o.w-o.pad-10,210))}px">${o.live.map((x,j)=>card(o,x,j)).join('')}${fold(o,o.done,'done')}${fold(o,o.unknown,'unknown')}</div>`;
  const L=t.lines,wd=n=>n>=5?Math.min(L.trunk,8):n>=2?Math.min(L.branch,5):n?Math.min(L.twig,2.6):h.THIN;
  const key=words.steps.map(([n,l])=>`<span><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" stroke="currentColor" stroke-width="${wd(n)}"/></svg>${l}</span>`).join('');
  root.classList.toggle('dim',fresh);
  root.innerHTML=`<style>${CSS}</style><div class="at${nar?' at-nar':''}${ctx.enter?' at-enter':''}${fresh?' at-go':''}"><svg class="at-ln" aria-hidden="true"></svg><p class="at-sum" data-t></p>
  ${D.chief.map(b=>bot(b,Z.pair,'at-chief')).join('')}<div class="at-abs at-nd at-bot at-me"${RAW.owner.stopped?' data-k="stop"':''}><span class="at-av" data-g="${esc(ME)}">${t.avatar(ME,{size:Z.pair})}</span><span class="n" data-t>${esc(RAW.owner.name)}</span>${RAW.owner.stopped?`<span class="q" style="color:var(--stop)" data-t>${words.stopped(RAW.owner.stopped)}</span>`:''}${RAW.owner.needs_you_total?`<span class="q" data-t>${words.waiting(RAW.owner.needs_you_total)}</span>`:''}</div>
  ${A.priv.map(p=>`<button class="at-abs at-nd at-priv" data-proj="${esc(p.name)}" data-key="p-${esc(p.name)}" data-p="${esc(p.name)}">${h.lock}<span><span class="n" data-t>${esc(p.name)}</span><span class="m" data-t>${words.sessions(h.totalOf(p.name))}</span></span></button>`).join('')}
  ${A.B.map(b=>bot(b,Z.bot,'at-act')).join('')}${A.idle.map(b=>bot(b,Z.idle,'at-idle')).join('')}${A.lone.length?`<p class="at-abs at-nd at-cap" data-t>${words.looseProjects}</p>`:''}${cols.map(pj).join('')}${cols.map(stack).join('')}
  <div class="at-key" data-t>${key}<span>${words.lineColour}</span></div></div>`;
  place(root,ctx,{A,cols,ah,aw,nar,u,wd,Z});light(root,ctx)}

function place(root,ctx,o){
  const {A,cols,ah,aw,nar,u,wd,Z}=o,{D}=ctx,map=root.querySelector('.at'),$$=s=>[...map.querySelectorAll(s)],bots=new Map($$('.at-bot[data-b]').map(n=>[n.dataset.b,n])),el=b=>bots.get(b);
  const chief=D.chief.map(el),me=map.querySelector('.at-me'),row=[...A.B,...A.idle],rowEl=row.map(el),pjs=$$('.at-pj'),stacks=$$('.at-col'),priv=$$('.at-priv'),cap=map.querySelector('.at-cap'),H=n=>n.offsetHeight,maxH=a=>Math.max(0,...a.map(H));
  // Across: projects by column width; a bot straight above its projects, and no two names touch
  const half=rowEl.map(n=>n.offsetWidth/2),gap=half.slice(1).map((v,i)=>v+half[i]+(nar?10:22)),colW=cols.reduce((a,c)=>a+c.w,0),botW=(half[0]||0)+(half.at(-1)||0)+gap.reduce((a,b)=>a+b,0),W=Math.ceil(Math.max(aw,colW,botW));
  map.style.width=W+'px';root.style.overflowX=W>aw+1?'auto':'';
  let x=(W-colW)/2;cols.forEach((c,i)=>{const b=pjs[i].firstElementChild;c.x=x;c.l=x+c.pad;c.bw=b.offsetWidth;c.bh=b.offsetHeight;c.cx=c.l+c.bw/2;x+=c.w});
  const bx=Object.create(null),lone=cols.filter(c=>!c.bots.length),mean=a=>a.reduce((p,q)=>p+q,0)/a.length,l0=lone[0]?.x??W-lone.length,l1=lone.length?lone.at(-1).x+lone.at(-1).w:W,ip=clamp(84,(l1-l0)/(A.idle.length||1),130),ic=A.B.length?Math.max((l0+l1)/2,W-botW):cols.length?(cols[0].x+cols.at(-1).x+cols.at(-1).w)/2:W/2;
  const want=row.map(b=>{const c=cols.filter(c=>c.bots.includes(b));return c.length?mean(c.map(c=>c.cx)):ic+(A.idle.indexOf(b)-(A.idle.length-1)/2)*ip}),pos=spread(want,gap,half[0]||0,W-(half.at(-1)||0));row.forEach((b,i)=>bx[b]=pos[i]);
  // Sockets on a project are in the order of the bots; one straight below its bot gets a straight line, and no socket is below another bot
  const port={},ps=[];cols.forEach(c=>{const bs=[...c.bots].sort((a,b)=>(bx[a]??-1)-(bx[b]??-1)),g=Math.min(24,c.bw*.2,c.bw*.62/Math.max(1,bs.length-1));bs.forEach((b,i)=>{const v=c.cx+(i-(bs.length-1)/2)*g;port[b+'|'+c.p.name]={x:v};ps.push([b,v])})});
  const fits=(i,v)=>(i?v-bx[row[i-1]]>=gap[i-1]-8:v>=half[0])&&(i<row.length-1?bx[row[i+1]]-v>=gap[i]-8:v<=W-half[i]),clash=(b,v)=>ps.some(q=>q[0]!==b&&Math.abs(q[1]-v)<13);
  A.B.forEach((b,i)=>{const m=ps.filter(q=>q[0]===b&&Math.abs(q[1]-bx[b])<38&&fits(i,q[1])).sort((p,q)=>Math.abs(p[1]-bx[b])-Math.abs(q[1]-bx[b]))[0];if(m)return bx[b]=m[1];
    if(clash(b,bx[b]))for(const d of [8,-8,16,-16,24,-24,32,-32])if(!clash(b,bx[b]+d)&&fits(i,bx[b]+d)){bx[b]+=d;break}});
  // The heights of the level lines: neighbours change places until upright lines cross as few as possible; two that do not overlap share a height
  const seg=Object.fromEntries(A.B.map(b=>[b,D.edges.filter(e=>e.b===b&&port[b+'|'+e.p]).map(e=>port[b+'|'+e.p].x)])),rng=b=>[Math.min(bx[b],...seg[b]),Math.max(bx[b],...seg[b])],inn=(v,r)=>v>r[0]&&v<r[1];
  const above=(b,d)=>(inn(bx[d],rng(b))?1:0)+seg[b].filter(v=>inn(v,rng(d))).length,lv=[...A.B];
  for(let k=0,moved=true;moved&&k<lv.length;k++){moved=false;for(let i=1;i<lv.length;i++)if(above(lv[i],lv[i-1])<above(lv[i-1],lv[i])){[lv[i-1],lv[i]]=[lv[i],lv[i-1]];moved=true}}
  const railed=lv.filter(b=>seg[b].some(v=>Math.abs(v-bx[b])>=1)),lay=Object.create(null);railed.forEach((b,i)=>{const r=rng(b);lay[b]=Math.max(0,...railed.slice(0,i).filter(d=>{const q=rng(d);return r[0]<q[1]+26&&q[0]<r[1]+26}).map(d=>lay[d]+1))});
  // The main bot's lines pass the row of bots: where straight down would hit one, they go round by the nearest gap and turn back above the project
  const holes=[-1e4,...row.flatMap((b,i)=>[bx[b]-half[i],bx[b]+half[i]]),1e4],cuts=ps.filter(q=>!D.chief.includes(q[0])).map(q=>q[1]),via=Object.create(null);
  D.edges.filter(e=>D.chief.includes(e.b)&&port[e.b+'|'+e.p]).forEach(e=>{const q=port[e.b+'|'+e.p].x;let g=null;
    for(let i=0;i<holes.length;i+=2){const a=holes[i]+7,b=holes[i+1]-7;if(b<a)continue;const v=clamp(a,q,b);if(!g||Math.abs(v-q)<Math.abs(g-q))g=v}via[e.p]=g??q});
  const detour=Object.entries(via).some(([p,v])=>D.chief.some(b=>port[b+'|'+p]&&Math.abs(port[b+'|'+p].x-v)>1));
  // Down: the least height first, then what is left goes between the rows
  const pjH=Math.max(0,...pjs.map((n,i)=>H(n)-cols[i].bh)),boxH=Math.max(0,...cols.map(c=>c.bh)),row1=Math.max(maxH([...chief,me]),priv.reduce((a,n)=>a+H(n)+4,0)-14),row2=maxH(rowEl),sesH=Math.max(110,maxH(stacks));
  const nR=1+Math.max(0,...Object.values(lay))+(detour?1:0),f={sum:nar?20:16,a:12,b:12,c:14,rail:16,d:16,e:8,foot:32},need=f.sum+row1+f.a+f.b+row2+f.c+(nR-1)*f.rail+f.d+boxH+pjH+f.e+sesH+f.foot;
  const spare=Math.max(0,ah-need),s=Math.min(spare,190),Hh=Math.max(ah,need);
  const topY=f.sum+s*.06+Math.max(0,spare-190)*.3,pairY=topY+Z.pair/2,busY=topY+row1+f.a+s*.07,botY=busY+f.b+s*.05,railY=botY+row2+f.c+s*.12,rg=f.rail+Math.min(14,s*.1),floor=railY+(nR-1)*rg+f.d+s*.18+boxH,sesY=floor+pjH+f.e+s*.05;
  map.style.height=Math.ceil(Hh)+'px';
  const at=(n,l,t)=>{n.style.left=r1(l)+'px';n.style.top=r1(t)+'px'},all=row.map(b=>bx[b]),pg=mid(74,92,u),c0=all.length?(Math.min(...all)+Math.max(...all))/2:W/2,rowC=W>aw+1?Math.min(c0,aw/2):c0;
  D.chief.forEach((b,i)=>{bx[b]=rowC-pg-i*pg*1.6;at(chief[i],bx[b],topY)});at(me,rowC+pg,topY);map.querySelector('.at-sum').style.maxWidth=Math.round((chief.length?Math.min(...D.chief.map(b=>bx[b])):rowC+pg)-Z.pair/2-20)+'px';
  rowEl.forEach((n,i)=>at(n,bx[row[i]],botY));let py=6;priv.forEach(n=>{at(n,Math.max(Math.min(W,aw)-n.offsetWidth-4,Math.min(W-n.offsetWidth-4,rowC+pg+Z.pair/2+12)),py);py+=H(n)+4});
  cols.forEach((c,i)=>{c.top=floor-c.bh;at(pjs[i],c.l,c.top);c.sy=sesY;at(stacks[i],c.l,sesY)});
  if(cap)at(cap,lone[0].l,floor-Math.max(...lone.map(c=>c.bh))-26);
  const foot=new Map([...chief,...rowEl].map(n=>[n.dataset.b,H(n)]));
  G={root,aw:root.clientWidth,ah,A,cols,bx,port,pairY,busY,botY,rowC,meX:rowC+pg,stem:b=>botY+foot.get(b)+3,ry:b=>railY+(lay[b]||0)*rg,via,viaY:railY+(nR-1)*rg,turnY:(topY+row1+busY)/2,lv,wd,Z,map,pjs,stacks}}

function wires(root,ctx){
  if(!G||G.root!==root||!G.map.isConnected)return;
  if(Math.abs(G.aw-root.clientWidth)>1){ctx.enter=false;render(root,ctx)} // The window became wider or narrower: place everything again
  const {D,theme:t,h}=ctx,{A,cols,bx,port,pairY,busY,botY,rowC,meX,ry,via,viaY,turnY,lv,wd,Z,map,pjs,stacks}=G,{esc}=h,svg=map.querySelector('.at-ln'),R=t.lines.radius,m=map.getBoundingClientRect(),chief=b=>D.chief.includes(b);
  let o='',top='';const runs=[],hots=[];
  // A line ends at the shape's real outline, and 3px further in, where the shape covers it
  cols.forEach((c,i)=>{const g=pjs[i].querySelector('.at-box svg'),y0=c.top+c.bh*.8;c.bots.forEach(b=>{const q=port[b+'|'+c.p.name];q.y=c.top+edgeOf(g,m.left+q.x,m.top+c.top,0,1,c.bh*.6)+3});
    c.side=k=>{const y=y0-k*Math.min(6,c.bh*.5/(c.lines||1));return[c.l+edgeOf(g,m.left+c.l,m.top+y,1,0,c.bw*.4)+3,y]}});
  const kids=[...A.B,...A.idle],tree=d=>`<path class="at-tree" data-w="1.5" d="${d}"/>`;
  if(D.chief.length)o+=tree(`M${r1(bx[D.chief[0]]+Z.pair/2+5)} ${r1(pairY)}H${r1(meX-Z.pair/2-5)}`)+tree(`M${r1(rowC)} ${r1(pairY)}V${r1(busY)}`);
  else if(kids.length)o+=tree(bend([[meX-Z.pair/2-5,pairY],[rowC,pairY],[rowC,busY]],9));
  o+=kids.map(b=>tree(bend([[rowC,busY],[bx[b],busY],[bx[b],botY-3]],9))).join('');
  const route=e=>{const q=port[e.b+'|'+e.p],x=bx[e.b];if(chief(e.b)){const v=via[e.p],down=Math.abs(v-q.x)<1?[[q.x,q.y]]:[[v,viaY],[q.x,viaY],[q.x,q.y]],l=x-Z.pair/2;
    return v<l-8?[[l+3,pairY],[v,pairY],...down]:[[l+3,pairY],[l-14,pairY],[l-14,turnY],[v,turnY],...down]}const y=G.stem(e.b);return Math.abs(x-q.x)<1?[[q.x,y],[q.x,q.y]]:[[x,y],[x,ry(e.b)],[q.x,ry(e.b)],[q.x,q.y]]};
  // A line with a start: 2px thicker, with blue around it and a gap in the ground's colour, so the bot's own colour stays
  const glow=(d,w)=>`<path class="at-core" d="${d}" stroke-width="${w+8}"/><path class="at-halo" d="${d}" stroke-width="${w+4}"/>`;
  const E=D.edges.filter(e=>port[e.b+'|'+e.p]).sort((a,b)=>lv.indexOf(b.b)-lv.indexOf(a.b)||a.n-b.n);
  for(const b of new Set(E.map(e=>e.b))){const es=E.filter(e=>e.b===b),c=`--c:var(${h.botVar(b)})`;
    es.forEach(e=>{e.d=bend(route(e),R);o+=`<path class="at-halo" d="${e.d}" stroke-width="${wd(e.n)+6}"/>`});
    es.forEach(e=>{const q=port[b+'|'+e.p],w=wd(e.n)+(e.hot?2:0),s=`<g class="at-e${e.hot?' hot':''}" data-b="${esc(b)}" data-p="${esc(e.p)}" style="${c}">${e.hot?glow(e.d,w):''}<path class="at-l" data-w="${w}" d="${e.d}" stroke-width="${w}"/>${t.lines.ends?.(r1(q.x),r1(q.y-3),'down')||''}</g>`;if(e.hot)top+=s;else o+=s})}
  // Sessions hang on the left of the project: an upright line for each bot, the one that reaches deepest outside, so that they do not cross
  cols.forEach((c,i)=>{const bs=[];c.live.forEach(({s})=>{if(s.bot){const k=bs.indexOf(s.bot);if(k>=0)bs.splice(k,1);bs.push(s.bot)}});
    const cards=stacks[i].querySelectorAll('.at-ss'),gx=Math.min(6.5,40/(bs.length||1)),y0=stacks[i].offsetTop,legs=c.live.map(({s,k},j)=>({s,k,j,n:bs.indexOf(s.bot)})).filter(x=>x.s.bot);
    legs.sort((a,b)=>b.n-a.n||b.j-a.j).forEach(({s,k,j,n})=>{const el=cards[j],cy=y0+el.offsetTop+el.offsetHeight/2,hx=c.l-9-n*gx,d=bend([c.side(n),[hx,c.side(n)[1]],[hx,cy],[c.l+1,cy]],8),e=E.find(e=>e.b===s.bot&&e.p===c.p.name),w=s.fresh?4.5:2.5;
      const g=`<g class="at-e${s.fresh?' hot':''}" data-b="${esc(s.bot)}" data-p="${esc(c.p.name)}" data-k="${k}" style="--c:var(${h.botVar(s.bot)})">${s.fresh?glow(d,w):''}<path class="at-l" data-w="${w}" d="${d}" stroke-width="${w}"/>${k==='stop'?`<path class="at-stop" d="M${r1(hx+(bs.length>1?0:1))} ${r1(cy)}H${r1(c.l+1)}"/>`:''}</g>`;
      if(s.fresh||k==='stop')top+=g;else o+=g;
      if(e&&(s.fresh||k==='run'))(s.fresh?hots:runs).push(e.d+d.replace('M','L'))})});
  svg.innerHTML=o+top;
  hots.forEach((d,i)=>ctx.travel(svg,d,{dur:1000,delay:250+i*220}));
  runs.slice(0,3).forEach((d,i)=>ctx.travel(svg,d,{loop:true,dur:3600,delay:600+i*1150}));
  light(root,ctx)}

/* A bot or a project chosen or pointed at: its lines and what they lead to are lit, the rest fades. In the 8 s of a start, the new path is lit with the filter. What waits never fades (see the styles) */
function light(root,ctx){
  const map=root.querySelector('.at');if(!map)return;const f=ctx.pin||ctx.hover,hot=root.classList.contains('dim'),{edges}=ctx.D;
  const sum=map.querySelector('.at-sum');sum.innerHTML=f?ctx.h.splitOf(f):'';
  map.classList.toggle('at-foc',!!f||hot);
  map.querySelectorAll('.at-nd,.at-e').forEach(n=>{const {b,p}=n.dataset;let l=hot&&n.classList.contains('hot');
    if(f?.bot)l||=p!==undefined&&b!==undefined?b===f.bot:p!==undefined?edges.some(e=>e.b===f.bot&&e.p===p):b===f.bot;
    else if(f?.proj)l||=p!==undefined?p===f.proj:edges.some(e=>e.p===f.proj&&e.b===b);
    n.classList.toggle('lit',l);
    if(n.matches('.at-pj,.at-priv,.at-bot[data-b]'))n.setAttribute('aria-pressed',!!ctx.pin&&(ctx.pin.bot?n.matches('.at-bot')&&b===ctx.pin.bot:!n.matches('.at-bot')&&p===ctx.pin.proj))})}

const drawing: LayoutDrawing = {id:'topdown',render,wires,light};
export default drawing;
