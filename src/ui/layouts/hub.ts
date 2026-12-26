// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* One layout of all bots: the hub. Projects that several bots share are in the middle, the bots on both sides, and a project of only one bot hangs beside it.
   Sessions stand in a column on their own line, with level names one under the other, as many as there are; without room the canvas gets taller and the page scrolls.
   Shapes, colours and line widths come from the theme. build() works the places out once from measured sizes, without a search, also for 15 bots and 20 projects. */
import { isFew, type LayoutDrawing } from '../drawing.ts'
import { esc, kindOf, LOOSE, ME, THIN } from '../parts.ts'
import { words } from '../words.ts'

const STYLE=`
.ah{position:absolute;inset:0;--e:cubic-bezier(.16,1,.3,1)}
.ah.wide{right:auto}.ah>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.ah-top{position:absolute;left:0;right:0;top:0;height:22px;display:flex;justify-content:space-between;gap:24px;font-size:12px;line-height:22px;color:var(--muted);white-space:nowrap}
.ah-sum{font-size:13px;overflow:hidden;text-overflow:ellipsis;min-width:0}.ah-sum b{font-weight:600;color:var(--ink)}.ah-sum .w{color:var(--wait)}
.ah-key{display:flex;gap:14px;flex:none}.ah-key span{display:inline-flex;align-items:center;gap:6px}.ah-key svg{flex:none}
.ah-n{position:absolute;width:0;height:0}
.ah-n>button{position:absolute;display:block}
.ah-n>button>:is(.ah-g,.ah-ic){display:block;line-height:0}.ah-g>*{display:block}
.ah-ic{display:grid!important;place-items:center;width:100%;height:100%}
.ah-lb{position:absolute;display:block;white-space:nowrap;width:max-content}
.ah-nm{display:block;font-size:14px;line-height:19px;font-weight:600;color:var(--ink)}
.ah-ct{display:block;font-size:12px;line-height:16px;color:var(--muted)}
.ah-u{display:inline-block;white-space:nowrap}.ah-p .ah-ct{max-width:var(--pw);white-space:normal}
/* English has spaces to keep. */
:lang(en) :is(.ah-u,.ah-f>span+span){white-space:pre}
:lang(en) .ah-row .ah-nm{overflow-wrap:break-word}:lang(en) .ah-row .ss .ah-ct{white-space:nowrap}
/* Done and unknown ones: one button each that lists them, under the project's name */
.ah-ex{display:flex;flex-direction:column;align-items:center;width:max-content;max-width:var(--pw,none)}.ah-n>.ah-ex{position:absolute}
.ah-f{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;align-content:center;min-height:24px;font-size:12px;line-height:16px;color:var(--muted);white-space:nowrap}.ah-f:hover{color:var(--ink)}
.ah-f .cv{display:inline-block;margin-left:5px;transform:rotate(90deg)}.ah-f[aria-expanded=true] .cv{transform:rotate(-90deg)}
.ah-o{display:flex;align-items:center;gap:6px;width:100%;min-height:24px;font-size:12px;line-height:16px;color:var(--ink)}.ah-o>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ah-o:hover>span{text-decoration:underline;text-underline-offset:4px}.ah-o svg{flex:none}
.ah-ct.w{color:var(--wait);font-weight:500}.ah-ct.n{color:var(--ink);font-weight:600}
.ah-shared .ah-nm{font-size:18px;line-height:24px}
.ah.sm .ah-shared .ah-nm{font-size:16px;line-height:21px}
.ah-quiet .ah-nm{font-size:13px;font-weight:500;color:var(--muted)}
.ah-n button:hover .ah-nm{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.ah-n button[aria-pressed=true] .ah-nm{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}
.ah-n>button:focus-visible{outline:2px solid var(--ink);outline-offset:4px;border-radius:8px}
.ah-t .ah-nm{font-size:13px;line-height:17px;max-width:var(--tw,168px);overflow:hidden;text-overflow:ellipsis}
.ah-p .ah-nm{max-width:var(--pw,190px);overflow:hidden;text-overflow:ellipsis}.ah-b .ah-nm{max-width:var(--bw,130px);overflow-wrap:anywhere;white-space:normal}.ah.sm.one .ah-key .wd{display:none}
.ah-lock{vertical-align:-2px;margin-right:4px}.ah-sep{position:absolute;width:1px;background:var(--hair)}
.ah-t .ah-ct{color:var(--s);font-weight:600}
.ah-cap{position:absolute;font-size:12px;line-height:16px;color:var(--muted);white-space:nowrap}
.ah-hull{fill:color-mix(in oklab,var(--ink) 5%,var(--bg))}
.ah-e{fill:none;color:var(--c)}
.ah-e .ln{stroke:color-mix(in oklab,var(--c) 82%,var(--muted))}.ah-e.hot .ln{stroke:var(--c)}
.ah-e .glow{stroke:var(--run);opacity:0}.ah-e.fresh .glow,.ah-w2.fresh .glow{opacity:.35}
.ah-w2{fill:none;color:var(--c,var(--muted))}.ah-w2 .ln{stroke:currentColor}.ah-w2 .glow{stroke:var(--run);opacity:0}.ah-w2.stop{color:var(--stop,var(--wait))}
.ah-e .pt{fill:var(--bg);stroke:var(--c);stroke-width:2.5}
.ah .off{opacity:.24}
[data-motion=on] .ah :is(.ah-n,.ah-e,.ah-w2,.ah-cap){transition:opacity .25s}
[data-motion=on] .ah.enter .ah-b .ah-g{animation:ah-face .3s var(--e) backwards}
[data-motion=on] .ah.enter .ah-e .g{animation:ah-fade .18s .2s backwards}
[data-motion=on] .ah.enter :is(.ah-p,.ah-e .pt,.ah-e .en,.ah-w2){animation:ah-fade .3s .42s backwards}
[data-motion=on] .ah.enter .ah-t:not(.new){animation:ah-fade .25s .6s backwards}
[data-motion=on] .ah .ah-t.new .ah-ic{animation:ah-pop .4s var(--e) 1.2s backwards}
[data-motion=on] .ah .ah-t.new .ah-lb{animation:ah-fade .3s 1.3s backwards}
[data-motion=on] .ah .poke .ah-g{animation:ah-nudge .5s var(--e) .1s}
@keyframes ah-fade{from{opacity:0}}
@keyframes ah-face{from{opacity:0;transform:scale(.8)}}
@keyframes ah-pop{0%{opacity:0;transform:scale(.5)}70%{transform:scale(1.12)}}
@keyframes ah-nudge{30%{transform:scale(1.1) rotate(-4deg)}65%{transform:scale(.97) rotate(3deg)}}
/* Narrow: one row for each project, bots on the left, project and sessions on the right */
.ah.nar{position:relative;inset:auto}.ah.nar>svg{z-index:0}
.ah.nar .ah-top{position:static;height:auto;flex-direction:column;gap:2px;white-space:normal}.ah.nar .ah-key{flex-wrap:wrap;gap:2px 14px}
.ah-row{display:grid;grid-template-columns:minmax(92px,120px) minmax(0,1fr);gap:0 56px;align-items:center;padding:18px 0;border-bottom:1px solid var(--hair);position:relative}
.ah-row .bs{display:grid;gap:12px}.ah-row .bs button{display:grid;justify-items:center;gap:2px;text-align:center;min-height:44px}
.ah-row .pj{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.ah-row .pj>button{display:flex;align-items:center;gap:12px;min-height:44px;flex-wrap:wrap}
.ah-row .ss{display:grid;gap:4px;flex:1 1 180px}.ah-row .ss button{display:flex;align-items:center;gap:8px;min-height:44px}
.ah-row .ss .ah-ct{color:var(--s);font-weight:600}
.ah-row .ah-nm{overflow-wrap:anywhere}.ah-row .ah-ex{align-items:flex-start}.ah-row :is(.ah-f,.ah-o){min-height:44px}`;
if(!document.getElementById('all-hub-css')){const s=document.createElement('style');s.id='all-hub-css';s.textContent=STYLE;document.head.prepend(s)}

