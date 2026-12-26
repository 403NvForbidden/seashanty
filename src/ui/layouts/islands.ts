// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
import type { LayoutDrawing } from '../drawing.ts'
import { esc, kindOf } from '../parts.ts'
import { words } from '../words.ts'

// The islands layout: each project is an island, and a bot stands on the shore of the one with most of its sessions. On other islands where it works hangs a small plate with its name, with a line from the large picture.
// Islands stand in rows by group, with water between the rows and between the islands. Lines only run through the water, so they never cross words or shapes; with 15 bots and 20 projects the page scrolls.
// All shapes come from ctx.theme, all colours from the theme's variables.
const f=n=>(+n).toFixed(1), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), GAP=32;
const COL={stop:'--stop',fresh:'--run',run:'--run',watch:'--watch',fail:'--ink',unknown:'--muted',done:'--muted'}, KINDS=['stop','fresh','fail','run','watch'];
const CSS_=`
.iv{position:relative;overflow:auto hidden}.iv-m{position:relative;margin:0 auto}
.iv-m>svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.iv{--stop:#d1242f}[data-mode=dark] .iv{--stop:#ff6b6b}
.iv-a{position:absolute;white-space:nowrap}.iv button{text-align:center}
.iv-box>svg{display:block;overflow:visible}
.iv-lab{transform:translateX(-50%);width:max-content;max-width:248px;font-size:12px;line-height:18px;color:var(--muted);display:flex;flex-direction:column;align-items:center}
.iv-lab>button{display:block;min-height:24px;max-width:100%}.iv-lab b{display:block;color:var(--ink);font-size:14px;line-height:20px;font-weight:600}.iv-lab.big b{font-size:18px;line-height:25px}.iv-lab strong{font-weight:600;color:var(--ink)}
.iv-ls{display:grid;justify-items:start;max-width:100%}
.iv .iv-s{display:flex;align-items:center;gap:6px;min-height:28px;max-width:100%;padding:3px 6px;border-radius:6px;text-align:left;line-height:18px;font-weight:600;white-space:normal;color:var(--st)}
.iv .iv-s:hover{background:color-mix(in srgb,var(--ink) 7%,transparent)}.iv-s svg{flex:none;display:block}.iv-s.old{font-weight:400}
.iv .iv-s.stop{color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--stop);background:color-mix(in srgb,var(--stop) 6%,var(--panel));margin:2px 0}.iv-s.stop em{color:var(--stop)}
.iv-s small{font-size:12px;font-weight:400;color:var(--muted)}.iv-s em{font-style:normal}.iv-s img{flex:none;width:18px;height:18px;border-radius:50%;border:1.5px solid var(--c);background:var(--panel);margin-left:2px}
.iv-fs{display:flex;align-items:center;justify-content:center;gap:0 8px;min-height:24px}.iv .iv-f{display:flex;align-items:center;gap:3px;min-height:24px;padding:0 4px;border-radius:6px;font-size:12px;line-height:18px;color:var(--muted)}.iv .iv-f:hover{color:var(--ink);text-decoration:underline;text-underline-offset:3px}
.iv-bot{transform:translateX(-50%);line-height:16px;font-size:12px;text-align:center}
.iv-face{display:grid;place-items:center;margin:0 auto}.iv-face>*{display:block}.iv-bot b{display:block;margin-top:5px;font-size:14px;line-height:20px;font-weight:600;color:var(--ink)}.iv-bot i{display:block;color:var(--wait);line-height:16px}
.iv-bot.boss b{font-size:16px;line-height:22px}.iv-bot.calm b{font-size:13px;font-weight:400;color:var(--muted)}
.iv .iv-pin{display:flex;align-items:center;gap:5px;min-height:28px;font-size:12px;line-height:18px;color:var(--muted)}.iv .iv-pin:hover{color:var(--ink)}
.iv-cap{transform:translateX(-50%);font-size:12px;line-height:18px;color:var(--muted)}
.iv button:focus-visible{outline:2px solid var(--ink);outline-offset:3px;border-radius:8px}
.iv.pick .iv-d:not(.hot,.stop){opacity:.24}.iv.pick .iv-t:not(.hot,.stop){opacity:.5}
.iv.pick .ov-mote:not(.hot){visibility:hidden}
.settle .iv.born .iv-d,.settle .iv.born .iv-t{opacity:1!important}
.iv-key{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 24px;padding-top:8px;font-size:12px;line-height:20px;color:var(--muted)}
.iv-key b{font-weight:600;color:var(--ink)}.iv-key div,.iv-key span{display:flex;align-items:center;gap:6px}.iv-key div{gap:0 16px;flex-wrap:wrap}
@keyframes iv-in{from{opacity:0}}@keyframes iv-pop{from{opacity:0;transform:scale(.75)}}@keyframes iv-nod{40%{transform:translateY(7px) scale(1.04)}}@keyframes iv-born{from{opacity:0;transform:scale(.6)}}
[data-motion=on] .iv.enter .iv-face{animation:iv-pop .3s cubic-bezier(.16,1,.3,1) backwards}
[data-motion=on] .iv.enter .iv-w{animation:iv-in .18s linear .2s backwards}
[data-motion=on] .iv-bot.nod .iv-face{animation:iv-nod .5s cubic-bezier(.16,1,.3,1) .1s}[data-motion=on] .iv-s.play{animation:iv-born .4s cubic-bezier(.34,1.4,.5,1) .9s backwards}
@media (max-width:519px){.iv .iv-s,.iv .iv-f,.iv .iv-pin,.iv-lab>button{min-height:44px}}`;

