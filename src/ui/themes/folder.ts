// @ts-nocheck -- Untyped strings of HTML, checked in a browser by test/ui/drawings.test.ts.
/* The folders theme: a bot is a rounded square, a project a folder with papers in it, a session a bubble, and envelopes run on the lines. */
import type { ThemeParts } from '../drawing.ts'
import { agentName, botVar, cutNames, esc, faceOf, kindOf, LOOSE, ME } from '../parts.ts'
import { words } from '../words.ts'

const T = '.th-folder', ON = '.th-folder:is([data-motion=on],[data-motion=on] *)', DARK = '.th-folder[data-mode=dark]';
const botc = b => `--c:var(${botVar(b)})`;

/* ---------- Colours and styles ---------- */
const css = `
${T}[data-mode=light]{color-scheme:light;
  --bg:#f7f8fa;--panel:#ffffff;--ink:#191c21;--muted:#59606b;--hair:#d9dde3;--hover:#eceff3;
  --run:#1762b0;--run-t:#dfecfa;--wait:#8a5200;--wait-t:#fbeac6;--stop:#d1242f;--stop-t:#feeeee;--done:#24783a;--watch:#3f4855;--watch-t:#e6e9ee;--err:#b3261e;
  --paper:#ffffff;--line:#3b414b;--fo-mix:#1d2027;
  --bot-4:#a53f7c;--bot-1:#6e4cc4;--bot-2:#0b7780;--bot-3:#8b5743;--bot-main:#4a515c;--bot-5:#8f4f63;--bot-6:#5f5a9c;--bot-7:#2b6b52;--bot-none:#59606b}
${DARK}{color-scheme:dark;
  --bg:#16181c;--panel:#1e2126;--ink:#eceef1;--muted:#a2a9b4;--hair:#353a42;--hover:#23262c;
  --run:#74b8f8;--run-t:#1c3148;--wait:#f0b44c;--wait-t:#40311a;--stop:#ff6b6b;--stop-t:#452022;--done:#6fcf87;--watch:#c3c9d2;--watch-t:#2d3138;--err:#ff8f85;
  --paper:#eef0f3;--line:#c3c9d2;--fo-mix:#16181c;
  --bot-4:#ee93c4;--bot-1:#b39cf6;--bot-2:#5cc3cb;--bot-3:#d9a48d;--bot-main:#b3bac5;--bot-5:#dda2b4;--bot-6:#a9a6e6;--bot-7:#7cc7a4;--bot-none:#a2a9b4}

/* Part: a bot's picture */
${T} .fo-av{display:block;flex:none;box-sizing:border-box;overflow:hidden;border-radius:34%;background:color-mix(in srgb,var(--c) 20%,var(--paper));border:2px solid var(--c)}
${T} .fo-av :is(svg,img){display:block;width:100%;height:100%}
${T} .fo-av.none{background:transparent;border-color:var(--muted);color:var(--muted)}
/* Part: a folder */
${T} .fo-box{--fc:var(--c,var(--bot-none));--fo:color-mix(in srgb,var(--fc) 62%,var(--fo-mix));display:block;flex:none;overflow:visible}
${T} .fo-box :is(.bk,.sh,.ft){stroke:var(--fo);stroke-width:var(--sw,2);stroke-linejoin:round}
${T} .fo-box .bk{fill:color-mix(in srgb,var(--fc) 58%,var(--paper))}
${T} .fo-box .ft{fill:color-mix(in srgb,var(--fc) 30%,var(--paper))}
${T} .fo-box .sh{fill:var(--paper);stroke-width:calc(var(--sw,2)*.8)}
${T} .fo-box .sh.run{fill:var(--run)}
${T} .fo-box .sh.stop{fill:var(--stop)}
${T} .fo-box .ln.b{stroke:var(--bg);opacity:1}
${T} .fo-box .ln{fill:none;stroke:var(--fo);stroke-width:var(--sw,2);stroke-linecap:round}
${T} .fo-box .ln.w{stroke:var(--bg)}
${T} .fo-box .lk{fill:var(--fo)}
${T} .fo-box text{fill:var(--ink);font-weight:600;font-family:inherit}
${DARK} .fo-box{--fo:#1b1d22}
${DARK} .fo-box .bk{fill:color-mix(in srgb,var(--fc) 62%,#22252b)}
${DARK} .fo-box .ft{fill:color-mix(in srgb,var(--fc) 88%,#22252b)}
${DARK} .fo-box text{fill:#16181c}
/* Part: a bubble */
${T} .fo-ses{display:block;flex:none;overflow:visible}
${T} .fo-ses .bd{fill:var(--panel);stroke:var(--line);stroke-width:1.4;stroke-linejoin:round}
${T} .fo-ses .mk{fill:none;stroke:var(--line);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
${T} .fo-ses .dt{fill:var(--line)}
${T} .fo-ses{--gc:var(--muted);--gi:var(--bg)}
${T} .fo-ses:is([data-k=run],[data-k=fresh]){--gc:var(--run)}
${T} .fo-ses[data-k=stop]{--gc:var(--stop)}
${T} .fo-ses[data-k=watch]{--gc:var(--watch)}
${T} .fo-ses[data-k=done]{--gc:var(--done)}
${T} .fo-ses:is([data-k=run],[data-k=fresh],[data-k=stop]) .bd{fill:var(--gc);stroke:var(--gc)}
${T} .fo-ses:is([data-k=run],[data-k=fresh],[data-k=stop]) .mk{stroke:var(--bg)}
${T} .fo-ses:is([data-k=run],[data-k=fresh],[data-k=stop]) .dt{fill:var(--bg)}
${T} .fo-ses[data-k=watch] .bd{stroke:var(--watch);stroke-width:2.2}
${T} .fo-ses:is([data-k=done],[data-k=unknown]) :is(.bd,.mk){stroke:var(--muted)}
${T} .fo-ses:is([data-k=done],[data-k=unknown]) .dt{fill:var(--muted)}
${T} .fo-ses .bg0{fill:var(--gc);stroke:var(--bg)}
${T} .fo-ses .gl{fill:none;stroke:var(--gi);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
${T} .fo-ses .gl .so{fill:var(--gi)}
${T} .fo-ses.sm:is([data-k=done],[data-k=watch],[data-k=unknown]){--gi:var(--gc)}
${T} .fo-mark{display:inline-block;flex:none;vertical-align:middle;overflow:visible}
${T} .fo-mote .en{fill:var(--mote,var(--run));stroke:var(--bg);stroke-width:2}
${T} .fo-mote .fl{fill:none;stroke:var(--bg);stroke-width:1.5}
${T} .fo-ic{display:block;flex:none;overflow:visible}

/* The whole page */
${T} .fo-one{--hv:124px;--fw:132px;--fdw:190px;--ga:clamp(52px,7cqw,104px);--gb:clamp(48px,6cqw,88px);--ib:40px;
  position:relative;color:var(--ink);font-size:14px;line-height:20px;font-variant-numeric:tabular-nums}
${T} .fo-one[data-n=one]{--hv:156px;--fw:196px;--fdw:216px;--ib:46px}
${T} .fo-one[data-n=many]{--hv:112px;--fw:72px;--fdw:250px}
${T} .fo-wr{container-type:inline-size}
${T} .fo-one *{box-sizing:border-box}
${T} .fo-one :is(h2,p,ul){margin:0;padding:0;list-style:none}
${T} .fo-one button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;text-align:left;cursor:pointer}
${T} .fo-one button:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:6px}
${T} .fo-one>svg.wire{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
${T} .fo-one>svg.wire path{fill:none}
${T} .fo-g{position:relative;display:grid;grid-template-columns:224px minmax(20px,28px) var(--hv) var(--ga) minmax(0,1fr);grid-template-rows:36px auto}
${T} .fo-rail{grid-column:1;grid-row:1/3;align-self:start}
${T} .fo-hd{display:flex;align-items:center;gap:8px;height:24px;font-weight:600;white-space:nowrap}
${T} .fo-hd.a{grid-column:3;grid-row:1}
${T} .fo-hd.p{grid-column:5;grid-row:1;display:grid;grid-template-columns:var(--fdw) var(--gb) minmax(0,1fr);gap:0}
${T} .fo-hd .c{grid-column:3}
${T} .fo-hero{grid-column:3;grid-row:2;align-self:start;width:var(--hv)}
${T} .fo-hero .fo-av{width:var(--hv)!important;height:var(--hv)!important;border-width:4px}
${T} .fo-hero .who{margin:8px -40px 0;text-align:center}
${T} .fo-hero .who b{display:block;font-size:20px;line-height:26px;font-weight:600}
${T} .fo-need{color:var(--wait);font-size:12px;line-height:18px;white-space:nowrap}
${T} .fo-forest{grid-column:5;grid-row:2;min-width:0;align-self:start}

/* The list of bots */
${T} .fo-rail .duo{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:12px}
${T} .fo-rb{position:relative;display:flex;align-items:center;gap:8px;width:100%;height:42px;padding:0 6px!important;border-radius:8px}
${T} .duo .fo-rb{height:50px;gap:6px;background:var(--hover)}
${T} .fo-rb .tx{display:flex;flex:1;min-width:0;align-items:center;justify-content:space-between;gap:6px}
${T} .duo .tx{display:block}
${T} .fo-rb .n{line-height:17px;min-width:0}
${T} .fo-rb .n.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${T} .duo .n{display:block;font-weight:600}
${T} .fo-rb .s{display:flex;align-items:center;gap:7px;flex:none;font-size:12px;line-height:16px;white-space:nowrap;color:var(--muted);font-weight:600}
${T} .fo-rb .s i{font-style:normal;display:inline-flex;align-items:center;gap:3px}
${T} .fo-rb .s svg{width:9px;height:10px;flex:none;overflow:visible}
${T} .fo-rb .s .need{min-width:18px;justify-content:center;padding:0 5px;border-radius:8px;color:var(--wait);background:var(--wait-t)}
${T} .fo-rb .s .stop{color:var(--stop)}
${T} .fo-rb .s .run{color:var(--run)}
${T} .fo-rb .s .new{padding:0 5px;border-radius:5px;background:var(--run);color:var(--bg)}
${T} .fo-rb .s .all{font-weight:400}
${T} button.fo-rb:hover{background:var(--hover)}
${T} .fo-rb[aria-current=true]{background:color-mix(in srgb,var(--c) 14%,var(--bg))!important;font-weight:600}
${T} .fo-rb.fresh{background:var(--run-t)!important}
${T} .fo-rb.fresh .fo-av{border-color:var(--run)}
${T} .fo-grp{padding:12px 6px 4px;font-size:12px;line-height:16px;color:var(--muted)}

/* Projects */
${T} .fo-pj{display:grid;grid-template-columns:var(--fdw) var(--gb) minmax(0,1fr)}
${T} .fo-pj+.fo-pj{margin-top:14px}
${T} [data-n=many] .fo-pj+.fo-pj,${T} [data-n=few] .fo-pj:has([aria-expanded=true])~.fo-pj,${T} [data-n=few] .fo-pj:has(~.fo-pj [aria-expanded=true])+.fo-pj{margin-top:2px}
${T} [data-n=many] .fo-pj+.fo-pj{margin-top:8px}
${T} .fo-pj .fo-box{width:var(--fw)!important;height:auto!important}
${T} .fo-pj h2{font-size:16px;line-height:22px;font-weight:600;overflow-wrap:anywhere}
${T} [data-n=one] .fo-pj h2{font-size:20px;line-height:28px}
${T} .fo-pj .tx{padding:4px 0 0 3px;min-width:0}
${T} .fo-pj p{font-size:12px;line-height:17px;color:var(--muted)}
${T} .fo-pj.thin .tx p{width:max-content;max-width:15em}
${T} .fo-pj p b{color:var(--ink);font-weight:600}
${T} [data-n=many] .fd{display:flex;gap:14px;align-items:center}
${T} [data-n=many] .fo-pj .tx{padding:2px 0 0}
${T} .fo-pj p button.fo-lk{display:inline-block;min-height:24px;line-height:24px;padding:0 4px;margin:-3px -4px}
${T} .fo-lk{color:var(--muted);text-decoration:underline;text-decoration-color:var(--hair);text-decoration-thickness:1px;text-underline-offset:4px;white-space:nowrap}
${T} .fo-lk:hover{color:var(--ink);text-decoration-color:currentColor}
${T} .fo-pj p button.fo-lk{text-decoration:underline;text-decoration-color:var(--hair)}

/* Leaves */
${T} .fo-ls{grid-column:3;min-width:0;align-self:start}
${T} .fo-lf{display:grid;grid-template-columns:var(--ib) minmax(0,1fr);column-gap:10px;align-items:center;min-height:50px}
${T} [data-n=one] .fo-lf{min-height:60px}
${T} .fo-lf .fo-ses{width:var(--ib)!important;height:auto!important;position:relative;top:3px}
${T} .fo-lf .nm{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;line-height:22px;font-weight:600}
${T} [data-n=one] .fo-lf .nm{font-size:16px}
${T} .fo-lf button.nm{min-height:24px;padding:0 5px;margin-left:-5px;border-radius:6px}
${T} .fo-lf:hover button.nm{background:var(--hover)}
${T} .fo-lf .mt{display:flex;align-items:center;gap:8px;font-size:12px;line-height:20px;color:var(--muted);white-space:nowrap}
${T} .fo-st{display:inline-flex;align-items:center;padding:0 6px;border-radius:6px;font-weight:600}
${T} [data-k=run]>.tx .fo-st{color:var(--run);background:var(--run-t)}
${T} [data-k=fresh]>.tx .fo-st{color:var(--bg);background:var(--run)}
${T} [data-k=stop]>.tx .fo-st{color:var(--stop);background:var(--stop-t)}
${T} [data-k=watch]>.tx .fo-st{color:var(--watch);background:var(--watch-t)}
${T} .fo-lf.pile .nm{font-weight:400;display:inline-flex;align-items:center;gap:6px}
${T} .fo-lf{position:relative}${T} .fo-lf button.nm::after{content:"";position:absolute;inset:0;border-radius:8px}
${T} .fo-lf.pile .nm svg{width:10px;height:10px;fill:none;stroke:var(--muted);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
${T} .fo-lf.pile .nm[aria-expanded=true] svg{transform:rotate(90deg)}
${T} .fo-old{margin:0 0 6px calc(var(--ib)/2 - 1px)!important;padding:0 0 0 14px!important;border-left:2px solid var(--hair)}
${T} .fo-old li{position:relative;display:flex;align-items:center;gap:8px;height:26px;font-size:13px}
${T} .fo-old li button{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;line-height:24px;padding:0 5px;margin-left:-5px;border-radius:6px}
${T} .fo-old li button:hover{background:var(--hover)}
${T} .fo-old li span{margin-left:auto;font-size:12px;color:var(--muted);white-space:nowrap}
${T} .fo-void{display:flex;align-items:center;gap:20px;color:var(--muted)}
${T} .fo-void .gh{width:150px;height:auto;flex:none;fill:none;stroke:var(--muted);stroke-width:1.5;opacity:.7;stroke-linejoin:round;overflow:visible}
${T} .fo-void b{display:block;font-size:16px;line-height:24px;color:var(--ink);font-weight:600}

/* Lines */
${T} .fo-w{stroke:var(--c)}
${T} .fo-w.tw{stroke:color-mix(in srgb,var(--c) 85%,var(--bg))}
${T} .fo-w.lo{stroke:color-mix(in srgb,var(--c) 62%,var(--bg))}
${T} .fo-w.r{stroke:var(--run)}
${T} .fo-w.q{stroke:var(--stop)}
/* Just started: the rest fades */
${T} .fo-dim:not(.settle *) .cold{opacity:.28}
${T} .fo-dim:not(.settle *) .fo-pj:not(.lit,.stuck) .fo-box,${T} .fo-dim:not(.settle *) .fo-lf:not([data-k=fresh],[data-k=stop]) .fo-ses{opacity:.4}
${T} .fo-dim:not(.settle *) .fo-lf:not([data-k=fresh],[data-k=stop]) .nm,${T} .fo-dim:not(.settle *) .fo-pj:not(.lit,.stuck) :is(h2,b){color:var(--muted)}

/* Half width: the list is a column of pictures with the names below */
${T} .fo-one[data-fit=mid]{--hv:88px;--fw:94px;--fdw:150px;--ga:36px;--gb:30px;--ib:34px}
${T} .fo-one[data-fit=mid][data-n=one]{--hv:104px;--fw:132px;--fdw:158px;--ib:36px}
${T} .fo-one[data-fit=mid][data-n=many]{--hv:80px;--fw:56px;--fdw:192px;--ga:30px;--gb:26px}
${T} [data-fit=mid] .fo-g{grid-template-columns:86px 18px var(--hv) var(--ga) minmax(0,1fr)}
${T} :is([data-fit=mid],[data-fit=slim]) .duo{display:contents}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb{flex-direction:column;justify-content:center;height:auto;min-height:0;padding:2px!important;gap:1px;background:none;text-align:center}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb .tx{display:block;width:100%;flex:none}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb .n{display:block;font-size:12px;line-height:14px;font-weight:inherit;white-space:normal;text-align:center}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb .s{justify-content:center;line-height:15px;gap:2px 5px;flex-wrap:wrap}${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb .s .need{padding:0 4px}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb .fo-av{width:26px!important;height:26px!important}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-rb .s .all{display:none}
${T} :is([data-fit=mid],[data-fit=slim]) .fo-grp{display:none}
${T} [data-fit=mid] .fo-pj+.fo-pj{margin-top:8px}
${T} [data-fit=mid][data-n=one] .fo-lf .nm{font-size:15px}
${T} [data-fit=mid] .fo-rb .fo-av{width:24px!important;height:24px!important;border-width:1.5px!important}
${T} [data-fit=mid] .fo-hero .who{margin-inline:-22px}
${T} [data-fit=mid] .fo-hero .who b{font-size:16px;line-height:22px}
${T} [data-fit=mid][data-n=many] .fd{gap:10px}
/* At half width there is no room for the agent's name; its mark in the bubble stays */
${T} [data-fit=mid] .fo-lf .ag{display:none}
${T} [data-fit=mid] .fo-void{flex-direction:column;align-items:flex-start}
/* Phone: from top to bottom */
${T} .fo-one[data-fit=slim]{--hv:64px;--fw:64px;--fdw:100%;--ib:36px}
${T} [data-fit=slim] .fo-g{display:block}
${T} [data-fit=slim] .fo-rail{display:flex;gap:4px;overflow-x:auto;padding-bottom:10px;margin-bottom:14px;border-bottom:1px solid var(--hair)}
${T} [data-fit=slim] .fo-rb{width:80px;flex:none;justify-content:flex-start}
${T} [data-fit=slim] .fo-hd{display:none}
${T} [data-fit=slim] .fo-hero{width:auto;display:flex;align-items:center;gap:14px;margin-bottom:18px}
${T} [data-fit=slim] .fo-hero .who{margin:0;text-align:left}
${T} [data-fit=slim] .fo-forest{padding-left:48px}
${T} [data-fit=slim] .fo-pj{display:block}
${T} [data-fit=slim] .fd{display:flex;gap:14px;align-items:center}
${T} [data-fit=slim] .fo-pj h2{font-size:16px;line-height:22px}
${T} [data-fit=slim] .fo-pj.thin .tx p{width:auto}
${T} [data-fit=slim] .fo-ls{padding:8px 0 0 52px}
${T} [data-fit=slim] .fo-void{flex-direction:column;align-items:flex-start}
${T} [data-fit=slim] .fo-pj p:has(.fo-lk){margin-block:-10px -7px}${T} [data-fit=slim] .fo-pj p button.fo-lk{min-height:44px;line-height:44px;margin:0 -4px}
${T} [data-fit=slim] .fo-lf button.nm{line-height:28px}
${T} [data-fit=slim] .fo-old li{height:40px}
${T} [data-fit=slim] .fo-old li button{line-height:38px}

/* Motion: only there when it is on; what repeats uses only transform / opacity */
${ON} .fo-pj .fo-box,${ON} .fo-lf .fo-ses{transition:opacity .28s cubic-bezier(.16,1,.3,1),transform .28s cubic-bezier(.16,1,.3,1)}
${ON} .fo-pj:hover .fo-box,${ON} .fo-lf:hover .fo-ses{transform:translateY(-2px)}
${ON} .fo-lf.pile .nm svg{transition:transform .2s ease-out}
${ON} .fo-enter .fo-hero .fo-av{animation:fo-pop .3s cubic-bezier(.16,1,.3,1)}
${ON} .fo-enter .fd{animation:fo-rise .3s cubic-bezier(.16,1,.3,1) .14s backwards}
${ON} .fo-enter .fo-lf{animation:fo-rise .3s cubic-bezier(.16,1,.3,1) .34s backwards}
${ON} .fo-w.draw{animation:fo-in .18s ease-out var(--d,0s) backwards}
${ON} .fo-hero.busy .fo-av{animation:fo-breathe 2.6s ease-in-out infinite}
${ON} .fo-hero.pop .fo-av,${ON} .fo-rb.pop .fo-av{animation:fo-nudge .4s cubic-bezier(.16,1,.3,1)}
${ON} .fo-ses[data-k=run] .gl{animation:fo-tick 1.4s ease-in-out infinite}
${ON} .fo-ses[data-k=stop] .hand{transform-origin:9px 26px;animation:fo-wave 5s ease-in-out infinite}
${ON} .fo-ses[data-k=watch] .pu{animation:fo-look 5s ease-in-out infinite}
${ON} .fo-lf.pop{animation:fo-rise .2s cubic-bezier(.16,1,.3,1) .82s backwards}
${ON} .fo-lf.pop .fo-ses{transform-origin:0 50%;animation:fo-pop .36s cubic-bezier(.34,1.5,.5,1) .86s backwards}
@keyframes fo-in{from{opacity:0}}
@keyframes fo-pop{from{opacity:0;transform:scale(.4)}}
@keyframes fo-rise{from{opacity:0;transform:translateY(6px)}}
@keyframes fo-nudge{30%{transform:translateX(-5px) rotate(-4deg)}65%{transform:translateX(7px) rotate(3deg)}}
@keyframes fo-breathe{50%{transform:translateY(-3px)}}
@keyframes fo-tick{50%{opacity:.35}}
@keyframes fo-wave{0%,82%,100%{transform:none}88%{transform:rotate(-9deg)}94%{transform:rotate(9deg)}}
@keyframes fo-look{0%,40%,100%{transform:translateX(-1.6px)}50%,90%{transform:translateX(1.6px)}}
/* English is longer, and has spaces to keep. Nothing here reaches Chinese. */
${T}:lang(en) .fo-hero .who b{overflow-wrap:anywhere;text-wrap:balance}
${T}:lang(en) .fo-one:not([data-fit=slim]) .fo-hero .who{margin-inline:-14px}
@media (max-width:350px){${T}:lang(en) .fo-lf .ag{display:none}${T}:lang(en) .fo-pj:not(.thin) .fd .tx p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
`;

