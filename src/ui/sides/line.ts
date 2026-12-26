// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* One line in the sidebar. States are only colours, shapes and motion, no words.
   In a bot's chat the sessions going on are the largest. In a session: a thick line to your own stop, and the rest of the tree in thin lines, small shapes and dots. */
import type { SideDrawing } from '../drawing.ts'
import S from './base.ts'
import { words } from '../words.ts'

const CSS=`
.t2-side{position:relative;min-height:100%;display:flex;flex-direction:column;--t2-bot:var(--muted)}
.t2{position:relative;z-index:1;flex:1 0 auto;display:flex;flex-direction:column;padding:36px 20px 28px 24px;color:var(--ink)}
.t2 i.sp{flex:1 1 0;min-height:20px;max-height:72px}.t2 i.end{flex:.7 1 0}
.t2-row{display:grid;grid-template-columns:96px minmax(0,1fr);align-items:center;gap:20px;flex:none}
.t2-pic{display:grid;place-items:center;position:relative}.t2-pic svg,.t2-ic svg{overflow:visible}
.t2-row>:last-child,.t2-s>:last-child{min-width:0;overflow:hidden;overflow-wrap:anywhere}
.t2-s>:last-child{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.t2-bot{font-size:24px;line-height:32px;font-weight:700}
.t2-pj{font-size:16px;line-height:24px;font-weight:600}
.t2-quiet .t2-pj{color:var(--muted);font-weight:400}.t2-quiet .t2-box>*{opacity:.6}
.t2 .t2-s{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:center;gap:14px;width:calc(100% - 92px);margin:0 0 0 92px;height:68px;font-size:18px;line-height:24px;font-weight:600;border-radius:10px;text-align:left}
.t2-ic{display:grid;place-items:center;position:relative;width:52px;height:52px}
.t2 .t2-s:hover>:last-child{text-decoration:underline;text-underline-offset:4px}
.t2 .t2-s:is([data-k=watch],[data-k=fail]){color:var(--muted);font-size:14px;font-weight:400}.t2 .t2-s[data-k=fail]{color:var(--ink)}
.t2-s:is([data-k=watch],[data-k=fail]) .t2-ic{height:36px}
/* When a name takes two lines, rows are further apart than its lines; one line stays as it is */
.t2 .t2-s:is([data-k=watch],[data-k=fail],[data-k=done]){height:auto;min-height:40px;padding:2px 0;line-height:18px}
.t2-s:is([data-k=watch],[data-k=fail],[data-k=done])>:last-child{margin:4px 0}
/* Just finished: pale grey, still */
.t2 .t2-s[data-k=done]{color:var(--muted);font-size:14px;font-weight:400}
.t2-s[data-k=done] .t2-ic{height:36px}.t2-s[data-k=done] .t2-ic>svg{filter:grayscale(1);opacity:.6}
.t2 .t2-s[data-k=stop]{height:80px;color:var(--stop);font-weight:700}
.t2 .t2-none{color:var(--muted);font-size:15px;line-height:22px}
.t2-disc,.t2-ring{position:absolute;left:50%;top:50%;width:var(--d);height:var(--d);margin:calc(var(--d)/-2);border-radius:50%;box-sizing:border-box}
.t2-disc{background:var(--bg);border:var(--b) solid var(--s)}.t2-ring{border:4px solid var(--s);opacity:0}
.t2-ic{--d:62px;--b:5px;--s:var(--stop)}.t2-ic>svg,.t2-you .t2-pic>svg{position:relative}
.t2-wire{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;overflow:visible}
.t2-wire path{fill:none;stroke-linecap:round;stroke-linejoin:round}
.t2-lit{transition:opacity .5s}.settle .t2-lit{opacity:0}
/* In a session */
.t2-you{--d:104px;--b:8px;margin:0 -8px 0 -12px;padding:14px 12px;border-radius:20px;background:color-mix(in srgb,var(--s) 13%,transparent)}
.t2-you b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:22px;line-height:28px;font-weight:700}
.t2-you .t2-pic{height:104px}
.t2-sib{position:relative;flex:none;container-type:inline-size}.t2-sib .sdx-n{max-width:calc(100cqw - 92px)}
.t2-sib .sdx-d{position:absolute}
.t2-far:not(.bad) .t2-box>*{opacity:.5}.t2-far .t2-dots{display:flex;flex-wrap:wrap;margin-left:-20px;overflow:visible;container-type:inline-size}.t2-far .t2-dots .sdx-d[data-k=stop]{margin:0 calc(100% - 24px) 6px 0}.t2-far{align-items:start}
.t2-far{margin-top:22px}
[data-motion=on] .t2-ring{animation:t2-ring 1.6s ease-out infinite}
[data-motion=on] .t2-breath{animation:t2-breath 2.4s ease-in-out infinite}
[data-motion=on] .t2-pop{animation:t2-pop .5s cubic-bezier(.2,.8,.3,1) 1.2s both}
[data-motion=on] .t2-nod{animation:t2-nod .6s ease-in-out both}
@keyframes t2-ring{0%{transform:scale(.96);opacity:.9}80%,100%{transform:scale(1.42);opacity:0}}
@keyframes t2-breath{0%,100%{transform:none}50%{transform:scale(1.09)}}
@keyframes t2-pop{0%{transform:scale(.3);opacity:0}100%{transform:none;opacity:1}}
@keyframes t2-nod{0%,100%{transform:none}45%{transform:translateY(6px)}}
@media (max-height:560px){.t2{padding-top:20px;padding-bottom:16px}.t2 i.sp{min-height:14px}}
@media (max-width:339px){.t2{padding-left:14px;padding-right:14px}.t2-row{gap:14px}.t2 .t2-s{width:calc(100% - 78px);margin-left:78px;gap:10px;font-size:16px;line-height:21px}.t2-bot{font-size:22px}.t2-you b{font-size:19px;line-height:25px}.t2-far .t2-dots{margin-left:-14px}}
`;
const COL={stop:'--stop',fresh:'--run',run:'--run'},WORK=['stop','fresh','run'];
function render(root,ctx){
  const at=S.spot(ctx);if(at&&(at.private||!at.project))return S.lone(root,ctx,at);
  const {h,D,P,theme:t}=ctx,esc=h.esc,kd=s=>S.kind(ctx,s),me=at?.me,bot=at?at.bot:P.bot,all=at?at.es:S.tree(ctx),es=[...all.filter(e=>!e.thin),...all.filter(e=>e.thin)]; // Those it is only responsible for come last: the thick line ends before them
 
  const live=at?[me,...es.flatMap(e=>e.sibs)].filter(Boolean):D.view.flatMap(e=>e.list),first=S.first(ctx,live),busy=live.some(s=>WORK.includes(kd(s)));
  const station=(p,w)=>`<div class="t2-pic t2-box">${S.box(ctx,p,bot,w)}</div>`;
  const head=bot?`<div class="t2-row"><div class="t2-pic t2-av${first?' t2-nod':''}" ${S.who(bot)}>${t.avatar(bot,{size:88})}</div><h2 class="t2-bot">${esc(bot)}</h2></div>`:'';
  let body;
  if(at){
    const mine=es.find(e=>e.mine),k=me&&kd(me),n=mine.sibs.length,stops=mine.sibs.filter(s=>kd(s)==='stop'),rest=mine.sibs.filter(s=>kd(s)!=='stop'),cols=Math.max(1,Math.ceil(rest.length/4)),rows=Math.ceil(rest.length/cols),top=22+stops.length*34;
    // Sessions beside yours are all on the right of the main line, away from the stops on your way; many stand side by side, so that you are not pushed away
    const sib=stops.map((s,i)=>S.dot(ctx,s,`style="left:60px;top:${26+i*34}px"`)).join('')+rest.map((s,i)=>S.dot(ctx,s,`style="left:${60+Math.floor(i/rows)*24}px;top:${top+i%rows*24}px"`)).join('');
    body=`${bot?'<i class="sp"></i>':''}<div class="t2-row t2-st" data-p="${esc(mine.p)}" ${S.duty(ctx,mine)}${me?'':' aria-current="true"'}>${station(mine.p,84)}<h3 class="t2-pj">${esc(mine.p)}</h3></div>
      ${me||n?`<div class="t2-sib" style="height:${n?stops.length*34+rows*24+(me?46:22):72}px">${sib}</div>`:''}
      ${me?`<div class="t2-row t2-you" data-sid="${esc(me.id)}" data-k="${k}" style="--s:var(${COL[k]||'--t2-bot'})" aria-current="true" aria-label="${S.say(ctx,me)}" title="${S.say(ctx,me)}"><div class="t2-pic">${k==='stop'?'<span class="t2-ring"></span>':''}<span class="t2-disc"></span>${t.session(me,{size:60})}</div><b>${esc(me.name)}</b></div>`:''}
      ${es.filter(e=>!e.mine).map(e=>`<div class="t2-row t2-far${e.sibs.some(s=>kd(s)==='stop')?' bad':''}" data-p="${esc(e.p)}" ${S.duty(ctx,e)||`title="${esc(e.p)}" aria-label="${esc(e.p)}"`}>${station(e.p,42)}<div class="t2-dots">${e.sibs.map(s=>S.dot(ctx,s)).join('')}</div></div>`).join('')}`;
  }else body=es.map(e=>{const on=e.list.some(s=>WORK.includes(kd(s)));
    return `<i class="sp"></i><section data-p="${esc(e.p)}" ${S.duty(ctx,e)}><div class="t2-row t2-st${on?'':' t2-quiet'}">${station(e.p,on?84:busy?46:64)}<h3 class="t2-pj">${esc(e.p)}</h3></div>${e.list.map(s=>{const k=kd(s);
      return `<button class="t2-s" ${S.attrs(ctx,s)}><span class="t2-ic${k==='run'?' t2-breath':k==='fresh'&&first?' t2-pop':''}">${k==='stop'?'<span class="t2-ring"></span><span class="t2-disc"></span>':''}${t.session(s,{size:k==='watch'||k==='fail'||k==='done'?28:k==='stop'?38:48})}</span><span>${esc(s.name)}</span></button>`}).join('')}</section>`}).join('')||`<i class="sp" style="max-height:24px"></i><div class="t2-none"><p>${words.noProjectYet}</p>${h.hang(bot)}</div>`;
  root.innerHTML=`<div class="sdx t2-side" style="--t2-bot:${bot?`var(${h.botVar(bot)})`:'var(--muted)'}"${first?' data-first="1"':''}><svg class="t2-wire" aria-hidden="true"></svg>${S.top(ctx,bot)}<div class="t2${at?' t2-one':busy?' t2-busy':''}">${head}${body}<i class="end"></i></div></div>`;
  if(me&&kd(me)==='run') root.querySelector('.t2-you .t2-pic>svg').classList.add('t2-breath');
}
function wires(root,ctx){
  const el=root.querySelector('.t2-side'),svg=el?.querySelector('.t2-wire'),q=s=>el.querySelector(s),all=(s,r=el)=>[...r.querySelectorAll(s)]; if(!svg)return;
  const first=el.dataset.first;delete el.dataset.first;S.reveal(root,ctx);
  const g=e=>ctx.h.box(e,el),av=q('.t2-av'),st=all('.t2-st .t2-pic'),T=12;
  svg.innerHTML=''; if(!st.length) return;
  const ride=(d,o)=>ctx.travel(svg,d,o);
  const s0=g(st[0]),x=s0.x+s0.w/2,y0=av?g(av).m:s0.m;
  const p=(d,c,w,o=1)=>`<path d="${d}" style="stroke:${c}" stroke-width="${w}" opacity="${o}"/>`,BOT='var(--t2-bot)',
    // A faded shape is half transparent: the line behind it is wiped out first
    wipe=()=>all('.t2-far:not(.bad) .t2-box>*,.t2-quiet .t2-box>*').map(e=>{const b=g(e);return p(`M${x} ${b.y+11}V${b.b-11}`,'var(--bg)',T+4)}).join(''),THIN='color-mix(in srgb,var(--muted) 45%,var(--bg))';
  const turn=(y,X,r=20)=>`M${x} ${y-r}Q${x} ${y} ${x+r} ${y}H${X}`;
  let lit='',one=[];
  if(q('.t2-one')){
    const you=q('.t2-you'),k=you?.dataset.k,e=you?g(you.firstElementChild).m:s0.m,far=all('.t2-far:not([data-thin])'),slim=all('.t2-far[data-thin]'),c=you?getComputedStyle(you).getPropertyValue('--s'):BOT;
    const sib=all('.t2-sib .sdx-d'),low=!you&&sib.length?Math.max(...sib.map(b=>g(b).m))-16:e;
    let o=far.length||low>e?p(`M${x} ${e}V${far.length?g(far.at(-1)).m:low}`,THIN,3):'',mark='';
    const hop=(b,d,end)=>{if(b.dataset.k==='fresh'){lit+=p(d,'var(--run)',5);one.push(`M${x} ${y0}V${end}`+d.slice(d.indexOf('Q')))}};
    far.forEach(f=>{const F=g(f.querySelector('.t2-box>*')),rows={};
      all('.sdx-d',f).forEach(b=>{const r=g(b);rows[Math.round(r.m)]=r;if(b.dataset.k==='fresh'){lit+=p(`M${x} ${y0}V${F.m}H${r.x+8}`,'var(--run)',5);one.push(`M${x} ${y0}V${F.m}H${r.x+8}`)}});
      Object.values(rows).forEach((r,i)=>{o+=p(i?ctx.h.drop(F.r+4,F.m,r.x+r.w/2,r.m,6):`M${F.r} ${F.m}L${r.x+r.w/2} ${r.m}`,THIN,2)})});
    sib.forEach(b=>{const r=g(b),d=turn(r.m,r.x+(b.dataset.k==='stop'?7:r.w/2),16);b.dataset.k==='stop'?mark+=p(d,'var(--stop)',3):o+=p(d,THIN,3);hop(b,d,r.m-16)});
    const d=`M${x} ${y0}V${e}`;
    svg.innerHTML=(slim.length?p(`M${x} ${y0}V${g(slim.at(-1)).m}`,BOT,ctx.h.THIN):'')+o+mark+p(`M${x} ${y0}V${s0.m}`,BOT,q('.t2-st[data-thin]')?ctx.h.THIN:T)+(you?p(`M${x} ${s0.m}V${e}`,c,T):'')+wipe()+`<g class="t2-lit">${k==='fresh'?p(d,'var(--run)',T):''}${lit}</g>`;
    if(k==='fresh') one.unshift(d); else if(k==='run') ride(d,{loop:true,dur:3200});
  }else{
    const trunk=q('.t2-busy')?'color-mix(in srgb,var(--t2-bot) 45%,var(--bg))':BOT,run=[];
    const fat=all('section:not([data-thin]) .t2-st .t2-pic'),slim=all('section[data-thin] .t2-pic');
    let o='',red='',end=fat.length?g(fat.at(-1)).m:0;
    all('section').forEach(sec=>{const m=g(sec.querySelector('.t2-pic')).m;all('.t2-s',sec).forEach(b=>{
      const r=g(b.firstElementChild),y=r.m,R=20,k=b.dataset.k,pale=k==='watch'||k==='fail'||k==='done',X=r.x+(pale?14:6),d=`M${x} ${y0}V${y-R}Q${x} ${y} ${x+R} ${y}H${X}`;
      end=Math.max(end,y-R);
      if(k==='stop') red+=p(`M${x} ${m}V${y-R}Q${x} ${y} ${x+R} ${y}H${X}`,'var(--stop)',8);
      else o+=p(turn(y,X),pale?THIN:'var(--run)',pale?3:7);
      if(k==='fresh'){lit+=p(d,'var(--run)',T);one.push(d)} if(k==='run') run.push(d)})});
    svg.innerHTML=(slim.length?p(`M${x} ${y0}V${g(slim.at(-1)).m}`,BOT,ctx.h.THIN):'')+o+(end?p(`M${x} ${y0}V${end}`,trunk,T):'')+`<g class="t2-lit">${lit}</g>`+red+wipe();
    run.slice(0,3).forEach((d,i)=>ride(d,{loop:true,dur:3600,delay:i*1200}));
  }
  if(first) one.slice(0,3).forEach((d,i)=>ride(d,{dur:1100,delay:350+i*150}));
}
const drawing: SideDrawing = {id:'line',css:CSS,render,wires};
export default drawing;
