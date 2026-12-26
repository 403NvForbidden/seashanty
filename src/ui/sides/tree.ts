// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The plain tree in the sidebar: one trunk on the left. States are only colours, shapes and motion; the picture has only names, and the state is in the title and in the name for screen readers. */
import type { SideDrawing } from '../drawing.ts'
import S from './base.ts'
import { words } from '../words.ts'

const CSS=`
.t1{--pad:24px;--av:80px;--bx:64px;--lo:44px;--x:calc(var(--pad) + var(--av)/2);--in:calc(var(--x) + 32px);position:relative;min-height:100%;padding:24px var(--pad) 28px;isolation:isolate;overflow:hidden;color:var(--ink);background:var(--bg)}
.t1>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:-1}
.t1 h2,.t1 h3{margin:0;min-width:0;overflow-wrap:anywhere}
.t1-me{display:flex;align-items:center;gap:16px;padding-right:56px}
.t1-av{flex:none;width:var(--av);height:var(--av);display:grid;place-items:center}
.t1-me h2{font-size:20px;line-height:27px;font-weight:600}
.t1-p{margin-top:28px;padding-left:calc(var(--in) - var(--pad))}
.t1.calm .t1-p{margin-top:56px}
.t1-h{display:flex;align-items:center;gap:12px}
.t1-bx{flex:none;width:var(--bx);display:grid;place-items:center}
.t1-bx>svg{display:block;max-width:100%;height:auto}
.t1-h h3{font-size:15px;line-height:21px;font-weight:600}
.t1-p.low h3{font-weight:400;font-size:14px;color:var(--muted)}
.t1-p.low:not(.bad) .t1-bx>*{opacity:.6}
.t1 ul{padding-left:calc(var(--bx)/2 + 20px);margin-top:8px}
.t1 .t1-s{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;border-radius:8px;font-size:16px;line-height:21px;font-weight:600}
.t1-s:hover .t1-n{word-break:keep-all;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.t1-i{flex:none;position:relative;width:52px;height:52px;display:grid;place-items:center}
.t1-n{word-break:keep-all;min-width:0;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.t1 .t1-s[data-k=stop]{gap:14px;min-height:72px;font-size:18px;line-height:24px;color:var(--stop)}
.t1 .t1-s:is([data-k=watch],[data-k=fail]){min-height:36px;font-size:14px;line-height:19px;font-weight:400;color:var(--muted)}.t1 .t1-s[data-k=fail]{color:var(--ink)}
.t1-s:is([data-k=watch],[data-k=fail]) .t1-i{width:28px;height:28px}
/* When a name takes two lines, rows are further apart than its lines; one line stays as it is */
.t1-s:is([data-k=watch],[data-k=fail],[data-k=done]) .t1-n{margin:5px 0}
/* Just finished: pale grey, still */
.t1 .t1-s[data-k=done]{min-height:36px;font-size:14px;line-height:19px;font-weight:400;color:var(--muted)}
.t1-s[data-k=done] .t1-i{width:28px;height:28px}
.t1-s[data-k=done] .t1-i>svg{filter:grayscale(1);opacity:.6}
/* Waits: filled red with a thick ring, the clearest thing without motion too; with motion there is also a ring that pulses */
.t1-ring{position:absolute;inset:0;border-radius:50%;border:5px solid var(--stop);background:color-mix(in srgb,var(--stop) 14%,var(--bg))}
.t1-ring::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:4px solid var(--stop);opacity:0}
.t1-i>svg{position:relative}
.t1-none{color:var(--muted);margin-top:20px}
/* In a session: the whole small tree, your own path thick and in full colour, the rest only twigs and dots */
.t1.one{--av:76px;--in:calc(var(--x) + 26px);--lo:36px}
.one .t1-p{margin-top:36px}
.one .t1-p.low .t1-bx{width:var(--lo)}
.one .t1-p.low:not(.bad) .t1-bx>*{opacity:.5}
.one .t1-h h3{font-size:16px}
.one ul{margin-top:10px}
.t1-dots{display:flex;flex-wrap:wrap;min-width:0;flex:1;container-type:inline-size}.one .t1-p.low .t1-h{align-items:flex-start}
.one li:has(>.sdx-d){container-type:inline-size}
/* One that waits has a row to itself, for its name */
.t1-dots .sdx-d[data-k=stop]{margin:0 calc(100% - 24px) 6px 0}.one li>.sdx-d[data-k=stop]{margin-block:4px}
.t1-here{--far:1.2;display:flex;align-items:center;gap:16px;padding:12px 0}
.t1-here .t1-i{width:76px;height:76px}
.t1-here h2{font-size:20px;line-height:27px;font-weight:600;word-break:keep-all;text-wrap:balance}
.t1-here .long{font-size:16px;line-height:22px}
.t1-here .t1-ring{border-color:var(--k);background:color-mix(in srgb,var(--k) 14%,var(--bg));box-shadow:0 0 0 5px var(--bg),0 0 0 8px var(--k)}
.t1-here .t1-ring::after{inset:-13px;border-color:var(--k)}
.t1 .lit,.t1 .dim{transition:opacity .5s}
.settle .t1 .lit{opacity:.35}
[data-motion=on] .t1 [data-k=stop] .t1-ring::after{animation:t1-ping 1.6s cubic-bezier(.2,.6,.4,1) infinite}
[data-motion=on] .t1 [data-k=run] .t1-i>svg{animation:t1-air 2.8s ease-in-out infinite}
[data-motion=on] .t1 .hop{animation:t1-hop .5s cubic-bezier(.2,.8,.3,1)}
[data-motion=on] .t1.go .t1-s[data-k=fresh]{transform-origin:26px 50%;animation:t1-in .45s cubic-bezier(.2,.8,.3,1) .7s backwards}
@keyframes t1-ping{0%{transform:scale(1);opacity:.9}80%,100%{transform:scale(var(--far,1.42));opacity:0}}
@keyframes t1-air{50%{transform:scale(1.09)}}
@keyframes t1-hop{40%{transform:scale(1.09)}}
@keyframes t1-in{from{opacity:0;transform:scale(.7)}}
@media (max-width:339px){.t1{--pad:16px;--av:68px;--bx:56px;--in:calc(var(--x) + 24px)}.t1.one{--av:64px;--in:calc(var(--x) + 20px)}.t1 ul{padding-left:calc(var(--bx)/2 + 14px)}.t1-here{gap:14px}.t1-here .t1-i{width:64px;height:64px}.t1-here{gap:10px}.t1-here h2{font-size:16px;line-height:22px}}
@media (max-height:520px){.t1{padding-top:16px}.t1 .t1-p,.t1.calm .t1-p{margin-top:16px}.t1.one{--av:60px}}
`;
const SIZE={stop:32,watch:26,fail:26,done:26},WORK=['stop','fresh','run'];
const px=(el,k)=>{const d=document.createElement('i');d.style.cssText=`position:absolute;visibility:hidden;width:var(${k})`;el.append(d);const w=d.getBoundingClientRect().width;d.remove();return Math.round(w)};