/* ---------- Parts ---------- */
const HD = {
  bot: '<rect x="2" y="2" width="18" height="17" rx="6"/><path d="M8 9v2M14 9v2M8.500 14.500q2.500 1.600 5 0"/>',
  workspace: '<path d="M2 17V5.500A1.500 1.500 0 0 1 3.500 4H8l2 2.500h8.500A1.500 1.500 0 0 1 20 8v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 2 17zM2 10.500h18"/>',
  session: '<path d="M5 2.500h12a3 3 0 0 1 3 3v6.500a3 3 0 0 1-3 3h-7L5.500 18.500V15H5a3 3 0 0 1-3-3V5.500a3 3 0 0 1 3-3z"/>',
};
const icon = (kind, { size = 22 } = {}) => `<svg class="fo-ic" width="${size}" height="${size}" viewBox="0 0 22 21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${HD[kind] || HD.session}</svg>`;

// The light blue ground of a bot's picture becomes transparent, so that the frame's own shows
const art = n => faceOf(n) ? `<img src="${faceOf(n, 'clear')}" alt="" draggable="false">` : '';
function avatar(name, { size = 32 } = {}) {
  const a = art(name), bw = size >= 80 ? 4 : size >= 48 ? 3 : size >= 28 ? 2 : 1.5, st = `width:${size}px;height:${size}px;border-width:${bw}px`;
  if (a) return `<span class="fo-av" style="${botc(name)};${st}">${a}</span>`;
  const none = name !== ME;
  return `<span class="fo-av none" style="--c:var(--bot-none);${st}"><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round">${none ? '<path d="M10 16h12"/>' : '<circle cx="16" cy="12.500" r="4.500"/><path d="M7.500 25c1.200-5 4.500-7 8.500-7s7.300 2 8.500 7"/>'}</svg></span>`;
}

