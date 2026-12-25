// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* File boxes: a bot puts its work into an envelope, which runs along the line to a cardboard file box and on to a session's window.
   A coloured line = which bot; blue = works, red = waits for you, amber only for "N waiting", green = done, grey blue = watching. */
import type { ThemeParts } from '../drawing.ts'
import { agentName, botVar, cutNames, esc, faceOf, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const tint=b=>`--c:var(${botVar(b)})`;
const n2=x=>+x.toFixed(2);

/* ---------- Bots ---------- */
const PERSON='<path d="M16 7a5 5 0 1 1 0 10a5 5 0 0 1 0-10zM6 29c.6-6 4.600-9 10-9s9.400 3 10 9" fill="none" stroke="var(--muted)" stroke-width="2.200" stroke-linecap="round"/>';
const PLUG='<path d="M12 8v5M20 8v5M9.500 13h13v3a6.500 6.500 0 0 1-13 0zM16 22.500v5" fill="none" stroke="var(--c)" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>';
function avatar(name,{size=32}={}){
  const ring=Math.max(2,Math.round(size*.05)), gap=size<30?1:Math.max(2,Math.round(size*.032)), box=`width:${size}px;height:${size}px`;
  const src=faceOf(name);
  if(src) return `<span class="pr-av" style="${tint(name)};${box};border-width:${ring}px;padding:${gap}px"><img alt="" src="${src}"></span>`;
  if(name===LOOSE) return `<span class="pr-av pr-av0" style="${tint(name)};${box}"><svg aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14.800" fill="none" stroke="var(--c)" stroke-width="1.400"/>${PLUG}</svg></span>`;
  return `<span class="pr-av" style="${tint(name)};${box};border-width:${ring}px;padding:${gap}px"><svg aria-hidden="true" viewBox="0 0 32 32"><rect width="32" height="32" fill="var(--hover)"/>${PERSON}</svg></span>`;
}

/* ---------- File boxes: a divider for each workspace at the back, the front with a label ---------- */
const S=(w,c='--kraft-ink')=>`stroke="var(${c})" stroke-width="${n2(w)}" stroke-linejoin="round" stroke-linecap="round"`;
// One cell for each workspace: 'stop' red, 'run' blue, '' empty. Without room the red and blue ones stay, and the total is written
function cells(p,slots,live,max){
  if(p.private) return {n:0,a:[]};
  const raw=Array.isArray(slots)?slots:Array(Math.max(0,+live||0)).fill('run'), n=Math.max(0,p.workspaces||0), all=Array.from({length:n},(_,i)=>raw[i]||''), rank=v=>v==='stop'?0:v?1:2;
  return {n,a:n<=max?all:all.map((v,i)=>[v,i]).sort((x,y)=>rank(x[0])-rank(y[0])||x[1]-y[1]).slice(0,max).sort((x,y)=>x[1]-y[1]).map(x=>x[0])};
}
function box(project,{w=200,live=0,slots,name=false,ws=true}={}){
  const p=typeof project==='string'?{name:project,workspaces:1}:project||{};
  return w<=56?boxS(p,cells(p,slots,live,3),w):boxL(p,cells(p,slots,live,10),w,name,ws);
}
const fillOf=(v,i)=>`var(${v?'--'+v:i%2?'--paper-2':'--paper'})`;
// Small: at most three dividers; when there are more, the total is on the label
function boxS(p,{n,a},w){
  const lock=!!p.private, S=(x,c='--kraft-ink')=>`stroke="var(${c})" stroke-width="${n2(x*Math.min(1,40/w))}" stroke-linejoin="round" stroke-linecap="round"`;
  const X=[[7,7],[17.500,4],[28,8]], tot=n>a.length&&w>=40, fs=12.1*45/w; let t='';
  a.forEach((v,i)=>{const x=X[i][0], y=X[i][1]-(v?2:0);t+=`<path d="M${x} 20V${y+2}q0-2 2-2h7q2 0 2 2V20z" fill="${fillOf(v,i)}" ${S(1.2)}/>${v==='stop'?`<path d="M${x+3.500} ${y+3.500}v5M${x+7.500} ${y+3.500}v5" ${S(2.4,'--bg')}/>`:''}`});
  return `<svg class="pr-box" aria-hidden="true" width="${w}" height="${n2(w*.8)}" viewBox="0 0 45 36"><path d="M5.500 12.500H39.500L43 18H2z" fill="var(--kraft-in)" ${S(1.2)}/>${t}<path d="M1.500 17H43.500V32q0 2.500-2.500 2.500H4q-2.500 0-2.500-2.500z" fill="var(--kraft)" ${S(1.2)}/>${lock?`<path d="M19 25v-2.200a3.500 3.500 0 0 1 7 0V25" fill="none" ${S(1.8)}/><rect x="16.500" y="24.500" width="12" height="7.500" rx="1.500" fill="var(--paper)" ${S(1.4)}/>`:tot?`<rect x="8" y="19" width="29" height="13.500" rx="1.500" fill="var(--paper)" ${S(1)}/><text x="22.500" y="${n2(25.7+fs*.36)}" text-anchor="middle" font-size="${n2(fs)}" font-weight="700" fill="var(--paper-ink)">${n}</text>`:`<rect x="8" y="22" width="29" height="7.500" rx="1.500" fill="var(--paper)" ${S(1)}/>`}</svg>`;
}
function boxL(p,{n,a},w,name,ws){
  // Outlines and words are in real pixels: a smaller box does not blur them, nor make words smaller than 12px
  const lock=!!p.private, u=204/w, L=x=>S(x*u), k=a.length, pitch=Math.min(34,(n>10?150:176)/Math.max(k,1)), tw=Math.min(30,pitch-1.500), big=w>=120, sw=1;
  let t=''; for(let i=0;i<k;i++){const x=14+i*pitch, v=a[i], on=!!v, y=(on?1:5)+(i%3)*3.500, r=Math.min(3,tw/4);
    t+=`<path d="M${n2(x)} 36V${y+r}q0-${r} ${r}-${r}h${n2(tw-2*r)}q${r} 0 ${r} ${r}V36z" fill="${fillOf(v,i)}" ${L(sw)}/>`;
    if(v==='stop'){const m=x+tw/2, g=Math.min(4,tw/4.5);t+=`<path d="M${n2(m-g)} ${y+7}v10M${n2(m+g)} ${y+7}v10" stroke="var(--bg)" stroke-width="${n2(Math.min(3.200*u,tw/4))}" stroke-linecap="round"/>`}
    else if(big) t+=`<path d="M${n2(x+4)} ${y+7}h${n2(tw-8)}" stroke="var(${on?'--paper':'--kraft-lo'})" stroke-width="${n2(1.7*u)}" stroke-linecap="round"/>`}
  const fs=Math.min(16.500,Math.max(13,w*.074)), wide=[...String(p.name||'')].reduce((a,c)=>a+(c.charCodeAt(0)>255?1:.57),0)*fs, room=(lock?144:166)/u, f=Math.max(12,Math.min(fs,fs*room/wide));
  const two=ws&&!lock&&w>=176, inkw=x=>`font-size="${n2(x*u)}"`;
  let label='';
  if(name){
    label=`<text x="${20}" y="${n2(two?62.500:65+f*u*.36)}" ${inkw(f)} font-weight="700" fill="var(--paper-ink)">${esc(p.name)}</text>`;
    if(two) label+=`<text x="20" y="${n2(79)}" ${inkw(12)} fill="var(--paper-mut)">${words.workspaces(n)}</text>`;
  } else if(!lock) label=`<path d="M22 60h${big?86:92}${big?'M22 71h54':''}" stroke="var(--kraft-lo)" stroke-width="${n2((big?2.4:2)*u)}" stroke-linecap="round" opacity=".75"/>`;
  const lx=name?173.500:102, z=name?1:1.25;
  const key=lock?`<g transform="translate(${lx} 65) scale(${z})"><path d="M-5.500-1.500v-4a5.500 5.500 0 0 1 11 0v4" fill="none" ${S(2.2/z)}/><rect x="-9" y="-2" width="18" height="13.500" rx="2.500" fill="var(--kraft)" ${S(1.8/z)}/><path d="M0 3v3.500" ${S(2/z)}/></g>`:'';
  const more=n>10?`<text x="190" y="18" text-anchor="end" ${inkw(12)} font-weight="700" fill="var(--ink)">${n}</text>`:'';
  return `<svg class="pr-box" aria-hidden="true" width="${w}" height="${n2(w*96/204)}" viewBox="0 0 204 96"><g class="pr-art"><path d="M10 25H194L202 38H2z" fill="var(--kraft-in)" ${L(sw)}/>${t}${more}<path d="M2 36H202V89q0 5-5 5H7q-5 0-5-5z" fill="var(--kraft)" ${L(sw)}/><path d="M3.500 37.500H200.500V41.500H3.500z" fill="var(--kraft-hi)"/><path d="M3.500 88.500H200.500q0 4.500-4 4.500H7.500q-4 0-4-4.500z" fill="var(--kraft-lo)"/><rect x="11.500" y="45" width="181" height="40.500" rx="3" fill="var(--paper)" ${L(1)}/>${key}</g>${label}</svg>`;
}

/* ---------- Sessions: Claude is a rounded chat window with a tail, Codex a square terminal on a base ---------- */
const GLYPH={
  done:'<path d="M10 16.500l3.500 3.500 6.500-7" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/>',
  run:'<g class="pr-dots"><circle cx="9.200" cy="16.500" r="2" fill="currentColor"/><circle cx="15" cy="16.500" r="2" fill="currentColor"/><circle cx="20.800" cy="16.500" r="2" fill="currentColor"/></g>',
  watch:'<path d="M7 16.500q8-8.600 16 0q-8 8.600-16 0z" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/><circle class="pr-pupil" cx="15" cy="16.500" r="2.300" fill="currentColor"/>',
  stop:'<g class="pr-hand"><path d="M11 17v-4.500M13.700 16v-5M16.400 16v-5M19.100 17v-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M10 15.500h10.100v2.500a4 4 0 0 1-4 4h-2.200c-2.300 0-3.900-2-3.900-4z" fill="currentColor"/><path d="M10.500 19.500l-2.700-2.600" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></g>',
  unknown:'<path d="M12 13.800a3.200 3.200 0 1 1 4.800 2.800Q15 17.600 15 19M15 22.300v.100" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
  fresh:'<path d="M15 10.500l1.800 4.200 4.200 1.800-4.200 1.800L15 22.500l-1.800-4.200L9 16.500l4.200-1.800z" fill="currentColor"/>'};
const BARS='<path d="M11.500 12.500v8M18.500 12.500v8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>';
const TONE={unknown:'--muted',done:'--done',run:'--run',fresh:'--run',watch:'--watch',stop:'--stop'};
const BUBBLE='M6 3h18a3.500 3.500 0 0 1 3.500 3.500v14a3.500 3.500 0 0 1-3.500 3.500H13l-5 4v-4H6a3.500 3.500 0 0 1-3.500-3.500v-14A3.500 3.500 0 0 1 6 3z';
const TERM='M3.500 3h23a1 1 0 0 1 1 1v19a1 1 0 0 1-1 1h-23a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z';
const MARK={
  claude:'<path d="M11.800 3.700A5.600 5.600 0 1 0 11.800 10.300" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/><circle cx="7.300" cy="7" r="1.800" fill="currentColor"/>',
  codex:'<rect x=".900" y="1.300" width="12.200" height="11.400" rx="1.500" fill="none" stroke="currentColor" stroke-width="1.500"/><path d="M3.800 4.800L6 7 3.800 9.200M7.500 9.300h3" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/>',
  other:'<path d="M7 2.500v9M2.500 7h9" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/>'};
const mark=(agent,{size=14}={})=>`<svg class="pr-mark" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 14 14">${MARK[agent]||MARK.other}</svg>`;
function session(s,{size=30,badge=size>=26,pile=false}={}){
  const st=kindOf(s), cx=s.agent==='codex', d=cx?TERM:BUBBLE, stop=st==='stop', small=size<(stop?28:24), sw=Math.max(1.4,1.35*30/size);
  const base=cx?`<path d="M9.500 27.500h11" stroke="currentColor" stroke-width="${n2(sw*1.15)}" stroke-linecap="round"/>`:'';
  const bar=small?'':`<path d="${cx?'M3.400 3.900h23.200v4.700H3.400z':'M3.400 8.600V6.600A2.700 2.700 0 0 1 6 3.900h18a2.700 2.700 0 0 1 2.600 2.700v2z'}" fill="${stop?'currentColor':'var(--win-bar)'}"/><path d="M6.300 6.300h.01M9.300 6.300h.01" stroke="${stop?'var(--win)':'currentColor'}" stroke-width="1.800" stroke-linecap="round"/>`;
  // The state is at least 12px: in the small size it fills the window, with two white bars when it waits
  const mid=(z,y=16.500)=>`<g transform="translate(15 ${y}) scale(${z}) translate(-15 -16.500)">`;
  const g=small?`<g${stop?' style="color:var(--win)"':''}>${mid(1.55,13.500)}${stop?BARS:GLYPH[st]}</g></g>`:`${stop?mid(1,17.200):mid(1.18)}${GLYPH[st]}</g>`;
  const back=pile?`<path d="M8.500-.500H27a4 4 0 0 1 4 4V17" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" opacity=".6"/>`:'';
  const b=badge?`<g transform="translate(18.500 17.500)"><circle cx="6.500" cy="6.500" r="7.300" fill="var(--win)"/><g transform="scale(.93)">${MARK[s.agent]||MARK.other}</g></g>`:'';
  return `<svg class="pr-ic" data-state="${st}" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 30 30" style="color:var(${TONE[st]})">${back}<path d="${d}" fill="${small&&stop?'currentColor':'var(--win)'}" stroke="currentColor" stroke-width="${n2(sw)}" stroke-linejoin="round"/>${base}${bar}${badge?`<g transform="translate(-2 -.500)">${g}</g>`:g}${b}</svg>`;
}

/* ---------- Column icons, envelopes, lines ---------- */
const HEAD={
  bot:'<path d="M12 3a8 8 0 0 1 8 8v6.500a2.500 2.500 0 0 1-4 2 2.700 2.700 0 0 1-4 0 2.700 2.700 0 0 1-4 0 2.500 2.500 0 0 1-4-2V11a8 8 0 0 1 8-8z" fill="none" stroke="currentColor" stroke-width="1.750" stroke-linejoin="round"/><path d="M9 11v1.500M15 11v1.500" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  workspace:'<path d="M4.500 10V6q0-1 1-1H9q1 0 1 1v4M10 10V5q0-1 1-1h3.500q1 0 1 1v5M15.500 10V7q0-1 1-1h2q1 0 1 1v3" fill="none" stroke="currentColor" stroke-width="1.500"/><path d="M2.500 10h19v8.500q0 1.500-1.500 1.500H4q-1.500 0-1.500-1.500zM8 14.800h8" fill="none" stroke="currentColor" stroke-width="1.750" stroke-linejoin="round" stroke-linecap="round"/>',
  session:'<path d="M5 3.500h14A2.500 2.500 0 0 1 21.500 6v10a2.500 2.500 0 0 1-2.500 2.500h-8.500l-4 3v-3H5A2.500 2.500 0 0 1 2.500 16V6A2.500 2.500 0 0 1 5 3.500zM2.500 8h19M7 12h10M7 15h6" fill="none" stroke="currentColor" stroke-width="1.750" stroke-linejoin="round" stroke-linecap="round"/>'};
const icon=(kind,{size=22}={})=>`<svg class="pr-head" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${HEAD[kind]||HEAD.session}</svg>`;
const mote=()=>`<g><rect x="-8" y="-5.800" width="16" height="11.600" rx="2.300" fill="var(--run)" stroke="var(--bg)" stroke-width="1.800"/><path d="M-4.600-2.300L0 1.400l4.600-3.700" fill="none" stroke="var(--bg)" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const lines={trunk:7,branch:4,twig:3,radius:14,ends:()=>''};
function elbow(x1,y1,tx,x2,y2,r=lines.radius){
  const dy=y2-y1; if(Math.abs(dy)<1) return `M${n2(x1)} ${n2(y1)}H${n2(x2)}`;
  r=Math.min(r,Math.abs(dy)/2,Math.abs(tx-x1),Math.abs(x2-tx)); const s=Math.sign(dy);
  return `M${n2(x1)} ${n2(y1)}H${n2(tx-r)}Q${n2(tx)} ${n2(y1)} ${n2(tx)} ${n2(y1+s*r)}V${n2(y2-s*r)}Q${n2(tx)} ${n2(y2)} ${n2(tx+r)} ${n2(y2)}H${n2(x2)}`;
}
const drop=(x,y1,x2,y2,r=10)=>`M${n2(x)} ${n2(y1)}V${n2(y2-r)}Q${n2(x)} ${n2(y2)} ${n2(x+r)} ${n2(y2)}H${n2(x2)}`;

/* ---------- One bot ---------- */
let enter=false;
// A start plays once: not again when drawn anew, folded or resized
const played=new Set(), once=k=>!played.has(k)&&!!played.add(k);
const kind=root=>{const w=root.clientWidth;return w>=880?'wide':w>=560?'mid':'phone'};
const PLAY='<svg aria-hidden="true" width="9" height="10" viewBox="0 0 9 10"><path d="M1 .800L8.400 5L1 9.200Z" fill="currentColor"/></svg>', BAR2='<svg aria-hidden="true" width="9" height="10" viewBox="0 0 9 10"><path d="M2.200 1V9M6.800 1V9" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>';
const isOpen=(ctx,k)=>ctx.h.isOpen(k);

function render(root,ctx){
  const {RAW,D,P,h}=ctx, W=kind(root), free=P.bot===LOOSE, by=(a,k)=>a.find(x=>x.name===k);
  const b=free?{name:LOOSE}:by(RAW.bots,P.bot);
  const es=free?D.loose:D.edges.filter(e=>e.b===b.name).sort((x,y)=>D.pOrder.indexOf(x.p)-D.pOrder.indexOf(y.p));
  const tight=es.length>4, solo=es.length===1;
  const BW=W==='wide'?(tight?152:solo?232:216):W==='mid'?(tight?124:192):196, BH=BW*96/204, ROW=W==='phone'?60:tight||W==='mid'?46:54, GAP=W==='mid'?6:8;
  const face=W==='wide'?(solo?136:124):W==='mid'?100:72;
  // The list of bots
  const need=n=>n?`<span class="pr-need">${words.waiting(n,'u')}</span>`:'';
  // Three numbers in a row: items waiting for the owner (amber), a session that needs him (red, two bars), works (blue, a play sign), and only those above zero
  const nums=name=>{const c=h.counts(name),f=c.fresh,neu=f||c.unseen,tot=name===LOOSE?c.total:0;
    const it=[[neu,'new',words.new(neu),f?words.justStarted(f):words.opened(neu)],[c.needs,'need',c.needs,words.decide(c.needs)],[c.waiting,'stop',BAR2+words.short(c.waiting),words.stopped(c.waiting)],[c.busy,'run',PLAY+words.short(c.busy),words.running(c.busy)],[tot,'all',words.some(tot),words.sessions(tot)]].filter(x=>x[0]);
    return {f,html:`<span class="pr-rt">${it.map(x=>`<i class="pr-q ${x[1]}" title="${x[3]}">${x[2]}</i>`).join('')}</span>`,say:esc([name,...it.map(x=>x[3])].join(words.comma))}};
  const row=name=>{const q=nums(name), pop=q.f&&D.ses.filter(s=>s.fresh&&(s.bot||LOOSE)===name).map(s=>once('r|'+s.id)).some(Boolean);
    return `<button class="pr-bot${q.f?' fresh':''}${pop?' pop':''}" style="${tint(name)}" data-bot="${esc(name)}" data-key="b-${esc(name)}" aria-label="${q.say}" aria-current="${name===b.name}">${avatar(name,{size:W==='wide'?36:38})}<span class="pr-n">${esc(name)}</span>${q.html}</button>`}, me=nums(ME);
  const rail=`<nav class="pr-rail" aria-label="${words.pickBot}"><div class="pr-pair"><div class="pr-bot pr-me" title="${me.say}">${avatar(ME,{size:W==='wide'?36:38})}<span class="pr-n">${esc(RAW.owner.name)}</span>${me.html}</div>${D.chief.map(n=>row(n)).join('')}</div>${D.best.B.map(n=>row(n)).join('')}${row(LOOSE)}${D.idle.length?`<p class="pr-grp">${words.noProject}</p>`:''}${D.idle.map(n=>row(n)).join('')}<p class="pr-grp pr-note">${h.botsRunning()}</p></nav>`;
  // The tree
  const bossPop=es.some(e=>e.list.some(s=>s.fresh&&!played.has('s|'+s.id)));
  const boss=`<div class="pr-boss${bossPop?' pop':!h.counts(b.name).fresh&&h.counts(b.name).running?' busy':''}" data-bot="${esc(b.name)}" style="${tint(b.name)}">${avatar(b.name,{size:face})}<b>${esc(b.name)}</b>${need(b.needs_you)}</div>`;
  const card=s=>{const st=kindOf(s);return `<li class="pr-ses${s.fresh?' fresh'+(once('s|'+s.id)?' pop':''):''}" style="--k:var(${TONE[st]});height:${ROW}px" data-state="${st}">${session(s,{size:34,badge:false})}<button class="pr-name" title="${esc(h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${esc(s.name)}</button><span class="pr-ag">${mark(s.agent,{size:13})}${esc(agentName(s.agent))}</span><span class="pr-st">${st==='fresh'?`<span class="pr-tag">${words.state.fresh}</span>`:words.state[st]}</span><span class="pr-ago">${words.ago(s.hours)}</span></li>`};
  const mini=s=>`<li class="pr-old">${session(s,{size:20})}<button class="pr-name" title="${esc(h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${esc(s.name)}</button><span class="pr-ag" role="img" aria-label="${esc(agentName(s.agent))}" title="${esc(agentName(s.agent))}">${mark(s.agent,{size:13})}</span><span class="pr-ago">${words.ago(s.hours)}</span></li>`;
  const proj=e=>{
    const p=by(RAW.projects,e.p), others=p.private?[]:(p.bots||[]).filter(x=>x!==b.name), key=(free?LOOSE:b.name)+'|'+e.p, live=e.list, all=p.sessions;
    const piles=[['done',e.done||[],key],['unknown',e.unknown||[],key+'|unknown']].filter(x=>x[1].length).map(x=>[...x,isOpen(ctx,x[2])]), opened=piles.filter(x=>x[3]).reduce((n,x)=>n+x[1].length*36+6,0);
    const rows=live.length+piles.length, listH=Math.max(1,rows)*ROW+Math.max(0,rows-1)*GAP+opened;
    const share=!tight&&others.length, metaH=tight?0:30+(share&&W!=='mid'?(W==='phone'?48:32):0), pad=W==='phone'||tight?0:Math.max(0,metaH-(listH-BH)/2);
    const count=e.thin?h.under(e):(free?words.looseOf:words.sessionsOf)(e.n,all);
    const leaf=piles.map(([word,a,k,open],i)=>`<li class="pr-done${live.length?'':' alone'}" style="--k:var(${TONE[word]});height:${ROW}px" data-leaf><button data-old="${esc(k)}" data-key="old-${esc(k)}" aria-expanded="${open}">${session({kind:word,agent:'claude'},{size:34,badge:false,pile:a.length>1})}<span class="pr-name">${words.folded(words.state[word],a.length)}</span><span class="pr-ag">${a.length>1?words.latestOne+' ':''}${words.ago(Math.min(...a.map(s=>s.hours)))}</span><span class="pr-more">${tight&&!i?`<span class="pr-tot">${words.workspaces(p.workspaces)}<br>${words.projectTotal(all)}</span>`:open?words.fold:words.unfold}<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="${open?'M2.500 7.500L6 4l3.500 3.500':'M2.500 4.500L6 8l3.500-3.500'}" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button></li>${open?`<li class="pr-olds"><ul>${a.map(mini).join('')}</ul></li>`:''}`).join('');
    return `<section class="pr-proj${live.some(s=>s.fresh)?' lit':''}${live.some(s=>kindOf(s)==='stop')?' stuck':''}${e.thin?' thin':''}" data-p="${esc(e.p)}" style="padding-bottom:${Math.round(pad)}px"><div class="pr-pn" style="width:${BW}px;height:${Math.round(BH)}px;margin-bottom:${W==='phone'?metaH:0}px"><div role="img" aria-label="${esc(e.p+words.comma+(p.private?words.locked:words.workspaces(p.workspaces)))}" title="${esc(h.why(e))}">${box(p,{w:BW,slots:h.slots(e.p,b.name),name:true})}</div>${tight?'':`<div class="pr-meta"><span>${count}</span>${share?`<div class="pr-also"><span>${words.also}</span>${others.map(o=>`<button title="${esc(o)}" aria-label="${esc(o)}" data-bot="${esc(o)}" data-key="o-${esc(e.p+o)}">${avatar(o,{size:24})}<span>${esc(o)}</span></button>`).join('')}</div>`:''}</div>`}</div><ul class="pr-list" style="gap:${GAP}px">${live.map(card).join('')}${leaf}${e.thin&&tight?`<li class="pr-thin">${count}</li>`:''}</ul></section>`};
  const none=`<section class="pr-proj pr-none"><div class="pr-pn" style="width:${BW}px;height:${Math.round(BH)}px">${box({name:'',workspaces:0},{w:BW,name:true,ws:false})}</div><p><b>${words.noProjectYet}</b><span>${words.willGrow}</span>${h.hang(b.name)}</p></section>`;
  root.innerHTML=`<div class="pr-one ${W}${tight?' tight':''}${solo?' solo':''}">${rail}<div class="pr-tree" style="--face:${face}px;--bw:${BW}px"><svg class="pr-wires" aria-hidden="true"></svg><div class="pr-colh pr-h1">${icon('bot')}${words.bots}</div><div class="pr-colh pr-h2">${icon('workspace')}${words.projects}</div><div class="pr-colh pr-h3">${icon('session')}${words.agentSessions}</div>${boss}<div class="pr-projs">${es.length?es.map(proj).join(''):none}</div></div></div>`;
  enter=ctx.enter&&!h.counts(b.name).fresh&&ctx.motion;
  const lift=ev=>{const w=ev.target.closest?.('[data-w]')?.dataset.w;root.querySelectorAll('.pr-ghost').forEach(g=>g.classList.toggle('on',g.dataset.w===w))};
  root.onpointerover=lift; root.onfocusin=lift; root.onpointerleave=lift;
}