// The outline of an island: the same name always gives the same shape
function blob(cx,cy,a,b,name){let h=7;for(const c of name)h=(h*31+c.charCodeAt(0))%9973;const N=12,P=[];for(let i=0;i<N;i++){const t=i/N*2*Math.PI,r=1+.045*Math.sin(2*t+h)+.03*Math.sin(3*t+h*1.7);P.push([cx+a*r*Math.cos(t),cy+b*r*Math.sin(t)])}
  return `M${f(P[0][0])} ${f(P[0][1])}`+P.map((p,i)=>{const q=P[(i+1)%N],o=P[(i+N-1)%N],z=P[(i+2)%N];return `C${f(p[0]+(q[0]-o[0])/6)} ${f(p[1]+(q[1]-o[1])/6)} ${f(q[0]-(z[0]-p[0])/6)} ${f(q[1]-(z[1]-p[1])/6)} ${f(q[0])} ${f(q[1])}`}).join('')+'Z'}
// Turns a bent line into a waterway with wide corners
function flow(P,R){const Q=P.filter((p,i)=>!i||Math.hypot(p[0]-P[i-1][0],p[1]-P[i-1][1])>.5);let d=`M${f(Q[0][0])} ${f(Q[0][1])}`;
  for(let i=1;i<Q.length-1;i++){const [a,b,c]=[Q[i-1],Q[i],Q[i+1]],la=Math.hypot(b[0]-a[0],b[1]-a[1]),lc=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(R,la/(i>1?2:1),lc/(i<Q.length-2?2:1));
    d+=`L${f(b[0]-(b[0]-a[0])/la*r)} ${f(b[1]-(b[1]-a[1])/la*r)}Q${f(b[0])} ${f(b[1])} ${f(b[0]+(c[0]-b[0])/lc*r)} ${f(b[1]+(c[1]-b[1])/lc*r)}`}
  const e=Q.at(-1);return d+`L${f(e[0])} ${f(e[1])}`}
// The container's real outline: its box, and the outermost point at a given height
function outline(svg){
  const vb=svg.viewBox.baseVal,W=svg.clientWidth,H=svg.clientHeight,k=vb&&vb.width?Math.min(W/vb.width,H/vb.height):1,g=svg.getBBox(),x=(g.x-(vb?.x||0))*k,y=(g.y-(vb?.y||0))*k;
  const x0=Math.max(0,x),y0=Math.max(0,y),x1=Math.min(W,x+g.width*k),y1=Math.min(H,y+g.height*k);
  const parts=[...svg.querySelectorAll('path,rect,circle,ellipse,polygon')].filter(e=>!e.closest('defs,clipPath,mask')&&getComputedStyle(e).fill!=='none').map(e=>[e,e.getCTM()?.inverse()]).filter(q=>q[1]);
  const on=(px,py)=>{const p=svg.createSVGPoint();p.x=px;p.y=py;return parts.some(([e,m])=>e.isPointInFill(p.matrixTransform(m)))};
  return {W,H,x0,y0,x1,y1,edge(sd,y){const from=sd<0?x0:x1;for(let i=0;i<(x1-x0)/2;i++)if(on(from-sd*i,y))return from-sd*i;return from},
    top(x){for(let y=y0;y<y1;y++)if(on(x,y))return y;return y0}};
}
// Into rows, in order: as few as possible, then with the space left as even as possible
function rowsOf(ws,W,GAP=32){const n=ws.length,len=(i,j)=>{let s=(j-i-1)*GAP;for(let k=i;k<j;k++)s+=ws[k];return s};
  let R=1,x=0;ws.forEach((w,i)=>{if(x&&x+GAP+w>W){R++;x=w}else x+=(x?GAP:0)+w});
  const B=[...Array(R+1)].map(()=>Array(n+1).fill(null));B[0][0]={c:0};
  for(let r=1;r<=R;r++)for(let j=1;j<=n;j++)for(let i=0;i<j;i++){const p=B[r-1][i];if(!p)continue;const l=len(i,j);if(l>W&&j-i>1)continue;const c=p.c+(W-l)**2;if(!B[r][j]||c<B[r][j].c)B[r][j]={c,i}}
  const out=[];for(let r=R,j=n;r>0;r--){const i=B[r][j].i;out.unshift([i,j]);j=i}return out}

