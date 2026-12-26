// The page around the drawings: only the theme's colour variables. Resets are in `:where()`, so any
// rule of a theme wins over them.
/** Of the bots, in every theme: nine that differ, and none near red, amber or blue, which say what a session or an item needs. */
export const botColours = `
:where([data-mode=light]){--bot-main:#75473e;--bot-1:#6550bd;--bot-2:#404c6c;--bot-3:#0c6e76;--bot-4:#a3467f;--bot-5:#21593f;--bot-6:#7e4a9c;--bot-7:#5a6826;--bot-8:#66364c}
:where([data-mode=dark]){--bot-main:#c0937a;--bot-1:#a797f5;--bot-2:#bac2e5;--bot-3:#4dbac0;--bot-4:#e08abd;--bot-5:#64aa85;--bot-6:#dba7f0;--bot-7:#b9c46a;--bot-8:#eab7cc}`

export const shellCss = `
/* The shell: only the theme's colour variables. The resets are in :where(), so any rule of a theme wins. */
:root{--font:-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace}
/* Until the settings are here nobody knows the theme: plain colours, light or dark as Orca is */
:where(html:not([data-mode])){--bg:#f7f8fa;--panel:#fff;--ink:#191c21;--muted:#59606b;--hair:#d9dde3;color-scheme:light}
:where(html.dark:not([data-mode])){--bg:#16181c;--panel:#1e2126;--ink:#eceef1;--muted:#a2a9b4;--hair:#353a42;color-scheme:dark}
[data-mode=light]{color-scheme:light}[data-mode=dark]{color-scheme:dark}
/* Red only for what waits; the amber --wait only for "N for you" */
:where([data-mode=light]){--stop:#d1242f}:where([data-mode=dark]){--stop:#ff6b6b}
/* The amber of a bar, and the ground of the item that has waited longest and of where the owner is */
:where([data-mode=light]){--amber:#d89527;--honey:#fff7e6;--sky:#e5f1fe}:where([data-mode=dark]){--amber:#eab359;--honey:#302921;--sky:#20364b}
${botColours}
*,*::before,*::after{box-sizing:border-box}
html{background:var(--bg);scrollbar-gutter:auto}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/20px var(--font);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
:where(button){font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:left;cursor:pointer}
:where(button:focus-visible){outline:2px solid var(--ink);outline-offset:2px;border-radius:4px}
:where(h1,h2,h3,p,ul){margin:0;padding:0}:where(ul){list-style:none}:where(i){font-style:normal}
[hidden]{display:none!important}

.page{max-width:1280px;min-height:100vh;margin:0 auto;padding:14px 24px 8px;display:flex;flex-direction:column}
.top{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;margin-bottom:12px}
.ov-t{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 14px;min-width:0}
.top h1{font-size:18px;line-height:26px;font-weight:600}
.sub{display:flex;flex-wrap:wrap;gap:0 14px;font-size:13px;color:var(--muted)}
.ov-stop{color:var(--stop);font-weight:600}
.link{text-decoration:underline;text-decoration-color:var(--hair);text-underline-offset:4px;min-height:24px}
.link:hover{color:var(--ink);text-decoration-color:currentColor}
.ov-c{display:flex;align-items:center;gap:6px;flex:none}
.tabs{display:flex;border:1px solid var(--hair);border-radius:7px;padding:2px}
.tabs button{height:26px;padding:0 9px;border-radius:5px;font-size:13px;color:var(--muted);white-space:nowrap}
.tabs button:hover{color:var(--ink)}
.tabs button[aria-pressed=true]{background:var(--ink);color:var(--bg);font-weight:600}
.ov-gear{width:32px;height:32px;display:grid;place-items:center;border-radius:6px;color:var(--muted)}
.ov-gear:hover,.ov-gear[aria-expanded=true]{color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}

.frame{flex:1 0 auto;display:flex;flex-direction:column;min-width:0}
/* All bots use the whole page */
[data-view=all] .page{max-width:1440px}
/* Wider than the page: it scrolls by itself, and a Mac shows no bar for that. So the edge fades, and a button above says so */
.ov-right{font-size:13px;font-weight:600}
.frame.ov-more{position:relative}
.frame.ov-more::after{content:'';position:absolute;inset:0 0 0 auto;width:48px;background:linear-gradient(to right,transparent,var(--bg));pointer-events:none;z-index:2}
.stage{position:relative;flex:1 0 auto;min-width:0}
:where(.stage>svg:first-child){position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;z-index:1}
.ov-none{color:var(--muted);padding:80px 0;text-align:center}
/* When the data was read, and the button beside it */
.ov-end{display:flex;align-items:center;gap:6px}
.ov-read{display:flex;align-items:center;margin-left:6px;font-size:13px;color:var(--muted);white-space:nowrap}
.ov-renew{flex:none;width:24px;height:24px;display:inline-grid;place-items:center;border-radius:6px;color:var(--muted)}.ov-renew:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}
.ov-renew[aria-busy=true]{opacity:.55}[data-motion=on] .ov-renew[aria-busy=true]{opacity:1}[data-motion=on] .ov-renew[aria-busy=true]>svg{animation:ov-turn .9s linear infinite!important}
@keyframes ov-turn{to{transform:rotate(360deg)}}
.foot{margin-top:10px;font-size:12px;line-height:18px;color:var(--muted)}
.key{display:flex;flex-wrap:wrap;gap:2px 20px}.key span{display:inline-flex;align-items:center;gap:7px}
.ov-lock{display:inline-flex;align-items:center;gap:6px;min-height:24px}
.ov-sr{position:absolute;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}

/* The sidebar fills its panel */
[data-view=side] :is(.top,.foot){display:none}
[data-view=side] .page{max-width:none;padding:0;min-height:0;display:block}
[data-view=side] .frame{position:relative;width:100%;height:100vh;overflow:hidden auto;overscroll-behavior:contain}
[data-view=side] .stage{width:100%;height:100%}
[data-view=side] #gear-side{position:absolute;z-index:3;top:8px;right:8px}[data-view=side] #renew-side{position:absolute;z-index:3;top:18px;right:52px}[hidden]#renew-side{display:none}

/* Old data: the whole tree is grey, red and blue included */
[data-stale],[data-stale] body,[data-stale] .sdx{--stop:var(--muted)!important;--run:var(--muted)!important;--watch:var(--muted)!important;--done:var(--muted)!important;--wait:var(--muted)!important;--amber:var(--muted)!important;--honey:transparent!important}
[data-stale] .stage{filter:grayscale(1);opacity:.72}
.ov-old{color:var(--ink);font-weight:600}

/* One sentence when there is nothing to draw; in the sidebar, the choice of a bot */
.ov-state{display:grid;justify-items:center;gap:6px;max-width:440px;margin:0 auto;padding:96px 24px;text-align:center;color:var(--muted)}
.ov-state h2{font-size:16px;line-height:24px;font-weight:600;color:var(--ink)}
.ov-ask{display:inline-flex;flex-wrap:wrap;justify-content:center;gap:4px 14px}
.ov-pick{padding:56px 16px 24px;display:grid;gap:2px}.ov-pick p{padding:0 8px 8px;color:var(--muted);font-size:13px}
.ov-pick button{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 8px;border-radius:8px;overflow-wrap:anywhere}
.ov-pick button:hover{background:color-mix(in srgb,var(--ink) 7%,transparent)}
.ov-pick img{background:var(--panel);width:30px;height:30px;border-radius:50%;flex:none}

/* The other bots of a project, folded */
#stage .ov-crew{font-size:12px;line-height:18px;white-space:nowrap}
#stage .ov-crew>button{display:inline-flex;align-items:center;gap:4px;min-height:24px;margin:-3px 0;border-radius:4px;font-size:12px;line-height:18px;font-weight:400;color:var(--muted);text-align:left}
#stage .ov-crew>button:hover{color:var(--ink)}.ov-crew>[aria-expanded=true]>svg{transform:rotate(180deg)}
#stage .ov-crew>div{display:grid;justify-items:start;padding-top:4px}
#stage .ov-crew>div>button{display:flex;align-items:center;gap:7px;height:28px;min-height:0;max-width:150px;padding:0 8px 0 0;border-radius:14px;font-size:13px;line-height:18px;font-weight:400;color:var(--ink);text-align:left}
#stage .ov-crew>div>button:hover{background:color-mix(in srgb,var(--ink) 7%,transparent)}
.ov-crew>div>button>span:last-child{overflow:hidden;text-overflow:ellipsis}
@media (max-width:640px){#stage .ov-crew>button{min-height:44px;margin:-10px 0}#stage .ov-crew>div>button{height:44px}}

/* The settings */
.ov-pop{position:fixed;z-index:50;width:304px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;padding:12px;border:1px solid var(--hair);border-radius:8px;background:var(--panel);color:var(--ink);box-shadow:0 6px 24px rgb(0 0 0/.16)}
.ov-g+.ov-g{margin-top:12px}
.ov-g h2{font-size:12px;line-height:16px;font-weight:400;color:var(--muted);margin-bottom:6px}
:is(.ov-theme,.ov-layout,.ov-side){display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
:is(.ov-theme,.ov-layout,.ov-side) button{border:1px solid var(--hair);border-radius:6px;padding:3px 3px 5px;font-size:12px;line-height:18px;text-align:center}
:is(.ov-theme,.ov-layout,.ov-side) button:hover{border-color:var(--muted)}
:is(.ov-theme,.ov-layout,.ov-side) button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink);font-weight:600}
:is(.ov-theme,.ov-layout,.ov-side) button>span{display:block}.ov-theme{grid-template-columns:repeat(4,1fr)}.ov-theme .ov-pv{height:38px;border-radius:4px;overflow:hidden;margin-bottom:3px}
:is(.ov-layout,.ov-side) svg{display:block;margin:4px auto 3px}
:is(.ov-motion,.ov-mode,.ov-language,.ov-times){display:flex;border:1px solid var(--hair);border-radius:6px;padding:2px}
:is(.ov-motion,.ov-mode,.ov-language,.ov-times) button{flex:1;height:28px;border-radius:4px;text-align:center;font-size:13px;color:var(--muted)}
:is(.ov-motion,.ov-mode,.ov-language,.ov-times) button:hover{color:var(--ink)}
.ov-pop :is(.ov-motion,.ov-mode,.ov-language,.ov-times) button[aria-pressed=true]{background:var(--ink);color:var(--bg);font-weight:600}

.ov-more-set summary{font-size:12px;line-height:28px;color:var(--muted);cursor:pointer}
.ov-more-set{margin-top:12px}.ov-more-set .ov-g+.ov-g{margin-top:10px}
.ov-list{display:grid;gap:1px;max-height:220px;overflow:auto}
.ov-list button{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px;padding:0 8px;border-radius:5px;font-size:13px;overflow-wrap:anywhere}
.ov-list button:hover{background:color-mix(in srgb,var(--ink) 9%,transparent)}
.ov-list button[aria-pressed=true]{font-weight:600}.ov-list button[aria-pressed=true]::after{content:"";flex:none;width:6px;height:10px;margin-right:4px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-2px,-2px)}

/* Adjustments by hand */
.ov-menu{width:232px;padding:6px}.ov-menu h2{font-size:12px;line-height:16px;font-weight:400;color:var(--muted);padding:6px 8px 4px;overflow-wrap:anywhere}
.ov-menu button{display:flex;align-items:center;gap:8px;width:100%;min-height:30px;padding:2px 8px;border-radius:5px;font-size:13px}
.ov-menu button:is(:hover,:focus-visible){background:color-mix(in srgb,var(--ink) 9%,transparent)}
.ov-menu button[aria-checked=true]{font-weight:600}.ov-menu button[aria-checked=true]::after{content:"";margin-left:auto;width:6px;height:10px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-2px,-2px)}
.ov-menu img{background:var(--panel);width:20px;height:20px;border-radius:50%}.ov-menu hr{border:0;border-top:1px solid var(--hair);margin:6px 0}
.ov-menu button>span[role=img]{display:grid;flex:none;color:var(--muted)}
#stage .ov-full{justify-self:center;margin-top:10px;min-height:32px;padding:0 14px;border:1px solid var(--muted);border-radius:6px;background:var(--panel);color:var(--ink);font-size:13px;font-weight:600}#stage .ov-full:hover{border-color:var(--ink)}
#stage .ov-hang{display:inline-flex;align-items:center;justify-content:center;width:max-content;min-height:32px;margin:10px 0 0;padding:0 14px;border:1px solid var(--muted);border-radius:6px;background:var(--panel);color:var(--ink);font-size:13px;line-height:18px;font-weight:600}
#stage .ov-hang:hover{border-color:var(--ink)}
#ov-more{position:fixed;z-index:40;width:24px;height:24px;display:grid;place-items:center;border-radius:5px;background:var(--panel);color:var(--ink);box-shadow:0 0 0 1px var(--hair)}
#ov-toast{position:fixed;z-index:60;left:50%;bottom:24px;transform:translateX(-50%);max-width:calc(100vw - 32px);display:flex;align-items:center;gap:16px;padding:8px 8px 8px 16px;border-radius:8px;background:var(--ink);color:var(--bg);font-size:13px}
#ov-toast button{min-height:28px;padding:0 10px;border-radius:5px;font-weight:600;text-decoration:underline;text-underline-offset:4px;white-space:nowrap}
#ov-toast.done{opacity:0}#ov-toast button:focus-visible{outline-color:var(--bg)}
.ov-q{display:flex;scroll-margin-bottom:12px;flex-wrap:wrap;gap:6px;margin-top:8px;font-size:13px;line-height:18px}.ov-q p{flex:1 0 100%;margin:0}.ov-q button{min-height:28px;padding:0 10px;border:1px solid var(--hair);border-radius:5px;font-size:13px}.ov-q button:hover{border-color:var(--ink)}
.ov-hid{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;min-height:28px;overflow-wrap:anywhere}
.ov-hid button{min-height:28px;padding:0 8px;border:1px solid var(--hair);border-radius:5px;font-size:12px;flex:none}

/* Small things that run along a line: only transform and opacity; travel() writes the keyframes of the way into the element */
.ov-mote{position:absolute;left:0;top:0;width:0;height:0;opacity:0;pointer-events:none;will-change:transform,opacity}
.ov-mote{contain:layout style}
.ov-mote>svg{position:absolute;left:0;top:0;display:block;overflow:visible}
[data-motion=on] .ov-mote.loop{animation:var(--path) var(--dur) linear var(--delay) infinite,ov-loop var(--dur) linear var(--delay) infinite}
[data-motion=on] .ov-mote.once{animation:var(--path) var(--dur) linear var(--delay) both,ov-once var(--dur) linear var(--delay) both}
@keyframes ov-loop{0%{opacity:0}8%,78%{opacity:1}88%,100%{opacity:0}}
@keyframes ov-once{0%{opacity:0}10%,88%{opacity:1}100%{opacity:0}}
[data-paused] *,[data-paused] *::before,[data-paused] *::after{animation-play-state:paused!important}
[data-motion=off] *,[data-motion=off] *::before,[data-motion=off] *::after{animation:none!important;transition:none!important}

.ov-read .brief{display:none}
@media (max-width:1100px){.ov-read .long{display:none}.ov-read .brief{display:inline}}
@media (max-width:899px){.top{align-items:flex-start}.key{gap:0 10px}.key span{gap:5px}.key svg{width:20px}}
@media (max-width:640px){
  .page{padding:12px 16px}
  .top{flex-direction:column-reverse;align-items:stretch;flex-wrap:nowrap}.ov-c{flex-wrap:wrap}.tabs{flex:1}.tabs button{flex:1;height:44px;text-align:center}
  .ov-gear{width:44px;height:44px}:is(.top,.foot) .link,.ov-lock,.ov-list button,.ov-menu button,.ov-hid button,.ov-q button,#ov-toast button,#stage .ov-hang{min-height:44px}:is(.ov-motion,.ov-mode,.ov-language,.ov-times) button{height:44px}#ov-more{width:44px;height:44px}
}
/* The sidebar is narrow, but no telephone: a row there is 28 px high */
body[data-view=side] #ov-more{width:24px;height:24px}
/* No room beside the switches: at the end of the lines under them, so that the drawing keeps its height */
@media (max-width:360px){[data-look=map] .top{position:relative}[data-look=map] .ov-read{position:absolute;right:0;bottom:0;margin:0;font-size:12px}[data-look=map] .sub{padding-right:62px}}
@media (max-width:480px){.ov-c{gap:4px}.tabs{flex:1 1 auto}.tabs button{padding:0 2px;font-size:12px}}

/* The chosen row has a ground, so its red is darker to reach a contrast of 4.5 */
[data-mode=light] [aria-current=true] :is(.ck-stop,span.sea-stop,.s .stop,.pr-q.stop){color:#bd1f2a!important}
[data-stale] [aria-current=true] :is(.ck-stop,span.sea-stop,.s .stop,.pr-q.stop){color:var(--muted)!important}
`