const $=(s,r)=>r.querySelector(s),$$=(s,r)=>[...r.querySelectorAll(s)],TOP=30;
const TONE={stop:'--stop,var(--wait)',fresh:'--run',run:'--run',watch:'--watch',fail:'--ink',unknown:'--muted',done:'--muted'};
const ORD=['stop','fresh','fail','run','watch'];
let L=null,played='';

/* ---------- Data: only from the engine's model ---------- */
const sid=s=>s.id;
function data({RAW,D,h}){
  const kd=kindOf,act=a=>a.filter(s=>ORD.includes(kd(s))).sort((a,b)=>ORD.indexOf(kd(a))-ORD.indexOf(kd(b)));
  const seen=D.projects||RAW.projects,has=new Set(seen.map(p=>p.name)),rank=n=>{const i=(D.pOrder||[]).indexOf(n);return i<0?1e3:i};
  const pinned=p=>p.pinned;
  const edges=D.edges.filter(e=>has.has(e.p)).map(e=>({...e,list:act(e.list)}));
  const projs=seen.map(p=>{
    // Of a private project only the name and the total go further than this
    const es=edges.filter(e=>e.p===p.name);
    if(p.private)return {name:p.name,private:true,apart:p.apart,workspaces:1,total:h.totalOf(p.name),pin:pinned(p),es,bs:es.map(e=>e.b),free:[]};
    const l=D.loose.find(x=>x.p===p.name),all=D.ses.filter(s=>s.project===p.name),of=k=>all.filter(s=>kd(s)===k).sort((a,b)=>a.hours-b.hours);
    return {...p,es,bs:es.map(e=>e.b),pin:pinned(p),total:h.totalOf(p.name),loose:l?l.n:0,free:l?act(l.list):[],done:of('done'),unknown:of('unknown')}});
  projs.sort((a,b)=>b.pin-a.pin||(a.pin?0:rank(a.name)-rank(b.name)));
  const names=new Set(projs.map(p=>p.name)),E=edges.filter(e=>names.has(e.p)),bots=(D.bots||RAW.bots).map(b=>({...b,es:E.filter(e=>e.b===b.name)}));
  return {projs,bots,edges:E,kd,fresh:E.filter(e=>e.list.some(s=>kd(s)==='fresh')),news:projs.flatMap(p=>[...p.es.flatMap(e=>e.list),...p.free]).filter(s=>kd(s)==='fresh')};
}
function facts(p){ // The small text under a project's name
  if(p.private) return [words.sessions(p.total)];
  const a=`<span class="ah-u">${words.workspaces(p.workspaces)}${words.comma}</span><span class="ah-u">${p.total?words.sessions(p.total):words.noSessions}</span>`;
  return p.bs.length>1?[`<b>${words.botCount(p.bs.length)}</b>`,a]:[a];
}
function boxOf(T,h,M,p,w){
  if(p.private)return LOCK.replace('width="16" height="16"','width="24" height="24"'); // A private project is a lock, a name and a total, without a container
  const a=h.slots(p.name,null);
  return T.box(p,{w,live:a.filter(Boolean).length,slots:a,name:false});
}
/* ---------- Geometry ---------- */
const bx=(x,y,w,h)=>({x,y,w,h}),hitBB=(a,b,m=0)=>a.x<b.x+b.w+m&&b.x<a.x+a.w+m&&a.y<b.y+b.h+m&&b.y<a.y+a.h+m,f1=v=>v.toFixed(1);
function clipT(a,b,r,m=0){let t0=0,t1=1;const dx=b.x-a.x,dy=b.y-a.y;for(const [p,q] of [[-dx,a.x-r.x+m],[dx,r.x+r.w+m-a.x],[-dy,a.y-r.y+m],[dy,r.y+r.h+m-a.y]]){if(!p){if(q<0)return null}else{const t=q/p;if(p<0)t0=Math.max(t0,t);else t1=Math.min(t1,t);if(t0>t1)return null}}return [t0,t1]}
function portBox(a,c,s,gap){const t=clipT(a,c,bx(c.x-s.w/2,c.y-s.h/2,s.w,s.h)),n=Math.hypot(c.x-a.x,c.y-a.y)||1,k=(t?t[0]:1)-gap/n;return {x:a.x+(c.x-a.x)*k,y:a.y+(c.y-a.y)*k}}

