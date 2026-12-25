// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The sea: a bot is an animal on a round stand, a project a submarine with a porthole for each workspace, a session a bubble. */
import type { ThemeParts } from '../drawing.ts'
import { agentName, avatarOf, botVar, esc, faceOf, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0);
const $=(s,r)=>r.querySelector(s), $$=(s,r)=>[...r.querySelectorAll(s)];
let uid=0;

/* ---------- Drawing ---------- */
const ink2=(d,fill,ink,w=9.8)=>`<path d="${d}" fill="${ink}" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" transform="translate(4.2 5.88)"/><path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const SKIN='#e9b893',HOOD='#3d4a54',HOODI='#20282e';
const EXTRA={
 diver:ink2('M92 530C96 452 160 418 270 418C380 418 444 452 448 530C448 546 440 552 424 552H116C100 552 92 546 92 530Z','#46545f',HOODI)
  +'<path d="M150 548C152 500 176 470 206 452M390 548C388 500 364 470 334 452" stroke="#e8edef" stroke-width="12" stroke-linecap="round" fill="none" opacity=".75"/>'
  +ink2('M270 96C376 96 436 170 436 272C436 378 366 444 270 444C174 444 104 378 104 272C104 170 164 96 270 96Z',HOOD,HOODI)
  +`<path d="M140 226C150 170 190 132 244 122" stroke="#71808b" stroke-width="16" stroke-linecap="round" fill="none"/>`
  +`<path d="M270 172C344 172 384 212 384 290C384 364 340 412 270 412C200 412 156 364 156 290C156 212 196 172 270 172Z" fill="${SKIN}" stroke="${HOODI}" stroke-width="7"/>`
  +`<path d="M190 368C214 396 246 400 278 398C322 396 352 372 372 336C364 384 324 408 270 408C234 408 208 394 190 368Z" fill="#c98f6b" opacity=".6"/>`
  +ink2('M124 236C126 212 142 202 166 202H376C400 202 414 212 416 236V292C414 320 398 332 374 332H328C302 332 296 306 270 306C244 306 238 332 212 332H166C142 332 126 320 124 292Z','#dfe7e9',HOODI)
  +'<path d="M146 240C148 228 156 224 170 224H370C386 224 392 228 394 240V288C392 302 384 310 370 310H334C314 310 304 284 270 284C236 284 226 310 206 310H170C156 310 148 302 146 288Z" fill="#a9d5dc" stroke="#20282e" stroke-width="6"/>'
  +'<path d="M168 246L196 238" stroke="#fff" stroke-width="12" stroke-linecap="round"/>'
  +'<path d="M246 366C258 378 282 378 294 366" stroke="#5d3b28" stroke-width="10" stroke-linecap="round" fill="none"/>'
  +'<path d="M452 330V150C452 128 478 128 478 150" stroke="#20282e" stroke-width="40" stroke-linecap="round" fill="none"/><path d="M452 330V150C452 128 478 128 478 150" stroke="#e8edef" stroke-width="22" stroke-linecap="round" fill="none"/><path d="M452 186V150C452 128 478 128 478 150" stroke="#d2503c" stroke-width="22" stroke-linecap="round" fill="none"/>',
 diverEyes:'<g><ellipse cx="212" cy="264" rx="17" ry="21" fill="#2b2320"/><circle cx="218" cy="256" r="6" fill="#fff"/></g><g><ellipse cx="328" cy="264" rx="17" ry="21" fill="#2b2320"/><circle cx="334" cy="256" r="6" fill="#fff"/></g>',
 shell:ink2('M476 470C430 520 330 536 232 520C116 500 44 420 52 314C60 196 156 112 270 116C376 120 452 196 452 296C452 330 446 356 438 378C470 400 492 436 476 470Z','#dcc9ab','#6c5945')
  +'<path d="M92 392C132 470 210 504 300 506C372 506 440 492 470 458C470 446 462 420 440 400C420 470 180 520 92 392Z" fill="#bda47f" opacity=".75"/>'
  +'<path d="M276 432C246 386 262 336 322 318C380 302 432 346 440 382C478 404 484 438 470 464C420 504 312 494 276 432Z" fill="#4a3b33" stroke="#6c5945" stroke-width="9.8" stroke-linejoin="round"/><path d="M300 428C330 470 410 480 456 456C420 500 318 488 300 428Z" fill="#7d6655"/>'
  +'<path d="M438 372C444 256 366 176 268 184C184 190 128 248 134 322C140 384 196 418 250 402" fill="none" stroke="#6c5945" stroke-width="9.8" stroke-linecap="round"/><path d="M362 300C352 256 306 234 262 246C222 258 202 292 214 324C222 346 246 354 262 340" fill="none" stroke="#6c5945" stroke-width="9.8" stroke-linecap="round"/>'
  +'<path d="M94 290C104 220 150 168 214 150" stroke="#f3e7cf" stroke-width="16" stroke-linecap="round" fill="none"/><path d="M172 300C176 264 204 236 240 224" stroke="#f3e7cf" stroke-width="11" stroke-linecap="round" fill="none"/>'
  +'<path d="M88 404L128 382M136 462L166 428M206 500L220 462M330 126L318 184M412 180L382 220" stroke="#a78c67" stroke-width="10" stroke-linecap="round"/>',
};
const ACT=['stop','fresh','run','watch'];
// A porthole for each workspace. With room they keep their order; without, those that wait or work come first
const cells=(p,slots,live)=>{
  const n=p.private?1:Math.max(1,p.workspaces||1), raw=p.private?[]:Array.isArray(slots)?slots:Array.isArray(live)?live:Array(+live||0).fill('run');
  const a=raw.map(x=>{const k=x&&typeof x==='object'?x.kind||x.state:x;return k==='stop'?'stop':k==='run'||k==='fresh'?'run':''}), top=[...a].sort((x,y)=>(y==='stop')-(x==='stop')||!!y-!!x), pick=(q,m)=>Array.from({length:m},(_,i)=>q[i]||'');
  return {n,at:m=>pick(m>=n&&a.length<=n?a:top,m)};
};
const KIND={claude:'<path d="M12 20.5C10.6 20.5 9.4 20 9 18.6C5.6 16.6 2.6 13 3 9.2C5 9 5.2 5.8 7.6 5.6C9 3.4 10.6 4 12 3C13.4 4 15 3.4 16.4 5.6C18.8 5.8 19 9 21 9.2C21.4 13 18.4 16.6 15 18.6C14.6 20 13.4 20.5 12 20.5Z" fill="var(--k1)"/><path d="M12 7V16.6M7.4 9.2L10.2 16.4M16.6 9.2L13.8 16.4" stroke="var(--kb)" stroke-width="1.7" stroke-linecap="round"/>',
 codex:'<path d="M2.6 12C5.4 6.6 11.6 5.2 16 10.2L21.4 6.4C20.6 10.4 20.6 13.6 21.4 17.6L16 13.8C11.6 18.8 5.4 17.4 2.6 12Z" fill="var(--k2)" stroke="var(--k2)" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7.6" cy="11" r="1.6" fill="var(--kb)"/><path d="M11.4 9.4Q12.8 12 11.4 14.6" stroke="var(--kb)" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
 other:'<circle cx="12" cy="12" r="9" fill="var(--k2)"/><path d="M12 7.500V16.500M7.500 12H16.500" stroke="var(--kb)" stroke-width="2" stroke-linecap="round"/>'};
const GLYPH={
 done:'<path class="sea-g" d="M13.6 20.4L18.2 25L27 15.2" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
 run:'<g class="sea-prop"><path class="sea-gf" d="M20 20C16.4 17.8 15.8 11.6 19.4 9.4C23.4 9.2 24.4 15.8 20 20ZM20 20C23.7 18 29.4 20.6 29.5 24.8C27.7 28.4 21.5 25.9 20 20ZM20 20C19.9 24.2 14.8 27.8 11.1 25.8C8.9 22.4 14.1 18.2 20 20Z"/><circle cx="20" cy="20" r="2.7" class="sea-hub"/></g>',
 watch:'<path class="sea-g" d="M9.8 20.4C13.6 14 26.4 14 30.2 20.4C26.4 26.6 13.6 26.6 9.8 20.4Z" fill="var(--eyew)" stroke-width="2.4" stroke-linejoin="round"/><g class="sea-look"><circle class="sea-gf" cx="20" cy="20.2" r="4"/><circle cx="21.4" cy="18.8" r="1.3" fill="#fff"/></g>',
 stop:'<g class="sea-hand"><path d="M14.1 20V14.6M17.7 18V11.6M21.4 18V11.6M25 19V13.8" stroke="var(--stop-ink)" stroke-width="2.9" stroke-linecap="round"/><path d="M12.7 18.5H26.4V22.6C26.4 27 23.8 29.4 20.2 29.4C16.6 29.4 15 27.8 13 24.4L9.7 20.6C8.8 19.2 10.6 17.7 12 18.9L13.4 20.4Z" fill="var(--stop-ink)"/></g>',
 unknown:'<path class="sea-g" d="M15.4 16.6A4.8 4.8 0 1 1 22 21Q20 22 20 24.2" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle class="sea-gf" cx="20" cy="29" r="1.9"/>',
 fresh:'<path d="M20 9.6C20.8 16 23.8 19.2 30.4 20C23.8 20.8 20.8 24 20 30.4C19.2 24 16.2 20.8 9.6 20C16.2 19.2 19.2 16 20 9.6Z" fill="#fff"/>'};
function port(cx,cy,r,sw,shut,on){
  const a=r*.62;
  if(on==='stop') return `<circle cx="${cx+.8}" cy="${cy+1.2}" r="${r+2.4}" fill="var(--hull-ink)"/><circle cx="${cx}" cy="${cy}" r="${r+1.6}" fill="var(--stop)" stroke="var(--hull-ink)" stroke-width="${sw*.72}"/><path d="M${cx-r*.34} ${cy-r*.5}V${cy+r*.5}M${cx+r*.34} ${cy-r*.5}V${cy+r*.5}" stroke="var(--stop-ink)" stroke-width="${r*.36}" stroke-linecap="round"/>`;
  return `<circle cx="${cx+.8}" cy="${cy+1.2}" r="${r+2.4}" fill="var(--hull-ink)"/><circle cx="${cx}" cy="${cy}" r="${r+1.6}" fill="var(--steel-hi)" stroke="var(--hull-ink)" stroke-width="${sw*.72}"/>`+(shut?`<circle cx="${cx}" cy="${cy}" r="${r-1}" fill="var(--steel-lo)"/><path d="M${cx-r*.7} ${cy-r*.4}H${cx+r*.7}M${cx-r*.8} ${cy+r*.2}H${cx+r*.8}" stroke="var(--hull-ink)" stroke-width="1.4" opacity=".5"/>`:
  `<circle cx="${cx}" cy="${cy}" r="${r-1.2}" fill="${on?'var(--lamp)':'var(--glass)'}"/><path d="M${cx-r*.8} ${cy+r*.18}A${r*.82} ${r*.82} 0 0 0 ${cx+r*.8} ${cy+r*.18}Q${cx} ${cy+r*.62} ${cx-r*.8} ${cy+r*.18}Z" fill="${on?'var(--lamp-lo)':'var(--glass-lo)'}"/><path d="M${cx-a} ${cy-r*.12}A${a} ${a} 0 0 1 ${cx-r*.08} ${cy-a}" fill="none" stroke="#fff" stroke-width="${Math.max(1.6,r*.2)}" stroke-linecap="round" opacity=".92"/>`);
}


/* ---------- Bots ---------- */
const tint=n=>`--c:var(${botVar(n)})`;
// The picture loses its blue ground and is drawn a little beyond its 128 box, or feet and tails would be cut; a bot without a picture is a circle with the first letter of its name
const animal=(n,size)=>{const a=avatarOf(n);return a.letter?`<circle cx="57" cy="92" r="58" fill="var(--c)"/><text x="57" y="92" dy=".36em" text-anchor="middle" font-size="${Math.round(Math.max(58,2100/size))}" font-weight="600" fill="var(--bg)">${esc(a.letter)}</text>`:`<image href="${faceOf(n,'wide')}" x="-64" y="-64" width="256" height="256"/>`};
const figure=(n,size=170)=>n===ME?`<g transform="translate(-14 -2) scale(.27)">${EXTRA.diver}${EXTRA.diverEyes}</g>`:n===LOOSE?`<g transform="translate(-14 8) scale(.27)">${EXTRA.shell}</g>`:animal(n,size);
// An uploaded picture is a full square: a porthole. The ring's own ground shows through a transparent one
const porthole=(n,cx,cy,r,sw)=>{const id='sea'+(++uid), q=r-sw/2+.5;return `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${q}"/></clipPath><circle class="sea-ring" cx="${cx}" cy="${cy}" r="${r}" stroke-width="${sw}"/><image href="${faceOf(n)}" x="${cx-q}" y="${cy-q}" width="${2*q}" height="${2*q}" clip-path="url(#${id})"/>`};
function avatar(n,{size=32}={}){
  const id='sea'+(++uid), sw=Math.max(1.7,Math.min(4.5,size*.052))*170/size;
  if(avatarOf(n)?.photo) return `<svg class="sea-av" style="${tint(n)}" width="${size}" height="${size}" viewBox="-28 -4 170 170" role="img" aria-label="${esc(n)}">${porthole(n,57,81,83-sw/2-1,sw)}</svg>`;
  return `<svg class="sea-av" style="${tint(n)}" width="${size}" height="${size}" viewBox="-28 -4 170 170" role="img" aria-label="${esc(n)}"><clipPath id="${id}"><path d="M-40 -20H160V81H${57+80-sw/2}A${80-sw/2} ${80-sw/2} 0 0 1 ${57-80+sw/2} 81H-40Z"/></clipPath><circle class="sea-ring" cx="57" cy="81" r="${83-sw/2-1}" stroke-width="${sw}"/><g clip-path="url(#${id})">${figure(n,size)}</g></svg>`;
}
// Some animals are drawn rather high: they move down, so that their feet are on the stand. A porthole stands there on its rim
const statue=(n,w)=>`<svg class="sea-av sea-statue" style="${tint(n)}" width="${w}" height="${Math.round(w*171/168)}" viewBox="-26 8 168 171" aria-hidden="true"><ellipse class="sea-floor" cx="57" cy="155" rx="80" ry="17" stroke-width="5"/><g class="sea-fig">${avatarOf(n)?.photo?porthole(n,57,84,70,5):`<g transform="translate(0 ${avatarOf(n)?.foot||0})">${figure(n)}</g>`}</g></svg>`;

/* ---------- Projects: submarines ---------- */
// Its natural size: more portholes make it longer; with one or two it still has a hull, and is not a ball
function dims(n){
  const m=Math.max(1,Math.min(n||1,10)), rows=m>4?2:1, cols=Math.ceil(m/rows), px=rows===2?28:35, H=rows===2?74:56, W=Math.max(rows===1&&m===1?98:112,cols*px+46);
  return {m,rows,cols,px,py:26,H,W,vw:W+24,vh:24+H+12,r:rows===2?9.2:m===1?15:11.5};
}
const naturalW=p=>dims(p.private?1:p.workspaces).vw;
function nameplate(name,vw,y,px){ // The plate at the lower edge of the hull: words in screen pixels, cut when there is no room
  const fs=12.5/px, room=vw*px-20; let t=String(name),w=0,o='';
  for(const ch of t){const c=ch.charCodeAt(0)>255?12.5:7.1; if(w+c>room){o=o.slice(0,-1)+'…';break} w+=c;o+=ch}
  const W=(w+14)/px, h=19/px;
  return `<rect x="${(vw-W)/2}" y="${y}" width="${W}" height="${h}" rx="${4/px}" fill="var(--steel-hi)" stroke="var(--hull-ink)" stroke-width="${1.3/px}"/><text x="${vw/2}" y="${y+13.6/px}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="var(--plate-ink)">${esc(o)}</text>`;
}
function box(project,{w=150,live=0,slots,name=false}={}){
  const p=project||{}, C=cells(p,slots,live), n=C.n, label=esc(p.name)+(p.private?'':words.comma+words.workspaces(n));
  if(w<64) return tiny(p,n,w,C,label);
  const all=dims(n), d=w<78&&all.m>6?dims(6):all, k=w/d.vw, sw=Math.max(1.5,Math.min(2.4,1.1+w*.0075))/k, lock=p.private, ink='var(--hull-ink)', id='sea'+(++uid);
  const lit=C.at(d.m), over=n>d.m; // No room for all: the last one has the total
  const x=12,y=24,{H,W,m,rows,cols,px,py,r}=d,R=H*.46,X=x+W,Y=y+H,cy=y+H/2,tx=x+W*(m===1?.36:.34);
  const body=`M${x+R} ${y}H${X-R}C${X-R*.3} ${y} ${X} ${y+R*.42} ${X} ${cy}C${X} ${Y-R*.34} ${X-R*.36} ${Y} ${X-R*1.02} ${Y}H${x+R*1.02}C${x+R*.36} ${Y} ${x} ${Y-R*.34} ${x} ${cy}C${x} ${y+R*.42} ${x+R*.3} ${y} ${x+R} ${y}Z`;
  const hull=lock?'var(--steel)':'var(--hull)', lo=lock?'var(--steel-lo)':'var(--hull-lo)', hi=lock?'var(--steel-hi)':'var(--hull-hi)';
  const S=(q,f,ww=sw)=>`<path d="${q}" fill="${f}" stroke="${ink}" stroke-width="${ww}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const pipe=`M${tx+9} ${y-6}V${y-17}Q${tx+9} ${y-20} ${tx+12} ${y-20}H${tx+18}`;
  let s='';
  for(const f of [x+W*.24,x+W*.76]) s+=S(`M${f-7} ${Y-6}L${f-9} ${Y+6}H${f+9}L${f+7} ${Y-6}Z`,'var(--steel-lo)')+S(`M${f-14} ${Y+6.5}H${f+14}`,'none',Math.min(5,sw*1.9));
  s+=S(`M${x+6} ${cy-13}H${x-5}Q${x-9} ${cy-13} ${x-9} ${cy-9}V${cy+9}Q${x-9} ${cy+13} ${x-5} ${cy+13}H${x+6}Z`,'var(--steel)')+S(`M${X-6} ${cy-13}H${X+5}Q${X+9} ${cy-13} ${X+9} ${cy-9}V${cy+9}Q${X+9} ${cy+13} ${X+5} ${cy+13}H${X-6}Z`,'var(--steel-lo)');
  s+=`<path d="${pipe}" fill="none" stroke="${ink}" stroke-width="${3+sw*1.7}" stroke-linecap="round" stroke-linejoin="round"/><path d="${pipe}" fill="none" stroke="var(--steel)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  s+=S(`M${tx-19} ${y+5}L${tx-15} ${y-7}Q${tx-14} ${y-10} ${tx-10} ${y-10}H${tx+12}Q${tx+15} ${y-10} ${tx+16} ${y-7}L${tx+20} ${y+5}Z`,lo)+S(`M${tx-11} ${y-10.5}Q${tx-10} ${y-15} ${tx-4} ${y-15}H${tx-1}Q${tx+4} ${y-15} ${tx+5} ${y-10.5}Z`,'var(--steel)');
  s+=`<path d="${body}" fill="${ink}" stroke="${ink}" stroke-width="${sw}" transform="translate(1.4 2)"/><path d="${body}" fill="${hull}"/><clipPath id="${id}"><path d="${body}"/></clipPath><g clip-path="url(#${id})"><path d="M${x-4} ${cy+H*.12}C${x+W*.2} ${cy+H*.36} ${x+W*.75} ${cy+H*.36} ${X+4} ${cy+H*.02}V${Y+6}H${x-4}Z" fill="${lo}"/><path d="M${x+R*.62} ${y-2}Q${x+R*.3} ${cy} ${x+R*.62} ${Y+2}M${X-R*.62} ${y-2}Q${X-R*.3} ${cy} ${X-R*.62} ${Y+2}" fill="none" stroke="${ink}" stroke-width="1.5" opacity=".5"/></g><path d="M${x+R*.36} ${y+H*.33}Q${x+R*.5} ${y+6.5} ${x+R*1.1} ${y+6}H${x+R*1.1+W*.18}" fill="none" stroke="${hi}" stroke-width="3.4" stroke-linecap="round"/><path d="${body}" fill="none" stroke="${ink}" stroke-width="${sw}"/>`;
  for(let i=0;i<m;i++){const row=rows===2&&i>=cols?1:0,inRow=row?m-cols:cols,j=row?i-cols:i,cx=x+W/2+(j-(inRow-1)/2)*px,yy=rows===2?cy+(row?py/2:-py/2):cy; if(!(lock&&m===1)) if(over&&n>9&&i===m-2) continue; s+=over&&i===m-1?`<text x="${n>9?cx-px/2:cx}" y="${yy+4.4/k}" text-anchor="middle" font-size="${12.3/k}" font-weight="600" fill="var(--plate-ink)">${n}</text>`:port(cx,yy,r,sw,lock,lit[i])}
  if(lock) s+=padlock(x+W/2,cy+1,1.35,sw);
  if(name) s+=nameplate(p.name,d.vw,Y-7/k,k);
  const vh=name?Math.max(d.vh,Y-7/k+20.5/k):d.vh;
  return `<svg class="sea-pod" viewBox="0 0 ${d.vw} ${vh}" width="${w}" height="${(vh*k).toFixed(1)}" data-cy="${(cy*k).toFixed(1)}" role="img" aria-label="${label}">${s}</svg>`;
}
const padlock=(cx,cy,k,sw)=>`<g transform="translate(${cx} ${cy}) scale(${k})"><path d="M-6 -2V-6.5A6 6 0 0 1 6 -6.5V-2" fill="none" stroke="var(--hull-ink)" stroke-width="6.2"/><path d="M-6 -2V-6.5A6 6 0 0 1 6 -6.5V-2" fill="none" stroke="var(--steel-hi)" stroke-width="2.4"/><rect x="-10" y="-3" width="20" height="15" rx="3.5" fill="var(--steel-hi)" stroke="var(--hull-ink)" stroke-width="${sw/k}"/><path d="M0 3V6.5" stroke="var(--hull-ink)" stroke-width="3" stroke-linecap="round"/></g>`;
// The small icon: at most three portholes, without feet and hatches, and line widths in screen pixels
function tiny(p,n,w,C,label){
  const lock=p.private, k=w/48, sw=(w<46?1.35:1.6)/k, ink='var(--hull-ink)', m=n>3?2:n, lit=C.at(m), dx=n>3?-6.4:0, hull=lock?'var(--steel)':'var(--hull)', r=3.6;
  const S=(q,f)=>`<path d="${q}" fill="${f}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`, id='sea'+(++uid);
  const body='M13 10H35C41.5 10 45.4 14.6 45.4 20.5C45.4 26.4 41.5 31 35 31H13C6.500 31 2.6 26.400 2.6 20.5C2.6 14.6 6.500 10 13 10Z';
  let s=S('M14 11L15.600 5.800H24.400L26 11Z',lock?'var(--steel-lo)':'var(--hull-lo)')+`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21.500 5.500V2H25.500" stroke="${ink}" stroke-width="${sw*2.1}"/><path d="M21.500 5V2H25.500" stroke="var(--steel)" stroke-width="${sw*.9}"/></g>`
   +`<path d="${body}" fill="${hull}"/><clipPath id="${id}"><path d="${body}"/></clipPath><path clip-path="url(#${id})" d="M0 24.500C14 29 34 29 48 23V34H0Z" fill="${lock?'var(--steel-lo)':'var(--hull-lo)'}"/>`+S(body,'none');
  if(lock) s+=padlock(24,20,.72,sw);
  else for(let i=0;i<m;i++){const cx=24+dx+(i-(m-1)/2)*11.4, on=lit[i], red=on==='stop'; s+=`<circle cx="${cx}" cy="20.500" r="${red?r+1.300:r+.7}" fill="${red?'var(--stop)':on?'var(--lamp)':'var(--glass)'}" stroke="${red?'var(--hull-ink)':'var(--steel-hi)'}" stroke-width="${(red?1:1.2)/k}"/>`+(red?`<path d="M${cx-1.500} 18.500V22.500M${cx+1.500} 18.500V22.500" stroke="var(--stop-ink)" stroke-width="1.700" stroke-linecap="round"/>`:`<circle cx="${cx-1.2}" cy="19.200" r="1.1" fill="#fff"/>`)}
  if(!lock&&n>3) s+=`<text x="${n>9?36:35.500}" y="${20.500+4.300/k}" text-anchor="middle" font-size="${12.3/k}" font-weight="600" fill="var(--plate-ink)">${n}</text>`;
  return `<svg class="sea-pod" viewBox="0 0 48 34" width="${w}" height="${(34*k).toFixed(1)}" data-cy="${(20.5*k).toFixed(1)}" role="img" aria-label="${label}">${s}</svg>`;
}

/* ---------- Sessions: bubbles ---------- */
const RAYS=`<g class="sea-rays">${[...Array(8)].map((_,i)=>`<path d="M20 -1V-4.6" transform="rotate(${i*45+22.5} 20 20)"/>`).join('')}</g>`;
function bubble(k,{size=36,agent}={}){
  // The small icon: the state is at least 12 pixels; when that is too small there is no agent's mark (it is still in the name for screen readers)
  const small=size<24, kind=agent; if(size<20) agent=null; const z=Math.max(agent?.94:1,Math.min(1.36,24/size)), sh=agent?(small?-1.500:-1.700):0;
  const badge=agent?`<g transform="translate(${small?32:31} ${small?32:31})"><circle class="sea-bd" r="${small?9:9.6}"/><g transform="scale(${small?.66:.68}) translate(-12 -12)">${KIND[agent]||KIND.other}</g></g>`:'';
  return `<svg class="sea-bub sea-${k}" viewBox="${agent?'1 1 40 40':'2 2 36 36'}" width="${size}" height="${size}" role="img" aria-label="${esc((kind?agentName(kind)+' ':'')+words.state[k])}">${k==='fresh'?RAYS:''}<g class="sea-shake"><circle class="sea-sk" cx="20" cy="20" r="16.4"/><path class="sea-hl" d="M8.4 17.4C9.400 12.6 12.600 9.200 17 8.200"/><g transform="translate(${20+sh} ${20+sh*.8}) scale(${z.toFixed(2)}) translate(-20 -20)">${GLYPH[k]}</g></g>${badge}</svg>`;
}
// Folded done ones: a few bubbles on top of each other
const cluster=(n,k='done',size=36)=>{const b=Math.min(2,n-1);return `<svg class="sea-bub sea-${k} sea-pile" viewBox="2 2 36 36" width="${size}" height="${size}" aria-hidden="true">${[2,1].filter(i=>i<=b).map(i=>`<circle class="sea-sk" cx="${20+i*5}" cy="20" r="${16.4-i*1.6}"/>`).join('')}<circle class="sea-sk" cx="20" cy="20" r="16.4"/><path class="sea-hl" d="M8.4 17.4C9.400 12.6 12.600 9.200 17 8.200"/>${GLYPH[k]}</svg>`};
const mark=(agent,{size=16}={})=>`<svg class="sea-mark" viewBox="0 0 24 24" width="${size}" height="${size}" role="img" aria-label="${esc(agentName(agent))}">${KIND[agent]||KIND.other}</svg>`;
// The bot icon of the column names is no bot in particular: a small jellyfish of our own
const jelly=size=>`<svg class="sea-ico" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true"><g stroke="var(--hull-ink)" stroke-width="${Math.max(1.8,54/size)}" stroke-linejoin="round" stroke-linecap="round"><path stroke="var(--jelly-leg)" d="M9 20C8 25 11 26 9.500 31M15 21C14 26 17 27 15.500 32.500M21 21C22 26 19 27 20.500 32.500M27 20C28 25 25 26 26.500 31" fill="none" stroke-width="${Math.max(2.6,72/size)}"/><path d="M4 19.500C4 10 9.500 3.500 18 3.500C26.500 3.500 32 10 32 19.500C32 22.500 28.500 23.500 25.500 21.800C23 24.400 20.200 24.200 18 22.200C15.800 24.200 13 24.400 10.500 21.800C7.500 23.500 4 22.500 4 19.500Z" fill="var(--jelly)"/></g><circle cx="13" cy="14.500" r="2" fill="var(--hull-ink)"/><circle cx="23" cy="14.500" r="2" fill="var(--hull-ink)"/></svg>`;
// "Session" in the legend: only the kind, without a state
const talk=size=>`<svg class="sea-ico" viewBox="2 2 36 36" width="${size}" height="${size}" aria-hidden="true"><g fill="none" stroke="var(--muted)" stroke-width="3" stroke-linecap="round"><circle cx="20" cy="20" r="16" fill="var(--panel)"/><path d="M13 17H27M13 24H22"/></g></svg>`;
const icon=(kind,{size=24}={})=>kind==='workspace'?box({name:words.project,workspaces:2},{w:size}):kind==='session'?talk(size):jelly(size);

/* ---------- One bot ---------- */
const PLAY='<svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true"><path d="M1 .8L8.400 5L1 9.200Z" fill="currentColor"/></svg>', BAR2='<svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true"><path d="M1.700 1V9M6.300 1V9" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>', LOCK='<svg class="sea-lk" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.800 7V5A3.200 3.200 0 0 1 11.200 5V7" fill="none" stroke="currentColor" stroke-width="1.700"/><rect x="2.800" y="7" width="10.400" height="7.200" rx="1.800" fill="currentColor"/></svg>';
const allOf=e=>[...new Set([...(e.list||[]),...(e.unknown||[]),...(e.done||[])])];
const isOpen=(ctx,k)=>ctx.h.isOpen(k);
const edgesOf=ctx=>{const {D,P}=ctx,i=p=>{const n=D.pOrder.indexOf(p);return n<0?99:n};return P.bot===LOOSE?D.loose:D.edges.filter(e=>e.b===P.bot).sort((a,b)=>i(a.p)-i(b.p))};
const mode=root=>{const w=root.clientWidth;return w>=860?'wide':w>=560?'mid':'slim'};
let last=null; const played=new Set(), launchKey=s=>s.id; // A start plays once

function render(root,ctx){
  const {RAW,D,P,h}=ctx, free=P.bot===LOOSE, b=free?{name:LOOSE,projects:[]}:RAW.bots.find(x=>x.name===P.bot), es=edgesOf(ctx), lay=es.length===1?'solo':es.length>3?'many':es.length?'few':'none';
  const M=mode(root), K=kindOf;
  const row=n=>{
    // Three numbers: items waiting for the owner (amber), a session that needs him (red, two bars), works (blue, a play sign), and only those above zero
    const me=n===ME, c=h.counts(n), f=c.fresh, nu=f?0:c.unseen, all=n===LOOSE?c.total:0;
    const st=[[nu,'on',words.new(nu),words.opened(nu)],[c.needs,'need',c.needs,words.decide(c.needs)],[c.waiting,'stop',BAR2+words.short(c.waiting),words.stopped(c.waiting)],[c.busy,'on',PLAY+words.short(c.busy),words.running(c.busy)],[all,'all',words.some(all),words.sessions(all)]].filter(y=>y[0]), say=[n,f&&words.state.fresh,...st.map(y=>y[3])].filter(Boolean).join(words.comma);
    const inner=`${avatar(n,{size:32})}<span class="sea-n" title="${esc(n)}">${esc(n)}</span><span class="sea-rt">${st.map(y=>`<span class="sea-${y[1]}" title="${y[3]}">${y[2]}</span>`).join('')}</span>`;
    return me?`<div class="sea-bot" style="${tint(n)}">${inner}</div>`:`<button class="sea-bot${f?' sea-hotrow':''}" aria-label="${esc(say)}" style="${tint(n)}" data-bot="${esc(n)}" data-key="b-${esc(n)}" aria-current="${n===P.bot}">${inner}</button>`};
  const rail=`<nav class="sea-rail" aria-label="${words.pickBot}">${row(ME)}${D.chief.map(row).join('')}<hr>${D.best.B.map(row).join('')}${row(LOOSE)}${D.idle.length?`<div class="sea-grp">${words.noProject}</div>`:''}${D.idle.map(row).join('')}</nav>`;

  const pj=e=>{
const p=RAW.projects.find(x=>x.name===e.p), all=allOf(e), of=q=>all.filter(s=>K(s)===q), live=ACT.flatMap(of), k=P.bot+'|'+e.p, others=p.private?[]:free?p.bots:p.bots.filter(x=>x!==P.bot);
    const nat=naturalW(p), w=Math.round(M==='slim'?Math.min(112,nat*.6):lay==='many'?Math.max(66,Math.min(92,nat*.44)):lay==='solo'?Math.min(M==='mid'?160:200,nat*1.4):Math.min(M==='mid'?150:190,nat*(M==='mid'?.74:.9)));
    const art=box(p,{w,slots:h.slots(p.name,P.bot)}), total=h.totalOf(e.p);
    const leaf=s=>{const q=K(s);return `<li class="sea-leaf${q==='fresh'?' sea-fresh':''}" data-k="${q}">${bubble(q,{size:36})}<div class="sea-tx"><button class="sea-name" title="${esc(h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(k+(s.id??s.name))}">${esc(s.name)}</button><div class="sea-sub"><b>${words.state[q]}</b><span>${words.ago(s.hours)}</span><span class="sea-kind">${mark(s.agent,{size:15})}${esc(agentName(s.agent))}</span></div></div></li>`};
    const fold=(a,k,q)=>{if(!a.length)return '';const open=isOpen(ctx,k);return `<li class="sea-leaf sea-fold" data-k="fold"><button class="sea-foldb" data-old="${esc(k)}" data-key="old-${esc(k)}" aria-expanded="${open}">${cluster(a.length,q)}<span class="sea-tx"><span class="sea-fn">${words.folded(words.state[q],a.length)}<svg class="sea-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.500L6 7.500L9 4.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="sea-sub">${a.length>1?words.latestOne+' ':''}${words.ago(Math.min(...a.map(s=>s.hours)))}</span></span></button></li>`
      +(open?a.map(s=>`<li class="sea-old"><button class="sea-name" title="${esc(h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(k+(s.id??s.name))}">${esc(s.name)}</button><span class="sea-sub">${mark(s.agent,{size:14})}${words.ago(s.hours)}</span></li>`).join(''):'')};
    const pal=o=>`<button class="sea-pal" title="${esc(words.alsoHere(o))}" aria-label="${esc(words.look(o))}" data-bot="${esc(o)}" data-key="o-${esc(e.p+o)}">${avatar(o,{size:lay==='solo'?30:lay==='many'?24:26})}${lay==='solo'?`<span>${esc(o)}</span>`:''}</button>`;
    return `<section class="sea-pj${of('fresh').length?' sea-lit':''}${of('stop').length?' sea-stuck':''}${e.thin?' sea-thin':''}" data-p="${esc(e.p)}" data-proj="${esc(e.p)}"><div class="sea-st">${art}<div class="sea-cap"${lay==='many'&&M!=='slim'?` style="margin-top:${(+/data-cy="([\d.]+)"/.exec(art)[1]-26).toFixed(1)}px"`:''}><div class="sea-nm"><span title="${esc(h.why(e))}">${esc(e.p)}</span>${lay==='solo'||lay==='many'&&free?'':others.map(pal).join('')}</div>${e.thin?`<div class="sea-mt">${h.under(e)}</div>`:lay==='many'&&free&&M!=='wide'?`<div class="sea-mt">${words.workspaces(p.workspaces)}${words.comma}${words.totalOnly(total)}</div>`:`<div class="sea-mt">${(lay==='many'&&free?words.looseOf:words.sessionsOf)(e.n,total)}</div><div class="sea-mt">${words.workspaces(p.workspaces)}</div>`}${lay==='solo'&&others.length?`<div class="sea-pals">${others.map(pal).join('')}<span class="sea-mt">${words.alsoIn}</span></div>`:''}</div></div><ul class="sea-list">${live.map(leaf).join('')+fold(of('unknown'),k+'|unknown','unknown')+fold(of('done'),k,'done')}</ul></section>`};

  // A private project stands apart from the tree: a lock, a name, a total
  const priv=(free?D.locked||[]:[]).map(e=>`<button class="sea-priv" data-proj="${esc(e.p)}" data-key="p-${esc(e.p)}">${LOCK}<b>${esc(e.p)}</b><span>${words.sessions(e.n)}</span></button>`).join('');
  const mine=es.flatMap(allOf), news=mine.filter(s=>K(s)==='fresh'), stopN=h.counts(P.bot).waiting;
  const need=b.needs_you, idleN=lay==='none'?`<section class="sea-empty"><svg viewBox="0 0 136 92" width="190" height="128" aria-hidden="true"><path d="M44 24L47 14H64L68 24M38 24H98C116 24 124 38 124 52C124 68 114 80 98 80H38C22 80 12 68 12 52C12 38 20 24 38 24Z"/><path d="M58 14V5H67"/><circle cx="52" cy="52" r="11"/><circle cx="84" cy="52" r="11"/></svg><p><b>${words.noProjectYet}</b>${words.willGrow}<br>${h.hang(b.name)}</p></section>`:'';
  const figW=M==='slim'?72:M==='mid'?(lay==='solo'?116:104):lay==='solo'||lay==='none'?184:148;
  const heads=lay==='none'?'':`<div class="sea-heads"><h2>${icon('bot',{size:24})}${words.bots}</h2><h2>${icon('workspace',{size:36})}${words.projects}</h2><h2>${icon('session',{size:24})}${words.agentSessions}</h2></div>`;
  const busy=es.some(e=>allOf(e).some(s=>K(s)==='run'));
  root.innerHTML=`<div class="sea-one${busy?' sea-busy':''}" data-lay="${lay}" data-m="${M}"><svg class="sea-wires" aria-hidden="true"></svg>${rail}<div class="sea-tree">${heads}<div class="sea-body"><div class="sea-root" data-bot="${esc(b.name)}" style="--w:${figW}px">${statue(b.name,figW)}<div class="sea-rn"><span class="sea-bn">${esc(b.name)}</span>${need?`<span class="sea-need">${words.waiting(need)}</span>`:''}${stopN?`<span class="sea-stop">${BAR2}${words.halted(stopN)}</span>`:''}</div></div><div class="sea-reef">${es.map(pj).join('')}${idleN}</div></div>${priv}</div></div>`;

  const one=root.firstChild, fresh=!!news.length, later=ctx.later, bar=$('.sea-rail',one), cur=$('[aria-current=true]',bar);
  if(!D.ses.some(s=>K(s)==='fresh')) played.clear();
  const first=news.some(s=>!played.has(launchKey(s))); news.forEach(s=>played.add(launchKey(s)));
  if(fresh) one.classList.add('sea-dim');
  if(ctx.motion){
    if(first){one.classList.add('sea-launch');later(()=>one.classList.remove('sea-launch'),1500)}
    else if(!fresh&&(ctx.enter??last!==P.bot)){one.classList.add('sea-enter');later(()=>one.classList.remove('sea-enter'),900)}
  }
  if(cur&&bar.scrollWidth>bar.clientWidth+1) bar.scrollLeft=last===P.bot&&root.dataset.seaRail?+root.dataset.seaRail:cur.offsetLeft-(bar.clientWidth-cur.offsetWidth)/2;
  root.dataset.seaRail=bar.scrollLeft; bar.addEventListener('scroll',()=>{root.dataset.seaRail=bar.scrollLeft},{passive:true});
  last=P.bot;
}

function elbow(x1,y1,tx,x2,y2,r){
  const dy=y2-y1; if(Math.abs(dy)<1.5) return `M${x1} ${y1}H${x2}`;
  r=Math.min(r,Math.abs(dy)/2,Math.abs(tx-x1),Math.abs(x2-tx)); const s=Math.sign(dy);
  return `M${x1} ${y1}H${tx-r}Q${tx} ${y1} ${tx} ${y1+s*r}V${y2-s*r}Q${tx} ${y2} ${tx+r} ${y2}H${x2}`;
}
const drop=(x,y1,x2,y2,r)=>`M${x} ${y1}V${y2-r}Q${x} ${y2} ${x+r} ${y2}H${x2}`;
const join=(a,b)=>a+b.replace(/^M([\d.-]+) ([\d.-]+)/,'L$1 $2');

function wires(root,ctx){
  const one=$('.sea-one',root); if(!one) return;
  if(one.dataset.m!==mode(root)) {last=ctx.P.bot;render(root,ctx);return wires(root,ctx)}
  const M=one.dataset.m, slim=M==='slim', svg=$('.sea-wires',one), reef=$('.sea-reef',one), hero=$('.sea-root',one), secs=$$('.sea-pj',one), es=edgesOf(ctx), h=ctx.h;
  // Measured only with offset, which running motion does not change
  const at=el=>{let x=0,y=0,e=el;while(e&&e!==one){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return{x,y,w:el.offsetWidth,h:el.offsetHeight,r:x+el.offsetWidth,m:y+el.offsetHeight/2}};
  const pods=secs.map(s=>{const pod=$('.sea-pod',s), st=$('.sea-st',s), list=$('.sea-list',s), cy=+pod.dataset.cy; return {s,st,list,cy,w:pod.width.baseVal.value,lis:$$('.sea-leaf',s)}});
  hero.style.marginTop=reef.style.marginTop='';
  for(const p of pods){p.st.style.marginTop=p.list.style.marginTop='';if(slim)continue;
    const d=p.cy-sum(p.lis,l=>l.offsetHeight)/2; (d>0?p.list:p.st).style.marginTop=Math.abs(d)+'px'}
  const fig=$('.sea-statue',hero), fw=fig.width.baseVal.value, fh=fig.height.baseVal.value, half=fh*.56;
  const where=()=>pods.map(p=>{const t=at(p.st);return{l:t.x+3,r:t.x+p.w-3,y:t.y+p.cy}});
  const A0=pods.length||1;
  if(!slim){
    // The tree is in the middle of its space, and the bot is level with the middle project
    const body=$('.sea-body',one), rail=$('.sea-rail',one), bt=at(body).y, room=(M==='wide'?Math.max(rail.offsetHeight,root.clientHeight-8):0)-bt, slack=Math.max(0,room-Math.max(reef.offsetHeight,hero.offsetHeight));
    reef.style.marginTop=Math.round(Math.min(slack*(A0===1?.4:.46),170))+'px';
  }
  let A=where(); const rt=at(hero);
  if(!A.length){ if(!slim){const em=at($('.sea-empty',one));hero.style.marginTop=Math.max(0,em.y+66-half-rt.y)+'px'} svg.innerHTML='';return }
  const c=tint(ctx.P.bot), L=lines, k=slim?.62:M==='mid'?.8:1, path=(d,w,cls)=>`<path class="sea-t ${cls}" style="${c}" d="${d}" stroke-width="${w}"/>`;
  let x0,y0,X;
  if(slim){x0=rt.x+fw/2;y0=rt.y+fh*.9}
  else{
    const mid=(A[0].y+A.at(-1).y)/2; y0=A.map(a=>a.y).sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid))[0]; if(Math.abs(y0-mid)>64) y0=mid;
    const lack=rt.y+half-y0; if(lack>0){reef.style.marginTop=parseFloat(reef.style.marginTop||0)+lack+'px';A=where();y0+=lack}
    hero.style.marginTop=y0-half-rt.y+'px'; x0=rt.x+rt.w/2; X=(rt.x+rt.w/2+fw/2+4+Math.min(...A.map(a=>a.l)))/2;
  }
  const cold=[],hot=[],red=[],runs=[],news=[];
  pods.forEach((p,i)=>{
    const a=A[i], lit=p.s.classList.contains('sea-lit'), T=slim?drop(x0,y0,a.l,a.y,14):elbow(x0,y0,X,a.l,a.y,L.radius), bed=lit?hot:cold;
    if(p.s.classList.contains('sea-thin')) return void cold.unshift(path(T,h.THIN,'sea-trunk'));
    bed.push(path(T,L.trunk*k,'sea-trunk'));
    if(!p.lis.length) return;
    const icon=l=>$('.sea-bub',l), lx=Math.min(...p.lis.map(l=>at(l).x)), J=lx-(M==='mid'?30:40), sx=a.l+22;
    // A single leaf has one unbroken line; only several make a fork. The line to done ones is drawn first, below the others
    const one1=!slim&&p.lis.length===1;
    if(!slim&&!one1) bed.push(path(`M${a.r} ${a.y}H${J+1}`,L.branch*k,'sea-branch'));
    for(const l of [...p.lis].reverse()){
      const t=at(l), y=t.y+t.h/2, kk=l.dataset.k, act=kk!=='fold', end=t.x+(icon(l)?3:-5), d=slim?drop(sx,a.y+p.cy*.7,end,y,10):one1?`M${a.r} ${a.y}H${end}`:elbow(J,a.y,J+14,end,y,12), full=join(T,slim||one1?d:join(`M${a.r} ${a.y}H${J}`,d));
      (kk==='fresh'?hot:cold).push(path(d,one1?(act?L.branch*k:3.4):(act?L.twig+1:L.twig)*(slim?.85:1),`sea-twig${act?' sea-act':''}${kk==='fresh'?' sea-nw':''}`));
      if(kk==='stop') red.push(path(full,3.6,'sea-red'));
      if(kk==='fresh') news.push(full);
      if(kk==='run') runs.push(full);
    }
  });
  if(!A.some(a=>Math.abs(a.y-y0)<1.5)&&!slim&&es.some(e=>!e.thin)) cold.push(path(`M${x0} ${y0}H${X-L.radius}`,L.trunk*k,'sea-trunk'));
  svg.innerHTML=`<g class="sea-cold">${cold.join('')}</g>${hot.join('')}${red.join('')}`;
  // At most three dots on the lines at a time; a start runs once, when first drawn
  if(ctx.motion&&ctx.travel){
    const go=one.classList.contains('sea-launch')?news.slice(0,3):[];
    go.forEach((d,i)=>ctx.travel(svg,d,{loop:false,dur:760,delay:160+i*120}));
    if(!one.classList.contains('sea-dim')) runs.slice(0,3-go.length).forEach((d,i)=>ctx.travel(svg,d,{loop:true,dur:3400+i*450,delay:-i*1150}));
  }
}
const mote=()=>'<g class="sea-mote"><circle r="7.600"/><circle class="sea-core" r="3.600"/></g>';
const lines={trunk:9,branch:5,twig:2.6,radius:18,ends:()=>''};
const css=`
.th-sea{
  --font-sea:-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;
  --sea-pop:cubic-bezier(.3,1.5,.5,1); --sea-out:cubic-bezier(.16,1,.3,1); --avatar-bg:transparent;
}
.th-sea[data-mode=light]{
  --bg:#f3f6f6; --panel:#fcfdfd; --ink:#14252d; --muted:#4f616a; --hair:#d0dadd; --hover:#e4ecee; --raise:#fcfdfd;
  --stop:#d1242f; --stop-ink:#ffffff; --run:#0f59b0; --wait:#8a5200; --done:#1f7a45; --watch:#475a64;
  --bot-4:#a3467f; --bot-1:#6550bd; --bot-2:#ad4636; --bot-3:#0c6e76; --bot-main:#8a5534; --bot-5:#a83f5c; --bot-6:#7e4a9c; --bot-7:#5a6826; --bot-none:#64767f;
  --hull:#9cc0c4; --hull-lo:#759fa6; --hull-hi:#e2f1f2; --hull-ink:#1c3943; --steel:#c3ced2; --steel-lo:#94a5ab; --steel-hi:#f3f7f8; --plate-ink:#14252d;
  --glass:#1c4656; --glass-lo:#316374; --lamp:#6fbcff; --lamp-lo:#d6edff; --jelly:#c9dcdf; --jelly-leg:#1c3943;
  --k1:#b5533a; --k2:#28536b; --kb:#fcfdfd; --gl:#ffffff; --eyew:#fcfdfd; --new-fill:#1462bd; --avatar-rim:0;
}
.th-sea[data-mode=dark]{
  --bg:#101a21; --panel:#18252e; --ink:#e8eff1; --muted:#a0b1b9; --hair:#2b3a44; --hover:#1b2932; --raise:#18252e;
  --stop:#ff6b6b; --stop-ink:#2a0a0c; --run:#6db4ff; --wait:#f0b44c; --done:#69c78c; --watch:#b4c3ca;
  --bot-4:#e08abd; --bot-1:#a797f5; --bot-2:#ee8f7e; --bot-3:#4dbac0; --bot-main:#d29a74; --bot-5:#ef94a5; --bot-6:#cf9bea; --bot-7:#b9c46a; --bot-none:#8fa1a9;
  --hull:#7fa5ab; --hull-lo:#5a828a; --hull-hi:#cfe5e7; --hull-ink:#081116; --steel:#a3b2b8; --steel-lo:#70838b; --steel-hi:#dce6e9; --plate-ink:#14252d;
  --glass:#12303d; --glass-lo:#28505f; --lamp:#7cc4ff; --lamp-lo:#e0f2ff; --jelly:#8fb0b6; --jelly-leg:#8fb0b6;
  --k1:#e08a6c; --k2:#8fc0da; --kb:#101a21; --gl:rgba(255,255,255,.45); --eyew:#18252e; --new-fill:#1462bd; --avatar-rim:1;
}
/* Parts: every view can use them */
.th-sea .sea-av,.th-sea .sea-pod,.th-sea .sea-bub,.th-sea .sea-mark,.th-sea .sea-ico{display:block;flex:none;overflow:visible}
.th-sea .sea-ring{fill:color-mix(in srgb,var(--c) 14%,var(--raise));stroke:var(--c)}
.th-sea .sea-floor{fill:color-mix(in srgb,var(--c) 20%,var(--bg));stroke:var(--c)}
.th-sea .sea-bub{--b:var(--muted)}
.th-sea .sea-sk{stroke:var(--b);stroke-width:2.6;fill:var(--raise)}
.th-sea .sea-hl{fill:none;stroke:var(--gl);stroke-width:2.2;stroke-linecap:round}
.th-sea .sea-g{stroke:var(--b)}.th-sea .sea-gf{fill:var(--b)}.th-sea .sea-hub{fill:var(--raise);stroke:var(--b);stroke-width:1.6}
.th-sea .sea-bd{fill:var(--raise)}
.th-sea .sea-done .sea-sk{stroke:color-mix(in srgb,var(--done) 58%,var(--bg))}.th-sea .sea-done .sea-g{stroke:var(--done)}
.th-sea .sea-run{--b:var(--run)}.th-sea .sea-run .sea-sk{fill:color-mix(in srgb,var(--run) 16%,var(--raise));stroke-width:3}
.th-sea .sea-watch{--b:var(--watch)}
.th-sea .sea-bub.sea-stop{--b:var(--stop)}.th-sea .sea-bub.sea-stop .sea-sk{fill:var(--stop)}
.th-sea .sea-bub.sea-fresh{--b:var(--run)}.th-sea .sea-bub.sea-fresh .sea-sk{fill:var(--new-fill)}
.th-sea .sea-bub:is(.sea-stop,.sea-fresh) .sea-hl{opacity:.55}
.th-sea .sea-rays path{stroke:var(--run);stroke-width:2.6;stroke-linecap:round}
.th-sea .sea-mote circle{fill:var(--raise);stroke:var(--run);stroke-width:2.4}
.th-sea .sea-mote .sea-core{fill:var(--run);stroke:none}
/* One screen */
.th-sea .sea-one{position:relative;display:grid;grid-template-columns:240px minmax(0,1fr);column-gap:16px;align-items:start;color:var(--ink);font:14px/20px var(--font-sea);font-variant-numeric:tabular-nums}
.th-sea .sea-one ul,.th-sea .sea-one h2,.th-sea .sea-one p{margin:0;padding:0;list-style:none}
.th-sea .sea-one button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer}
.th-sea .sea-one button:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:6px}
.th-sea .sea-wires{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:0}
.th-sea .sea-wires path{fill:none}
.th-sea .sea-rail,.th-sea .sea-tree{position:relative;z-index:1;min-width:0}
.th-sea .sea-tree{position:static}
.th-sea .sea-body{display:grid;grid-template-columns:176px minmax(0,1fr);column-gap:var(--cg);align-items:start}
.th-sea .sea-root,.th-sea .sea-st,.th-sea .sea-list,.th-sea .sea-empty{position:relative;z-index:1}
/* The choice of a bot */
.th-sea .sea-one .sea-bot{display:flex;align-items:center;gap:10px;width:100%;height:40px;padding:0 10px 0 8px;border-radius:8px}
.th-sea .sea-one button.sea-bot:hover{background:var(--hover)}
.th-sea .sea-one .sea-bot[aria-current=true]{background:color-mix(in srgb,var(--c) 13%,var(--bg));font-weight:600}
.th-sea .sea-n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.th-sea .sea-rt{margin-left:auto;flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:0 8px;max-width:78px;font-size:13px;line-height:17px;font-weight:600;white-space:nowrap}
.th-sea .sea-rt span{display:inline-flex;align-items:center;gap:3px}
.th-sea .sea-all{color:var(--muted);font-size:12px;font-weight:400}.th-sea .sea-need{color:var(--wait)}.th-sea .sea-on{color:var(--run)}.th-sea span.sea-stop{color:var(--stop)}
.th-sea .sea-one button.sea-hotrow{background:color-mix(in srgb,var(--run) 14%,var(--bg));font-weight:600}
.th-sea .sea-rail hr{border:0;border-top:1px solid var(--hair);margin:7px 10px}
.th-sea .sea-grp{font-size:12px;line-height:16px;color:var(--muted);padding:11px 10px 5px}
/* Column names */
.th-sea .sea-heads{display:grid;grid-template-columns:176px var(--st) minmax(0,1fr);height:40px;margin-bottom:12px;position:relative;z-index:1}
.th-sea .sea-heads h2{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;font-weight:600;white-space:nowrap}
.th-sea .sea-heads h2+h2{margin-left:var(--cg)}
.th-sea .sea-heads h2:last-child{margin-left:calc(var(--cg) + var(--gap) + 6px)}
.th-sea .sea-heads .sea-bub{width:24px;height:24px}
.th-sea .sea-one{--st:196px;--gap:84px;--cg:44px}
/* Bots */
.th-sea .sea-root{text-align:center}
.th-sea .sea-statue{margin:0 auto}
.th-sea .sea-fig{transform-box:view-box;transform-origin:83px 142px}
.th-sea .sea-rn{margin-top:8px;display:flex;flex-direction:column}
.th-sea .sea-bn{font-size:19px;line-height:26px;font-weight:600}
.th-sea .sea-rn :is(.sea-need,.sea-stop){font-size:13px;line-height:18px}.th-sea .sea-rn .sea-stop{font-weight:600}.th-sea .sea-rn svg{display:inline-block;margin-right:3px;vertical-align:-1px}
/* Projects */
.th-sea .sea-pj{display:grid;grid-template-columns:var(--st) minmax(0,1fr);column-gap:var(--gap);align-items:start}
.th-sea .sea-pj+.sea-pj{margin-top:24px}
.th-sea .sea-st{display:flex;flex-direction:column}
.th-sea .sea-cap{min-width:0;padding-left:2px}
.th-sea .sea-nm{display:flex;align-items:center;gap:4px;min-height:28px;margin-top:4px;font-size:16px;line-height:22px;font-weight:600;white-space:nowrap}
.th-sea .sea-nm>span{overflow:hidden;text-overflow:ellipsis;margin-right:4px}
.th-sea .sea-mt{font-size:12px;line-height:17px;color:var(--muted);white-space:nowrap}
.th-sea .sea-one .sea-pal{border-radius:15px;display:flex;align-items:center;gap:6px;flex:none}
.th-sea .sea-one .sea-pal:hover{background:var(--hover)}
/* Sessions */
.th-sea .sea-leaf{display:flex;align-items:center;gap:14px;min-height:54px;border-radius:27px 10px 10px 27px}
.th-sea .sea-tx{min-width:0;display:flex;flex-direction:column;align-items:flex-start;flex:1}
.th-sea .sea-one .sea-name{max-width:100%;min-height:24px;line-height:24px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;border-radius:4px}
.th-sea .sea-leaf .sea-name{font-weight:600}
.th-sea .sea-one .sea-name:hover{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.th-sea .sea-sub{display:flex;align-items:center;gap:10px;font-size:12px;line-height:17px;color:var(--muted);white-space:nowrap}
.th-sea .sea-sub b{font-weight:600;color:var(--ink)}
.th-sea .sea-leaf[data-k=run] b,.th-sea .sea-leaf[data-k=fresh] b{color:var(--run)}.th-sea .sea-leaf[data-k=stop] b{color:var(--stop)}
.th-sea .sea-kind{display:flex;align-items:center;gap:4px}
.th-sea .sea-one .sea-foldb{display:flex;align-items:center;gap:14px;min-height:46px;padding:0 14px 0 0;border-radius:23px 10px 10px 23px}
.th-sea .sea-one .sea-foldb:hover{background:var(--hover)}
.th-sea .sea-fn{font-size:15px;line-height:22px;display:flex;align-items:center;gap:6px}
.th-sea .sea-chev{color:var(--muted)}
.th-sea [aria-expanded=true] .sea-chev{transform:rotate(180deg)}
.th-sea .sea-old{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:30px;margin-left:17px;padding-left:31px;border-left:1px solid var(--hair)}
.th-sea .sea-one .sea-old .sea-name{font-size:14px;min-width:0}
.th-sea .sea-old .sea-sub{gap:6px;flex:none}
.th-sea .sea-one .sea-priv{position:relative;z-index:1;display:flex;align-items:center;gap:8px;width:fit-content;min-height:32px;margin:12px 0 0 calc(176px + var(--cg));font-size:13px;color:var(--muted);white-space:nowrap}
.th-sea .sea-priv b{font-weight:600;color:var(--ink)}
.th-sea .sea-one[data-m=mid] .sea-priv{margin-left:calc(112px + var(--cg));margin-top:6px}.th-sea .sea-one[data-m=slim] .sea-priv{margin-left:62px;min-height:44px}
/* Only one project: drawn large, with the names of the other bots too */
.th-sea [data-lay=solo],.th-sea [data-lay=none]{--st:204px;--gap:74px;--cg:44px}
.th-sea [data-lay=solo] .sea-nm{font-size:19px;line-height:26px}
.th-sea [data-lay=solo] .sea-name,.th-sea [data-lay=solo] .sea-fn{font-size:16px}
.th-sea .sea-pals{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;margin-top:10px;font-size:13px}
.th-sea [data-lay=solo] .sea-body,.th-sea [data-lay=none] .sea-body{grid-template-columns:196px minmax(0,1fr)}
.th-sea [data-lay=solo] .sea-heads{grid-template-columns:196px var(--st) minmax(0,1fr)}
/* Four projects or more: smaller submarines, with the name on the right */
.th-sea [data-lay=many]{--st:262px;--gap:52px}
.th-sea [data-lay=many] .sea-st{flex-direction:row;align-items:flex-start;gap:12px}
.th-sea [data-lay=many] .sea-pj+.sea-pj{margin-top:16px}
.th-sea [data-lay=many] .sea-nm{margin:0;font-size:15px;line-height:20px;min-height:20px;height:20px}
.th-sea [data-lay=many]:not([data-m=slim]) .sea-nm+.sea-mt{margin-top:11px}
.th-sea [data-lay=many] .sea-leaf{min-height:48px}
/* Wide: larger gaps, so that the tree is not squeezed to the left */
@media (min-width:1240px){.th-sea [data-m=wide]{--gap:150px;--cg:76px}.th-sea [data-m=wide][data-lay=many]{--gap:110px}}
/* No project yet */
.th-sea .sea-empty{display:flex;align-items:center;gap:22px}
.th-sea .sea-empty svg{flex:none;overflow:visible}
.th-sea .sea-empty path+path{fill:none}
.th-sea .sea-empty path,.th-sea .sea-empty circle{fill:color-mix(in srgb,var(--hair) 34%,var(--bg));stroke:var(--hair);stroke-width:2.4;stroke-linejoin:round;stroke-linecap:round}
.th-sea .sea-empty circle{fill:var(--bg)}
.th-sea .sea-empty p{color:var(--muted);max-width:13em;line-height:21px}
.th-sea .sea-empty b{display:block;color:var(--ink);font-size:16px;line-height:24px;font-weight:600}
/* Lines */
.th-sea .sea-t{stroke:var(--c);stroke-linejoin:round}
.th-sea .sea-twig{stroke:color-mix(in srgb,var(--c) 62%,var(--bg));stroke-linecap:round}
.th-sea .sea-twig.sea-act{stroke:var(--c)}
.th-sea .sea-wires .sea-red{stroke:var(--stop);stroke-linecap:round}
/* Just started: everything else fades for 8 s */
.th-sea:not(.settle) :not(.settle)>.sea-dim .sea-cold{opacity:.26}
.th-sea:not(.settle) :not(.settle)>.sea-dim .sea-leaf:not(.sea-fresh,[data-k=stop]) .sea-bub,.th-sea:not(.settle) :not(.settle)>.sea-dim .sea-leaf:not(.sea-fresh,[data-k=stop]) .sea-mark,.th-sea:not(.settle) :not(.settle)>.sea-dim .sea-pj:not(.sea-lit,.sea-stuck) .sea-pod{opacity:.34}
.th-sea:not(.settle) :not(.settle)>.sea-dim .sea-leaf:not(.sea-fresh,[data-k=stop]) :is(.sea-name,.sea-fn,b),.th-sea:not(.settle) :not(.settle)>.sea-dim .sea-pj:not(.sea-lit,.sea-stuck) .sea-nm{color:var(--muted)}
.th-sea .sea-leaf.sea-fresh{background:color-mix(in srgb,var(--run) 12%,var(--bg));align-self:flex-start;padding-right:18px;margin-block:2px;width:fit-content;max-width:100%}
/* Middle width (the sidebar is open): the list becomes two rows on top, the tree still goes from left to right */
.th-sea [data-m=mid],.th-sea [data-m=slim]{display:block;--st:156px;--gap:52px;--cg:36px}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-rail{display:flex;gap:4px;overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--hair) transparent;overscroll-behavior-x:contain;padding-bottom:7px;margin-bottom:7px;border-bottom:1px solid var(--hair)}
.th-sea :is([data-m=mid],[data-m=slim]) :is(.sea-rail hr,.sea-grp){display:none}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-bot{flex:none;display:grid;grid-template-columns:32px auto;grid-template-rows:18px 17px;align-content:center;justify-content:start;gap:0 7px;width:auto;min-width:104px;height:48px;padding:0 8px 0 4px}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-bot .sea-av{grid-row:1/3}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-n{font-size:13px;line-height:18px}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-n:has(+.sea-rt:empty){grid-row:1/3;align-self:center}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-rt{margin:0;max-width:none;flex-wrap:nowrap;justify-content:flex-start}
.th-sea :is([data-m=mid],[data-m=slim]) .sea-one button:focus-visible,.th-sea .sea-rail button:focus-visible{outline-offset:-2px}
.th-sea [data-m=mid] :is(.sea-body,.sea-heads){grid-template-columns:112px minmax(0,1fr)}
.th-sea [data-m=mid] .sea-heads{grid-template-columns:112px var(--st) minmax(0,1fr);column-gap:0;height:32px;margin-bottom:8px}
.th-sea [data-m=mid] .sea-bn{font-size:17px;line-height:24px}
.th-sea [data-m=mid] .sea-pj+.sea-pj{margin-top:12px}
.th-sea [data-m=mid] .sea-leaf{min-height:46px}
.th-sea [data-m=mid] .sea-sub{gap:8px}
.th-sea [data-m=mid][data-lay=solo]{--st:170px;--gap:54px}
.th-sea [data-m=mid][data-lay=many]{--st:232px;--gap:36px}
.th-sea [data-m=mid]:is([data-lay=solo],[data-lay=none]) .sea-body{margin-top:56px}
/* Phone: upright */
.th-sea [data-m=slim] :is(.sea-name,.sea-foldb,.sea-pal){min-height:44px}.th-sea [data-m=slim] .sea-pal{min-width:44px;justify-content:center}
.th-sea [data-m=slim] .sea-heads{display:none}
.th-sea [data-m=slim] .sea-body{display:block}
.th-sea [data-m=slim] .sea-root{display:flex;align-items:center;gap:14px;text-align:left}
.th-sea [data-m=slim] .sea-statue{margin:0}
.th-sea [data-m=slim] .sea-reef{padding-left:62px;margin-top:10px}
.th-sea [data-m=slim] .sea-pj{display:block}
.th-sea [data-m=slim] .sea-st{flex-direction:row;align-items:flex-start;gap:12px}
.th-sea [data-m=slim] .sea-nm{flex-wrap:wrap;margin-top:8px}
.th-sea [data-m=slim] .sea-mt{white-space:normal}.th-sea [data-m=slim][data-lay=many] .sea-nm{height:auto}
.th-sea [data-m=slim] .sea-list{padding-left:46px;margin-top:2px}
.th-sea [data-m=slim] .sea-empty{flex-direction:column;align-items:flex-start;gap:12px}
/* What repeats: only there when motion is on, and only transform and opacity */
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-run .sea-prop{transform-origin:20px 20px;animation:sea-spin 1.8s linear infinite}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-watch .sea-look{animation:sea-look 4s ease-in-out infinite}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-stop .sea-shake{transform-origin:20px 34px;animation:sea-wave 2.8s ease-in-out infinite}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-busy .sea-fig{animation:sea-bob 2.8s ease-in-out infinite}
@keyframes sea-spin{to{transform:rotate(360deg)}}
@keyframes sea-look{0%,20%,100%{transform:none}35%,55%{transform:translateX(-4px)}70%,90%{transform:translateX(4px)}}
@keyframes sea-wave{0%,60%,100%{transform:none}68%,84%{transform:rotate(-9deg)}76%,92%{transform:rotate(9deg)}}
@keyframes sea-bob{50%{transform:translateY(-4px)}}
/* Once: with another bot the lines come in within 180 ms */
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-enter .sea-t{animation:sea-show .18s ease-out both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-enter .sea-t.sea-branch{animation-delay:.1s}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-enter .sea-t:is(.sea-twig,.sea-red){animation-delay:.18s}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-enter .sea-fig{animation:sea-in .3s var(--sea-pop) both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-enter .sea-pj .sea-pod{animation:sea-in .28s var(--sea-pop) .14s both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-enter .sea-list .sea-bub{animation:sea-in .24s var(--sea-pop) .22s both}
@keyframes sea-show{from{opacity:0}}
@keyframes sea-in{from{transform:scale(.7);opacity:0}}
/* Once: a new session starts, and a light runs from the bot to the new bubble */
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-dim :is(.sea-cold,.sea-bub,.sea-pod){transition:opacity .3s}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-launch .sea-fig{animation:sea-nudge .42s ease-out both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-launch .sea-lit .sea-pod{animation:sea-hop .3s ease-out .44s both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-launch .sea-fresh{animation:sea-show .15s ease-out .84s both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-launch .sea-fresh .sea-bub{animation:sea-burst .4s var(--sea-pop) .86s both}
.th-sea:is([data-motion=on],[data-motion=on] *) .sea-launch .sea-nw{animation:sea-show .18s ease-out .56s both}
@keyframes sea-nudge{30%{transform:translate(9px,-3px) rotate(5deg)}65%{transform:translate(-2px,0)}}
@keyframes sea-hop{40%{transform:translateX(4px) scale(1.05)}}
@keyframes sea-burst{from{transform:scale(0);opacity:0}}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
@media (min-width:900px) and (max-width:1060px){.th-sea:lang(en) .sea-one[data-m=wide]{--gap:48px;--cg:30px}.th-sea:lang(en) [data-m=wide] .sea-kind{display:none}}
@media (max-width:350px){.th-sea:lang(en) .sea-kind{display:none}}
`;

const drawing: ThemeParts = {id:'sea',css,icon,avatar,box,session:(s,{size=28}={})=>bubble(kindOf(s),{size,agent:s.agent||'claude'}),mark,mote,lines,single:{render,wires}};
export default drawing;