function render(root,ctx){
  const at=S.spot(ctx);if(at&&(at.private||!at.project))return S.lone(root,ctx,at);
  const {D,P,theme}=ctx,{esc,botVar}=ctx.h,me=at?.me,bot=at?at.bot:P.bot,kd=s=>S.kind(ctx,s);
  const view=at?[]:S.tree(ctx),live=at?[me,...at.es.flatMap(e=>e.sibs)].filter(Boolean):D.view.flatMap(e=>e.list),calm=!live.length,first=S.first(ctx,live);
  const el=document.createElement('div');el.className='sdx t1'+(at?' one':calm?' calm':'')+(first?' go':'');root.append(el);
  const A=px(el,'--av'),B=px(el,'--bx'),Lo=px(el,'--lo'),bad=l=>l.some(s=>kd(s)==='stop')?' bad':'';
  if(bot)el.style.setProperty('--bot',`var(${botVar(bot)})`);
  const head=bot?`<div class="t1-me"><span class="t1-av${live.some(s=>kd(s)==='fresh')&&first?' hop':''}" ${S.who(bot)}>${theme.avatar(bot,{size:A})}</span><h2>${esc(bot)}</h2></div>`:'';
  const pic=(p,w)=>`<span class="t1-bx">${S.box(ctx,p,bot,w)}</span>`;
  let body;
  if(at){
    const k=me&&kd(me),li=s=>`<li>${S.dot(ctx,s)}</li>`;
    el.style.setProperty('--k',k==='stop'?'var(--stop)':k==='run'||k==='fresh'?'var(--run)':'var(--bot,var(--muted))');
    const self=me?`<li class="t1-here" data-sid="${esc(me.id)}" data-k="${k}" aria-current="true" title="${S.say(ctx,me)}"><span class="t1-i"><span class="t1-ring"></span>${theme.session(me,{size:44})}</span><h2${/[!-~]{11}/.test(me.name)?' class="long"':''} aria-label="${S.say(ctx,me)}">${esc(me.name)}</h2></li>`:'';
    body=at.es.map(e=>{
      if(!e.mine)return `<section class="t1-p low${bad(e.sibs)}" data-p="${esc(e.p)}" ${S.duty(ctx,e)||`title="${esc(e.p)}" aria-label="${esc(e.p)}"`}><div class="t1-h">${pic(e.p,Lo)}<div class="t1-dots">${e.sibs.map(s=>S.dot(ctx,s)).join('')}</div></div></section>`;
      const up=self?Math.min(2,e.sibs.length>>1):0; // At most two dots before yourself, or you are pushed out of the panel
      return `<section class="t1-p mine" data-p="${esc(e.p)}" ${S.duty(ctx,e)}${me?'':' aria-current="true"'}><div class="t1-h">${pic(e.p,B)}<h3>${esc(e.p)}</h3></div><ul>${e.sibs.slice(0,up).map(li).join('')}${self}${e.sibs.slice(up).map(li).join('')}</ul></section>`}).join('');
  }else body=view.map(e=>{const on=e.list.some(s=>WORK.includes(kd(s)));
    return `<section class="t1-p${on?'':' low'}" data-p="${esc(e.p)}" ${S.duty(ctx,e)}><div class="t1-h">${pic(e.p,on||calm?B:Lo)}<h3>${esc(e.p)}</h3></div>${e.list.length?`<ul>${e.list.map(s=>{const k=kd(s);return `<li><button class="t1-s" ${S.attrs(ctx,s)}><span class="t1-i">${k==='stop'?'<span class="t1-ring"></span>':''}${theme.session(s,{size:SIZE[k]||42})}</span><span class="t1-n">${esc(s.name)}</span></button></li>`}).join('')}</ul>`:''}</section>`}).join('')||`<div class="t1-none"><p>${words.noProjectYet}</p>${ctx.h.hang(bot)}</div>`;
  el.innerHTML='<svg aria-hidden="true"></svg>'+head+body+S.top(ctx,bot);
  if(first)el.dataset.first=1;
}
function wires(root,ctx){
  const el=root.querySelector('.t1'),svg=el?.querySelector(':scope>svg');if(!svg)return;
  const {box,drop}=ctx.h,of=e=>box(e,el),first=el.dataset.first;delete el.dataset.first;
  S.reveal(root,ctx);
  const one=el.classList.contains('one'),c='var(--bot,var(--muted))',pale=`color-mix(in srgb,color-mix(in srgb,${c} 45%,var(--muted)) ${one?32:42}%,var(--bg))`;
  const line=(d,w,k)=>`<path d="${d}" fill="none" stroke="${k}" stroke-width="${w}" stroke-linecap="round"/>`;
  const av=el.querySelector('.t1-av'),a=av&&of(av),x=a?a.x+a.w/2:0,R=16,ps=[...el.querySelectorAll('.t1-p')];
  if(!ps.length)return;
  let duty='',thin='',lit='',own='',top='',end=0;const run=[],go=[],Tk=one?3:4,Tn=one?2:2.5;
  const main=b=>`M${x} ${a.b-2}V${b.m-R}Q${x} ${b.m} ${x+R} ${b.m}H${b.x+4}`;
  ps.forEach((p,n)=>{
    const b=of(p.querySelector('.t1-bx>*')),cx=b.x+b.w/2,last=n===ps.length-1;
    if(a&&'thin' in p.dataset){duty+=line(main(b),ctx.h.THIN,c);return}
    if(a){thin+=line(last&&!n?main(b):drop(x,b.m-R-1,b.x+4,b.m,R),Tk,pale);end=b.m-R}
    const to=(i,gap,r=10)=>drop(cx,b.b-3,i.x-gap,i.m,r),way=(i,r=10)=>a?`M${x} ${a.b}V${b.m-R}Q${x} ${b.m} ${x+R} ${b.m}H${cx}V${i.m-r}Q${cx} ${i.m} ${cx+r} ${i.m}H${i.x}`:to(i,0);
    // The dots of other projects: in a row, more rows when there is no room, with a thin line for each
    const rows={};p.querySelectorAll('.t1-dots .sdx-d').forEach(q=>{const i=of(q);rows[Math.round(i.m)]=i});
    Object.values(rows).forEach((z,j)=>{const X=b.r+5;thin+=line(j?drop(X,b.m,z.x+z.w/2,z.m,6):`M${b.r+1} ${b.m}L${z.x+z.w/2} ${z.m}`,Tn,pale)});
    p.querySelectorAll('.sdx-d').forEach(q=>{const i=of(q),k=q.dataset.k,li=q.closest('ul'),d=li&&to(i,-8);
      if(li){if(k==='stop')top+=line(to(i,-5),2.5,'var(--stop)');else thin+=line(d,Tn,pale)}
      if(k==='fresh'){lit+=(a?line(main(b),7,c):'')+(li?line(to(i,-6),4,'var(--run)'):line(`M${b.r+1} ${b.m}H${i.x+6}`,4,'var(--run)'));go.push(li?way(i):`M${x} ${a.b}V${b.m-R}Q${x} ${b.m} ${x+R} ${b.m}H${i.x+8}`)}});
    if(one&&a&&p.classList.contains('mine'))own+=line(main(b),8,c);
    const h=p.querySelector('.t1-here');
    if(h){const i=of(h.querySelector('.t1-i')),k=h.dataset.k;top+=line(to(i,8,14),7,'var(--k)');if(k==='run')run.push(way(i,14));if(k==='fresh')go.push(way(i,14))}
    p.querySelectorAll('.t1-s').forEach(q=>{
      const i=of(q.querySelector('.t1-i')),k=q.dataset.k;
      if(k==='stop')top+=line(to(i,0),5,'var(--stop)');
      else if(k==='run'){thin+=line(to(i,-2),3,'var(--run)');run.push(way(i))}
      else if(k==='fresh'){lit+=line(main(b),7,c)+line(to(i,-2),5,'var(--run)');thin+=line(to(i,-2),3,'var(--run)');go.push(way(i))}
      else thin+=line(to(i,2),Tn,pale);
    });
  });
  svg.innerHTML=`<g>${duty}${a&&end?line(`M${x} ${a.b-2}V${end}`,Tk,pale):''}${thin}</g><g class="lit">${lit}</g><g>${own}${top}</g>`;
  run.slice(0,3).forEach((d,i)=>ctx.travel(svg,d,{loop:true,dur:3200,delay:i*1000}));
  if(first)go.slice(0,3).forEach((d,i)=>ctx.travel(svg,d,{dur:800,delay:200+i*150}));
}
const drawing: SideDrawing = {id:'tree',css:CSS,render,wires};
export default drawing;