/* ---------- Measuring the real shapes ---------- */
const solids=svg=>$$('path,rect,circle,ellipse,polygon,use,text',svg).filter(e=>!e.closest('defs,clipPath,mask,symbol,[clip-path]')&&(e.tagName!=='path'||e.getAttribute('d')));
function measure(svg){ // The box around what can be seen, from the top left corner of the svg
  const o=svg.getBoundingClientRect();let x=1e9,y=1e9,r=-1e9,b=-1e9;
  for(const e of solids(svg)){const q=e.getBoundingClientRect();if(!q.width&&!q.height)continue;x=Math.min(x,q.left);y=Math.min(y,q.top);r=Math.max(r,q.right);b=Math.max(b,q.bottom)}
  return r<x?{dx:0,dy:0,w:o.width,h:o.height}:{dx:x-o.left,dy:y-o.top,w:r-x,h:b-y};
}
// A line from a to c stops where it first meets the container's real shape: neither the submarine nor the folder is a rectangle
function touch(svg,a,c,s,gap,org){
  const far=portBox(a,c,s,0),n=Math.hypot(c.x-far.x,c.y-far.y),ux=(c.x-far.x)/(n||1),uy=(c.y-far.y)/(n||1);
  const fs=solids(svg).filter(e=>e.isPointInFill&&getComputedStyle(e).fill!=='none').map(e=>[e,e.getScreenCTM()?.inverse()]).filter(x=>x[1]);
  let k=0;
  out:for(;k<n;k+=1.5){const x=far.x+ux*k+org.x,y=far.y+uy*k+org.y;for(const [e,m] of fs)if(e.isPointInFill(new DOMPoint(x,y).matrixTransform(m)))break out}
  if(k>=n) k=0;
  return {x:far.x+ux*(k-gap),y:far.y+uy*(k-gap)};
}


/* ---------- Places ----------
   From top to bottom: you and the main bot, the hub, what has no line. From left to right: outer projects | bots | sessions | shared projects | sessions | bots | outer projects */