/* ---------- Who lives on which island ---------- */
function plan(ctx){
  const {RAW,D,h}=ctx,ix=n=>RAW.projects.findIndex(p=>p.name===n),kd=kindOf,ps=RAW.projects,names=new Set(ps.map(p=>p.name));
  const edges=D.edges.filter(e=>names.has(e.p)),bots=RAW.bots.map(b=>{const E=edges.filter(e=>e.b===b.name),n=e=>[...e.list,...e.done,...(e.unknown||[])].length;return{name:b.name,chief:b.chief,need:b.needs_you,E,home:E.length?[...E].sort((x,y)=>n(y)-n(x)||ix(x.p)-ix(y.p))[0].p:null}});
  const isl=ps.map(p=>{const E=edges.filter(e=>e.p===p.name),all=p.private?[]:D.ses.filter(s=>s.project===p.name).map(s=>({s,k:kd(s)})),live=all.filter(x=>KINDS.includes(x.k)).sort((a,b)=>KINDS.indexOf(a.k)-KINDS.indexOf(b.k)||a.s.hours-b.s.hours);
    const of=k=>all.filter(x=>x.k===k).sort((a,b)=>a.s.hours-b.s.hours),res=bots.filter(b=>b.home===p.name),pins=bots.filter(b=>b.home!==p.name&&b.E.some(e=>e.p===p.name));
    return {id:p.name,p,E,live,done:of('done'),unknown:of('unknown'),res,pins,shared:E.length>1,n:h.totalOf(p.name),free:D.loose.find(e=>e.p===p.name)?.n||0,
      g:p.apart?5:E.length>1?0:res.some(b=>b.chief)?2:E.length?1:3}});
  // Shared ones first, then the islands of one bot side by side; a pinned one is the first of its group
  const key=I=>I.g===1?RAW.bots.findIndex(b=>b.name===I.E[0].b):0,at=n=>D.pOrder?.includes(n)?D.pOrder.indexOf(n):99+ix(n);
  isl.sort((a,b)=>a.g-b.g||!!b.p.pinned-!!a.p.pinned||key(a)-key(b)||b.res.length-a.res.length||at(a.id)-at(b.id));
  const idle=bots.filter(b=>!b.home);if(idle.length)isl.splice(isl.findIndex(I=>I.g>4)<0?isl.length:isl.findIndex(I=>I.g>4),0,{id:'·idle',idle,g:4,res:[],pins:[],live:[]});
  return {isl,bots,edges,boss:bots.find(b=>b.chief)};
}