const BK = 'M9 82V38a5 5 0 0 1 5-5h22a5 5 0 0 1 3.600 1.500L44 39h54a5 5 0 0 1 5 5v38z';
const FT = 'M8.500 49H103.500a5 5 0 0 1 5 5.600l-3.300 29A6 6 0 0 1 99.200 89H12.800a6 6 0 0 1-6-5.400l-3.300-29a5 5 0 0 1 5-5.600z';
const FY = 69 / 92; // The height where lines arrive and leave: the middle of the front
const wide = t => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 1 : /[A-Z_]/.test(c) ? .68 : .56), 0);
function clip(t, max) { if (wide(t) <= max) return t; let s = ''; for (const c of t) { if (wide(s + c) > max - .9) break; s += c } return s + '…' }
// One cell for each workspace: 'stop' red, 'run' blue, '' empty. Without room the red and blue ones stay, and the total is written
function cells(p, slots, live, max) {
  if (p.private) return { n: 0, a: [] };
  const raw = Array.isArray(slots) ? slots : Array(Math.max(0, +live || 0)).fill('run'), n = Math.max(0, p.workspaces ?? 1), all = Array.from({ length: n }, (_, i) => raw[i] || '');
  const rank = v => v === 'stop' ? 0 : v ? 1 : 2;
  return { n, a: n <= max ? all : all.map((v, i) => [v, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).slice(0, max).sort((x, y) => x[1] - y[1]).map(x => x[0]) };
}
function box(project, { w = 112, live = 0, slots, name = false } = {}) {
  const p = project || {}, lock = !!p.private, h = Math.round(w * 92 / 112), small = w <= 56, { n, a } = cells(p, slots, live, small ? 3 : 10), k = a.length;
  const step = small ? 17 : k > 1 ? Math.min(8, 44 / (k - 1)) : 0;
  // Empty ones at the back, working ones pulled up a little, those that wait in front
  const sheets = a.map((v, i) => [v, i]).sort((x, y) => ['', 'run', 'stop'].indexOf(x[0]) - ['', 'run', 'stop'].indexOf(y[0])).map(([v, i]) => {
    const y = small ? (v ? 4 : 9) : (k < 3 ? 14 : 11) - (v ? 6 : 0), at = `<g transform="rotate(${((i - (k - 1) / 2) * step).toFixed(2)} 56 ${small ? 118 : 122})">`;
    if (small) return `${at}<rect class="sh ${v}" x="38" y="${y}" width="36" height="62" rx="5"/>${v === 'stop' ? `<path class="ln b" style="stroke-width:6" d="M50 ${y + 9}v13M62 ${y + 9}v13"/>` : ''}</g>`;
    const ink = v === 'stop' ? `<path class="ln b" style="stroke-width:3.4" d="M52.300 ${y + 6.5}v9.500M59.700 ${y + 6.5}v9.500"/>` : v || i === k - 1 ? `<path class="ln${v ? ' w' : ''}" style="stroke-width:1.5;opacity:.6" d="${!v && k > 5 ? `M61 ${y + 6}h4M61 ${y + 10.5}h4` : `M50 ${y + 7}h12M50 ${y + 12}h8`}"/>` : '';
    return `${at}<rect class="sh ${v}" x="43" y="${y}" width="26" height="62" rx="3"/>${ink}</g>`;
  }).join('');
  const sw = 1.4 * 112 / w, total = n > k && !lock && w >= 40;
  const fs = Math.max(12, Math.min(16, w * .085)) * 112 / w, showName = name && p.name && w >= 84;
  const front = showName ? `<text x="${lock ? 34 : 15}" y="${(69 + fs * .36).toFixed(1)}" font-size="${fs.toFixed(1)}">${esc(clip(p.name, (lock ? 68 : 86) / fs))}</text>` : total ? `<text x="${small ? 56 : 97}" y="${(69 + 12 * 112 / w * .36).toFixed(1)}" text-anchor="${small ? 'middle' : 'end'}" font-size="${(12.1 * 112 / w).toFixed(2)}">${n}</text>` : lock || small ? '' : '<path class="ln" style="opacity:.6" d="M16 79h20"/>';
  const lk = lock ? `<g transform="${showName ? 'translate(-33 -2) translate(56 72) scale(.86) translate(-56 -72)' : small ? 'translate(56 69) scale(1.500) translate(-56 -70)' : ''}"><path class="ln" d="M51 67v-4a5 5 0 0 1 10 0v4"/><rect class="lk" x="47" y="67" width="18" height="13" rx="3"/></g>` : '';
  return `<svg class="fo-box" style="--sw:${sw.toFixed(2)}" width="${w}" height="${h}" viewBox="0 0 112 92" aria-hidden="true"><path class="bk" d="${BK}"/>${sheets}<path class="ft" d="${FT}"/>${lk}${front}</svg>`;
}

const BUB = 'M8 2.500H28A6.500 6.500 0 0 1 34.500 9V17A6.500 6.500 0 0 1 28 23.500H15.500L8.800 28.300C8.200 28.700 7.400 28.300 7.400 27.500V23.400A6.500 6.500 0 0 1 1.500 17V9A6.500 6.500 0 0 1 8 2.500Z', BY = 13 / 30;
const MARK = { codex: '<path class="mk" d="M11.500 8.800 16 13l-4.500 4.200M19 17.500h6"/>', claude: '<path class="mk" d="M22.300 9.300A5.600 5.600 0 1 0 22.300 16.700"/><circle class="dt" cx="18.600" cy="13" r="1.700"/>', other: '<path class="mk" d="M13.500 13h9M18 8.500v9"/>' };
const GLY = { done: '<path d="M2.500 7.500 5.700 10.500 11.500 3.800"/>', run: '<path class="so" d="M4.300 3 11 7 4.300 11z" stroke-width="1.500"/>', watch: '<path d="M.800 7s2.300-4.200 6.200-4.200S13.200 7 13.200 7s-2.300 4.200-6.200 4.200S.800 7 .800 7z" stroke-width="1.600"/><circle class="pu so" cx="7" cy="7" r="1.900" stroke="none"/>', stop: '<path d="M4.200 2.800v8.400M9.800 2.800v8.400" stroke-width="3"/>', fresh: '<path d="M7 1.800v10.400M1.800 7h10.400"/>', unknown: '<path d="M4.400 4.900a2.600 2.600 0 1 1 3.900 2.300Q7 8 7 9.100M7 12v.100"/>' };
const mk = a => MARK[a] || MARK.other;
// A small bubble (under 28) has the state itself in it; a large one the agent's mark, and a badge of at least 14px at the bottom right
function session(s, { size = 30, badge = true } = {}) {
  const k = kindOf(s || {}), small = size < 28, u = 36 / size, r = Math.max(7, Math.min(10, size * .215)) * u, g = r * 1.36 / 14;
  const cx = 35 - r + 2 * u, cy = 29 - r + 1.5 * u, b = badge && !small;
  return `<svg class="fo-ses${small ? ' sm' : ''}" data-k="${k}" width="${size}" height="${Math.round(size * 30 / 36)}" viewBox="0 0 36 30" aria-hidden="true"><g class="hand"><path class="bd" d="${BUB}"/>${small ? `<g transform="translate(8.550 3.550) scale(1.350)"><g class="gl">${GLY[k]}</g></g>` : b ? `<g transform="translate(-4 -1)">${mk(s?.agent)}</g>` : mk(s?.agent)}</g>${b ? `<circle class="bg0" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + .75 * u).toFixed(1)}" stroke-width="${(1.5 * u).toFixed(1)}"/><g transform="translate(${(cx - 7 * g).toFixed(1)} ${(cy - 7 * g).toFixed(1)}) scale(${g.toFixed(2)})"><g class="gl">${GLY[k]}</g></g>` : ''}</svg>`;
}
const mark = (agent, { size = 16 } = {}) => `<svg class="fo-mark" width="${size}" height="${size}" viewBox="10.100 5 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round">${agent === 'codex' ? '<path d="M11.500 8.800 16 13l-4.500 4.200M19 17.500h6"/>' : agent === 'claude' ? '<path d="M22.300 9.300A5.600 5.600 0 1 0 22.300 16.700"/><circle cx="18.600" cy="13" r="1.700" fill="currentColor" stroke="none"/>' : '<path d="M13.500 13h9M18 8.500v9"/>'}</svg>`;
const mote = () => '<g class="fo-mote"><rect class="en" x="-8" y="-6" width="16" height="12" rx="3"/><path class="fl" d="M-6-3.500 0 1 6-3.500"/></g>';
// A folded pile: two bubbles, with a tick (done) or a question mark (unknown) on the front one
const pile = k => `<svg class="fo-ses" data-k="${k}" viewBox="0 0 36 30" aria-hidden="true"><path class="bd" style="opacity:.55" d="M12 .500H31A5 5 0 0 1 36 5.500V15"/><g transform="translate(0 3) scale(.92)"><path class="bd" d="${BUB}"/>${k === 'done' ? '<path class="mk" style="stroke:var(--done)" d="M12.500 13.200 16.500 17 24 9"/>' : '<path class="mk" d="M15 9.600a3.100 3.100 0 1 1 4.700 2.700Q18 13.300 18 14.600M18 18.200v.100"/>'}</g></svg>`;