function layout(M,sz,bl,W0,Hv,c){
  let {av,q,IC,PT,ownW,laneW,gapO,gapL,fan,step}=c,N={},rows=[],seps=[],links=[];
  const P=M.projs,shared=P.filter(p=>p.bs.length>1),own=b=>P.filter(p=>p.bs.length===1&&p.bs[0]===b.name),lst=p=>[...(p.bs.length>1?[]:p.es).flatMap(e=>e.list.map(s=>({s,e}))),...p.free.map(s=>({s,p:p.name}))];
  const up=b=>b.chief&&!b.es.some(e=>shared.some(p=>p.name===e.p))&&b.es.length<4,chief=M.bots.filter(up),ring=M.bots.filter(b=>b.es.length&&!up(b)),idle=M.bots.filter(b=>!b.es.length&&!up(b));
  const blockH=p=>{const z=sz[p.name],n=lst(p).length;return z.h+5+z.lh+(n?6+n*PT:0)};
  // One cell: the shape, its name below, its sessions in a column on the right
  const cell=(p,min)=>{const z=sz[p.name],n=lst(p).length,b=Math.max(min,Math.max(z.w,z.lw)+16);return {p,b,w:b+(n?IC+8+c.tw+14:0),h:Math.max(z.h+5+z.lh,n*PT)}};
  const putCell=(k,x,y,oh)=>{const p=k.p,z=sz[p.name],cx=x+k.b/2,cy=y+oh-z.h/2,l=lst(p);N['p:'+p.name]={x:cx,y:cy};if(l.length){const sx=x+k.b+IC/2,y0=cy-Math.min(z.h/2,PT*(l.length-1)/2);l.forEach((t,i)=>rows.push({...t,x:sx,y:y0+i*PT,side:'r'}));links.push({p:p.name,b:l[0].e?.b,x0:cx+z.w/2+5,y0:cy,sx,mode:'cell',rows:rows.slice(-l.length)})}};
  // The top row
  let x=4,stripH=0;const mw=id=>Math.max(av,bl[id].w),cy0=TOP+8+av/2;
  N[ME]={x:x+mw(ME)/2,y:cy0,r:av/2};x+=mw(ME)+30;stripH=av+4+bl[ME].h;
  for(const b of chief){const id='b:'+b.name;N[id]={x:x+mw(id)/2,y:cy0,r:av/2};x+=mw(id)+c.gapO;stripH=Math.max(stripH,av+4+bl[id].h);for(const p of own(b)){const k=cell(p,step),z=sz[p.name];putCell(k,x,cy0-z.h/2,z.h);x+=k.w;stripH=Math.max(stripH,av/2+k.h-z.h/2)}x+=20}
  const sTop=TOP+8+stripH+18,sR=x;
  // The two sides: the tallest goes first, to the lighter side. By relations and not by sessions, so nobody changes sides when sessions come and go
  const D0=b=>Math.max(120,own(b).length*130/(b.es.some(e=>shared.some(p=>p.name===e.p))?1:1.6),b.es.filter(e=>shared.some(p=>p.name===e.p)).length*74);
  const load=[stripH,0],side=[[],[]];[...ring].sort((a,b)=>D0(b)-D0(a)).forEach(b=>{const i=load[0]<=load[1]||!load[1]&&!side[0].length?0:1;side[i].push(b);load[i]+=D0(b)});
  // Order from top to bottom: each side by the average place of the other, 4 rounds; pinned ones stay first
  let S=[...shared];const avg=(a,f)=>a.length?a.reduce((n,v)=>n+f(v),0)/a.length:1e3;
  for(let r=0;r<4;r++){for(const s of side){const m=new Map(s.map((b,i)=>[b,[avg(b.es.map(e=>S.findIndex(p=>p.name===e.p)).filter(i=>i>=0),v=>v),i]]));s.sort((a,b)=>m.get(a)[0]-m.get(b)[0]||m.get(a)[1]-m.get(b)[1])}
    const at=n=>{for(const s of side){const i=s.findIndex(b=>b.name===n);if(i>=0)return (i+.5)/s.length}return .5},m=new Map(S.map((p,i)=>[p,[avg(p.bs,at),i]]));S.sort((a,b)=>b.pin-a.pin||(a.pin?m.get(a)[1]-m.get(b)[1]:m.get(a)[0]-m.get(b)[0]||m.get(a)[1]-m.get(b)[1]))}
  // A bot is one group with its lines, sessions and outer projects
  const grp=side.map(s=>s.map(b=>{const id='b:'+b.name,lanes=S.flatMap(p=>b.es.filter(e=>e.p===p.name)),o=own(b),cut=lanes.length?o.length:Math.ceil(o.length/2),out=o.slice(0,cut),inn=o.slice(cut);
    let y=0;const ln=lanes.map(e=>{const a=e.list.length?8+e.list.length*PT:16;y+=a;const v={e,y};y+=18;return v}),m=ln.length?(ln[0].y+ln.at(-1).y)/2:0;ln.forEach(l=>l.y-=m);
    const stack=a=>{const h=a.reduce((n,p)=>n+blockH(p),0)+Math.max(0,a.length-1)*20;let t=-h/2;const r=a.map(p=>{const v={p,t};t+=blockH(p)+20;return v});if(a.length===1)r[0].t=-sz[a[0].name].h/2;return r},O=stack(out),I=stack(inn),e=[...O,...I];
    return {b,id,ln,O,I,up:Math.max(av/2,ln.length?-ln[0].y+(ln[0].e.list.length?8+ln[0].e.list.length*PT:16):0,...e.map(v=>-v.t)),dn:Math.max(av/2+4+bl[id].h,ln.length?ln.at(-1).y+12:0,...e.map(v=>v.t+blockH(v.p)))}}));
  // The bottom row
  const orph=P.filter(p=>!p.bs.length&&!p.private).map(p=>cell(p,step)),priv=P.filter(p=>p.apart).map(p=>cell(p,step)),icell=idle.map(b=>({b,w:Math.max(step,bl['b:'+b.name].w+12),h:q+4+bl['b:'+b.name].h}));
  const sum=a=>a.reduce((n,k)=>n+k.w,0),wO=sum(orph)+(priv.length?sum(priv)+(orph.length?24:0):0),wI=sum(icell),beside=wO+wI+40<=W0;
  // Across
  const cw=S.length?Math.max(c.core,...S.map(p=>Math.max(sz[p.name].w,sz[p.name].lw,p.free.length?IC+8+c.tw:0)+28)):0;
  const col=side.map(s=>Math.max(av,...s.map(b=>bl['b:'+b.name].w))),wide=()=>grp.map(g=>g.some(v=>v.O.length)?ownW+gapO:0),inner=()=>grp.map(g=>g.some(v=>v.ln.length)?gapL+laneW+fan:g.some(v=>v.I.length)?gapO+ownW+30:side[0].length?30:0);
  // Outer projects on both sides can be too wide: first the sessions and the gaps give way, then the canvas gets wider
  let ow=wide(),inW=inner();for(let n=0;n<30&&[0,1].reduce((v,i)=>v+(side[i].length?ow[i]+col[i]+inW[i]+4:0),cw)>W0;n++){if(laneW>126)laneW-=2;if(gapL>19)gapL--;if(gapO>16)gapO--;if(fan>22)fan--;ow=wide();inW=inner()}
  const need=[0,1].map(i=>side[i].length?ow[i]+col[i]+inW[i]+4:0),W=Math.max(W0,need[0]+cw+need[1]),cx=Math.max(need[0]+cw/2,Math.min(W-need[1]-cw/2,W/2)),free=[cx-cw/2-need[0],W-cx-cw/2-need[1]];
  // Down
  const flow=(cells,w)=>{const r=[[]];let u=0;for(const k of cells){if(u+k.w>w&&r.at(-1).length){r.push([]);u=0}r.at(-1).push(k);u+=k.w}return r.filter(a=>a.length).map(a=>({a,h:Math.max(...a.map(k=>k.h))}))};
  const fp=[...orph,...priv.map((k,i)=>({...k,w:k.w+(i||!orph.length?0:24),pad:i||!orph.length?0:24}))],rO=flow(fp,beside?wO+1:W),rI=flow(icell,beside?wI+1:W),hh=r=>r.length?22+r.reduce((n,v)=>n+v.h,0)+(r.length-1)*16:0,botH=beside?Math.max(hh(rO),hh(rI)):hh(rO)+hh(rI)+(rO.length&&rI.length?18:0);
  let GG=22;const need0=(n,t,b)=>t+n+22+b+4,gh=grp.map(g=>g.reduce((n,v)=>n+v.up+v.dn,0)+Math.max(0,g.length-1)*GG),coreH=S.length?S.reduce((n,p)=>n+blockH(p),0)+(S.length-1)*30+32:0;
  if(Math.max(need0(gh[0],sTop,botH),need0(gh[1],TOP+10,botH))>Hv){GG=14;gh.forEach((_,i)=>gh[i]-=Math.max(0,grp[i].length-1)*8)}
  const top=[sTop,sR>W-need[1]-free[1]?sTop:TOP+10],cTop=sR>cx-cw/2-10?sTop:TOP+10,low=Math.max(sTop-22,top[0]+gh[0],top[1]+gh[1],cTop+coreH)+22+botH+4,H=Math.max(Hv,low),Hb=c.few?Math.min(H,low+(ring.length?72:24)):H,B=Hb-4-botH-20;
  // Setting the places
  const lanes=[],ctr=[];
  grp.forEach((g,i)=>{if(!g.length)return;const d=i?-1:1,X=v=>i?W-v:v,f=free[i],lw=Math.min(c.laneMax,laneW+f*.35),rest=f-(g.some(v=>v.ln.length)?lw-laneW:0),mg=rest*(ow[i]?.3:.45),gl=gapL+rest*.2,ox=4+mg,bxx=ox+ow[i]+col[i]/2,ce=ox+ow[i]+col[i],gap=GG+(g.length>1?Math.min(56,(B-top[i]-gh[i])/(g.length+1)):0);
    let y=top[i]+(B-top[i]-gh[i]-(gap-GG)*(g.length-1))/2;
    for(const v of g){y+=v.up;const n=N[v.id]={x:X(bxx),y,r:av/2};ctr.push(y);
      const block=(o,x0,inner)=>{const p=o.p,z=sz[p.name],l=lst(p),toBot=inner?-d:d,mid=X(x0+ownW/2)-toBot*(IC/2+2),sx=X(x0+ownW/2)+toBot*(ownW/2-IC/2),py=n.y+o.t+z.h/2;N['p:'+p.name]={x:mid,y:py};
        const r=l.map((t,j)=>({...t,x:sx,y:n.y+o.t+z.h+5+z.lh+6+PT/2+j*PT,side:toBot>0?'l':'r',tw:ownW-IC-6}));rows.push(...r);links.push({p:p.name,b:v.b.name,mode:'own',sx,py,colX:X(inner?ce+4:ox+ow[i]-4),edgeX:sx+toBot*(IC/2+2),dir:toBot,rows:r})};
      v.O.forEach(o=>block(o,ox,false));v.I.forEach(o=>block(o,ce+gapO+Math.min(30,rest*.15),true));
      const lx=ce+gl;v.ln.forEach(l=>{const ly=n.y+l.y,xs=[X(lx),X(lx+lw)].sort((a,b)=>a-b),r=l.e.list.map((s,j)=>({s,e:l.e,x:xs[0]+IC/2,y:ly-8-PT/2-j*PT,side:'r',tw:lw-IC-10}));rows.push(...r);lanes.push({e:l.e,i,ly,colX:X(ce+4),x0:X(lx),x1:X(lx+lw),sx:xs[0]+IC/2,rows:r})});
      y+=v.dn+gap}});
  let hull=null;if(S.length){let y=cTop+16+Math.max(0,B-cTop-coreH)/2;hull=bx(cx-cw/2,y-16,cw,coreH);for(const p of S){const z=sz[p.name];N['p:'+p.name]={x:cx,y:y+z.h/2};p.free.forEach((s,j)=>rows.push({s,p:p.name,x:cx-cw/2+14+IC/2,y:y+z.h+5+z.lh+6+PT/2+j*PT,side:'r',tw:cw-IC-36}));y+=blockH(p)+30}}
  const caps=[];const lay=(rs,y,right,kind)=>{caps.push({kind,x:right?(beside&&c.few?Math.min(W-wI,wO+48):W-(beside?wI:W))+(beside?12:0):4,y});y+=22;for(const r of rs){let x=right&&beside?(c.few?Math.min(W-wI,wO+48):W-wI):0;const oh=kind==='p'?Math.max(...r.a.map(k=>sz[k.p.name].h)):0;for(const k of r.a){if(kind==='p'){if(k.pad)seps.push(bx(x+11,y,1,r.h));putCell({...k,w:k.w-(k.pad||0)},x+(k.pad||0),y,oh)}else N['b:'+k.b.name]={x:x+k.w/2,y:y+q/2,r:q/2};x+=k.w}y+=r.h+16}};
  if(rO.length)lay(rO,beside?Hb-4-(c.few?botH:hh(rO)):Hb-4-botH,false,'p');if(!orph.length)caps.shift();if(rI.length)lay(rI,Hb-4-(c.few&&beside?botH:hh(rI)),true,'b');
  return {N,W,H,rows,lanes,links,hull,caps,seps,S};
}