/* ---------- Drawing ---------- */
let L=null;const PLAYED=new Set();
function draw(root,ctx,enter){
  if(!document.getElementById('iv-css'))document.head.insertAdjacentHTML('beforeend',`<style id="iv-css">${CSS_}</style>`);
  const {RAW,D,theme:T,h}=ctx,{isl,bots,edges,boss}=plan(ctx),col=b=>`--c:var(${h.botVar(b)})`;
  root.style.minHeight='0';root.innerHTML='<div class="iv"><div class="iv-m"></div><div class="iv-key"></div></div>';
  const iv=root.firstChild,m=iv.firstChild,key=iv.lastChild,rw=root.clientWidth,slim=rw<520;
  const bw=Object.fromEntries([['trunk',5],['branch',2],['twig',1]].map(([k,n])=>[n,clamp(T.lines[k],2.4,9)])),wide=n=>n>=5?bw[5]:n>=2?bw[2]:n?bw[1]:h.THIN,lw=n=>`<svg width="28" height="10" aria-hidden="true"><path d="M5 5H23" stroke="var(--muted)" stroke-width="${wide(n)}" stroke-linecap="round"/></svg>`;
  key.innerHTML=`<p class="iv-say"></p><div>${isl.some(I=>I.pins.length)?`<span class="iv-who">${words.faces}</span>`:''}${words.steps.map(([n,t])=>`<span>${lw(n)}${t}</span>`).join('')}</div>`;
  // The words go in first and are measured, then each island gets its size
  const many=I=>new Set(I.live.concat(I.done||[]).map(x=>x.s.bot).filter(Boolean)).size>1;
  const ses=(x,I,old)=>{const s=x.s,own=many(I)&&s.bot,st=words.state[x.k];return `<button class="iv-s iv-t ${x.k}${old?' old':''}${x.k==='fresh'&&!PLAYED.has(s.id)?' play':''}" data-ses="${esc(s.name)}" data-sid="${esc(s.id||"")}" data-p="${esc(I.id)}" ${s.bot?`data-b="${esc(s.bot)}"`:''} data-key="is-${esc(s.id||I.id+s.name)}" title="${esc(h.tip(s))}" aria-label="${esc(h.tip(s))}" style="--st:var(${COL[x.k]});${s.bot?col(s.bot):''}">${T.session(s,{size:22})}<span>${old?'':`<em>${st}${words.colon}</em>`}${esc(s.name)}</span>${own?h.src(s.bot)?`<img src="${h.src(s.bot)}" alt="">`:`<small>${esc(s.bot)}</small>`:''}</button>`};
  const fk=(I,w)=>`isles-${w}|${I.id}`,foldL=(I,w,a)=>a.length&&h.isOpen(fk(I,w))?`<div class="iv-ls iv-old">${a.map(x=>ses(x,I,true)).join('')}</div>`:'';
  const foldB=(I,w,a)=>{const on=h.isOpen(fk(I,w));return a.length?`<button class="iv-f iv-t" data-old="${esc(fk(I,w))}" data-p="${esc(I.id)}" data-key="if-${w}-${esc(I.id)}" aria-expanded="${on}" aria-label="${esc(I.id)} ${words.folded(words.state[w],a.length)}${words.comma}${on?words.fold:words.unfold}">${words.folded(words.state[w],a.length)}<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="${on?'M2 6.5L5 3.5L8 6.5':'M2 3.5L5 6.5L8 3.5'}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>`:''};
  const face=(b,d)=>`<span class="iv-face" style="width:${d}px;height:${d}px">${T.avatar(b,{size:d})}</span>`;
  const person=(b,c,need,me)=>`<${me?'div':'button'} class="iv-a iv-bot iv-d ${c}${me&&RAW.owner.stopped?' stop':''}" ${me?'data-me="1"':`data-b="${esc(b)}" data-bot="${esc(b)}" data-key="ia-${esc(b)}"`}><span class="iv-face"></span><b>${esc(b)}</b>${me&&RAW.owner.stopped?`<i style="color:var(--stop)">${words.stopped(RAW.owner.stopped)}</i>`:''}${need?`<i>${words.waiting(need)}</i>`:''}</${me?'div':'button'}>`;
  m.innerHTML='<svg aria-hidden="true"></svg>'+isl.map((I,i)=>{
    if(I.idle)return (boss&&!boss.home?person(RAW.owner.name,'boss',RAW.owner.needs_you_total,1):'')+I.idle.map(b=>person(b.name,'calm',b.need)).join('')+`<div class="iv-a iv-t iv-cap" data-i="${i}">${words.idleHere(I.idle.length)}</div>`;
    const p=I.p,ws=words.workspaces(p.workspaces),all=words.sessions(I.n),meta=p.private?all:I.shared?`<strong>${words.botCount(I.E.length)}</strong>${words.comma}${ws}<br>${all}`:ws+words.comma+all;
    return `<button class="iv-a iv-box iv-d" tabindex="-1" aria-hidden="true" data-i="${i}" data-p="${esc(I.id)}" data-proj="${esc(I.id)}" data-key="ib-${esc(I.id)}"></button><div class="iv-a iv-lab${I.shared?' big':''}" data-i="${i}"><button class="iv-t" title="${esc(h.whyAll(I.id))}" data-p="${esc(I.id)}" data-proj="${esc(I.id)}" data-key="il-${esc(I.id)}"><b>${esc(I.id)}</b>${meta}</button>${I.live.length?`<div class="iv-ls">${I.live.map(x=>ses(x,I)).join('')}</div>`:''}${p.private?'':`<div class="iv-fs">${foldB(I,'done',I.done)}${foldB(I,'unknown',I.unknown)}${I.E.length?I.free?`<span class="iv-t" data-p="${esc(I.id)}">${words.freeOnes(I.free)}</span>`:'':`<span class="iv-t" data-p="${esc(I.id)}">${words.loose}</span>`}</div>${foldL(I,'done',I.done)}${foldL(I,'unknown',I.unknown)}`}</div>`
      +(I.res.some(b=>b.chief)?person(RAW.owner.name,'boss',RAW.owner.needs_you_total,1):'')+I.res.map(b=>person(b.name,b.chief?'boss':'',b.need)).join('')
      +I.pins.map(b=>{const n=b.E.find(e=>e.p===I.id).n,said=n?words.part(b.name,n):words.onDuty(b.name);return `<button class="iv-a iv-pin iv-d" data-b="${esc(b.name)}" data-p="${esc(I.id)}" data-bot="${esc(b.name)}" data-key="ip-${esc(b.name)}-${esc(I.id)}" title="${esc(said)}" aria-label="${esc(n?words.alsoAt(b.name,I.id,n):words.dutyAt(b.name,I.id))}">${face(b.name,28)}${I.pins.length<4?`<span>${esc(said)}</span>`:''}</button>`}).join('')}).join('');
  const $=(s,r=m)=>r.querySelector(s),q=v=>CSS.escape(v),botEl=b=>$(`.iv-bot[data-b="${q(b)}"]`),meEl=$('[data-me]');
  const wall=el=>[el.offsetWidth,el.offsetHeight],nameW=new Map([...m.querySelectorAll('.iv-bot')].map(e=>[e,[...wall(e)]]));
  const probe=document.createElement('div');probe.style.cssText='position:absolute;visibility:hidden';m.append(probe);
  isl.forEach((I,i)=>{if(I.idle){I.cap=$(`.iv-cap[data-i="${i}"]`);I.capW=I.cap.offsetWidth;return}I.lab=$(`.iv-lab[data-i="${i}"]`);I.box=$(`.iv-box[data-i="${i}"]`);[I.lw,I.lh]=wall(I.lab);I.ext=[...I.lab.querySelectorAll('.iv-old')].reduce((t,e)=>t+e.offsetHeight,0);probe.innerHTML=I.p.private?h.lock:T.box(I.p,{w:120,live:0,name:false});const o=probe.firstElementChild;I.asp=o.clientHeight/o.clientWidth;I.pinEl=I.pins.map(b=>$(`.iv-pin[data-b="${q(b.name)}"][data-p="${q(I.id)}"]`));I.pinW=I.pinEl.map(e=>e.offsetWidth)});probe.remove();
  const hiA=Math.max(.2,...isl.filter(I=>I.shared).map(I=>I.asp)),loA=Math.max(.2,...isl.filter(I=>I.p&&!I.shared).map(I=>I.asp));
  const page=root.closest('.page'),bot0=page?Math.max(320,innerHeight-Math.max(0,document.documentElement.scrollHeight-page.offsetHeight-page.offsetTop)-root.getBoundingClientRect().top-scrollY-(page.querySelector('.foot')?.offsetHeight||0)-20):600;
  const kh=key.offsetHeight,room=Math.max(bot0,root.clientHeight)-kh;

  const PH=slim?44:28; // The height to press on a small plate, with the picture in its middle
  // The size of each island at a given scale: bots on the left and right, container and words in the middle
  let shut=true; // Scale and row gaps are for the folded state: unfolding "done" only makes an island longer, and changes no other
  const size=s=>isl.map(I=>{
    if(I.idle){const N=I.idle.length+(boss&&!boss.home?1:0),d=Math.round(62*clamp(s,.8,1.1)),els=[...(boss&&!boss.home?[meEl]:[]),...I.idle.map(b=>botEl(b.name))],step=Math.max(...els.map(e=>nameW.get(e)[0]),d)+16,cols=Math.max(1,Math.min(N<=5?N:Math.ceil(N/2),Math.floor(rw/step))),rows=Math.ceil(N/cols),ph=d+46;return{I,d,els,step,cols,rows,ph,l:Math.max(cols*step,I.capW)/2,r:Math.max(cols*step,I.capW)/2,up:d/2+6,dn:rows*ph-d/2+24}}
    const w=Math.round(I.shared?Math.min(132,132/hiA)*Math.max(s,.74):Math.min(100,66/loA)*Math.max(s,.74)),bh=w*I.asp,ch=I.res.some(b=>b.chief)&&meEl;
    const side=[[],[]];I.res.forEach((b,i)=>side[i%2].push(b));const most=Math.max(side[0].length,1),av=Math.round((I.shared?88:80)*s*(most>2?.72:1)),ph=av+46;
    const hh=Math.max((I.shared?58:40)*s,bh*.5),hw=Math.max((I.shared?146:I.res.length?114:86)*s,w*.8),foot=Math.max(18*s,bh*.36);
    const stack=(most-1)*ph/2,names=Math.max(0,...I.res.map(b=>nameW.get(botEl(b.name))[0])),pw0=I.pinW.map(v=>I.pins.length<4?v:28),span=pw0.length===1?pw0[0]-14:(pw0.reduce((a,v)=>a+v+10,-10))/2,reach=Math.max(slim?0:hw+av*.32,slim?0:I.lw/2+names/2+12,w/2+av/2+(slim?20:34),I.pins.length?span+av/2+10:0),drop=slim&&I.res.length?Math.max(hh+15*s+3,stack+av/2+46):hh+15*s+3;
    const x=I.res.length?reach+Math.max(av,names)/2+(most>1?14:0):0,me=ch?Math.max(av,names,nameW.get(meEl)[0])+18:0,half=Math.max(hw,I.lw/2);
    const pw=pw0,pt=pw.reduce((a,v)=>a+v+10,-10),pin=I.pins.length?PH+16:0,arm=Math.max(hh,bh-foot),one=pw.length===1;
    return {I,w,av,hh,hw,foot,ph,side,stack,reach,me,pw,pt,one,p0:one?14:pt/2,pin,arm,ch,l:Math.max(half,x+me,me?reach+me+hw*.78:0,one?14:pt/2),r:Math.max(half,side[1].length?x:0,one?pt-14:pt/2),up:Math.max(arm+pin,I.res.length?stack+av/2:0)+4,drop,dn:Math.max(drop+I.lh-(shut?I.ext:0),I.res.length?stack+av/2+44:0)+4}});
  const lay=(s,GAP=32)=>{const C=size(s),W=Math.max(rw,...C.map(c=>c.l+c.r)),rows=rowsOf(C.map(c=>c.l+c.r),W-(GAP>32?GAP*2:0),GAP);
    rows.forEach(([a,b],r)=>{const sum=C.slice(a,b).reduce((t,c)=>t+c.l+c.r,0),n=b-a,g=n>1?Math.min((W-sum)/(n-1),(W-sum)/n+GAP/2):0;let x=(W-sum-g*(n-1))/2;C.slice(a,b).forEach((c,i)=>{c.row=r;c.x0=x;c.cx=x+c.l;c.x1=x+c.l+c.r;x=c.x1+g})});
    // Waterways: one above each row, one between islands; a bot has one lane in each
    const lanes=rows.map(()=>[]),gaps={},jobs=[];
    for(const b of bots)if(b.home)for(const e of b.E)if(e.p!==b.home){const A=C.find(c=>c.I.id===b.home),Z=C.find(c=>c.I.id===e.p),k=Z.I.pins.indexOf(b),side=A.side.findIndex(v=>v.includes(b)),j=A.side[side].indexOf(b),ax=A.cx+(side?1:-1)*A.reach,zx=Z.cx-Z.p0+Z.pw.slice(0,k).reduce((t,v)=>t+v+10,0)+14,via=[];
      const [lo,hi]=A.row<Z.row?[A.row,Z.row-1]:[Z.row,A.row-1];let px=ax;
      for(const r of A.row===Z.row?[]:A.row<Z.row?[...Array(hi-lo+1)].map((_,i)=>lo+i):[...Array(hi-lo+1)].map((_,i)=>hi-i)){const R=C.slice(...rows[r]),X=[Math.max(R[0].x0-GAP/2,3),...R.slice(1).map((c,i)=>(R[i].x1+c.x0)/2),Math.min(R.at(-1).x1+GAP/2,W-3)],edge=i=>i===0?R[0].x0>=GAP-18:i===R.length?R.at(-1).x1<=W-GAP+18:true,ok=X.map((v,i)=>i).filter(i=>R.length<2||edge(i)),bx=ok.map(i=>[X[i],i]).map(([v,i])=>[Math.abs(v-px)+Math.abs(v-zx),v,i]).sort((u,v)=>u[0]-v[0])[0],id=r+'/'+bx[2];(gaps[id]??=[]).includes(b.name)||gaps[id].push(b.name);via.push({r,x:bx[1],id});px=bx[1]}
      const path=[A.row,...via.map(v=>A.row<Z.row?v.r+1:v.r)];path.forEach(r=>lanes[r].includes(b.name)||lanes[r].push(b.name));jobs.push({b,e,A,Z,side,j,ax,zx,via,path})}
    // With many lines in one waterway, the islands move apart and are placed again
    const wideG=16+8*Math.max(0,...Object.values(gaps).map(g=>g.length));if(wideG>GAP)return lay(s,wideG);
    const ch=lanes.map((l,r)=>(l.length?20+l.length*11:r?14:4)),up=rows.map(([a,b])=>Math.max(...C.slice(a,b).map(c=>c.up))),dn=rows.map(([a,b])=>Math.max(...C.slice(a,b).map(c=>c.dn)));
    return {s,GAP,C,W,rows,lanes,gaps,jobs,ch,up,dn,H:ch.reduce((a,v,r)=>a+v+up[r]+dn[r],0)+8}};
  let G=null;for(const s of slim?[.72]:[1.2,1.12,1.06,1,.94,.88,.82,.78,.72]){G=lay(s);if(G.H<=room)break}
  const spare=Math.max(0,room-G.H)/G.rows.length;if(isl.some(I=>I.ext)){shut=false;G=lay(G.s)}
  const {s,C,W,lanes,GAP}=G,H=G.H+spare*G.rows.length;m.style.width=W+'px';m.style.height=f(H)+'px';root.style.minHeight=f(H+kh)+'px';
  // Height that is left goes to the rows, and islands stand high and low in their row, as if scattered on the sea
  let y=0;G.top=[];G.rows.forEach(([a,b],r)=>{G.top[r]=y;y+=G.ch[r];const R=C.slice(a,b),full=G.up[r]+G.dn[r]+spare;R.forEach((c,i)=>{const free=full-c.up-c.dn,base=y+spare*.42+G.up[r],lift=Math.min(26*s,free/2)*((i+r)%2?1:-1);c.cy=clamp(base+(R.length>1?lift:0),y+c.up,y+full-c.dn)});y+=full});
  const laneY=(r,b)=>G.top[r]+12+(G.lanes[r].indexOf(b)+.5)*11,put=(e,x,yy)=>{e.style.left=f(x)+'px';e.style.top=f(yy)+'px'},bpos=Object.create(null);
  const stand=(e,b,x,yy,d)=>{e.firstChild.outerHTML=face(b,d);put(e,x,yy-d/2)};
  let land='',lines='';const runs=[];
  for(const c of C){const I=c.I,{cx,cy}=c;
    if(I.idle){c.els.forEach((e,i)=>{const r=Math.floor(i/c.cols),n=Math.min(c.cols,c.els.length-r*c.cols);stand(e,e.dataset.b||RAW.owner.name,cx+(i%c.cols-(n-1)/2)*c.step,cy+r*c.ph,c.d)});put(I.cap,cx,cy+c.rows*c.ph-c.d/2+2);continue}
    const bx=cx-(c.ch?(c.reach+c.me)/2:0),bhw=c.ch?(c.reach+c.me)/2+c.hw*.72:c.hw,tint=I.shared?1.8:1;
    if(!I.p.apart)land+=`<g class="iv-d" data-p="${esc(I.id)}" stroke="var(--hair)"><path d="${blob(bx,cy+7*s,bhw,c.hh,I.id)}" fill="color-mix(in srgb,var(--ink) ${9*tint}%,var(--bg))"/><path d="${blob(bx,cy,bhw,c.hh,I.id)}" fill="color-mix(in srgb,var(--ink) ${4*tint}%,var(--bg))"/></g>`;
    const slots=I.p.private?undefined:h.slots(I.id,null);
    I.box.innerHTML=I.p.private?h.lock.replace('width="16" height="16"','width="24" height="24"'):T.box(I.p,{w:c.w,live:I.p.private?0:new Set(I.live.map(x=>x.s.ws)).size,slots,name:false});const o=c.o=outline(I.box.firstElementChild);c.L=cx-(o.x0+o.x1)/2;c.T=cy+c.foot-o.y1;put(I.box,c.L,c.T);
    put(I.lab,cx,cy+c.drop);if(I.live.some(x=>x.k==='stop'))I.box.classList.add('stop');
    c.side.forEach((v,sd)=>v.forEach((b,j)=>{const x=cx+(sd?1:-1)*c.reach,yy=cy+(j-(v.length-1)/2)*c.ph;stand(botEl(b.name),b.name,x,yy,c.av);bpos[b.name]={x,y:yy,r:c.av/2};if(b.chief&&meEl)stand(meEl,RAW.owner.name,x-c.me,yy,c.av)}));
    let x=cx-c.p0;I.pinEl.forEach((e,i)=>{put(e,x,cy-c.arm-c.pin);x+=c.pw[i]+10})}
  const wire=(b,e,P,I,ex,ey,dir)=>{const list=I.live.filter(x=>x.s.bot===b),stop=list.some(x=>x.k==='stop'),w=wide(e.n)*Math.max(s,.8),d=P.map(p=>flow(p,40));
    lines+=`<g class="iv-w iv-d${stop?' stop':''}" data-b="${esc(b)}" data-p="${esc(e.p)}" fill="none" stroke="var(--c)" stroke-width="${f(w)}" style="${col(b)}" data-w="${f(w)}">${d.map(v=>`<path d="${v}"/>`).join('')}${dir&&T.lines.ends?.(ex,ey,dir)||''}</g>`;
    const whole=flow(P.flat(),40);list.filter(x=>x.k==='fresh'||x.k==='run').forEach(x=>runs.push({b,p:e.p,d:whole,once:x.k==='fresh',id:x.s.id}))};
  for(const c of C)if(c.side)c.side.forEach((v,sd)=>v.forEach(b=>{const e=b.E.find(q=>q.p===c.I.id),A=bpos[b.name],o=c.o,oh=o.y1-o.y0,dir=sd?1:-1,ly=clamp(A.y-c.T,o.y0+oh*.42,o.y1-oh*.26),ex=c.L+o.edge(dir,ly)+dir*2,ey=c.T+ly,sx=A.x-dir*(A.r+1),mx=(sx+ex)/2;wire(b.name,e,[Math.abs(ey-A.y)<16?[[sx,A.y],[ex,ey]]:[[sx,A.y],[mx,A.y],[mx,ey],[ex,ey]]],c.I,ex,ey,-dir)}));
  for(const j of G.jobs){const b=j.b.name,A=bpos[b],Z=j.Z,P=[];let r=j.path[0],yy=laneY(r,b);
    if(j.j){const out=j.side?j.A.x1+GAP/2:j.A.x0-GAP/2;P.push([A.x+(j.side?1:-1)*(A.r+1),A.y],[clamp(out,3,W-3),A.y],[clamp(out,3,W-3),yy])}else P.push([A.x,A.y-A.r-1],[A.x,yy]);
    j.via.forEach((v,i)=>{const g=G.gaps[v.id],x=clamp(v.x+(g.indexOf(b)-(g.length-1)/2)*8,3,W-3);P.push([x,yy]);yy=laneY(j.path[i+1],b);P.push([x,yy])});
    const py=Z.cy-Z.arm-Z.pin,o=Z.o,tx=clamp(j.zx,Z.L+o.x0+(o.x1-o.x0)*.3,Z.L+o.x1-(o.x1-o.x0)*.3),ty=Z.T+o.top(tx-Z.L);P.push([j.zx,yy],[j.zx,py+PH/2-14]);
    wire(b,j.e,[P,[[j.zx,py+PH/2+14],[tx,ty+1]]],Z.I)}
  m.firstChild.innerHTML=land+lines;
  // Pops in the first time only, not when drawn again
  const now=isl.flatMap(I=>I.live).filter(x=>x.k==='fresh').map(x=>x.s.id),fresh=now.filter(n=>!PLAYED.has(n));for(const n of [...PLAYED])if(!now.includes(n))PLAYED.delete(n);
  L={ctx,iv,m,svg:m.firstChild,rw,ih:innerHeight,isl,runs:(now.length?runs.filter(r=>r.once&&fresh.includes(r.id)):runs.map(r=>({...r,n:runs.filter(q=>q.d===r.d).indexOf(r)})).sort((a,b)=>a.n-b.n))}; // One for each line first, then a second one on the same line
  if(enter)iv.classList.add('enter');
  light(root,ctx);
}
// Press, hover, just started: what belongs to it is lit and the rest fades. What waits never fades, and a start is lit together with what is being looked at
function light(root,ctx){
  if(!L?.iv.isConnected)return;const {iv,m,isl}=L,{h}=ctx,k=ctx.pin||ctx.hover,born=isl.flatMap(I=>I.live.filter(x=>x.k==='fresh').map(x=>[x.s.bot,I.id]));
  m.querySelectorAll('.hot,.nod').forEach(e=>e.classList.remove('hot','nod'));iv.classList.toggle('pick',!!(k||born.length));iv.classList.toggle('born',!k&&!!born.length);
  const say=iv.querySelector('.iv-say');say.dataset.o??=say.innerHTML;say.innerHTML=k?h.splitOf(k):say.dataset.o;
  m.querySelectorAll('.iv-w[data-w]').forEach(e=>e.setAttribute('stroke-width',+e.dataset.w+(born.some(([b,p])=>b===e.dataset.b&&p===e.dataset.p)?2:0)));
  m.querySelectorAll('[data-bot],[data-proj]').forEach(e=>e.setAttribute('aria-pressed',!!ctx.pin&&(e.dataset.bot?e.dataset.bot===ctx.pin.bot:e.dataset.proj===ctx.pin.proj)));
  if(!k&&!born.length)return;
  const I=k?.proj&&isl.find(i=>i.id===k.proj),bs=k?.bot?[k.bot]:I?.E?I.E.map(e=>e.b):[],ps=k?.bot?isl.filter(i=>i.E?.some(e=>e.b===k.bot)).map(i=>i.id):k?.proj?[k.proj]:[];
  m.querySelectorAll('[data-b],[data-p]').forEach(e=>{const {b,p}=e.dataset,one=(bs,ps,pr)=>pr?p?ps.includes(p):bs.includes(b):b&&p?bs.includes(b)&&ps.includes(p):b?bs.includes(b):ps.includes(p);if(k&&one(bs,ps,!!k.proj)||born.some(([x,y])=>one([x],[y])))e.classList.add('hot')});
  born.forEach(([b])=>b&&m.querySelector(`.iv-bot[data-b="${CSS.escape(b)}"]`)?.classList.add('nod'));
}
const render=(root,ctx)=>draw(root,ctx,ctx.enter);
function wires(root,ctx){
  if(!L?.iv.isConnected||L.rw!==root.clientWidth||L.ih!==innerHeight)draw(root,ctx,false);
  L.m.querySelectorAll('.ov-mote').forEach(e=>e.remove());
  L.runs.slice(0,3).forEach((r,i)=>{const g=ctx.travel(L.svg,r.d,r.once?{dur:900,delay:200+i*120}:{loop:true,dur:3200,delay:i*900});if(g)g.dataset.b=r.b,g.dataset.p=r.p;if(r.once)PLAYED.add(r.id)});
  light(root,ctx);
}
// The shell only looks at the width; this picture follows the height too
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{const r=L?.iv.isConnected&&L.iv.parentElement;if(r&&innerHeight!==L.ih)wires(r,L.ctx)},140)});
const drawing: LayoutDrawing = {id:'islands',render,wires,light};
export default drawing;