/* ---------- One bot ---------- */
const isOpen = (ctx, k) => ctx.h.isOpen(k);
const lib = ctx => ({ D: ctx.D, RAW: ctx.RAW, pj: n => ctx.RAW.projects.find(p => p.name === n) });
// A start plays once: not again when drawn anew, folded or resized
const played = new Set(), once = k => !played.has(k) && !!played.add(k);

const PLAY = '<svg viewBox="0 0 9 10" aria-hidden="true"><path d="M1 .800 8.400 5 1 9.200z" fill="currentColor"/></svg>', BAR2 = '<svg viewBox="0 0 9 10" aria-hidden="true"><path d="M2.200 1v8M6.800 1v8" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>';
// Three numbers in a row: items waiting for the owner (amber), a session that needs him (red, two bars), works (blue, a play sign), and only those above zero
function railBtn(ctx, n, cur) {
  const { RAW, D } = lib(ctx), me = n === ME, c = ctx.h.counts(n), f = c.fresh, neu = f || c.unseen, total = n === LOOSE ? c.total : 0;
  const it = [[neu, 'new', words.new(neu), f ? words.justStarted(f) : words.opened(neu)], [c.needs, 'need', c.needs, words.decide(c.needs)], [c.waiting, 'stop', BAR2 + words.short(c.waiting), words.stopped(c.waiting)], [c.busy, 'run', PLAY + words.short(c.busy), words.running(c.busy)], [total, 'all', words.some(total), words.sessions(total)]].filter(x => x[0]);
  const inner = `${avatar(n, { size: 30 })}<span class="tx"><span class="n">${esc(me ? RAW.owner.name : n)}</span>${it.length ? `<span class="s">${it.map(x => `<i class="${x[1]}" title="${x[3]}">${x[2]}</i>`).join('')}</span>` : ''}</span>`, say = esc([n, ...it.map(x => x[3])].join(words.comma));
  const pop = f && D.ses.filter(s => s.fresh && (s.bot || LOOSE) === n).map(s => once('r|' + s.id)).some(Boolean);
  return me ? `<div class="fo-rb" title="${say}">${inner}</div>` : `<button class="fo-rb${f ? ' fresh' : ''}${pop ? ' pop' : ''}" style="${botc(n)}" data-bot="${esc(n)}" data-key="b-${esc(n)}" aria-label="${say}" aria-current="${cur}">${inner}</button>`;
}
function leaf(ctx, s) {
  const kd = kindOf(s);
  return `<li class="fo-lf${s.fresh && once('s|' + s.id) ? ' pop' : ''}" data-k="${kd}">${session(s, { size: 40 })}<div class="tx"><button class="nm" title="${esc(ctx.h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${esc(s.name)}</button><div class="mt"><span class="fo-st">${words.state[kd]}</span><span class="ag">${esc(agentName(s.agent))}</span><span>${words.ago(s.hours)}</span></div></div></li>`;
}
function pileOf(ctx, d, kd, k) {
  if (!d?.length) return '';
  const open = isOpen(ctx, k), last = Math.min(...d.map(s => s.hours));
  return `<li class="fo-lf pile" data-k="${kd}">${pile(kd)}<div class="tx"><button class="nm" data-old="${esc(k)}" data-key="old-${esc(k)}" aria-expanded="${open}">${words.folded(words.state[kd], d.length)}<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.500 6.800 5 3 8.500"/></svg></button><div class="mt">${d.length > 1 ? words.latestOne + ' ' : ''}${words.ago(last)}</div></div></li>`
    + (open ? `<li class="olds"><ul class="fo-old">${d.map(s => `<li><button title="${esc(ctx.h.tip(s))}" data-ses="${esc(s.name)}" data-sid="${esc(s.id)}" data-key="s-${esc(s.id)}">${esc(s.name)}</button><span>${words.ago(s.hours)}</span></li>`).join('')}</ul></li>` : '');
}
function viewOf(ctx) {
  const { D, P } = ctx;
  return P.bot === LOOSE ? D.loose : D.edges.filter(e => e.b === P.bot).sort((a, b) => D.pOrder.indexOf(a.p) - D.pOrder.indexOf(b.p));
}
const fitOf = root => { const w = root.clientWidth; return w < 560 ? 'slim' : w < 900 ? 'mid' : 'wide' };