/* ---------- Drawing ---------- */
const lg=w=>`<svg width="26" height="14" aria-hidden="true"><path d="M0 7H26" stroke="currentColor" stroke-width="${w}"/></svg>`;
const wid=(T,n)=>!n?THIN:Math.max(2.5,n>=5?T.lines.trunk:n>=2?T.lines.branch:T.lines.twig);
function topRow(ctx){const T=ctx.theme;
  return `<div class="ah-top"><div class="ah-sum"></div><div class="ah-key">${[['bot',words.bots],['workspace',words.projects],['session',words.agentSessions]].map(([k,t])=>`<span>${T.icon(k,{size:18})}${t}</span>`).join('')}${words.steps.map(([n,t])=>`<span class="wd">${lg(wid(T,n))}${t}</span>`).join('')}</div></div>`}
const LOCK='<svg class="ah-lock" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="7" width="10" height="7" rx="1.500"/><path d="M5.2 7V5A2.8 2.8 0 0 1 10.8 5V7"/></svg>';
const projLabel=(p,esc)=>`<span class="ah-nm">${esc(p.name)}</span>${facts(p).filter(Boolean).map(t=>`<span class="ah-ct${t.startsWith('<b')?' n':''}">${t}</span>`).join('')}`;
// Done and unknown: one button each, which lists the names. Says too how many of the done ones have no bot
const folds=(p,{h,theme:T})=>{if(p.private)return '';const {esc}=h,one=(k,word)=>{const a=p[k];if(!a.length)return '';const key=`hub-${k}|${p.name}`,open=h.isOpen(key),l=k==='done'&&p.bs.length?a.filter(s=>!s.bot).length:0;
  return `<button class="ah-f" data-old="${esc(key)}" data-key="old-${esc(key)}" aria-expanded="${open}" aria-label="${esc(p.name+words.comma+words.folded(word,a.length)+(l?words.ofThemLoose(l,a.length):''))}"><span>${words.folded(word,a.length)}${l?`</span><span>${words.ofThemLoose(l,a.length)}`:''}<svg class="cv" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M2 .8L6 4L2 7.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span></button>`+(open?a.map(s=>`<button class="ah-o" data-ses="${esc(s.name)}" data-sid="${esc(sid(s))}" data-key="s-${esc(sid(s))}" title="${esc(h.tip(s))}">${T.session(s,{size:18})}<span>${esc(s.name)}</span></button>`).join(''):'')};
  const o=one('done',words.state.done)+one('unknown',words.state.unknown);return o&&`<div class="ah-ex">${o}</div>`};
const tone=(M,s)=>`--s:var(${TONE[M.kd(s)]})`,say=(M,s)=>words.state[M.kd(s)];
const sesLabel=(M,s,esc,free)=>`<span class="ah-nm">${esc(s.name)}</span><span class="ah-ct">${esc(say(M,s))}${free?words.comma+words.notHung:''}</span>`;

