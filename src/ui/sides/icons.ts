// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The icon tree in the sidebar. States are only colours, shapes and motion, no words.
   In a bot's chat the sessions going on are the largest. In a session: the whole small tree, your own path thick and your node the largest, the others only dots without a name. */
import type { SideDrawing } from '../drawing.ts'
import S from './base.ts'
import { words } from '../words.ts'

const CSS=`
.t3{--c:var(--bot-none);position:relative;min-height:100%;width:100%;overflow:hidden;background:var(--bg);color:var(--ink);text-align:center;font-size:13px;line-height:18px;isolation:isolate}
.t3 svg{max-width:none}
.t3-w{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:0;fill:none;stroke-linecap:round}
.t3 button:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:12px}
.t3 .t3-av{position:relative;z-index:2;display:grid;margin:0 auto;width:max-content;border-radius:50%}
.t3 .t3-av:focus-visible{border-radius:50%}
.t3-row{position:relative;z-index:1;display:flex;justify-content:center;align-items:flex-start}
.t3-p{flex:none;position:relative}
.t3-box{display:grid;place-items:center}.t3-box>svg{display:block}
.t3-pn{display:block;margin:6px auto 0;padding:0 2px;font-weight:600;overflow-wrap:anywhere}
.t3-p.quiet .t3-box{opacity:.5}
.t3-p.quiet .t3-pn{font-size:12px;line-height:16px;font-weight:400;color:var(--muted)}
.t3.calm .t3-box{opacity:.8}
.t3-ls{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;row-gap:28px}
.t3 .t3-s{--k:var(--muted);position:relative;display:block;flex:none;text-align:center;font-size:12px;line-height:16px}
.t3-s[data-k=run]{--k:var(--run)}.t3-s[data-k=stop]{--k:var(--stop)}.t3-s[data-k=watch]{--k:var(--watch)}.t3-s[data-k=fail]{--k:var(--ink)}.t3-s[data-k=fresh]{--k:var(--c)}
.t3-i{position:relative;display:grid;place-items:center;width:var(--z);height:var(--z);margin:0 auto;border-radius:50%;background:var(--bg);isolation:isolate}
.t3-i::before{content:"";position:absolute;inset:0;border-radius:50%;border:3px solid var(--k);background:color-mix(in srgb,var(--k) 14%,transparent)}
.t3-i>svg{position:relative;display:block}
/* Waits: filled red with a thick ring; with motion on it also pulses */
[data-k=stop]>.t3-i::before{background:var(--stop);box-shadow:0 0 0 3px var(--bg),0 0 0 7px var(--stop)}
[data-k=stop]>.t3-i::after{content:"";position:absolute;inset:-7px;border-radius:50%;border:4px solid var(--stop);opacity:0}
[data-k=watch]>.t3-i::before{border:0;background:none}
/* Just finished: pale grey, still */
.t3-s[data-k=done]:not(.t3-me)>.t3-i::before{border:0;background:none}
.t3-s[data-k=done]:not(.t3-me)>.t3-i>svg{filter:grayscale(1);opacity:.6}
.t3-s[data-k=done]:not(.t3-me)>.t3-n{margin-top:3px;font-weight:400;color:var(--muted)}
[data-k=fresh]>.t3-i::before{background:color-mix(in srgb,var(--k) 34%,transparent);box-shadow:0 0 0 6px color-mix(in srgb,var(--k) 24%,transparent)}
.t3-n{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance;margin:7px auto 0;padding:0 3px;font-weight:500}
[data-k=stop]>.t3-n{margin-top:13px;font-size:13px;line-height:17px;font-weight:700}
[data-k=fresh]>.t3-n{margin-top:12px;font-weight:700}
.t3-tip{position:absolute;z-index:4;left:50%;top:100%;translate:-50% 3px;width:max-content;max-width:150px;padding:2px 8px;border-radius:5px;background:var(--ink);color:var(--bg);font-size:12px;line-height:18px;opacity:0;pointer-events:none}
.t3-s:focus-visible>.t3-tip{opacity:1}
.t3-none{margin-top:4px;color:var(--muted)}
.t3-h{position:relative;z-index:1;margin-top:8px;font-size:15px;line-height:20px;font-weight:600}
.t3.lit:not(.t3-tree) .t3-s:not([data-k=fresh],[data-k=stop]),.t3.lit .t3-p:not(.hot,.bad) .t3-box{opacity:.5}
/* In a session: yourself in the tree */
.t3-tree .t3-own{flex-wrap:nowrap}
.t3-tree .t3-dots{row-gap:0}
.t3-tree .t3-p.quiet .t3-box{opacity:.4}
.t3 .t3-p.bad .t3-box{opacity:1}
.t3-half{display:flex;flex-wrap:wrap;flex:none;justify-content:center;align-content:flex-start}
.t3-tree .t3-me{z-index:2;width:112px;font-size:16px;line-height:22px}
.t3-me .t3-i{margin-top:14px}
.t3-me .t3-n{margin:24px -30px 0;font-size:17px;line-height:23px;font-weight:700}
.t3-me:is([data-k=done],[data-k=unknown]){--k:var(--c)}
.t3-me[data-k=stop] .t3-i::before{box-shadow:none}
.t3-me[data-k=watch] .t3-i::before{border:3px solid var(--k)}
/* You are here: a ring in the bot's colour, and a ground */
.t3-here{position:absolute;z-index:-1;inset:-12px;border-radius:50%;border:5px solid var(--c);background:color-mix(in srgb,var(--c) 16%,var(--bg))}
[data-motion=on] [data-k=stop]>.t3-i::after{animation:t3-pulse 1.600s ease-out infinite}
[data-motion=on] .t3-me[data-k=stop]>.t3-i::after{inset:-12px}
[data-motion=on] .t3-s[data-k=run]>.t3-i>svg{animation:t3-breath 2.800s ease-in-out infinite}
/* Those that wait stand under the tree, one below the other: its columns have no room for names */
.t3-stops{container-type:inline-size;position:relative;z-index:1;display:grid;gap:14px;width:min(280px,100% - 32px);margin:32px auto 0}
[data-motion=on] .t3.go .t3-av{animation:t3-nod .5s ease-out both}
[data-motion=on] .t3.go .t3-s[data-k=fresh]>.t3-i{animation:t3-in .4s cubic-bezier(.2,.8,.3,1) .800s both}
@keyframes t3-pulse{0%{opacity:.9;transform:none}80%,100%{opacity:0;transform:scale(1.500)}}
@keyframes t3-breath{50%{transform:scale(1.090)}}
@keyframes t3-nod{40%{transform:translateY(7px)}}
@keyframes t3-in{from{opacity:0;transform:scale(.5)}}
`;
const WORK=['stop','fresh','run'];
const tall=root=>{const h=root.parentElement.clientHeight||root.clientHeight;return h>=640?2:h>=500?1:0};
let last=null;

