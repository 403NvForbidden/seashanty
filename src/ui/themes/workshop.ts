// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* Workshop: cables run from a bot to a cabinet (a project, with a drawer for each workspace), and from there to small terminals (agent sessions). */
import type { ThemeParts } from '../drawing.ts'
import { agentName, botVar, esc, faceOf, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const botC=n=>`var(${botVar(n)})`;
const f1=n=>String(+n.toFixed(1));
// The colour of a shape: just started and working are the same
const stVar=st=>({stop:'stop',fresh:'run',run:'run',watch:'watch',done:'done'}[st]||'none');

/* ---------- Bots ---------- */
const pic=n=>`<img src="${faceOf(n)}" alt="" draggable="false">`;
const PLUG=`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 20V23C16 29 6 29 6 24S12 19 12 25" fill="none" stroke="var(--dk-line)" stroke-width="4.600" stroke-linecap="round"/><path d="M16 20V23C16 29 6 29 6 24S12 19 12 25" fill="none" stroke="var(--dk-bar)" stroke-width="2" stroke-linecap="round"/><g stroke="var(--dk-line)" stroke-width="1.800" stroke-linejoin="round"><path d="M11 3H13.500V10H11ZM18.500 3H21V10H18.500Z" fill="var(--dk-pull)"/><path d="M8 9H24V14C24 18.500 21 21 16 21S8 18.500 8 14Z" fill="var(--dk-paper)"/></g></svg>`;
const OWNER=`<svg viewBox="0 0 32 32" aria-hidden="true"><g stroke="var(--dk-line)" stroke-width="1.800" stroke-linejoin="round"><path d="M5 30C5 23 10 21 16 21S27 23 27 30Z" fill="#dd7a3a"/><path d="M8.500 12H23.500V15C23.500 20 20.500 23 16 23S8.500 20 8.500 15Z" fill="#f0bf98"/><path d="M8 11C8 5.500 11 3 16 3S24 5.500 24 11Z" fill="#5b6472"/><rect x="6.500" y="9.500" width="19" height="4" rx="2" fill="#dd7a3a"/></g><path d="M13 16.500V17.500M19 16.500V17.500M14 20Q16 21 18 20" stroke="#2b2a33" stroke-width="1.600" stroke-linecap="round" fill="none"/></svg>`;
function avatar(n,{size=32}={}){
  const z=`--z:${size}px;--c:${botC(n)}`;
  if(n===LOOSE) return `<span class="dk-av dk-plain" style="${z}">${PLUG}</span>`;
  if(n===ME) return `<span class="dk-av dk-plain" style="${z}">${OWNER}</span>`;
  return `<span class="dk-av" style="${z};--b:${size>=90?5:size>=56?3.5:size>=34?2.5:2}px">${pic(n)}</span>`;
}

/* ---------- Line icons of the three kinds ---------- */
const ICON={
  bot:'<rect x="4" y="8" width="16" height="12" rx="4"/><path d="M12 8V4M2 13V15M22 13V15M9 13V14.500M15 13V14.500"/><circle cx="12" cy="3.200" r="1.200"/>',
  workspace:'<rect x="3" y="3" width="18" height="17" rx="1.500"/><path d="M3 8.700H21M3 14.300H21M10 6H14M10 11.500H14M10 17.200H14M6 20V22M18 20V22"/>',
  session:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 8.500H22M6 12L8.500 14.200L6 16.500M11.500 16.500H15.500"/>'};
const icon=(k,{size=24}={})=>`<svg class="dk-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round">${ICON[k]||''}</g></svg>`;

/* ---------- Cabinets ---------- */
const LAY={1:[1],2:[2],3:[3],4:[2,2],5:[2,3],6:[3,3],7:[1,3,3],8:[2,3,3],9:[3,3,3],10:[1,3,3,3]};
const FLAT={1:[1],2:[2],3:[3],4:[4],5:[5],6:[3,3],7:[3,4],8:[4,4],9:[4,5],10:[5,5]};
const LOCK=(x,y,z=1)=>`<g transform="translate(${x} ${y}) scale(${z})" stroke="var(--dk-line)" stroke-width="1.800"><path d="M-5 0V-3A5 5 0 0 1 5 -3V0" fill="none" stroke-width="5.500"/><path d="M-5 0V-3A5 5 0 0 1 5 -3V0" fill="none" stroke="var(--dk-pull)" stroke-width="2.200"/><rect x="-8.500" y="0" width="17" height="13" rx="2.500" fill="#f2bf4c"/><path d="M0 5V8" stroke-linecap="round"/></g>`;
// A name too long for its plate is cut; room is how many letters fit
const fit=(name,room)=>{let w=0;const a=[...name],cut=a.findIndex(c=>(w+=c>'\u2e80'?1:.56)>room);return cut<0?name:a.slice(0,cut-1).join('')+'…'};
// A drawer = a workspace. slots gives each 'stop' 'run' ''; without it, live says how many are open. With more than 10, the last one has the total
function box(p,{w=190,live=0,name=false,flat=false,slots=null}={}){
  const all=p.private?1:Math.max(1,p.workspaces||0,slots?.length||0), n=Math.min(all,10), over=all>10?all:0;
  const st=p.private?[]:slots?[...slots]:Array(Math.min(live||0,all)).fill('run'), R=['','run','stop']; if(over) st.sort((a,b)=>R.indexOf(b)-R.indexOf(a));
  const has=k=>st.filter(x=>x===k).length;
  const lab=`role="img" aria-label="${esc(p.name)}${esc(p.private?words.comma+words.locked:words.comma+words.boxSay(all,has('stop'),has('run')))}"`;
  if(w<110) return small(p,n,w,st,lab,over);
  const rows=(flat?FLAT:LAY)[n], h=26, top=name?45:18, W=190, bot=top+rows.length*h+4, H=bot+8, x0=15, iw=W-30, gap=5;
  let i=0,g='';
  rows.forEach((c,r)=>{const dw=(iw-gap*(c-1))/c, k=dw<34?.75:1; for(let j=0;j<c;j++){
    const x=x0+j*(dw+gap), y=top+r*h, dh=h-5, cx=x+dw/2, a=7*k, kd=st[i++]||'', open=!!kd;
    if(over&&i===n){g+=`<rect x="${f1(x)}" y="${y}" width="${f1(dw)}" height="${dh}" rx="2.500" fill="var(--dk-paper)" stroke="var(--dk-line)" stroke-width="1.200"/><text x="${f1(cx)}" y="${y+dh/2}" dy=".36em" text-anchor="middle" font-size="${f1(Math.max(14,Math.min(21,12.4*W/w)))}" font-weight="600" fill="#2b2118">${all}</text>`;continue}
    const pull=(yy)=>`<path d="M${f1(cx-a)} ${yy}H${f1(cx+a)}V${yy+1}Q${f1(cx+a)} ${yy+4.5} ${f1(cx+a-4)} ${yy+4.5}H${f1(cx-a+4)}Q${f1(cx-a)} ${yy+4.5} ${f1(cx-a)} ${yy+1}Z" fill="var(--dk-pull)" stroke="var(--dk-line)" stroke-width="1.300"/>`;
    if(!open) g+=`<rect x="${f1(x)}" y="${y}" width="${f1(dw)}" height="${dh}" rx="2.500" fill="var(--dk-w1)" stroke="var(--dk-w4)" stroke-width="1.200"/><path d="M${f1(x+2.5)} ${y+dh-2}H${f1(x+dw-2.5)}" stroke="var(--dk-w3)" stroke-width="1.800"/><rect x="${f1(cx-9*k)}" y="${y+3.5}" width="${18*k}" height="5.500" rx="1" fill="var(--dk-paper)"/>${pull(y+12)}`;
    // Open: paper shows inside, and the front comes forward and down, slightly larger
    else g+=`<rect x="${f1(x)}" y="${y}" width="${f1(dw)}" height="${dh}" rx="2" fill="var(--dk-hole)" stroke="var(--dk-line)" stroke-width="1.200"/><path d="M${f1(x+4)} ${y+12}V${y+2.5}H${f1(x+dw*.42)}L${f1(x+dw*.42+3)} ${y+5}H${f1(x+dw-4)}V${y+12}Z" fill="var(--dk-paper)"/><path d="M${f1(x+7)} ${y+7}H${f1(x+dw-7)}" stroke="var(--dk-${kd})" stroke-width="1.800"/><rect x="${f1(x-2)}" y="${y+9}" width="${f1(dw+4)}" height="${dh-4}" rx="2.500" fill="var(--dk-${kd})" stroke="var(--dk-line)" stroke-width="1.300"/>`+(kd==='stop'?`<path d="M${f1(cx-3.2)} ${y+13.5}V${y+21.5}M${f1(cx+3.2)} ${y+13.5}V${y+21.5}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`:pull(y+15));
  }});
  const fs=Math.max(14,Math.min(18,13*W/w));
  const plate=name?`<rect x="15" y="17" width="160" height="23" rx="3" fill="var(--dk-paper)" stroke="var(--dk-line)" stroke-width="1.600"/><circle cx="20.500" cy="28.500" r="1.500" fill="var(--dk-w4)"/><circle cx="169.500" cy="28.500" r="1.500" fill="var(--dk-w4)"/><text class="dk-nm" x="95" y="28.500" dy=".36em" text-anchor="middle" style="--fs:${f1(fs)}px">${esc(fit(p.name,146/fs))}</text>`:'';
  return `<svg class="dk-box" width="${w}" height="${f1(w*H/W)}" viewBox="0 0 ${W} ${H}" ${lab}><path d="M18 ${bot-2}H34V${H-1}H20ZM156 ${bot-2}H172L170 ${H-1}H156Z" fill="var(--dk-w4)" stroke="var(--dk-line)" stroke-width="1.800" stroke-linejoin="round"/>
  <rect x="7" y="8" width="176" height="${bot-8}" rx="3" fill="var(--dk-w2)" stroke="var(--dk-line)" stroke-width="1.500"/><path d="M181 12V${bot-2}H9" fill="none" stroke="var(--dk-w3)" stroke-width="2.500"/>
  <rect x="2" y="2" width="186" height="9" rx="3" fill="var(--dk-w1)" stroke="var(--dk-line)" stroke-width="1.500"/><path d="M7 12.800H183" stroke="var(--dk-w4)" stroke-width="2" opacity=".6"/>${plate}${g}${p.private?LOCK(95,top+8):''}</svg>`;
}
// Small: the same cabinet with every drawer, only without the details
function small(p,n,w,st,lab,over){
  const tiny=w<=56, W=tiny?48:100, rows=LAY[n], h=tiny?(rows.length>3?8.5:rows.length>2?10.5:rows.length>1?14:20):19, s=tiny?1.8:2;
  const top=tiny?9:13, bot=top+rows.length*h+2, H=bot+(tiny?5:6), x0=tiny?6.5:9, gap=tiny?2:4, iw=W-2*x0; let i=0,g='';
  rows.forEach((c,r)=>{const dw=(iw-gap*(c-1))/c;for(let j=0;j<c;j++){
    const x=x0+j*(dw+gap),y=top+r*h,dh=h-(tiny?2:4),cx=x+dw/2,cy=y+dh/2,a=Math.min(5,dw*.22),kd=st[i++]||'',last=over&&i===n;
    g+=`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(dw)}" height="${f1(dh)}" rx="${tiny?1.2:2}" fill="${last?'var(--dk-paper)':kd?`var(--dk-${kd})`:'var(--dk-w1)'}" stroke="var(--dk-${kd?'line':'w4'})" stroke-width="${tiny?1:1.4}"/>`
      +(last?`<text x="${f1(cx)}" y="${f1(cy)}" dy=".36em" text-anchor="middle" font-size="${f1(Math.min(12.4*W/w,tiny?16:20.5))}" font-weight="600" fill="#2b2118">${over}</text>`
      :kd==='stop'?`<path d="M${f1(cx-(tiny?1.8:2.8))} ${f1(cy-dh*.24)}V${f1(cy+dh*.24)}M${f1(cx+(tiny?1.8:2.8))} ${f1(cy-dh*.24)}V${f1(cy+dh*.24)}" stroke="#fff" stroke-width="${tiny?1.8:2.8}" stroke-linecap="round"/>`
      :`<path d="M${f1(cx-a)} ${f1(cy)}H${f1(cx+a)}" stroke="${kd?'#fff':'var(--dk-w4)'}" stroke-width="${tiny?1.8:3}" stroke-linecap="round"/>`);
  }});
  const fx=tiny?8:12, fw=tiny?6:10;
  return `<svg class="dk-box" width="${w}" height="${f1(w*H/W)}" viewBox="0 0 ${W} ${f1(H)}" ${lab}><path d="M${fx} ${bot}H${fx+fw}V${f1(H-1)}H${fx}ZM${W-fx-fw} ${bot}H${W-fx}V${f1(H-1)}H${W-fx-fw}Z" fill="var(--dk-w4)" stroke="var(--dk-line)" stroke-width="${s-.4}" stroke-linejoin="round"/><rect x="${tiny?3.5:4.5}" y="5" width="${W-(tiny?7:9)}" height="${f1(bot-4)}" rx="2.500" fill="var(--dk-w2)" stroke="var(--dk-line)" stroke-width="${s}"/><rect x="1.300" y="1.300" width="${W-2.6}" height="${tiny?5.5:7.5}" rx="2" fill="var(--dk-w1)" stroke="var(--dk-line)" stroke-width="${s}"/>${g}${p.private?LOCK(W/2,(top+bot)/2-3.5,tiny?.95:1.15):''}</svg>`;
}

/* ---------- Sessions: a small terminal window ---------- */
const MARK={claude:'<path d="M8 1C12.200 1 15 3.700 15 7.300S12.200 13.500 8 13.500L6.400 13.400L2.600 15.300L3.200 12.100C1.700 11 1 9.300 1 7.300C1 3.700 3.800 1 8 1Z" fill="#c8673f"/><path d="M4.200 8.300C5.200 5.800 6.800 5.800 8 7.400S10.800 9 11.800 6.500" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round"/>',
  codex:'<rect x="1" y="1" width="14" height="14" rx="3.500" fill="#4a5a78"/><path d="M6.500 5L3.700 8L6.500 11M9.500 5L12.300 8L9.500 11" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"/>'};
const other='<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/>';
const mark=(a,{size=16}={})=>`<svg class="dk-mark" width="${size}" height="${size}" viewBox="0 0 16 16" role="img" aria-label="${esc(agentName(a))}">${MARK[a]||other}</svg>`;
const badge=(a,x,y,z)=>MARK[a]?`<g transform="translate(${x} ${y}) scale(${z})"><g stroke="var(--bg)" stroke-width="4.500" stroke-linejoin="round" fill="var(--bg)">${a==='codex'?'<rect x="1" y="1" width="14" height="14" rx="3.500"/>':'<path d="M8 1C12.200 1 15 3.700 15 7.300S12.200 13.500 8 13.500L6.400 13.400L2.600 15.300L3.200 12.100C1.700 11 1 9.300 1 7.300C1 3.700 3.800 1 8 1Z"/>'}</g>${MARK[a]}</g>`:'';
// The sign of a state: clear without motion and without colour. 16 by 16; the same ones on a dark screen and in text
const GL={
 done:'<path d="M2.500 8.500L6.300 12.300L13.500 4" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
 run:'<path d="M4 2.500V13.500L13.500 8Z" fill="currentColor" stroke="currentColor" stroke-width="1.600" stroke-linejoin="round"/>',
 watch:'<path d="M1 8Q8 .4 15 8Q8 15.600 1 8Z" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/><circle cx="8" cy="8" r="2.500" fill="currentColor"/>',
 stop:'<path d="M4.800 2.800V13.200M11.200 2.800V13.200" fill="none" stroke="currentColor" stroke-width="3.800" stroke-linecap="round"/>',
 fresh:'<path d="M8 .5L9.800 6.200L15.500 8L9.800 9.800L8 15.500L6.200 9.800L.5 8L6.200 6.200Z" fill="currentColor"/>',
 unknown:'<path d="M4.700 5.500A3.300 3.300 0 1 1 9.600 8.300C8.400 9 8 9.500 8 10.700M8 14V14.100" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'};
const gl=(st,z=16)=>`<svg class="dk-gl" width="${z}" height="${z}" viewBox="0 0 16 16" aria-hidden="true">${GL[st]||''}</svg>`;
const SYM={done:'#6fcb8a',run:'#6cb3ff',fresh:'#6cb3ff',watch:'#f4eee0',unknown:'#c3c9d2',stop:'var(--bg)'};
// The screen has the sign of the state, at least about 14px; when it waits for you the whole screen is red
function session(s,{size=36}={}){
  const st=kindOf(s), v=`var(--${stVar(st)},var(--dk-bar))`, sm=size<32, stop=st==='stop', z=Math.min(sm?1.6:1.15,Math.max(1.05,14/(size*.4))), cx=sm?14:15.5, cy=sm?14.5:18.3;
  const bar=sm?'':`<path d="M1.500 9V5.500Q1.500 1.500 5.500 1.500H30.500Q34.500 1.500 34.500 5.500V9Z" fill="${v}"/><path d="M6 5.300H6.100M10 5.300H10.100M14 5.300H14.100" stroke="var(--dk-dot)" stroke-width="2.200" stroke-linecap="round"/>`;
  return `<svg class="dk-ses" width="${size}" height="${f1(size*32/40)}" viewBox="0 0 40 32" role="img" aria-label="${esc(agentName(s.agent)+' '+words.state[st])}"><rect x="1.500" y="1.500" width="33" height="26" rx="4" fill="${stop?'var(--stop)':'var(--dk-scr)'}"/>${bar}<g transform="translate(${cx} ${cy}) scale(${f1(z*10)/10}) translate(-8 -8)" style="color:${SYM[st]}"><g class="dk-sym dk-sym-${stop?'stop':st==='run'?'run':st==='watch'?'watch':'still'}">${GL[st]}</g></g><rect x="1.500" y="1.500" width="33" height="26" rx="4" fill="none" stroke="${sm&&st!=='done'&&st!=='unknown'?v:'var(--dk-tl)'}" stroke-width="${sm?2.4:1.8}"/>${sm?badge(s.agent,26,18.5,.8):badge(s.agent,24.5,17,.92)}</svg>`;
}
// Done and unknown: a pile each, two small terminals with a tick or a question mark
const pile=st=>`<svg class="dk-ses" width="44" height="35" viewBox="0 0 40 32" aria-hidden="true"><rect x="6.500" y="1.500" width="31" height="23" rx="3.500" fill="var(--dk-scr2)" stroke="var(--dk-tl)" stroke-width="1.600"/><rect x="1.500" y="6.500" width="32" height="24" rx="4" fill="var(--dk-scr)"/><path d="M1.500 13V10.500Q1.500 6.500 5.500 6.500H29.500Q33.500 6.500 33.500 10.500V13Z" fill="var(--${st==='done'?'done':'dk-bar'})"/><path d="M6 9.800H6.100M10 9.800H10.100M14 9.800H14.100" stroke="var(--dk-dot)" stroke-width="2.200" stroke-linecap="round"/><g transform="translate(17.500 21.700) translate(-8 -8)" style="color:${SYM[st]}">${GL[st]}</g><rect x="1.500" y="6.500" width="32" height="24" rx="4" fill="none" stroke="var(--dk-tl)" stroke-width="1.800"/></svg>`;

/* ---------- Parcels that run along a line, and plugs ---------- */
const mote=()=>`<g class="dk-mote" transform="translate(-8.800 -8.800) scale(.8)" stroke="#2b2a33" stroke-width="1.800" stroke-linejoin="round"><path d="M2 7L6 2.500H20L16 7Z" fill="#f7d9ad"/><path d="M16 7L20 2.500V15.500L16 20Z" fill="#b98247"/><path d="M2 7H16V20H2Z" fill="#e8b87c"/><path d="M7 7H11V12H7Z" fill="#1667c0" stroke-width="1.200"/></g>`;
const DIR={right:0,left:180,down:90,up:-90,'1':0,'-1':180};
// (x,y) is on the edge it goes into; the tip points to dir
const plug=(x,y,dir='right',z=1)=>`<g class="dk-plug" transform="translate(${f1(x)} ${f1(y)}) rotate(${DIR[dir]??0}) scale(${z})"><path class="dk-prong" d="M-6 -3.500H1M-6 3.500H1"/><path class="dk-solid" d="M-18 -3H-15Q-14 -7.500 -10 -7.500H-5V7.500H-10Q-14 7.500 -15 3H-18Z"/></g>`;

/* ================= The page for one bot ================= */
const others=(p,me)=>p.private?[]:(p.bots||[]).filter(x=>x!==me);

function render(root,ctx){
  const {RAW,D,P}=ctx, {counts,slots,isOpen}=ctx.h, free=P.bot===LOOSE, name=P.bot;
  const proj=n=>RAW.projects.find(p=>p.name===n);
  const es=D.view, locked=free?D.locked||[]:[];
  // At most three numbers in a row of the list: items waiting for the owner (amber), a session that needs him (red, two bars), works (blue, a play sign), and only those above zero
  const row=n=>{const c=counts(n),f=c.fresh,u=c.unseen,w=n===LOOSE?0:c.needs,lo=n===LOOSE;
    const q=(f?`<span class="tag"><u class="lg">${words.justStarted(f)}</u><u class="sm">${words.new(f)}</u></span>`:u?`<span class="new1">${words.new(u)}</span>`:'')+(w?`<span class="need">${words.waiting(w,'i')}</span>`:'')+(c.waiting?`<span class="v-stop0">${gl('stop',11)}${words.short(c.waiting)}</span>`:'')+(c.running?`<span class="on">${gl('run',11)}${words.short(c.running)}</span>`:'')+(lo?`<span class="cn">${words.sessions(c.total,'','i')}</span>`:'');
    const lab=[n,f||u?words.opened(f||u):'',w?words.decide(w):'',c.waiting?words.stopped(c.waiting):'',c.running?words.running(c.running):'',lo?words.sessions(c.total):''].filter(Boolean).join(words.comma);
    return `<button class="rb${f?' new':''}" style="--c:${botC(n)}" data-bot="${esc(n)}" data-key="b-${esc(n)}" aria-current="${n===name}" title="${esc(lab)}" aria-label="${esc(lab)}">${avatar(n,{size:32})}<span class="tw"><span class="n">${esc(n)}</span>${q?`<span class="r">${q}</span>`:''}</span></button>`};
  const looseN=D.loose.reduce((n,x)=>n+x.n,0);
  const rail=`<nav class="rail" aria-label="${words.pickBot}"><div class="rb me">${avatar(ME,{size:32})}<span class="tw"><span class="n">${esc(RAW.owner.name)}</span>${RAW.owner.needs_you_total?`<span class="r"><span class="need">${words.waiting(RAW.owner.needs_you_total,'i')}</span></span>`:''}</div>${D.chief.map(row).join('')}<div class="sep"></div>${D.best.B.map(row).join('')}<div class="sep"></div>${row(LOOSE)}${D.idle.length?`<div class="grp">${words.noProject}</div>`:''}${D.idle.map(row).join('')}<p class="note">${ctx.h.botsRunning()}</p></nav>`;

  const many=es.length>4, solo=es.length===1;
  const projs=es.map((e,pi)=>{
    const p=proj(e.p), k=name+'|'+e.p, list=e.list||[], done=e.done||[], oth=others(p,name), all=ctx.h.totalOf(e.p);
    const link=o=>`<button class="lk" data-bot="${esc(o)}" data-key="o-${esc(e.p+o)}">${esc(o)}</button>`;
    const leaf=s=>{const st=kindOf(s);return `<li class="lf v-${stVar(st)}${st==='fresh'?' fresh':''}" data-st="${st}"><button class="hit" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${session(s,{size:44})}<span class="tx"><span class="nm" title="${esc(ctx.h.tip(s))}">${esc(s.name)}</span><span class="by"><span class="kd">${esc(agentName(s.agent))}</span><span>${words.ago(s.hours)}</span></span></span><span class="st">${gl(st,14)}${words.state[st]}</span></button></li>`};
    const fold=(l,st,key)=>{if(!l.length)return '';const open=isOpen(key);return `<li class="lf fold" data-st="${st}"><button class="hit" data-old="${esc(key)}" data-key="old-${esc(key)}" aria-expanded="${open}">${pile(st)}<span class="tx"><span class="nm">${words.folded(words.state[st],l.length)}</span><span class="by">${l.length>1?`<span class="kd2">${words.latestOne}</span>`:''}${words.ago(Math.min(...l.map(s=>s.hours)))}</span></span><svg class="chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6L8 10L12 6" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg></button>${open?`<ul class="old">${l.map(s=>`<li><button data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${mark(s.agent,{size:14})}<span class="nm" title="${esc(ctx.h.tip(s))}">${esc(s.name)}</span><span class="ag">${words.ago(s.hours)}</span></button></li>`).join('')}</ul>`:''}</li>`};
    const leaves=list.map(leaf).join('')+fold(e.unknown||[],'unknown',k+'|unknown')+fold(done,'done',k)||(e.thin?'':`<li class="lone">${words.noSessions}</li>`), stop=list.some(s=>kindOf(s)==='stop');
    const also=oth.length?`<span>${words.also} ${oth.map(link).join(words.and)}</span>`:'';
    const meta=e.thin?`<span>${ctx.h.under(e)}</span>${many?'':also}`:many?`<span><span class="ws">${words.workspaces(p.workspaces)}${words.comma}</span>${words.manyMeta(e.n,all,free,'ws2')}</span>`:`<span>${words.workspaces(p.workspaces)}</span><span>${words.sessionsOf(e.n,all)}</span>${also}`;
    const faces=many&&oth.length?`<div class="faces">${oth.map(o=>`<button data-bot="${esc(o)}" data-key="o-${esc(e.p+o)}" title="${esc(o)}" aria-label="${esc(words.look(o))}">${avatar(o,{size:26})}</button>`).join('')}</div>`:'';
    return `<section class="pj${e.hot?' lit':''}${list.length?'':' calm'}${stop?' has-stop':''}${e.thin?' thin':''}" data-p="${esc(e.p)}" data-pi="${pi}"><div class="cb" title="${esc(ctx.h.why(e))}">${box(p,{w:many?132:solo?200:190,name:true,slots:slots(e.p,name),flat:many})}<div class="mt">${meta}</div></div><ul class="ls">${leaves}</ul>${faces}</section>`}).join('');

  const lit=es.some(e=>e.hot), work=es.some(e=>(e.list||[]).some(s=>kindOf(s)==='run'));
  const w=free?0:counts(name).needs, who=`<div class="hub${lit?' nudge':work?' work':''}" data-bot="${esc(name)}" style="--c:${botC(name)}">${avatar(name,{size:112})}<div class="id"><span class="nm">${esc(name)}</span>${free?`<span class="q">${words.sessions(looseN)}</span>`:w?`<span class="need">${words.waiting(w)}</span>`:''}</div></div>`;
  root.innerHTML=`<div class="dk"><div class="in${many?' many':''}${solo?' solo':''}${lit?' dim':''}${es.length?'':' bare'}" data-enter="${ctx.enter?1:''}" style="--c:${botC(name)}"><svg class="wires" aria-hidden="true"></svg>${rail}<div class="flow"><div class="cols"><h2>${icon('bot')}${words.bots}</h2><h2>${icon('workspace')}${words.projects}</h2><h2>${icon('session')}${words.agentSessions}</h2></div>${who}${es.length?`<div class="projs">${projs}</div>`:`<div class="nil"><b>${words.noProjectYet}</b><span>${words.willGrow}</span>${ctx.h.hang(name)}</div>`}${locked.map(e=>`<button class="priv" data-proj="${esc(e.p)}" data-key="p-${esc(e.p)}"><svg width="16" height="16" viewBox="-11 -11 22 26" aria-hidden="true">${LOCK(0,0)}</svg><b>${esc(e.p)}</b><span>${words.sessions(e.n)}</span></button>`).join('')}</div></div></div>`;
  // Pointing at a session or a cabinet: its line stays, the others fade
  const box0=root.querySelector('.in');
  box0.addEventListener('pointerover',ev=>{
    const lf=ev.target.closest('.lf'), cb=ev.target.closest('.cb'), pj=ev.target.closest('.pj'), on=!!(lf||cb)&&!box0.classList.contains('dim');
    box0.classList.toggle('hov',on); if(!on) return;
    const pi=pj.dataset.pi, i=lf?[...lf.parentNode.children].indexOf(lf):-1;
    box0.querySelectorAll('.cable').forEach(x=>{const c=x.dataset.c;x.classList.toggle('up',!c||c==='b'+pi||(lf?c===`s${pi}-${i}`||c==='t'+pi:c==='t'+pi||c.startsWith(`s${pi}-`)))});
  });
  box0.addEventListener('pointerleave',()=>box0.classList.remove('hov'));
}

// A branch from the upright line: along it, then a bend to level
function branch(x,y1,x2,y2,r){
  const dy=y2-y1; if(Math.abs(dy)<1) return `V${f1(y1)}H${f1(x2)}`;
  r=Math.min(r,Math.abs(dy)/2,Math.abs(x2-x)); const s=Math.sign(dy);
  return `V${f1(y2-s*r)}Q${f1(x)} ${f1(y2)} ${f1(x+r)} ${f1(y2)}H${f1(x2)}`;
}
function wires(root,ctx){
  const host=root.querySelector('.in'); if(!host) return;
  // Entrances start after measuring; when only the window got wider there are none
  const first=!host.dataset.done; host.dataset.done=1; host.classList.remove('enter','pop');
  draw(root,ctx,host);
  if(first){host.classList.add('pop');if(host.dataset.enter)host.classList.add('enter')}
}
// A name that is still too long for its plate after measuring is cut once more
const cutPlates=host=>host.querySelectorAll('.dk-nm').forEach(t=>{
  if(t.dataset.n)t.textContent=t.dataset.n;if(t.getComputedTextLength()<=158)return;t.dataset.n=t.textContent;
  const a=[...t.textContent.replace(/…$/,'')];do{a.pop();t.textContent=a.join('')+'…'}while(a.length>1&&t.getComputedTextLength()>146)});
function draw(root,ctx,host){
  cutPlates(host);
  const $=q=>host.querySelector(q), svg=$('.wires'), secs=[...host.querySelectorAll('.pj')], hub=$('.hub'), av=$('.hub .dk-av');
  const down=getComputedStyle($('.flow')).getPropertyValue('--down').trim()==='1', o=host.getBoundingClientRect();
  const at=el=>{const r=el.getBoundingClientRect();return{x:r.left-o.left,y:r.top-o.top,r:r.right-o.left,b:r.bottom-o.top,m:(r.top+r.bottom)/2-o.top,c:(r.left+r.right)/2-o.left}};
  const out=[],hot=[],ends=[],hotEnds=[],ride=[];
  // A cable = a dark sleeve, a core in the bot's colour, a highlight
  const cable=(d,w,{lit,stop,keep,id='',t=0}={})=>
    (lit||stop||keep?hot:out).push(`<g class="cable drw${lit?' lit':''}${stop?' stop':''}${keep?' keep':''}" data-c="${id}" style="--d:${t}s"><path class="o" d="${d}" stroke-width="${w+2.5}"/><path class="i" d="${d}" stroke-width="${w}"/>${w>4?`<path class="g" d="${d}" stroke-width="1.500" transform="translate(0 -${f1(w/4)})"/>`:''}</g>`);
  const end=(x,y,z,lit,dir,stop)=>(lit||stop?hotEnds:ends).push(`<g class="soft${stop?' stop':lit?' lit':''}">${plug(x,y,dir,z)}</g>`);
  hub.style.transform=''; secs.forEach(s=>s.querySelector('.ls').style.transform='');
  if(!secs.length){ // No project yet: a cable that is not plugged in
    const a=at(av), n=at($('.nil'));
    if(down){const x=a.c;cable(`M${f1(x)} ${f1(a.b-2)}V${f1(n.y-18)}`,8);end(x,n.y-4,1.2,0,'down')}
    else {const x=n.x-26;cable(`M${f1(a.r-2)} ${f1(a.m)}C${f1(a.r+34)} ${f1(a.m)} ${f1(a.r+22)} ${f1(a.m+26)} ${f1(a.r+52)} ${f1(a.m+26)}S${f1(x-46)} ${f1(a.m)} ${f1(x-18)} ${f1(a.m)}`,9);end(x+2,a.m,1.35)}
    return void(svg.innerHTML=out.join('')+ends.join(''));
  }
  const E=secs.map(s=>{const c=at(s.querySelector('.dk-box'));return{s,c,pi:s.dataset.pi,lit:s.classList.contains('lit'),keep:s.classList.contains('has-stop'),y:c.m}});
  if(!down){
    // A bot is level with the middle of its cabinets; sessions lower than their cabinet are level with it, so that the line is straight
    const a=at(av); let y=(E[0].y+E.at(-1).y)/2; const near=E.find(p=>Math.abs(p.y-y)<26); if(near) y=near.y;
    hub.style.transform=`translateY(${f1(y-a.m)}px)`;
    E.forEach(p=>{const l=p.s.querySelector('.ls'),b=at(l);if(b.b-b.y<=p.c.b-p.c.y+24) l.style.transform=`translateY(${f1(p.y-b.m)}px)`});
  }
  // Where a plug goes in: at the edge of a row with a ground, at the icon of a done one
  const tip=li=>{const b=at(li.querySelector('.dk-ses'));return{x:li.classList.contains('fold')?b.x:at(li).x,m:b.m}};
  const A=at(av), isStop=li=>li.dataset.st==='stop', runs=li=>li.dataset.st==='run'||li.classList.contains('fresh');
  const P1=E;
  P1.forEach(p=>{p.lis=[...p.s.querySelectorAll('.ls>.lf')]});
  if(!P1.length) return void(svg.innerHTML='');
  P1.filter(p=>!p.lis.length).forEach(p=>{const n=p.s.querySelector('.lone');if(down||!n)return;cable(`M${f1(p.c.r-3)} ${f1(p.y)}H${f1(at(n).x+2)}`,2.2,{id:'t'+p.pi,t:.18})});
  const big=!host.classList.contains('many'), isThin=p=>p.s.classList.contains('thin'), fat=P1.filter(p=>!isThin(p));
  // Only responsible: a thin line without a sleeve, and a smaller plug
  const slim=(p,d)=>{out.unshift(`<g class="cable drw" data-c="b${p.pi}"><path class="i" d="${d}" stroke-width="${ctx.h.THIN}"/></g>`);end(p.c.x+3,p.y,.45)};
  const rail=$('.rail'), cur=rail.querySelector('[aria-current=true]'); if(down&&cur) rail.scrollLeft=cur.offsetLeft-rail.clientWidth/2+52;
  if(down){
    const x=A.c, y0=A.b-2;
    const last=P1.at(-1), stop=fat.length>1?fat.at(-2).y:null;
    P1.filter(isThin).forEach(p=>slim(p,`M${f1(x)} ${f1(y0)}${branch(x,y0,p.c.x-4,p.y,12)}`));
    fat.forEach(p=>cable(`M${f1(x)} ${f1(y0)}${branch(x,y0,p.c.x-12,p.y,12)}`,p.lit?7:5,{lit:p.lit,keep:p.keep,id:'b'+p.pi}));
    if(stop) cable(`M${f1(x)} ${f1(y0)}V${f1(stop-14)}`,8);
    fat.forEach(p=>{end(p.c.x+3,p.y,.8,p.lit);
      const tx=p.c.x+20, ty=p.c.b-6;
      p.lis.forEach((li,i)=>{const b=tip(li),f=li.classList.contains('fresh'),d=branch(tx,ty,b.x-8,b.m,10);
        cable(`M${f1(tx)} ${f1(ty)}${d}`,f||isStop(li)?4.5:3,{lit:f,stop:isStop(li),id:`s${p.pi}-${i}`});end(b.x+2,b.m,f?.6:.45,f,'right',isStop(li));
        if(runs(li)) ride.push({f,d:`M${f1(x)} ${f1(y0)}${branch(x,y0,tx,p.y,12)}V${f1(ty)}${d}`})})});
  } else {
    const x0=A.r-2, y0=A.m, gapA=P1[0].c.x-x0, tx=x0+gapA*.46;
    P1.filter(isThin).forEach(p=>slim(p,`M${f1(x0)} ${f1(y0)}H${f1(tx)}${branch(tx,y0,p.c.x-4,p.y,14)}`));
    fat.forEach(p=>{if(!p.lit) cable(`M${f1(tx)} ${f1(y0)}${branch(tx,y0,p.c.x-12,p.y,14)}`,big?6:4.5,{keep:p.keep,id:'b'+p.pi,t:.08})});
    const ys=fat.map(p=>Math.abs(p.y-y0)<30?y0:p.y-Math.sign(p.y-y0)*26), lo=Math.min(y0,...ys), hi=Math.max(y0,...ys);
    if(hi-lo>1) cable(`M${f1(tx)} ${f1(lo)}V${f1(hi)}`,big?9:7,{t:.05});
    if(fat.length) cable(`M${f1(x0)} ${f1(y0)}H${f1(tx)}`,big?11:9);
    fat.forEach(p=>{
      if(p.lit) cable(`M${f1(x0)} ${f1(y0)}H${f1(tx)}${branch(tx,y0,p.c.x-12,p.y,14)}`,9,{lit:1,id:'b'+p.pi});
      end(p.c.x+4,p.y,big?.85:.7,p.lit);
      if(!p.lis.length) return;
      const ico=p.lis.map(tip), sx=p.c.r+(Math.min(...ico.map(b=>b.x))-p.c.r)*(big?.42:.62);
      p.lis.forEach((li,i)=>{const b=ico[i],f=li.classList.contains('fresh'),yy=Math.abs(b.m-p.y)<3?p.y:b.m,d=branch(sx,p.y,b.x-8,yy,10);
        cable(`M${f1(p.c.r-3)} ${f1(p.y)}H${f1(sx)}${d}`,f||isStop(li)?5:3.5,{lit:f,stop:isStop(li),id:`s${p.pi}-${i}`,t:.22});
        end(b.x+2,yy,f?.6:.45,f,'right',isStop(li));
        if(runs(li)) ride.push({f,d:`M${f1(x0)} ${f1(y0)}H${f1(tx)}${branch(tx,y0,p.c.x,p.y,14)}H${f1(sx)}${d}`});
      });
      cable(`M${f1(p.c.r-3)} ${f1(p.y)}H${f1(sx)}`,big?5:4,{id:'t'+p.pi,t:.18});
      (p.lit?hotEnds:ends).push(`<rect class="dk-solid soft${p.lit?' lit':''}" x="${f1(p.c.r-3)}" y="${f1(p.y-5)}" width="7" height="10" rx="2"/>`);
    });
  }
  svg.innerHTML=`<g class="cold">${out.join('')}${ends.join('')}</g>${hot.join('')}${hotEnds.join('')}`;
  // Parcels: with motion they run along the line, at most three; without, they stand on the way, so it still shows which line is busy
  const go=ctx.motion;
  (ride.some(r=>r.f)?ride.filter(r=>r.f):ride).slice(0,3).forEach((r,i)=>{
    if(go) return void ctx.travel(svg,r.d,r.f?{loop:false,dur:950,delay:150+i*160,color:'var(--run)'}:{loop:true,dur:3600,delay:i*1200,color:'var(--run)'});
    const g=document.createElementNS('http://www.w3.org/2000/svg','g'), m=document.createElementNS('http://www.w3.org/2000/svg','path');
    m.setAttribute('d',r.d); const q=m.getPointAtLength(m.getTotalLength()-(down?26:34)); g.setAttribute('transform',`translate(${f1(q.x)} ${f1(q.y)})`); g.innerHTML=mote(); svg.append(g);
  });
}

/* ---------- Styles ---------- */
const S='.th-workshop', M=`${S}[data-motion=on]`, L=`${S}[data-motion=on]:not([data-live="0"])`;
const css=`
${S}[data-mode=light]{
  --bg:#f7f8fa;--panel:#ffffff;--ink:#191c21;--muted:#59606b;--hair:#d9dde3;--hover:#eceff3;
  --run:#1667c0;--stop:#d1242f;--wait:#8a5200;--done:#2c7a45;--watch:#59606b;--err:#b3261e;
  --bot-4:#a64a7f;--bot-1:#465877;--bot-2:#7650b8;--bot-3:#10716b;--bot-main:#b1502a;--bot-5:#a8433c;--bot-6:#6a5596;--bot-7:#1d6e7a;--bot-none:#646c78;
  --dk-runs:#dbe9f8;--dk-stops:#fff0f0;--dk-run:#1667c0;--dk-stop:#d1242f;--dk-watchs:#e9ecf0;
  --dk-line:#2b2a33;--dk-w1:#f1c793;--dk-w2:#e2ad70;--dk-w3:#c4884a;--dk-w4:#a96f36;--dk-hole:#5a3a1e;--dk-paper:#fff6e3;--dk-pull:#d5dbe2;
  --dk-scr:#2b2a36;--dk-scr2:#c9ced6;--dk-scrt:#f4eee0;--dk-bar:#9aa3b0;--dk-tl:#2b2a33;--dk-dot:#ffffff;--dk-sky:#b4daf4;color-scheme:light}
${S}[data-mode=dark]{
  --bg:#16181c;--panel:#1b1e23;--ink:#eceef1;--muted:#a2a9b4;--hair:#353a42;--hover:#23262c;
  --run:#6cb3ff;--stop:#ff6b6b;--wait:#f3b94f;--done:#6fcb8a;--watch:#a2a9b4;--err:#ff8a80;
  --bot-4:#e08bbb;--bot-1:#93a9cd;--bot-2:#b698ee;--bot-3:#4dbcb2;--bot-main:#ec8c62;--bot-5:#ee8d84;--bot-6:#b8a3e0;--bot-7:#5fbccb;--bot-none:#a2a9b4;
  --dk-runs:#1c3247;--dk-stops:#3c1f23;--dk-run:#1667c0;--dk-stop:#d1242f;--dk-watchs:#282c33;
  --dk-line:#0b0c0f;--dk-w1:#d5a873;--dk-w2:#bd8b54;--dk-w3:#99693a;--dk-w4:#7d5329;--dk-hole:#2b1b0d;--dk-paper:#f3e8d2;--dk-pull:#b6bec9;
  --dk-scr:#0f1116;--dk-scr2:#3a414c;--dk-scrt:#efe8d8;--dk-bar:#7a8391;--dk-tl:#667080;--dk-dot:#1b1e23;--dk-sky:#a9cfe9;color-scheme:dark}

/* Parts: the sidebar and the page of all bots use them too */
${S} .dk-av{display:block;flex:none;width:var(--z);height:var(--z);border-radius:50%;overflow:hidden;background:var(--dk-sky);border:var(--b,2px) solid var(--c)}
${S} .dk-av.dk-plain{border:0;border-radius:0;background:none;overflow:visible}
${S} .dk-av>*{display:block;width:100%;height:100%}
${S} :is(.dk-box,.dk-ses,.dk-ico,.dk-mark,.dk-gl){display:block;flex:none}
${S} .dk-nm{font-family:-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-weight:600;font-size:var(--nf,var(--fs,14px));fill:#2b2118}
${S} .dk-solid{fill:var(--c,var(--bot-none));stroke:color-mix(in srgb,var(--c,var(--bot-none)) 58%,#14141c);stroke-width:1.5}
${S} .dk-prong{stroke:var(--muted);stroke-width:2;fill:none}

/* The page for one bot */
${S} .dk{container:dk/inline-size;color:var(--ink);font:14px/20px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-variant-numeric:tabular-nums}
${S} .dk *{box-sizing:border-box}
${S} .dk :is(h1,h2,p,ul){margin:0;padding:0}
${S} .dk ul{list-style:none}
${S} .dk button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer}
${S} .dk button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
${S} .dk .need{color:var(--wait);font-size:12px;line-height:16px;white-space:nowrap;font-weight:600}
${S} .dk .in{position:relative;display:grid;grid-template-columns:236px minmax(0,1fr);column-gap:20px;min-height:min(600px,calc(100vh - 146px))}
${S} .dk .wires{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:0}
${S} .dk .rail,${S} .dk .flow>*{position:relative;z-index:1}

${S} .dk .rail{border-right:1px solid var(--hair);padding-right:12px}
${S} .dk .rb{width:100%;height:46px;padding:0 6px;border-radius:8px;display:flex;align-items:center;gap:8px;position:relative}
${S} .dk button.rb:hover{background:var(--hover)}
${S} .dk .rb .tw{flex:1;min-width:0;display:block}
${S} .dk .rb .n{display:block;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${S} .dk .rb .r{display:flex;align-items:center;gap:0 9px;font-size:12px;line-height:16px;white-space:nowrap;color:var(--muted)}
${S} .dk .rb .r>span{display:inline-flex;align-items:center;gap:3px;flex:none}${S} .dk .rb i{font-style:normal;font-weight:400}
${S} .dk .rb .on{color:var(--run);font-weight:600}${S} .dk .v-stop0{color:var(--stop);font-weight:600}
${S} .dk .rb.new .need i,${S} .dk .tag .sm{display:none}${S} .dk .tag u{text-decoration:none}
${S} .dk .new1{border:1px solid var(--run);color:var(--run);line-height:14px;font-weight:600;padding:0 4px;border-radius:4px}
${S} .dk .tag{background:var(--run);color:var(--bg);font-size:12px;line-height:16px;font-weight:600;padding:0 6px;border-radius:4px;white-space:nowrap}
${S} .dk .rb[aria-current=true]{background:var(--panel);box-shadow:inset 0 0 0 2px var(--c);font-weight:600}
${S} .dk .sep{height:1px;background:var(--hair);margin:7px 0}
${S} .dk .grp,${S} .dk .note{font-size:12px;line-height:16px;color:var(--muted);padding:10px 6px 4px}
${S} .dk .note{padding-top:12px}

${S} .dk .flow{--down:0;display:grid;grid-template-columns:112px minmax(0,1fr);column-gap:72px;grid-template-rows:auto 1fr;min-width:0}
${S} .dk .cols{grid-column:1/-1;display:grid;grid-template-columns:112px 190px minmax(0,1fr);column-gap:72px;margin-bottom:12px}
${S} .dk .cols h2{display:flex;align-items:center;gap:8px;font-size:14px;line-height:24px;font-weight:600;white-space:nowrap}
${S} .dk .cols h2:first-child{justify-content:center}
${S} .dk .hub{align-self:center;justify-self:start;width:max-content;height:112px}
${S} .dk .hub .dk-av{--z:112px!important}
${S} .dk .id{position:absolute;top:120px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;white-space:nowrap}
${S} .dk .id .nm{font-size:16px;line-height:22px;font-weight:600}
${S} .dk .id .q{font-size:12px;line-height:16px;color:var(--muted)}
${S} .dk .projs{align-self:center;display:flex;flex-direction:column;gap:22px;min-width:0}
${S} .dk .pj{display:grid;grid-template-columns:190px minmax(0,1fr);column-gap:72px;align-items:center}
${S} .dk .cb .dk-box{width:100%;height:auto}
${S} .dk .mt{font-size:12px;line-height:18px;color:var(--muted);margin-top:4px;padding-left:4px}
${S} .dk .mt>span{display:block}
${S} .dk .mt .lk{display:inline-block;min-height:24px;line-height:24px;padding:0 4px;margin:-3px -4px}
${S} .dk .lk{color:var(--muted);white-space:nowrap;text-decoration:underline;text-decoration-color:var(--hair);text-underline-offset:4px;border-radius:3px}
${S} .dk .lk:hover{color:var(--ink);text-decoration-color:currentColor}
${S} .dk .ls{display:flex;flex-direction:column;gap:8px;min-width:0}
${S} .dk .lf{min-width:0;border-radius:10px}
${S} .dk .hit{display:flex;align-items:center;gap:12px;width:100%;height:54px;padding:0 12px 0 0;border-radius:10px}
${S} .dk .hit .tx{flex:1;min-width:0;display:flex;flex-direction:column}
${S} .dk .lf .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${S} .dk .hit .nm{font-size:15px;line-height:22px;font-weight:600}
${S} .dk .hit .by{display:flex;gap:10px;font-size:12px;line-height:16px;color:var(--muted);white-space:nowrap}
${S} .dk .hit .st{display:flex;align-items:center;gap:5px;font-size:13px;font-weight:600;white-space:nowrap;color:var(--v)}
${S} .dk .v-run{--v:var(--run);background:var(--dk-runs)}
${S} .dk .v-stop{--v:var(--stop);background:var(--dk-stops);box-shadow:inset 0 0 0 2px var(--stop)}
${S} .dk .v-watch{--v:var(--watch);background:var(--dk-watchs)}
${S} .dk .fresh{box-shadow:inset 0 0 0 2px var(--run)}
${S} .dk .hit>.dk-ses{margin-left:8px}
${S} .dk .hit:hover .nm{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
${S} .dk .fold .hit .by{gap:4px}
${S} .dk .fold .hit{height:48px;width:auto;padding-right:10px}
${S} .dk .fold .hit .nm{font-size:14px;line-height:20px;font-weight:500}
${S} .dk .calm .fold .hit{height:60px}
${S} .dk .calm .fold .dk-ses{width:52px;height:41.6px}
${S} .dk .calm .fold .hit .nm{font-size:16px;line-height:22px;font-weight:600}
${S} .dk .many .calm .fold .hit{height:46px}
${S} .dk .many .calm .fold .dk-ses{width:44px;height:35px}
${S} .dk .many .calm .fold .hit .nm{font-size:14px;line-height:20px;font-weight:500}
${S} .dk .chev{margin-left:4px;color:var(--muted);flex:none}
${S} .dk [aria-expanded=true] .chev{transform:rotate(180deg)}
${S} .dk .old{margin:2px 0 4px 64px;border-left:1px solid var(--hair);padding-left:8px}
${S} .dk .old button{display:flex;align-items:center;gap:8px;width:100%;height:28px;padding:0 6px;border-radius:6px;font-size:13px}
${S} .dk .old button:hover{background:var(--hover)}
${S} .dk .old .nm{flex:1;min-width:0}
${S} .dk .old .ag{font-size:12px;color:var(--muted);white-space:nowrap}
${S} .dk .priv{grid-column:1/-1;justify-self:start;display:inline-flex;align-items:center;gap:7px;min-height:24px;margin-top:6px;font-size:12px;line-height:18px;color:var(--muted)}
${S} .dk .priv b{color:var(--ink);font-weight:600}
${S} .dk .lone{font-size:13px;color:var(--muted)}

/* One project: larger shapes, with a level line in the middle */
${S} .dk .solo .flow{grid-template-columns:148px minmax(0,1fr);column-gap:54px}
${S} .dk .solo .cols{grid-template-columns:148px 224px minmax(0,1fr);column-gap:54px}
${S} .dk .solo .hub{height:148px}
${S} .dk .solo .hub .dk-av{--z:148px!important}
${S} .dk .solo .id{top:156px}
${S} .dk .solo .id .nm{font-size:18px;line-height:26px}
${S} .dk .solo .pj{grid-template-columns:224px minmax(0,1fr);column-gap:54px}
${S} .dk .solo .cb{position:relative}
${S} .dk .solo .cb .mt{position:absolute;top:100%;left:0;right:0;font-size:13px;line-height:20px}
/* No bot: many cabinets, each drawn flatter */
${S} .dk .many .projs{gap:3px}
${S} .dk .many .pj{grid-template-columns:132px minmax(0,1fr);column-gap:72px}
${S} .dk .many .cols{grid-template-columns:112px 132px minmax(0,1fr)}
${S} .dk .many .pj:has(.faces){grid-template-columns:132px minmax(0,1fr) 86px}
${S} .dk .many .mt{white-space:nowrap;margin-top:0;line-height:16px}
${S} .dk .many .ls{gap:2px}
${S} .dk .many .ws2{display:none}
${S} .dk .many .hit{height:46px}
${S} .dk .faces{display:flex;gap:4px;justify-content:flex-end;margin:0 0 16px -56px}
${S} .dk .faces button{border-radius:50%}
${S} .dk .many .lone{padding-left:8px}
/* No project at all */
${S} .dk .bare .flow{grid-template-columns:148px minmax(0,1fr);column-gap:190px;}
${S} .dk .bare .cols{grid-template-columns:148px 190px minmax(0,1fr);column-gap:110px}
${S} .dk .bare .hub{height:148px}
${S} .dk .bare .hub .dk-av{--z:148px!important}
${S} .dk .bare .id{top:156px}
${S} .dk .bare .id .nm{font-size:18px;line-height:26px}
${S} .dk .nil{align-self:center;display:flex;flex-direction:column;gap:2px;color:var(--muted);max-width:300px}
${S} .dk .nil b{color:var(--ink);font-size:16px;line-height:24px;font-weight:600}

/* Lines */
${S} .cable path{fill:none;stroke-linecap:round;stroke-linejoin:round}
${S} .cable .o{stroke:color-mix(in srgb,var(--c) 58%,#14141c)}
${S} .cable .i{stroke:var(--c)}
${S} .cable .g{stroke:#fff;opacity:.32}
${S} .wires .lit{--c:var(--run)}${S} .wires .stop{--c:var(--stop)}
${S} .dk .hov .cable:not(.up,.stop){opacity:.35}
/* Just started: the rest fades, words can still be read */
${S} :not(.settle)>.dk .dim .cold{opacity:.26}
${S} :not(.settle)>.dk .dim .lf:not(.fresh,.v-stop){background:none}
${S} :not(.settle)>.dk .dim .lf:not(.fresh,.v-stop) :is(.nm,.st,.by){color:var(--muted)}
${S} :not(.settle)>.dk .dim .lf:not(.fresh,.v-stop) svg,${S} :not(.settle)>.dk .dim .pj:not(.lit,.has-stop) .dk-box{opacity:.4}

/* Middle width (the sidebar is open): the left column has only pictures and names, the tree still goes from left to right */
@container dk (max-width:860px){
  ${S} .dk .in{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr;row-gap:10px;min-height:590px}
  ${S} .dk .rail{display:grid;grid-template-columns:repeat(5,minmax(104px,auto));justify-content:space-between;gap:2px 4px;overflow-x:auto;border-right:0;border-bottom:1px solid var(--hair);padding:0 0 8px}
  ${S} .dk .rb{height:40px;padding:0 5px;gap:7px;font-size:13px}
  ${S} .dk .rb .dk-av{--z:28px!important}
  ${S} .dk .rb .r{gap:0 6px}${S} .dk .tag .lg{display:none}${S} .dk .tag .sm{display:inline}
  ${S} .dk .rb .need:not(:last-child) i,${S} .dk .grp,${S} .dk .note,${S} .dk .sep{display:none}
  ${S} .dk .flow,${S} .dk .solo .flow{grid-template-columns:84px minmax(0,1fr);column-gap:46px}
  ${S} .dk .cols,${S} .dk .solo .cols{grid-template-columns:84px 144px minmax(0,1fr);column-gap:46px}
  ${S} .dk .cols svg{width:20px;height:20px}
  ${S} .dk .cols h2{gap:6px;font-size:13px}
  ${S} .dk .hub,${S} .dk .solo .hub,${S} .dk .bare .hub{height:84px}
  ${S} .dk .hub .dk-av,${S} .dk .solo .hub .dk-av,${S} .dk .bare .hub .dk-av{--z:84px!important}
  ${S} .dk .id,${S} .dk .solo .id,${S} .dk .bare .id{top:90px}
  ${S} .dk .id .nm,${S} .dk .solo .id .nm,${S} .dk .bare .id .nm{font-size:14px;line-height:20px}
  ${S} .dk .pj,${S} .dk .solo .pj{grid-template-columns:144px minmax(0,1fr);column-gap:46px}
  ${S} .dk .in:not(.many) .dk-nm{--nf:17px}
  ${S} .dk .hit{gap:8px;padding-right:8px}
  ${S} .dk .hit>.dk-ses{margin-left:6px;width:36px;height:29px}
  ${S} .dk .hit .nm{font-size:14px;line-height:20px}
  ${S} .dk .lf:not(.fold) .hit{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:0 8px;align-content:center;align-items:center}
  ${S} .dk .lf:not(.fold) .dk-ses{grid-row:1/3}
  ${S} .dk .lf:not(.fold) .tx{display:contents}
  ${S} .dk .lf:not(.fold) .hit .nm{grid-area:1/2/2/4}
  ${S} .dk .hit .st{grid-area:2/2;font-size:12px;line-height:16px;gap:4px}
  ${S} .dk .lf:not(.fold) .by{grid-area:2/3}
  ${S} .dk .kd{display:none}
  ${S} .dk .st .dk-gl{width:14px;height:14px}
  ${S} .dk .old{margin-left:0;padding-left:4px}
  ${S} .dk .old button{gap:6px;padding:0 4px}
  ${S} .dk .many .cols{grid-template-columns:84px 132px minmax(0,1fr)}
  ${S} .dk .many .pj{column-gap:46px}
  ${S} .dk .many .pj:has(.faces){grid-template-columns:132px minmax(0,1fr) 70px}
  ${S} .dk .many .pj:has(.faces) .ls{margin-right:-44px}
  ${S} .dk .many .ws{display:none}
  ${S} .dk .many .ws2{display:inline}
  ${S} .dk .many .cb .dk-box{width:112px}${S} .dk .many .hit,${S} .dk .many .calm .fold .hit{height:40px}${S} .dk .many .projs{gap:2px}
  ${S} .dk .faces{gap:0;margin-left:0}
  ${S} .dk .faces button+button{margin-left:-4px}
  ${S} .dk .bare .flow{padding-left:20px;column-gap:130px}
  ${S} .dk .bare .cols{grid-template-columns:84px 144px minmax(0,1fr);column-gap:46px}
}
@container dk (min-width:1180px){
  ${S} .dk .flow,${S} .dk .solo .flow{padding-left:48px;column-gap:100px}
  ${S} .dk .cols,${S} .dk .solo .cols,${S} .dk .pj,${S} .dk .solo .pj,${S} .dk .many .pj{column-gap:100px}
}
/* Phone: from top to bottom */
@container dk (max-width:559px){
  ${S} .dk .in{display:block;min-height:0}
  ${S} .dk .rail{display:flex;gap:4px;overflow-x:auto;border-right:0;border-bottom:1px solid var(--hair);padding:2px 2px 8px;margin-bottom:16px}
  ${S} .dk .rb{width:auto;min-width:104px;height:48px;flex:none}
  ${S} .dk .flow,${S} .dk .solo .flow,${S} .dk .bare .flow{--down:1;display:block;padding:0}
  ${S} .dk .cols{display:none}
  ${S} .dk .hub,${S} .dk .solo .hub,${S} .dk .bare .hub{height:72px;margin-bottom:20px;width:max-content}
  ${S} .dk .hub .dk-av,${S} .dk .solo .hub .dk-av,${S} .dk .bare .hub .dk-av{--z:72px!important}
  ${S} .dk .id,${S} .dk .solo .id,${S} .dk .bare .id{top:50%;left:84px;transform:translateY(-50%);align-items:flex-start}
  ${S} .dk .id .nm,${S} .dk .solo .id .nm,${S} .dk .bare .id .nm{font-size:18px;line-height:24px}
  ${S} .dk .projs,${S} .dk .many .projs{padding-left:66px;gap:22px}
  ${S} .dk .pj,${S} .dk .solo .pj,${S} .dk .many .pj{display:block}
  ${S} .dk .cb{display:grid;grid-template-columns:150px minmax(0,1fr);gap:10px;align-items:center;margin-bottom:8px}
  ${S} .dk .solo .cb .mt{position:static;font-size:12px;line-height:18px}
  ${S} .dk .many .mt{white-space:normal}
  ${S} .dk .thin .cb{display:flex;flex-wrap:wrap}${S} .dk .thin .cb .dk-box{width:150px}${S} .dk .thin .cb .mt{flex:1 1 9em}
  ${S} .dk .ls{padding-left:38px}
  ${S} .dk .mt .lk{min-height:44px;line-height:44px;margin:-10px -4px;padding:0 6px}
  ${S} .dk .old button,${S} .dk .priv{min-height:44px}${S} .dk .faces button{padding:9px}${S} .dk .faces button+button{margin-left:0}
  ${S} .dk .many .pj:has(.faces) .ls{margin-right:0}
  ${S} .dk .faces{margin:6px 0 0 38px}
  ${S} .dk .nil{padding:26px 0 0 20px}
}

/* Motion. What repeats uses only transform and opacity, and is only there when motion is on */
${M} .dk .cold,${M} .dk .cable{transition:opacity .25s ease-out}
${M} .dk .chev{transition:transform .2s ease-out}
${L} .dk-sym{transform-box:fill-box;transform-origin:center}
${L} .dk-sym-run{animation:dk-go 1.6s ease-in-out infinite}
${L} .dk-sym-stop{animation:dk-hey 1.6s ease-in-out infinite}
${L} .dk-sym-watch{animation:dk-look 4s ease-in-out infinite}
${L} .dk .work .dk-av{animation:dk-bob 2.6s ease-in-out infinite}
${M} .dk .nudge .dk-av{animation:dk-nudge .5s cubic-bezier(.16,1,.3,1)}
${M} .dk .pop .lf.fresh{animation:dk-pop .45s cubic-bezier(.3,1.5,.5,1) 1.02s backwards;transform-origin:18px 50%}
${M} .dk .enter .drw{animation:dk-in .18s ease-out backwards;animation-delay:var(--d,0s)}
${M} .dk .enter .soft{animation:dk-in .3s ease-out .3s backwards}
${M} .dk .enter .cb{animation:dk-slide .3s cubic-bezier(.16,1,.3,1) .15s backwards}
${M} .dk .enter .lf{animation:dk-slide .3s cubic-bezier(.16,1,.3,1) .3s backwards}
@keyframes dk-go{0%,100%{transform:translateX(-1.200px)}50%{transform:translateX(1.400px)}}
@keyframes dk-hey{0%,60%,100%{transform:none}75%{transform:scale(1.18)}}
@keyframes dk-look{0%,90%,100%{transform:none}95%{transform:scaleY(.15)}}
@keyframes dk-bob{50%{transform:translateY(-4px)}}
@keyframes dk-nudge{35%{transform:translateX(9px) rotate(5deg)}}
@keyframes dk-pop{from{opacity:0;transform:scale(.6)}}
@keyframes dk-in{from{opacity:0}}
@keyframes dk-slide{from{opacity:0;transform:translateX(-8px)}}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
@container dk (min-width:561px){${S}:lang(en) .dk .id{width:max-content;max-width:128px;white-space:normal;text-align:center}}
@container dk (min-width:861px) and (max-width:1010px){
  ${S}:lang(en) .dk .in{column-gap:12px}
  ${S}:lang(en) .dk .in:not(.solo,.bare) :is(.flow,.cols,.pj){column-gap:38px}
  ${S}:lang(en) .dk .hit .st .dk-gl{display:none}
}
@container dk (min-width:560px) and (max-width:860px){${S}:lang(en) .dk .rb .cn i{display:none}}
@media (max-width:380px){
  ${S}:lang(en) .dk .cb{grid-template-columns:minmax(0,1fr);gap:4px}${S}:lang(en) .dk .cb .mt{padding-left:38px}
  ${S}:lang(en) .dk .hit .st .dk-gl{display:none}${S}:lang(en) .dk .lf:not(.fold) .hit{column-gap:5px}${S}:lang(en) .dk .hit>.dk-ses{margin-left:2px}
  ${S}:lang(en) .dk .id{max-width:calc(100vw - 120px);white-space:normal}
}
`;
const drawing: ThemeParts = {id:'workshop',css,icon,avatar,box,session,mark,mote,lines:{trunk:9,branch:6,twig:3,radius:14,ends:(x,y,dir)=>plug(x,y,dir,.5)},single:{render,wires}};
export default drawing;