function build(root,ctx){
  const map=$('.ah',root);if(!map)return;
  const {theme:T,RAW,h}=ctx,{esc}=h,M=data(ctx),W0=root.clientWidth,key=M.news.map(sid).join();
  if(!key)played='';
  if(W0<900) return narrow(root,map,ctx,M);
  map.classList.remove('nar');map.style.width='';root.style.minHeight='';
  const Hv=Math.max(600,root.clientHeight),sm=W0<1200,first=!!key&&played!==key;
  const c=sm?{av:64,q:56,IC:30,PT:36,ownW:148,laneW:150,laneMax:210,gapO:26,gapL:22,fan:30,step:100,core:172,tw:112,box:112,bh:86,obox:72,obh:52}:{av:86,q:66,IC:34,PT:40,ownW:186,laneW:186,laneMax:230,gapO:42,gapL:34,fan:44,step:132,core:230,tw:150,box:150,bh:128,obox:92,obh:70};
  map.classList.toggle('sm',sm);map.classList.toggle('enter',!!ctx.enter);map.style.setProperty('--tw',c.tw+'px');map.style.setProperty('--bw',(sm?92:130)+'px');
  const kind=p=>p.bs.length>1?'shared':p.bs.length?'own':'orphan',need=(n,all)=>n?`<span class="ah-ct w">${all?words.waitingAll(n):words.waiting(n)}</span>`:'';
  let s=topRow(ctx)+'<svg class="ah-w" aria-hidden="true"></svg>';
  for(const p of M.projs)s+=`<div class="ah-n ah-p ah-${kind(p)}${p.bs.length?'':' ah-quiet'}" data-n="p:${esc(p.name)}" style="--pw:${kind(p)==='own'?c.ownW-c.IC+4:kind(p)==='orphan'?120:sm?160:200}px"><button data-proj="${esc(p.name)}" data-key="p-${esc(p.name)}" title="${esc(h.whyAll(p.name))}" aria-pressed="false"><span class="ah-g"></span><span class="ah-lb" style="text-align:center">${projLabel(p,esc)}</span></button>${folds(p,ctx)}</div>`;
  s+=`<div class="ah-n ah-b" data-n="${ME}"><button type="button" tabindex="-1" style="cursor:default"><span class="ah-g">${T.avatar(ME,{size:c.av})}</span><span class="ah-lb" style="text-align:center"><span class="ah-nm">${esc(RAW.owner.name)}</span>${RAW.owner.stopped?`<span class="ah-ct w" style="color:var(--stop)">${words.stopped(RAW.owner.stopped)}</span>`:''}${need(RAW.owner.needs_you_total,1)}</span></button></div>`;
  for(const b of M.bots){const big=b.es.length||b.chief;s+=`<div class="ah-n ah-b${big?'':' ah-quiet'}${first&&M.fresh.some(e=>e.b===b.name)?' poke':''}" data-n="b:${esc(b.name)}"><button data-bot="${esc(b.name)}" data-key="b-${esc(b.name)}" aria-pressed="false"><span class="ah-g">${T.avatar(b.name,{size:big?c.av:c.q})}</span><span class="ah-lb" style="text-align:center"><span class="ah-nm">${esc(b.name)}</span>${need(b.needs_you)}</span></button></div>`}
  map.innerHTML=s;
  const nd=id=>$(`[data-n="${CSS.escape(id)}"]`,map),lb=el=>$('.ah-lb',el),sz=Object.create(null),bl={};
  // Containers of one kind have one width (their height is the theme's way to show how many workspaces). Measured first, then all made smaller together until they fit
  const cap={shared:[c.box,c.bh],own:[c.obox,c.obh],orphan:sm?[62,42]:[78,52]};
  for(const kd of Object.keys(cap)){const ps=M.projs.filter(p=>kind(p)===kd),[mw,mh]=cap[kd];let w=mw;
    const draw=()=>ps.map(p=>{const el=$('.ah-g',nd('p:'+p.name));el.innerHTML=boxOf(T,h,M,p,Math.round(w));const g=$('svg',el);g.style.display='block';return [p,g,measure(g)]});
    let r=draw();const f=Math.min(1,...r.map(x=>mh/x[2].h));if(f<.97){w=Math.max(kd==='shared'?84:44,w*f);r=draw()}
    for(const [p,g,m] of r){const n=nd('p:'+p.name),l=lb(n),x=$('.ah-ex',n);sz[p.name]={...m,g,ty:l.offsetHeight,lw:Math.max(l.offsetWidth,x?.offsetWidth||0),lh:l.offsetHeight+(x?.offsetHeight||0)}}}
  for(const el of $$('.ah-b',map)){const l=lb(el);bl[el.dataset.n]={w:l.offsetWidth,h:l.offsetHeight}}
  L=layout(M,sz,bl,W0,Hv,{...c,few:isFew(ctx)});const {N}=L,R=c.IC/2,obs=[];
  root.style.minHeight=L.H+'px';map.classList.toggle('wide',L.W>W0);if(L.W>W0){map.style.width=L.W+'px';root.style.overflowX='auto'}else root.style.overflowX='';
  for(const p of M.projs){const n=N['p:'+p.name],z=sz[p.name],el=nd('p:'+p.name);el.style.left=n.x+'px';el.style.top=n.y+'px';
    $('button',el).style.cssText=`left:${-z.w/2}px;top:${-z.h/2}px;width:${z.w}px;height:${z.h}px`;$('.ah-g',el).style.cssText=`position:absolute;left:${-z.dx}px;top:${-z.dy}px`;const tl=lb(el),x=$('.ah-ex',el);tl.style.cssText=`text-align:center;left:${z.w/2-tl.offsetWidth/2}px;top:${z.h+5}px`;if(x)x.style.cssText=`left:${-x.offsetWidth/2}px;top:${z.h/2+5+z.ty}px`;
    obs.push({...bx(n.x-z.w/2,n.y-z.h/2,z.w,z.h),id:'p:'+p.name},{...bx(n.x-z.lw/2,n.y+z.h/2+5,z.lw,z.lh),id:'p:'+p.name,lab:1})}
  for(const el of $$('.ah-b',map)){const id=el.dataset.n,n=N[id],b=$('button',el),l=bl[id];el.style.left=n.x+'px';el.style.top=n.y+'px';b.style.cssText+=`;left:${-n.r}px;top:${-n.r}px;width:${2*n.r}px;height:${2*n.r}px`;lb(el).style.cssText=`text-align:center;left:${n.r-l.w/2}px;top:${2*n.r+4}px`;obs.push({...bx(n.x-n.r,n.y-n.r,2*n.r,2*n.r),id},{...bx(n.x-l.w/2,n.y+n.r+4,l.w,l.h),id,lab:1})}
  // Sessions
  const wrap=document.createElement('div');wrap.style.display='contents';
  wrap.innerHTML=L.rows.map((t,i)=>{const k=M.kd(t.s),pn=t.e?t.e.p:t.p;return `<div class="ah-n ah-t${k==='fresh'&&first?' new':''}" data-n="t:${i}" style="left:${f1(t.x)}px;top:${f1(t.y)}px;${tone(M,t.s)};--tw:${Math.floor(t.tw||c.tw)}px"><button data-ses="${esc(t.s.name)}" data-sid="${esc(sid(t.s))}" data-key="s-${esc(sid(t.s))}" title="${esc(h.tip(t.s)+words.comma+pn)}" style="left:${-R}px;top:${-R}px;width:${c.IC}px;height:${c.IC}px"><span class="ah-ic">${T.session(t.s,{size:c.IC})}</span><span class="ah-lb" style="${t.side==='l'?`right:${c.IC+6}px;text-align:right`:`left:${c.IC+6}px`};top:${R-16.5}px">${sesLabel(M,t.s,esc,!t.e&&M.projs.find(p=>p.name===t.p).bs.length)}</span></button></div>`}).join('')
    +L.caps.map(k=>`<span class="ah-cap" style="left:${k.x}px;top:${k.y}px">${k.kind==='p'?words.looseProjects:words.idleBots}</span>`).join('')+L.seps.map(b=>`<i class="ah-sep" style="left:${b.x}px;top:${b.y}px;height:${b.h}px"></i>`).join('');
  map.append(wrap);
  $$('.ah-t',map).forEach((el,i)=>{const t=L.rows[i],l=lb(el),w=l.offsetWidth;obs.push({...bx(t.x-R,t.y-R,c.IC,c.IC),id:'t:'+i},{...bx(t.side==='l'?t.x-R-6-w:t.x+R+6,t.y-16.5,w,33),id:'t:'+i,lab:1})});
  // Lines: level out of the bot's column, level again along the sessions, then into the project
  const org=map.getBoundingClientRect(),EN=T.lines.ends?.(0,0,'right')?T.lines.ends:null,curve=(x0,y0,x1,y1)=>Math.abs(y1-y0)<.6?`L${f1(x1)} ${f1(y1)}`:`C${f1((x0+x1)/2)} ${f1(y0)} ${f1((x0+x1)/2)} ${f1(y1)} ${f1(x1)} ${f1(y1)}`;
  const hit=(p,x,y)=>touch(sz[p].g,{x,y},{x:N['p:'+p].x,y},{...sz[p],h:sz[p].h*2},EN?2:5,org);
  let o=L.hull?`<rect class="ah-hull" x="${f1(L.hull.x)}" y="${f1(L.hull.y)}" width="${f1(L.hull.w)}" height="${f1(L.hull.h)}" rx="20"/>`:'';
  const paths=new Map();
  const edge=(e,d,end,dir)=>{const w=wid(T,e.n),z=EN?Math.max(.62,Math.min(1,w/8)):1,fr=M.fresh.includes(e),st=e.list.some(s=>M.kd(s)==='stop');
    const tail=EN?`<g class="en" transform="translate(${f1(end.x)} ${f1(end.y)}) rotate(${dir>0?0:180}) scale(${z})">${EN(0,0,'right')||''}</g>`:`<circle class="pt" cx="${f1(end.x)}" cy="${f1(end.y)}" r="${f1(Math.min(6,w/2+2.8))}"/>`;
    return `<g class="ah-e${fr?' fresh':''}" data-b="${esc(e.b)}" data-p="${esc(e.p)}"${st?' data-stop':''} style="${h.color(e.b)}"><path class="glow" d="${d}" stroke-width="${w+9}"/><path class="ln" d="${d}" stroke-width="${w+(fr?2:0)}"/>${tail}</g>`};
  // A session's twig stops at its icon; the piece of one that waits is red
  const twig=(rs,sx,y0,b,pn,lead='')=>{let y=y0,dir=0;return [...rs].map((r,j)=>{const a=j?y:y0;dir=Math.sign(r.y-a)||0;const d=`${j||!lead?`M${f1(sx)} ${f1(a)}`:lead}${dir?`V${f1(r.y-dir*(R-(j?2:-2)))}`:''}`;y=r.y+dir*(R-2);const k=M.kd(r.s),i=L.rows.indexOf(r);
    return `<g class="ah-w2${k==='stop'?' stop':k==='fresh'?' fresh':''}" data-t="${i}" style="${b?h.color(b):''}"><path class="glow" d="${d}" stroke-width="10"/><path class="ln" d="${d}" stroke-width="${Math.max(2.5,T.lines.twig)+(k==='fresh'?2:0)}"/></g>`}).join('')};
  const port=(r,pre,j,ly)=>paths.set(r,j?pre:`${pre}V${f1(r.y+(r.y<ly?1:-1)*(R+4))}`); // Not the first one: the dot stops at the fork, so that it does not run across another session
  for(const p of L.S)for(const i of [0,1]){const ls=L.lanes.filter(l=>l.e.p===p.name&&l.i===i).sort((a,b)=>a.ly-b.ly),n=N['p:'+p.name],z=sz[p.name],g=Math.min(24,z.h*.66/Math.max(1,ls.length-1));ls.forEach((l,j)=>l.py=ls.length===1?Math.max(n.y-z.h*.12,Math.min(n.y+z.h*.3,l.ly)):n.y+z.h*.12+(j-(ls.length-1)/2)*g)}
  for(const l of L.lanes){const a=N['b:'+l.e.b],d=l.i?-1:1,ax=a.x+d*(a.r+4),hx=l.i?L.hull.x+L.hull.w:L.hull.x,end=hit(l.e.p,hx,l.py),pre=`M${f1(ax)} ${f1(a.y)}L${f1(l.colX)} ${f1(a.y)}${curve(l.colX,a.y,l.x0,l.ly)}`;
    l.a={x:ax,y:a.y};l.b=end;o+=edge(l.e,`${pre}L${f1(l.x1)} ${f1(l.ly)}${curve(l.x1,l.ly,hx,l.py)}L${f1(end.x)} ${f1(end.y)}`,end,d);o+=twig(l.rows,l.sx,l.ly,l.e.b,l.e.p);l.rows.forEach((r,j)=>port(r,`${pre}L${f1(l.sx)} ${f1(l.ly)}`,j,l.ly))}
  for(const k of L.links){const a=k.b&&N['b:'+k.b],n=N['p:'+k.p],e=k.b&&M.edges.find(e=>e.b===k.b&&e.p===k.p);
    if(k.mode==='own'){const d=-k.dir,end=hit(k.p,k.edgeX,n.y),ax=a.x+d*(a.r+4),pre=`M${f1(ax)} ${f1(a.y)}L${f1(k.colX)} ${f1(a.y)}${curve(k.colX,a.y,k.edgeX,n.y)}`;o+=edge(e,`${pre}L${f1(end.x)} ${f1(end.y)}`,end,d);const mine=k.rows.filter(r=>r.e);o+=twig(mine,k.sx,n.y,k.b,k.p);mine.forEach((r,j)=>port(r,`${pre}L${f1(k.sx)} ${f1(n.y)}`,j,n.y))}
    else if(k.rows.length){const f=k.rows.filter(r=>r.e||!k.b),near=f[0];o+=twig(f,k.sx,near.y,k.b,k.p,`M${f1(k.x0)} ${f1(k.y0)}H${f1(k.sx-(Math.abs(near.y-k.y0)<R?R+2:0))}`)}}
  // The main bot and its projects
  for(const b of M.bots)if(b.chief)for(const e of b.es)if(!L.links.some(k=>k.mode==='own'&&k.b===b.name&&k.p===e.p)&&!L.lanes.some(l=>l.e===e)){const a=N['b:'+b.name],n=N['p:'+e.p],end=hit(e.p,a.x+a.r+4,n.y);o+=edge(e,`M${f1(a.x+a.r+4)} ${f1(a.y)}L${f1(end.x)} ${f1(end.y)}`,end,1)}
  const svg=$('.ah-w',map);svg.innerHTML=o;
  Object.assign(L,{M,obs,root,ctx,svg});
  // Dots: those that run once go first; with the repeating ones there are at most 3
  const cand=[...paths].filter(([r])=>M.kd(r.s)==='run'||M.kd(r.s)==='fresh'&&first).sort((a,b)=>(M.kd(b[0].s)==='fresh')-(M.kd(a[0].s)==='fresh')).slice(0,3);
  cand.forEach(([r,d],i)=>{const fr=M.kd(r.s)==='fresh',m=ctx.travel(svg,d,fr?{dur:750,delay:450+i*150}:{loop:true,delay:600+i*700});if(m){m.dataset.b=r.e.b;m.dataset.p=r.e.p}});
  if(key)played=key;
  light(root,ctx);
}