function wires(root,ctx){
  const one=root.querySelector('.pr-one'); if(!one) return;
  if(!one.classList.contains(kind(root))){render(root,ctx);return wires(root,ctx)} // Arranged again when the width passes a step
  const $=s=>root.querySelector(s), $$=(s,r=root)=>[...r.querySelectorAll(s)], tree=$('.pr-tree'), svg=$('.pr-wires'), boss=$('.pr-boss'), projs=$('.pr-projs');
  // Measured with offset, which an entrance does not move
  const at=el=>{let x=0,y=0,e=el;while(e&&e!==tree){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return{x,y,r:x+el.offsetWidth,b:y+el.offsetHeight,m:y+el.offsetHeight/2}};
  cutNames($$('.pr-n'),one.classList.contains('wide')?0:8);
  const phone=one.classList.contains('phone'), secs=$$('.pr-proj:not(.pr-none)'), av=$('.pr-boss>.pr-av'), c=tint(ctx.P.bot);
  boss.style.marginTop=''; 
  const pm=s=>at(s.querySelector('.pr-pn')).m;
  if(!phone){ // A bot is level with the middle of its boxes; nearly level becomes level
    const all=$$('.pr-proj'), ys=all.map(pm); let y=(ys[0]+ys.at(-1))/2; const near=ys.find(v=>Math.abs(v-y)<34); if(near!=null) y=near;
    boss.style.marginTop=Math.max(0,y-at(av).m)+'px';
  }
  svg.innerHTML=''; if(!secs.length) return;
  const a=at(av), y0=a.m, lit=!!$('.pr-ses.fresh'), runs=[]; let trunks='',twigs='',ghost='',keep='',keepT='',hot='',id=0;
  const W=(d,w,k='')=>`<path class="pr-w${k}" d="${d}" stroke-width="${w}"/>`;
  for(const s of secs){
    const b=at(s.querySelector('.pr-pn')), y=b.m, stuck=s.classList.contains('stuck');
    const trunk=phone?drop((a.x+a.r)/2,a.b-4,b.x+4,y):elbow(a.r-4,y0,(a.r+b.x)/2,b.x+4,y);
    if(s.classList.contains('thin')) trunks=W(trunk,ctx.h.THIN)+trunks; else stuck?keep+=W(trunk,lines.trunk):trunks+=W(trunk,lines.trunk);
    for(const li of $$('.pr-list>.pr-ses,.pr-list>[data-leaf]',s)){
      const l=at(li), f=li.classList.contains('fresh'), run=li.dataset.state==='run', stop=li.dataset.state==='stop';
      const d=phone?drop(b.x+22,b.b-3,l.x+2,l.m):elbow(b.r-3,y,(b.r+l.x)/2,l.x+2,l.m,12), full=phone?trunk:trunk+d.replace('M','L');
      if(stop) keepT+=W(d,lines.branch,' stop'); else if(!f) twigs+=W(d,run?lines.branch:lines.twig,run?' run':'');
      li.dataset.w=id; ghost+=`<path class="pr-ghost" data-w="${id++}" d="${stop?trunk:trunk+d}"/>`;
      if(f){hot+=`<path class="pr-lead${li.classList.contains('pop')?' pop':''}" d="${trunk+d}"/>`;if(li.classList.contains('pop')&&!li.dataset.sent)runs.unshift({d:phone?d:full,once:1});li.dataset.sent=1}
      else if(run) runs.push({d:phone?d:full});
    }
  }
  root.classList.toggle('dim',lit);
  // What may fade is at the bottom; the whole path of one that waits does not fade
  svg.innerHTML=`<g style="${c}"><g class="pr-cold">${trunks}</g>${keep}${ghost}<g class="pr-cold">${twigs}</g>${keepT}</g>${hot}`;
  if(ctx.motion){
    const first=runs.filter(r=>r.once);
    if(first.length) first.slice(0,3).forEach((r,i)=>ctx.travel(svg,r.d,{loop:false,dur:900,delay:120+i*250}));
    else if(!lit) runs.slice(0,3).forEach((r,i)=>ctx.travel(svg,r.d,{loop:true,dur:3000,delay:-i*1000}));
  }
  const rail=$('.pr-rail'),cur=$('.pr-bot[aria-current=true]');if(cur&&rail.scrollWidth>rail.clientWidth) rail.scrollLeft=cur.offsetLeft-rail.offsetLeft-(rail.clientWidth-cur.offsetWidth)/2;
  if(enter){enter=false;one.classList.add('enter')} // The entrance starts after measuring
}

const css=`
.th-footprint{--hover:#e9edf2;--card:#fff;--card-line:#cdd3dc;--win:#fff;--win-bar:#dfe4eb;--kraft:#d6ad7d;--kraft-hi:#e4c398;--kraft-lo:#bb8f5e;--kraft-in:#7d5836;--kraft-ink:#5b3d23;--paper:#fffaf0;--paper-2:#f1e2c8;--paper-ink:#33241a;--paper-mut:#6a5340}
.th-footprint[data-mode=light]{--bg:#f7f8fa;--panel:#fff;--ink:#191c21;--muted:#59606b;--hair:#d9dde3;--run:#1767bd;--wait:#8a5200;--stop:#d1242f;--done:#2a7546;--watch:#4d5666;--err:#b3372c;
  --bot-4:#ad4c98;--bot-1:#6750cf;--bot-2:#0d7f86;--bot-3:#96602f;--bot-main:#525a67;--bot-5:#94546a;--bot-6:#7a5a9e;--bot-7:#35705c;--bot-none:#737b88;color-scheme:light}
.th-footprint[data-mode=dark]{--bg:#16181c;--panel:#1f2329;--ink:#eceef1;--muted:#a2a9b4;--hair:#353a42;--run:#74b9f7;--wait:#f0b44c;--stop:#ff6b6b;--done:#77cd93;--watch:#c0c7d2;--err:#f08a7e;
  --hover:#262a31;--card:#1f2329;--card-line:#3c434e;--win:#2a2f37;--win-bar:#414955;--kraft:#b98d5e;--kraft-hi:#cba377;--kraft-lo:#946c43;--kraft-in:#4a331f;--kraft-ink:#2a1b10;--paper:#f3e8d5;--paper-2:#d9c5a4;
  --bot-4:#dd8bcb;--bot-1:#a898fb;--bot-2:#4fc0c4;--bot-3:#d59f6e;--bot-main:#b3bac5;--bot-5:#dca3b6;--bot-6:#bfa1e0;--bot-7:#7cc4a9;--bot-none:#959daa;color-scheme:dark}
.th-footprint .pr-av{display:inline-block;box-sizing:border-box;flex:none;border:2px solid var(--c);border-radius:50%;background:var(--bg);vertical-align:middle}
.th-footprint .pr-av>*{display:block;width:100%;height:100%;border-radius:50%;overflow:hidden}
.th-footprint .pr-av0{border:0;padding:0;background:none}
.th-footprint :is(.pr-box,.pr-ic,.pr-mark,.pr-head){display:block;flex:none;overflow:visible}
.th-footprint .pr-box text{font-family:inherit}

.th-footprint .pr-one{--ease:cubic-bezier(.16,1,.3,1);position:relative;display:grid;grid-template-columns:228px minmax(0,1fr);column-gap:28px;align-items:stretch;min-height:586px;max-width:1200px;margin:0 auto;color:var(--ink);font-size:14px;line-height:20px;font-variant-numeric:tabular-nums}
.th-footprint .pr-one :is(p,ul,li){margin:0;padding:0;list-style:none}
.th-footprint .pr-one button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;text-align:left;cursor:pointer}
.th-footprint .pr-one button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.th-footprint .pr-need{font-size:12px;line-height:16px;color:var(--wait);white-space:nowrap}
.th-footprint .pr-one .pr-tag{background:var(--run);color:var(--bg);font-size:12px;line-height:18px;font-weight:600;padding:0 6px;border-radius:4px;white-space:nowrap}
.th-footprint .pr-q{display:inline-flex;align-items:center;gap:3px;font-size:12px;line-height:16px;font-weight:600;font-style:normal;white-space:nowrap}
.th-footprint .pr-q.need{min-width:18px;justify-content:center;padding:0 4px;border-radius:9px;color:var(--wait);background:color-mix(in srgb,var(--wait) 14%,var(--bg))}
.th-footprint .pr-q.stop{color:var(--stop)}
.th-footprint .pr-q.run{color:var(--run)}
.th-footprint .pr-q.new{background:var(--run);color:var(--bg);padding:0 5px;border-radius:4px}
.th-footprint .pr-q.all{color:var(--muted);font-weight:400}

.th-footprint .pr-one .pr-bot{position:relative;display:flex;align-items:center;gap:9px;width:100%;min-height:44px;padding:0 8px 0 6px;border-radius:8px;color:var(--ink);box-sizing:border-box}
.th-footprint .pr-one button.pr-bot:hover,.th-footprint .pr-one .pr-bot[aria-current=true]{background:var(--hover)}
.th-footprint .pr-bot[aria-current=true] .pr-n{font-weight:600}
.th-footprint .pr-bot.fresh{background:color-mix(in srgb,var(--run) 12%,var(--bg))}
.th-footprint .pr-n{min-width:0;line-height:17px}
.th-footprint .pr-n.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.th-footprint .pr-rt{display:flex;align-items:center;justify-content:flex-end;gap:7px;margin-left:auto;flex:none}
.th-footprint .pr-one .pr-grp{font-size:12px;line-height:16px;color:var(--muted);padding:12px 8px 4px}
.th-footprint .pr-pair{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--card-line);border-radius:8px;margin-bottom:10px}
.th-footprint .pr-one .pr-pair .pr-bot{display:grid;grid-template-columns:36px minmax(0,1fr);column-gap:7px;align-content:center;height:56px;padding:0 4px 0 6px;border-radius:7px 0 0 7px}
.th-footprint .pr-one .pr-pair .pr-bot+.pr-bot{border-left:1px solid var(--card-line);border-radius:0 7px 7px 0}
.th-footprint .pr-pair .pr-av{grid-row:1/3}
.th-footprint .pr-pair .pr-n{align-self:end;font-size:13px;line-height:18px;font-weight:600}
.th-footprint .pr-pair .pr-rt{margin:0;justify-content:flex-start;align-self:start}

.th-footprint .pr-tree{position:relative;display:grid;grid-template-columns:var(--face) minmax(0,1fr);grid-template-rows:28px minmax(0,1fr);column-gap:50px;row-gap:10px}
.th-footprint .pr-wires{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:0}
.th-footprint .pr-wires path{fill:none}
.th-footprint :is(.pr-boss,.pr-projs){position:relative}
.th-footprint .pr-colh{display:flex;align-items:center;gap:7px;height:28px;font-weight:600;white-space:nowrap}
.th-footprint .pr-h1{grid-area:1/1;justify-self:center}
.th-footprint .pr-h2{grid-area:1/2}
.th-footprint .pr-h3{grid-area:1/2;margin-left:calc(var(--bw) + 54px)}
.th-footprint .pr-boss{grid-area:2/1;align-self:start;text-align:center;display:flex;flex-direction:column;align-items:center}
.th-footprint .pr-boss b{margin-top:10px;font-size:18px;line-height:24px;font-weight:600;overflow-wrap:anywhere}
.th-footprint .pr-boss .pr-need{font-size:13px;line-height:20px}
.th-footprint .pr-projs{grid-area:2/2;display:flex;flex-direction:column;justify-content:center;gap:11px;min-width:0}
.th-footprint .tight .pr-projs{gap:8px}
.th-footprint .solo .pr-projs,.th-footprint .pr-projs:has(.pr-none){padding-bottom:28px}
.th-footprint .pr-proj{position:relative;display:grid;grid-template-columns:var(--bw) minmax(0,1fr);column-gap:54px;align-items:center}
.th-footprint .pr-pn{position:relative}
.th-footprint .pr-meta{position:absolute;left:3px;top:calc(100% + 7px);white-space:nowrap;font-size:12px;line-height:18px;color:var(--muted)}
.th-footprint .pr-also{display:flex;align-items:center;gap:4px 8px;margin-top:4px}
.th-footprint .pr-one .pr-also button{display:inline-flex;align-items:center;gap:5px;min-height:26px;white-space:nowrap;border-radius:13px;padding-right:4px}
.th-footprint .pr-one .pr-also button:hover{color:var(--ink);background:var(--hover)}

.th-footprint .pr-one .pr-list{display:grid;min-width:0;width:100%;max-width:380px;justify-self:end}
.th-footprint .pr-one :is(.pr-ses,.pr-done){position:relative;box-sizing:border-box;border-radius:7px}
.th-footprint .pr-ses,.th-footprint .pr-one :is(.pr-done>button,.pr-lock){display:grid;grid-template-columns:34px minmax(0,1fr) auto;grid-template-rows:20px 17px;column-gap:11px;align-content:center;box-sizing:border-box}
.th-footprint .pr-one .pr-ses{padding:0 13px 0 15px;background:var(--card);border:1px solid var(--k)}
.th-footprint .pr-ses::before,.th-footprint .pr-done::before{content:"";position:absolute;z-index:1;left:0;top:0;bottom:0;width:4px;border-radius:7px 0 0 7px;background:var(--k,var(--done))}
.th-footprint .pr-ses::before{left:-1px;top:-1px;bottom:-1px}
.th-footprint :is(.pr-ses,.pr-done) .pr-ic{grid-row:1/3;align-self:center}
.th-footprint .pr-one .pr-name{min-width:0;font-size:15px;line-height:20px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.th-footprint .pr-one .pr-ses .pr-name::after{content:"";position:absolute;inset:0;border-radius:7px}
.th-footprint .pr-one .pr-ses .pr-name:focus-visible{outline:2px solid transparent}
.th-footprint .pr-one .pr-ses .pr-name:focus-visible::after{outline:2px solid var(--ink);outline-offset:2px}
.th-footprint .pr-one .pr-ses:hover{background:color-mix(in srgb,var(--k) 6%,var(--card))}
.th-footprint .pr-ag{display:flex;align-items:center;gap:5px;font-size:12px;line-height:17px;color:var(--muted);white-space:nowrap}
.th-footprint .pr-ses .pr-ag,.th-footprint .pr-done .pr-ag{grid-column:2;grid-row:2}
.th-footprint .pr-st{grid-area:1/3;text-align:right;font-size:12px;line-height:20px;font-weight:600;color:var(--k);white-space:nowrap}
.th-footprint .pr-ago{font-size:12px;line-height:17px;color:var(--muted);text-align:right;white-space:nowrap}
.th-footprint .pr-ses .pr-ago{grid-area:2/3}
.th-footprint .pr-one :is(.pr-done>button,.pr-lock){width:100%;height:100%;padding:0 13px 0 15px;border:1px solid var(--hair);border-radius:7px;background:var(--bg)}
.th-footprint .pr-one .pr-done.alone>button{background:var(--card);border-color:var(--card-line)}
.th-footprint .pr-one .pr-done>button:hover{background:var(--hover)}
.th-footprint .pr-more{grid-area:1/3/3/4;align-self:center;display:flex;align-items:center;gap:4px;font-size:12px;color:var(--muted)}
.th-footprint .pr-tot{text-align:right;line-height:16px}
.th-footprint .pr-one .pr-olds{margin:-2px 0 0 31px;border-left:2px solid var(--hair);padding-left:10px}
.th-footprint .pr-old{display:grid;grid-template-columns:20px minmax(0,1fr) 14px 64px;column-gap:8px;align-items:center;height:36px}
.th-footprint .pr-one .pr-old .pr-name{font-size:14px;line-height:28px;font-weight:400;border-radius:4px}
.th-footprint .pr-one .pr-old .pr-name:hover{text-decoration:underline;text-underline-offset:4px}
.th-footprint .pr-one .pr-none{grid-template-columns:var(--bw) minmax(0,1fr)}
.th-footprint .pr-thin{align-self:center;font-size:12px;line-height:18px;color:var(--muted)}
.th-footprint .pr-none .pr-box{opacity:.62}
.th-footprint .pr-none :is(b,span){display:block}
.th-footprint .pr-none b{font-size:16px;line-height:24px}
.th-footprint .pr-none span{color:var(--muted)}

.th-footprint .pr-w{stroke:var(--c)}
.th-footprint .pr-w.run{stroke:var(--run)}
.th-footprint .pr-w.stop{stroke:var(--stop)}
.th-footprint .pr-ghost{stroke:var(--c);stroke-width:8;opacity:0;transition:opacity .15s}
.th-footprint .pr-ghost.on{opacity:1}
.th-footprint .pr-lead{stroke:var(--run);stroke-width:6}
.th-footprint .pr-cold{transition:opacity .4s ease-out}
.th-footprint .dim .pr-cold{opacity:.28}
.th-footprint .dim .pr-one .pr-ses:not(.fresh,[data-state=stop]){background:transparent;border-color:var(--hair)}
.th-footprint .dim .pr-ses:not(.fresh,[data-state=stop]) .pr-ic,.th-footprint .dim .pr-ses:not(.fresh,[data-state=stop])::before,.th-footprint .dim .pr-done .pr-ic,.th-footprint .dim .pr-done::before{opacity:.42}
.th-footprint .dim .pr-proj:not(.lit,.stuck) .pr-art{opacity:.36}
.th-footprint[data-mode=dark] .dim .pr-proj:not(.lit,.stuck) .pr-art{opacity:.14}
.th-footprint .dim .pr-proj:not(.lit,.stuck) .pr-box text{fill:var(--muted)}
.th-footprint .dim .pr-one .pr-done.alone>button{background:transparent;border-color:var(--hair)}
.th-footprint .dim :is(.pr-ses:not(.fresh,[data-state=stop]),.pr-done) .pr-name{color:var(--muted)}
.th-footprint .dim .pr-ses:not(.fresh,[data-state=stop]) .pr-st{color:var(--muted)}
.th-footprint .pr-ses.fresh .pr-name{font-weight:650}

/* 680: the list is a row of pictures on top; the tree still goes from left to right */
.th-footprint .pr-one.mid{grid-template-columns:minmax(0,1fr);row-gap:4px;min-height:0;align-content:start}
.th-footprint .mid .pr-rail{display:flex;align-items:stretch;justify-content:space-between;overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--hair) transparent;padding:3px}
.th-footprint .phone .pr-rail{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px 2px}
.th-footprint :is(.mid,.phone) .pr-pair{display:contents}
.th-footprint :is(.mid,.phone) .pr-grp{display:none}
.th-footprint .pr-one:is(.mid,.phone) :is(.pr-rail,.pr-pair) .pr-bot{display:flex;flex-direction:column;justify-content:flex-start;gap:4px;width:auto;height:auto;min-height:92px;min-width:0;padding:6px 5px 4px;border:0;border-radius:8px}
.th-footprint .pr-one.mid .pr-rail .pr-bot{flex:0 0 auto;min-width:60px;padding-inline:0}
.th-footprint :is(.mid,.phone) .pr-rail .pr-n{align-self:center;max-width:100%;font-size:12px;line-height:15px;font-weight:inherit;text-align:center}
.th-footprint :is(.mid,.phone) .pr-rail .pr-rt{margin:0;align-self:center;justify-content:center;gap:5px}
.th-footprint :is(.mid,.phone) .pr-q.all{display:none}
.th-footprint .pr-need u{text-decoration:none}
.th-footprint .mid .pr-tree{column-gap:38px;min-height:440px}
.th-footprint .mid .pr-projs{gap:12px}.th-footprint .mid.tight .pr-projs{gap:6px}
.th-footprint .mid .pr-boss b{font-size:16px}
.th-footprint .mid .pr-proj{column-gap:38px}
.th-footprint .mid .pr-h3{margin-left:calc(var(--bw) + 38px)}
.th-footprint .pr-one.mid .pr-old{column-gap:7px}
.th-footprint .pr-one.mid .pr-olds{margin-left:16px}
.th-footprint .mid .pr-meta{display:flex;align-items:center;gap:6px;top:calc(100% + 3px);min-height:26px}
.th-footprint .mid .pr-also{margin:0;gap:2px}
.th-footprint .mid .pr-also>span,.th-footprint .mid .pr-also button>span:last-child{display:none}
.th-footprint .pr-one.mid .pr-also button{padding:0}
.th-footprint .pr-one:is(.mid,.phone) :is(.pr-ses,.pr-done>button,.pr-lock){padding:0 10px 0 13px;column-gap:9px}
.th-footprint .pr-one:is(.mid,.phone) .pr-ses .pr-name{font-size:14px}
.th-footprint .pr-one.mid .pr-rail .pr-bot .pr-n{max-width:74px}
/* 390: upright, with the line going down from the bot */
.th-footprint .pr-one.phone{display:block;min-height:0}
.th-footprint .phone .pr-rail{padding-bottom:12px;margin-bottom:16px;border-bottom:1px solid var(--hair)}
.th-footprint .phone .pr-rail .pr-n{white-space:normal;text-align:center}
.th-footprint .phone .pr-tree{display:block}
.th-footprint .phone .pr-colh{display:none}
.th-footprint .phone .pr-boss{display:grid;grid-template-columns:auto 1fr;column-gap:12px;justify-items:start;text-align:left;margin-bottom:20px}
.th-footprint .phone .pr-boss .pr-av{grid-row:1/3}
.th-footprint .phone .pr-boss b{margin:0;align-self:end}
.th-footprint .phone .pr-boss:not(:has(.pr-need)) b{grid-row:1/3;align-self:center}
.th-footprint .phone .pr-projs{padding:0 0 0 58px;gap:28px}
.th-footprint .pr-one.phone .pr-proj{display:block}
.th-footprint .phone .pr-meta{left:40px}
.th-footprint .phone .pr-list{margin:12px 0 0}
.th-footprint .pr-one.phone .pr-list{width:auto;max-width:none;justify-self:stretch;padding-left:40px}
.th-footprint .pr-one.phone .pr-olds{margin-left:-30px}
.th-footprint .pr-one.phone .pr-old{grid-template-columns:20px minmax(0,1fr) 14px 64px;height:44px}
.th-footprint .pr-one.phone .pr-also button{min-height:44px}
.th-footprint .pr-one.phone .pr-old .pr-name{line-height:44px}

/* What runs once: entrances and starts. The fill is only backwards, so nothing of it stays on the page afterwards */
@keyframes pr-in{from{opacity:0}}
@keyframes pr-rise{from{opacity:0;transform:translateX(-10px)}}
@keyframes pr-nudge{30%{transform:rotate(-7deg) scale(1.06)}65%{transform:rotate(5deg) scale(1.03)}}
@keyframes pr-pop{from{opacity:0;transform:scale(.75)}}
/* What repeats: only for works, waits and watches */
@keyframes pr-bob{50%{transform:translateY(-3px)}}
@keyframes pr-type{0%,60%,100%{transform:none;opacity:.5}30%{transform:translateY(-2px);opacity:1}}
@keyframes pr-look{0%,20%,100%{transform:translateX(-2px)}50%,70%{transform:translateX(2px)}}
@keyframes pr-wave{0%,84%,100%{transform:none}88%,96%{transform:rotate(-12deg)}92%{transform:rotate(12deg)}}
.th-footprint[data-motion=on] .enter .pr-w{animation:pr-in .18s ease-out .05s backwards}
.th-footprint[data-motion=on] .enter .pr-pn{animation:pr-rise .35s var(--ease) .12s backwards}
.th-footprint[data-motion=on] .enter :is(.pr-ses,.pr-done){animation:pr-rise .35s var(--ease) .28s backwards}
.th-footprint[data-motion=on] .pr-lead.pop{animation:pr-in .18s ease-out .12s backwards}
.th-footprint[data-motion=on] .pr-ses.pop{animation:pr-pop .4s cubic-bezier(.3,1.5,.5,1) .95s backwards}
.th-footprint[data-motion=on] :is(.pr-boss,.pr-bot).pop .pr-av{animation:pr-nudge .5s var(--ease)}
.th-footprint[data-motion=on] .pr-boss.busy .pr-av{animation:pr-bob 2.4s ease-in-out infinite}
.th-footprint[data-motion=on] .pr-dots circle{transform-box:fill-box;animation:pr-type 1.4s ease-in-out infinite}
.th-footprint[data-motion=on] .pr-dots circle:nth-child(2){animation-delay:.15s}
.th-footprint[data-motion=on] .pr-dots circle:nth-child(3){animation-delay:.3s}
.th-footprint[data-motion=on] .pr-pupil{animation:pr-look 4s ease-in-out infinite}
.th-footprint[data-motion=on] .pr-hand{transform-box:fill-box;transform-origin:50% 100%;animation:pr-wave 5s ease-in-out infinite}
.th-footprint[data-motion=off] .pr-one *{animation:none;transition:none}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
.th-footprint:lang(en) .pr-pair{grid-template-columns:minmax(0,2fr) minmax(0,3fr)}
.th-footprint:lang(en) .pr-one.wide .pr-pair .pr-n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.th-footprint:lang(en) .pr-also:has(>button:nth-of-type(3)) button>span:last-child{display:none}
@media (max-width:1000px){.th-footprint:lang(en) .pr-more{font-size:0}.th-footprint:lang(en) .pr-tot{font-size:12px}}
@media (min-width:900px) and (max-width:1000px){.th-footprint:lang(en) .pr-one.wide{column-gap:14px}.th-footprint:lang(en) .wide .pr-tree{column-gap:36px}.th-footprint:lang(en) .wide .pr-proj{column-gap:38px}}
@media (max-width:430px){.th-footprint:lang(en) .phone .thin .pr-meta{width:max-content;max-width:calc(100vw - 146px)}.th-footprint:lang(en) .phone .thin .pr-meta>span{white-space:normal}.th-footprint:lang(en) .phone .pr-rail{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (max-width:350px){.th-footprint:lang(en) .phone .pr-rail{grid-template-columns:repeat(3,minmax(0,1fr))}.th-footprint:lang(en) .pr-one.phone .pr-ses{padding:0 6px 0 11px;column-gap:6px}.th-footprint:lang(en) .phone .pr-ses .pr-name{grid-column:2/4}.th-footprint:lang(en) .phone .pr-ses .pr-ag{display:none}.th-footprint:lang(en) .phone .pr-ses .pr-st{grid-area:2/2;justify-self:start}}
`;
const drawing: ThemeParts = {id:'footprint',css,icon,avatar,box,session,mark,mote,lines,single:{render,wires}};
export default drawing;