function render(root,c){
  const at=S.spot(c);last=null;if(at&&(at.private||!at.project))return S.lone(root,c,at);
  const {h,D,theme:t}=c,e=h.esc,size=tall(root),W=root.clientWidth,kd=s=>S.kind(c,s),me=at?.me,bot=at?at.bot:c.P.bot,es=at?at.es:S.tree(c),n=es.length;
  last={root,c,size};
  const live=at?[me,...es.flatMap(x=>x.sibs)].filter(Boolean):D.view.flatMap(x=>x.list),lit=live.some(s=>kd(s)==='fresh'),first=S.first(c,live);
  const pn=p=>`<span class="t3-pn">${e(p).replace(/([a-z])(?=[A-Z])/g,'$1<wbr>')}</span>`,bad=l=>l.some(s=>kd(s)==='stop')?' bad':'';
  const face=z=>bot?`<button class="t3-av" data-full="${e(bot)}" data-bot="${e(bot)}" data-key="t3-av" aria-label="${e(bot)}${words.comma}${words.fullPage}" title="${e(bot)}">${t.avatar(bot,{size:z})}</button>`:'';
  const shell=(cls,pad,body)=>{root.innerHTML=`<div class="sdx t3 ${cls}${lit?' lit':''}${first?' go':''}" style="--c:${bot?`var(${h.botVar(bot)})`:'var(--muted)'};padding:${pad}px 4px 20px"${first?' data-first="1"':''}><svg class="t3-w" aria-hidden="true"></svg>${S.top(c,bot)}${body}</div>`};

  if(at){
    const oth=n>1?Math.min(88,Math.floor((W-8-196)/(n-1))):0,own=Math.min(220,W-8-oth*(n-1)),Z=[60,68,76][size];
    const waits=x=>x.sibs.filter(s=>kd(s)==='stop'),still=x=>x.sibs.filter(s=>kd(s)!=='stop'),stops=[...es].sort((x,y)=>!!y.mine-!!x.mine).flatMap(x=>waits(x).map(s=>S.dot(c,s,'',x.mine?'':x.p)));
    const col=x=>{
      if(!x.mine)return `<section class="t3-p quiet${bad(x.sibs)}" data-p="${e(x.p)}" ${S.duty(c,x)||`aria-label="${e(x.p)}" title="${e(x.p)}"`} style="width:${oth}px;margin-top:${[4,8,14][size]}px"><div class="t3-box">${S.box(c,x.p,bot,Math.min(44,oth-8))}</div>${still(x).length?`<div class="t3-ls t3-dots" style="margin-top:${[18,30,46][size]}px">${still(x).map(s=>S.dot(c,s)).join('')}</div>`:''}</section>`;
      // Yourself in the middle, the other dots on both sides, on more rows when there is no room
      const l=still(x),k=Math.floor(l.length/2),hw=Math.min(Math.ceil(l.length/2),Math.max(1,Math.floor((own-112)/48)))*24,half=a=>`<span class="t3-half" style="width:${hw}px">${a.map(s=>S.dot(c,s)).join('')}</span>`;
      const self=me&&`<button class="t3-s t3-me" aria-current="true" style="--z:${Z}px" ${S.attrs(c,me)}><span class="t3-i"><span class="t3-here"></span>${t.session(me,{size:Math.round(Z*.62)})}</span><span class="t3-n">${e(me.name)}</span></button>`;
      return `<section class="t3-p hot" data-p="${e(x.p)}" ${S.duty(c,x)||`aria-label="${e(x.p)}"`}${me?'':' aria-current="true"'} style="width:${own}px"><div class="t3-box">${S.box(c,x.p,bot,[64,80,92][size])}</div>${pn(x.p)}${self||l.length?`<div class="t3-ls${self?' t3-own':' t3-dots'}" style="margin-top:${[22,36,56][size]}px">${self?half(l.slice(0,k))+self+half(l.slice(k)):l.map(s=>S.dot(c,s)).join('')}</div>`:''}</section>`};
    return shell('t3-tree',[14,36,84][size],face([60,72,88][size])+`<div class="t3-row" style="margin-top:${bot?[36,52,80][size]:0}px">${es.map(col).join('')}</div>${stops.length?`<div class="t3-stops">${stops.join('')}</div>`:''}`);
  }
  const loud=x=>x.list.some(s=>WORK.includes(kd(s))),any=es.some(loud),NW=88; // At least 84px for a name
  const Z=s=>({stop:[50,58,62],fresh:[50,58,62],run:[42,48,52]}[kd(s)]||[30,32,34])[size],named=s=>WORK.includes(kd(s))||kd(s)==='done'||kd(s)==='fail',slot=s=>named(s)?NW:Z(s)+10;
  const ses=s=>{const l=WORK.includes(kd(s)),z=Z(s);return `<button class="t3-s" style="--z:${z}px;width:${slot(s)}px" ${S.attrs(c,s)}><span class="t3-i">${t.session(s,{size:l?Math.round(z*.64):28})}</span>${named(s)?`<span class="t3-n">${e(s.name)}</span>`:`<span class="t3-tip">${e(s.name)}</span>`}</button>`};
  // A project where something goes on gets width, a quiet one less; without room the next row, never over a name
  const want=x=>any?Math.max(loud(x)?112:84,x.list.slice(0,2).reduce((a,s)=>a+slot(s),0)):Math.max(Math.min(124,(W-8)/(W<360?2:3)),Math.min(x.list.length,Math.floor((W-8)/NW))*NW),rows=[],most=W<360?2:3;
  es.forEach(x=>{const r=rows.at(-1);if(r&&r.length<most&&r.reduce((a,y)=>a+want(y),want(x))<=W-8)r.push(x);else rows.push([x])});
  const row=r=>r.map((x,i)=>{const cw=want(x),hot=loud(x),bw=Math.min(!any?[60,72,80][size]:hot?[64,78,84][size]:46,cw-10);
    return `<section class="t3-p${hot?' hot':any?' quiet':''}${bad(x.list)}" data-p="${e(x.p)}" ${S.duty(c,x)||`aria-label="${e(x.p)}"`} style="width:${cw}px;margin-top:${r.length===3&&i===1?[8,14,22][size]:0}px"><div class="t3-box">${S.box(c,x.p,bot,bw)}</div>${pn(x.p)}${x.list.length?`<div class="t3-ls" style="margin-top:${[22,34,46][size]}px">${x.list.map(ses).join('')}</div>`:''}</section>`}).join('');
  shell(any?'':'calm',[14,36,rows.length>1?48:88][size],face([64,76,96][size])+(rows.map((r,i)=>`<div class="t3-row" style="margin-top:${i?40:[40,56,rows.length>1?64:84][size]}px">${row(r)}</div>`).join('')||`<h2 class="t3-h">${e(bot)}</h2><p class="t3-none">${words.noProjectYet}</p>${h.hang(bot)}`));
}
function wires(root,c){
  const el=root.querySelector('.t3'),svg=el?.querySelector('.t3-w');if(!svg)return;
  const first=el.dataset.first;delete el.dataset.first;S.reveal(root,c);
  const B=e=>c.h.box(e,el),mid=b=>(b.x+b.r)/2,q=s=>[...el.querySelectorAll(s)],tree=el.classList.contains('t3-tree'),lit=el.classList.contains('lit')&&!tree,calm=el.classList.contains('calm');
  const back=[],front=[],red=[],run=[],fresh=[];
  const line=(to,d,w,col,o=1)=>to.push(`<path d="${d}" stroke="${col}" stroke-width="${w}" opacity="${o}"/>`);
  const kc={run:'var(--run)',stop:'var(--stop)',watch:'var(--watch)',fail:'var(--ink)',fresh:'var(--c)'},PALE='color-mix(in srgb,var(--muted) 45%,var(--bg))';
  const av=el.querySelector('.t3-av'),a=av&&B(av),rows=q('.t3-row');if(!rows.length)return;
  const cols=rows.map(r=>[...r.children].map(B)),y1=Math.min(...cols[0].map(b=>b.y)),n=q('.t3-p').length,x0=a?mid(a):0,y0=a?a.b-2:0,yT=n===1?y0:Math.min(y0+(y1-y0)*.3,y1-14),W=el.clientWidth;
  rows.forEach((row,ri)=>[...row.children].forEach(p=>{
    const b=B(p.firstElementChild),x=mid(b),y=b.y-3,hot=p.classList.contains('hot'),isFresh=!!p.querySelector('[data-k=fresh]'),slim='thin' in p.dataset;let d='';
    if(a){
      if(!ri){const m=(yT+y)/2;d=Math.abs(x-x0)<1?`V${y}`:`C${x0} ${m+4} ${x} ${yT+(y-yT)*.25} ${x} ${y}`}
      else{ // Passes through the gaps in the rows above, not over projects and names
        const up=cols.slice(0,ri).flat(),g=up.flatMap(k=>[k.x-6,k.r+6]).filter(v=>v>4&&v<W-4&&up.every(k=>v<k.x-1||v>k.r+1)).sort((m,k)=>Math.abs(m-x)-Math.abs(k-x))[0]??5,ya=y1+4,yb=B(row).y-30;
        d=`C${x0} ${(yT+ya)/2} ${g} ${yT} ${g} ${ya}V${yb}`+(Math.abs(g-x)<1?`V${y}`:`C${g} ${y-8} ${x} ${yb+6} ${x} ${y}`)}
      const on=hot&&(!lit||isFresh);
      if(slim)line(back,`M${x0} ${y0}V${yT}${d}`,c.h.THIN,'var(--c)');
      else line(on?front:back,`M${x0} ${yT}${d}`,on?(tree||isFresh?7:5):calm?3:2,'var(--c)',on?1:calm?.7:.35);
    }
    const nm=p.querySelector('.t3-pn'),nb=(nm?B(nm):b).b+5,ics=[...p.querySelectorAll('.t3-s,.sdx-d')];if(!ics.length)return;
    const dotY=Math.min(...ics.map(s=>B(s.firstElementChild||s).y));
    // To a lower row it goes between those above, which are not all as wide: never through a name
    const ups=ics.filter(s=>s.classList.contains('t3-s')).map(s=>B(s)),gap=(l,v)=>[v,...l.flatMap(j=>[j.x,j.r])].filter(m=>l.every(j=>m<=j.x+1||m>=j.r-1)).sort((m,k)=>Math.abs(m-v)-Math.abs(k-v))[0]??v;
    const dots=ics.filter(s=>s.classList.contains('sdx-d')).map(B);
    ics.forEach(s=>{const me=s.classList.contains('t3-me'),dot=s.classList.contains('sdx-d'),k=s.dataset.k,i=B(dot?s:s.firstElementChild),xi=mid(i),yi=dot?i.y+6:i.y-(me?12:k==='stop'?8:k==='fresh'?7:2);
      const low=i.y>dotY+30&&!me&&!dot,gx=low?gap(ups.filter(j=>j.b<i.y+8),x):x,tw=Math.abs(xi-x)<1&&gx===x?`V${yi}`:low?`${gx===x?'':`C${x} ${nb+14} ${gx} ${nb+4} ${gx} ${nb+18}`}V${yi-26}C${gx} ${yi-6} ${xi} ${yi-22} ${xi} ${yi}`:`C${x} ${nb+(yi-nb)*.75} ${xi} ${nb+(yi-nb)*.25} ${xi} ${yi}`;
      // A dot on the next row starts from the nearest dot above, not across the row
      const over=dot&&dots.filter(j=>Math.abs(j.b-i.y)<2).sort((j,l)=>Math.abs(mid(j)-xi)-Math.abs(mid(l)-xi))[0];
      const all=over?`M${mid(over)} ${over.m}L${xi} ${i.m}`:`M${x} ${nb}${tw}`;
      if(k==='stop')line(red,all,me?7:dot?2.5:5,kc.stop);
      else if(dot)line(back,all,k==='fresh'?4:1.5,k==='fresh'?'var(--run)':PALE);
      else if(k==='done'&&!me)line(back,all,2,PALE);
      else line(k==='watch'&&!me?back:front,all,me||k==='fresh'?7:k==='run'?3:2,kc[k]||'var(--c)',lit&&k!=='fresh'?.35:k==='watch'&&!me?.6:1);
      if(!a||(dot&&k!=='fresh'))return;const way=`M${x0} ${y0}V${yT}${d}V${nb}${over?`L${mid(over)} ${over.m}L${xi} ${i.m}`:tw}`;if(k==='run')run.push(way);if(k==='fresh')fresh.push(way)});
  }));
  if(a&&n>1&&el.querySelector('.t3-p:not([data-thin])'))line(front,`M${x0} ${y0}V${yT}`,calm?5:7,'var(--c)',calm?.7:1);
  svg.innerHTML=[...back,...front,...red].join('');
  if(first)fresh.slice(0,3).forEach((d,i)=>c.travel(svg,d,{dur:900,delay:200+i*150,color:'var(--c)'}));
  if(!lit)run.slice(0,3).forEach((d,i)=>c.travel(svg,d,{loop:true,dur:3200,delay:i*900}));
}
// The panel became taller or lower: drawn again only when that passes a step
addEventListener('resize',()=>{if(last?.root.querySelector('.t3')&&tall(last.root)!==last.size){const {root,c}=last;root.querySelectorAll('.ov-mote').forEach(m=>m.remove());render(root,c);wires(root,c)}});
const drawing: SideDrawing = {id:'icons',css:CSS,render,wires};
export default drawing;