/* ---------- Narrow ---------- */
function narrow(root,map,ctx,M){
  const {theme:T,h}=ctx,{esc}=h;map.classList.add('nar');map.classList.remove('enter','wide');map.style.width=root.style.minHeight=root.style.overflowX='';
  const ps=M.projs.filter(p=>!p.apart).sort((a,b)=>b.bs.length-a.bs.length),pv=M.projs.filter(p=>p.apart),idle=M.bots.filter(b=>!b.es.length),bt=(n,z=48)=>`<button data-bot="${esc(n)}" data-key="b-${esc(n)}">${T.avatar(n,{size:z})}<span class="ah-ct">${esc(n)}</span></button>`;
  const pj=p=>`<button data-proj="${esc(p.name)}" data-key="p-${esc(p.name)}"><span class="ah-g">${boxOf(T,h,M,p,84)}</span><span>${projLabel(p,esc)}</span></button>${folds(p,ctx)}`;
  map.innerHTML=topRow(ctx)+'<svg class="ah-w" aria-hidden="true"></svg>'+ps.map(p=>`<section class="ah-row"><div class="bs">${p.bs.map(b=>bt(b)).join('')||`<span class="ah-ct">${LOOSE}</span>`}</div><div class="pj">${pj(p)}<div class="ss">${[...p.es.flatMap(e=>e.list),...p.free].map(x=>`<button data-ses="${esc(x.name)}" data-sid="${esc(sid(x))}" data-key="s-${esc(sid(x))}" style="${tone(M,x)}">${T.session(x,{size:30})}<span>${sesLabel(M,x,esc)}</span></button>`).join('')}</div></div></section>`).join('')+pv.map(p=>`<section class="ah-row"><span></span><div class="pj">${pj(p)}</div></section>`).join('')+(idle.length?`<section class="ah-row"><span class="ah-ct">${words.idleBots}</span><div class="pj">${idle.map(b=>bt(b.name,40)).join('')}</div></section>`:'');
  L={M,narrow:true,ctx,rows:[]};light(root,ctx);
  let o='';$$('.ah-row',map).forEach((r,i)=>{const p=ps[i],g=$('.ah-g',r);if(!p||!g)return;const c=h.box(g,map);$$('.bs button',r).forEach((b,j)=>{const a=h.box(b.firstElementChild,map),e=p.es[j];o+=`<g class="ah-e" style="${h.color(e.b)}"><path class="ln" d="${h.elbow(a.r+4,a.m,(a.r+c.x)/2+(j-(p.es.length-1)/2)*8,c.x-5,c.m+(j-(p.es.length-1)/2)*11,10)}" stroke-width="${Math.min(6,wid(T,e.n))}"/></g>`})});
  $('.ah-w',map).innerHTML=o;
}