function render(root, ctx) {
  const { pj, D } = lib(ctx), name = ctx.P.bot, es = viewOf(ctx), many = es.length > 3;
  const forest = es.map(e => {
    const p = pj(e.p), others = p.private ? [] : p.bots.filter(b => b !== name), k = name + '|' + e.p;
    const slots = ctx.h.slots(e.p, name), all = p.sessions;
    const with_ = !many && others.length ? `<p>${words.also} ${others.map(o => `<button class="fo-lk" data-bot="${esc(o)}" data-key="o-${esc(e.p + o)}">${esc(o)}</button>`).join(words.and)}</p>` : '';
    const cnt = e.n === all ? words.sessions(e.n) : words.sessionsOf(e.n, all);
    return `<section class="fo-pj${e.hot ? ' lit' : ''}${e.list.some(s => kindOf(s) === 'stop') ? ' stuck' : ''}${e.thin ? ' thin' : ''}" data-p="${esc(e.p)}"><div class="fd">${box(p, { w: es.length === 1 ? 196 : many ? 78 : 132, slots })}<div class="tx"><h2 title="${esc(ctx.h.why(e))}">${esc(e.p)}</h2>${e.thin ? '' : `<p><b>${words.workspaces(p.workspaces)}</b></p>`}<p>${e.thin ? ctx.h.under(e) : cnt}</p>${with_}</div></div><ul class="fo-ls">${e.list.map(s => leaf(ctx, s)).join('')}${pileOf(ctx, e.done, 'done', k)}${pileOf(ctx, e.unknown, 'unknown', k + '|unknown')}</ul></section>`;
  }).join('') || `<div class="fo-void"><svg class="gh" viewBox="0 0 112 92" aria-hidden="true"><path d="${BK}"/><path style="fill:var(--bg)" d="${FT}"/></svg><p><b>${words.noProjectYet}</b>${words.willGrow}<br>${ctx.h.hang(name)}</p></div>`;
  const { fresh: f, running: r, needs: need } = ctx.h.counts(name);
  const cur = n => n === name;
  root.innerHTML = `<div class="fo-wr"><div class="fo-one${f ? ' fo-dim' : ''}" data-fit="${fitOf(root)}" data-n="${es.length < 2 ? 'one' : many ? 'many' : 'few'}" style="${botc(name)}"><svg class="wire" aria-hidden="true"></svg><div class="fo-g">
<nav class="fo-rail" aria-label="${words.pickBot}"><div class="duo">${railBtn(ctx, ME)}${D.chief.map(n => railBtn(ctx, n, cur(n))).join('')}</div>${D.best.B.map(n => railBtn(ctx, n, cur(n))).join('')}${railBtn(ctx, LOOSE, cur(LOOSE))}${D.idle.length ? `<div class="fo-grp">${words.noProject}</div>` : ''}${D.idle.map(n => railBtn(ctx, n, cur(n))).join('')}</nav>
<div class="fo-hd a">${icon('bot')}${words.bots}</div><div class="fo-hd p"><div class="fo-hd">${icon('workspace')}${words.projects}</div><div class="fo-hd c">${icon('session')}${words.agentSessions}</div></div>
<div class="fo-hero${f && forest.includes('fo-lf pop') ? ' pop' : !f && r ? ' busy' : ''}" data-bot="${esc(name)}">${avatar(name, { size: 124 })}<div class="who"><b>${esc(name)}</b>${need ? `<span class="fo-need">${words.waiting(need)}</span>` : ''}</div></div>
<div class="fo-forest">${forest}</div></div></div></div>`;
}