/* ---------- Lighting one, and the line that explains ----------
   The filter and a start are lit together; a session that waits, its line and its project never fade */
function light(root,ctx){
  const map=$('.ah',root);if(!map||!L)return;const {h}=ctx,{esc}=h,M=L.M,one=ctx.hover||ctx.pin,go=!!one||M.news.length>0;
  const pick=(b,p)=>!!one&&(!one.bot||one.bot===b)&&(!one.proj||one.proj===p),neu=(b,p)=>M.fresh.some(e=>e.b===b&&e.p===p),on=(b,p)=>!go||pick(b,p)||neu(b,p),E=M.edges.filter(e=>on(e.b,e.p)),tog=(el,v)=>el.classList.toggle('off',!!v);
  const stop=s=>M.kd(s)==='stop',stopP=n=>{const p=M.projs.find(p=>p.name===n);return !!p&&[...p.es.flatMap(e=>e.list),...p.free].some(stop)};
  map.classList.toggle('one',!!one);
  if(!L.narrow){
    const tOn=t=>!go||stop(t.s)||M.kd(t.s)==='fresh'||(t.e?on(t.e.b,t.e.p):!!one&&!one.bot&&one.proj===t.p);
    $$('.ah-e,.ov-mote',map).forEach(e=>{const y=on(e.dataset.b,e.dataset.p);tog(e,!y&&!('stop' in e.dataset));e.classList.toggle('hot',go&&y)});
    $$('.ov-mote',map).forEach(e=>e.style.visibility=e.classList.contains('off')?'hidden':'');
    $$('.ah-w2',map).forEach(e=>tog(e,!tOn(L.rows[+e.dataset.t])));
    $$('[data-n]',map).forEach(n=>{const id=n.dataset.n,t=id[0]==='t'&&L.rows[+id.slice(2)];
      tog(n,go&&!(id==='b:'+ME||id===ME?ctx.RAW.owner.stopped:t?tOn(t):id==='b:'+one?.bot||id==='p:'+one?.proj||id[0]==='p'&&(stopP(id.slice(2))||M.news.some(s=>'p:'+s.project===id))||E.some(e=>id==='b:'+e.b||id==='p:'+e.p)))});
    $$('.ah-cap',map).forEach(c=>tog(c,go));
  }
  $$('button[data-bot],button[data-proj]',map).forEach(b=>b.setAttribute('aria-pressed',!!ctx.pin&&(b.dataset.bot?ctx.pin.bot===b.dataset.bot:ctx.pin.proj===b.dataset.proj)));
  const el=$('.ah-sum',map);
  el.innerHTML=one?h.splitOf(one):'';
  el.title=el.textContent;
}
const drawing: LayoutDrawing = {id:'hub',
  render(root,ctx){root.innerHTML=`<div class="ah${ctx.enter?' enter':''}"></div>`},
  wires:build,light};
export default drawing;