function elbow(x1, y1, tx, x2, y2, r) {
  const dy = y2 - y1; if (Math.abs(dy) < 1) return `M${x1} ${y1}H${x2}`;
  r = Math.max(0, Math.min(r, Math.abs(dy) / 2, Math.abs(tx - x1), Math.abs(x2 - tx))); const s = Math.sign(dy);
  return `M${x1} ${y1}H${tx - r}Q${tx} ${y1} ${tx} ${y1 + s * r}V${y2 - s * r}Q${tx} ${y2} ${tx + r} ${y2}H${x2}`;
}
const drop = (x, y1, x2, y2, r = 12) => `M${x} ${y1}V${y2 - r}Q${x} ${y2} ${x + r} ${y2}H${x2}`;

function wires(root, ctx) {
  const one = root.querySelector('.fo-one'); if (!one) return;
  const $ = s => one.querySelector(s), $$ = (s, r = one) => [...r.querySelectorAll(s)], svg = $('svg.wire'), hero = $('.fo-hero'), forest = $('.fo-forest'), secs = $$('.fo-pj');
  const fit = one.dataset.fit = fitOf(root), slim = fit === 'slim', on = ctx.motion;
  const enter = on && !!ctx.enter;
  one.classList.remove('fo-enter');
  cutNames($$('.fo-rb .n'));
  // Measured with offset, which a running transform does not change
  const at = el => { let x = 0, y = 0, n = el; while (n && n !== one) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent } return { x, y, w: el.offsetWidth, h: el.offsetHeight, r: x + el.offsetWidth, b: y + el.offsetHeight } };
  // An svg has no offset: worked out from its parent and its size in CSS
  const svgAt = (el, holder) => { const h = at(holder), w = parseFloat(getComputedStyle(el).width), hh = parseFloat(getComputedStyle(el).height); return { x: h.x, w, h: hh, r: h.x + w, y: h.y + (getComputedStyle(holder).alignItems === 'center' ? (h.h - hh) / 2 : 0) } };
  forest.style.marginTop = hero.style.marginTop = '';
  $$('.fd,.fo-ls').forEach(e => e.style.marginTop = '');
  const foldY = s => { const f = svgAt($$('.fo-box', s)[0], $$('.fd', s)[0]); return { ...f, m: f.y + f.h * FY } };
  const heroH = $('.fo-hero .fo-av').offsetHeight;
  if (!slim) {
    secs.forEach(s => { // A leaf is level with the middle of the folder's front
      const fd = $$('.fd', s)[0], ls = $$('.fo-ls', s)[0], h = ls.offsetHeight - $$('.olds', ls).reduce((n, o) => n + o.offsetHeight, 0);
      const off = Math.round(h / 2 - (foldY(s).m - at(fd).y)); fd.style.marginTop = Math.max(0, off) + 'px'; ls.style.marginTop = Math.max(0, -off) + 'px';
    });
    const top = at(forest).y, room = Math.max(at($('.fo-rail')).b, Math.min(root.clientHeight, 760)) - top;
    const ys = secs.length ? secs.map(s => foldY(s).m - top) : [forest.offsetHeight / 2];
    let hy = (ys[0] + ys.at(-1)) / 2; const near = ys.find(y => Math.abs(y - hy) < 26); if (near != null) hy = near; // Nearly level becomes level
    const lead = Math.max(0, heroH / 2 - hy), all = Math.max(forest.offsetHeight + lead, 0), push = Math.max(lead, Math.round((room - all) / 2) + lead);
    forest.style.marginTop = push + 'px'; hero.style.marginTop = push + hy - heroH / 2 + 'px';
  }
  const hb = { ...at($('.fo-hero .fo-av')) }, hy = hb.y + hb.h / 2, W = [], H = [], M = []; // W may fade; H does not: the whole path of a start and of one that waits
  const path = (d, sw, o = {}) => (o.hot ? H : W).push({ sw, s: `<path class="fo-w ${o.k || ''}${enter || o.grow && on ? ' draw' : ''}" style="--d:${o.t || 0}s" d="${d}" stroke-width="${sw}" stroke-linecap="round"/>` });
  secs.forEach(s => {
    const e = viewOf(ctx).find(e => e.p === s.dataset.p), f = foldY(s), cut = !slim && one.dataset.n === 'many' ? at($$('.fd .tx', s)[0]).r + 10 : f.r - 3, a = slim ? drop(hb.x + 24, hb.b - 2, f.x + 3, f.m, 14) : elbow(hb.r - 2, hy, hb.r + (f.x - hb.r) / 2, f.x + 3, f.m, 20);
    path(a, e.thin ? ctx.h.THIN : slim ? 5 : 6, { hot: e.hot || s.classList.contains('stuck') });
    $$('.fo-lf', s).forEach(li => {
      const q = at(li), iw = $$('.fo-ses', li)[0], w = parseFloat(getComputedStyle(iw).width), h = w * 30 / 36, y0 = q.y + (q.h - h) / 2 + 3 + h * BY, y = !slim && Math.abs(y0 - f.m) < 7 ? f.m : y0, x = q.x + 2, k = li.dataset.k;
      const act = k === 'run' || k === 'fresh', stop = k === 'stop', d = slim ? drop(f.x + 26, f.y + f.h - 3, x, y, 12) : elbow(cut, f.m, q.x - Math.min(40, (q.x - f.r) * .45), x, y, 14);
      path(d, act || stop ? 3.5 : 2.5, { k: 'tw' + (act ? ' r' : stop ? ' q' : k === 'done' || k === 'unknown' ? ' lo' : ''), hot: k === 'fresh' || stop, grow: li.classList.contains('pop'), t: k === 'fresh' ? .5 : .2 });
      if (k === 'run' || li.classList.contains('pop') && !li.dataset.sent) M.push([k, a + (slim ? `L${f.x + 26} ${f.m}` : '') + d.replace(/^M/, 'L')]);
      if (k === 'fresh') li.dataset.sent = 1;
    });
  });
  if (slim) { const r = $('.fo-rail'), c = $('.fo-rb[aria-current=true]'); if (c) r.scrollLeft = c.offsetLeft - r.offsetLeft - (r.clientWidth - c.offsetWidth) / 2 }
  const join = a => a.sort((p, q) => p.sw >= 5 || q.sw >= 5 ? q.sw - p.sw : p.sw - q.sw).map(p => p.s).join('');
  svg.innerHTML = `<g class="cold">${join(W)}</g>${join(H)}`;
  if (enter) { void one.offsetWidth; one.classList.add('fo-enter'); setTimeout(() => one.classList.remove('fo-enter'), 800) }
  if (M.some(m => m[0] === 'fresh') || one.classList.contains('fo-dim')) M.splice(0, 99, ...M.filter(m => m[0] === 'fresh')); // Nothing else runs in the 8 s of a start
  if (ctx.motion) M.sort((a, b) => (b[0] === 'fresh') - (a[0] === 'fresh')).slice(0, 3).forEach(([k, d], i) => ctx.travel(svg, d, { loop: k !== 'fresh', dur: k === 'fresh' ? 900 : 2600, delay: i * (k === 'fresh' ? 250 : 700) }));
}

const drawing: ThemeParts = {
  id: 'folder', css, icon, avatar, box, session, mark, mote,
  lines: { trunk: 6, branch: 3.5, twig: 2.5, radius: 20, ends: () => '' },
  single: { render, wires },
};
export default drawing;
