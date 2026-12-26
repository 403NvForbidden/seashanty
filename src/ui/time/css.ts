// The styles of the timeline: only a theme's colour variables, so all six fit.
export const timeCss = `
.tl{position:relative;color:var(--ink);font-size:13px;line-height:18px}
.tl-sheet{position:relative}
.tl-sheet>svg.w{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.tl-sheet>svg.w path:not(.tl-mote path){fill:none}
.tl-sheet>:not(svg.w){position:absolute}
.tl b{font-weight:600}.tl i{font-style:normal}.tl button{color:var(--ink)}
.tl .m{color:var(--muted);font-size:12px;line-height:17px}
.tl .thin{stroke:var(--c);stroke-width:1.5}.tl .bus{stroke:var(--c)}
.tl .rest{stroke:color-mix(in srgb,var(--c) 45%,var(--bg));stroke-width:4;stroke-linecap:round}
.tl .busy{stroke:var(--c);stroke-linecap:round}.tl .busy.run{stroke:var(--run)}
.tl .hollow{stroke:color-mix(in srgb,var(--c) 14%,var(--bg));stroke-linecap:round}
.tl .noon{stroke:var(--run);stroke-width:1.5;opacity:.5}
.tl .torn{stroke:var(--muted);stroke-width:1.5;opacity:.55}
.tl .veil{fill:var(--bg);opacity:.72}
.tl .lost{stroke:var(--muted);stroke-width:2.5;stroke-dasharray:1 5}
.tl .brace{stroke:var(--ink);stroke-width:1.5}.tl .lead{stroke:var(--muted);stroke-width:1}
.tl rect.band{fill:color-mix(in srgb,var(--ink) 4.5%,var(--bg))}
.tl .hush{stroke:var(--muted);stroke-linecap:round;opacity:.38}.tl .hush.t{stroke-width:1;opacity:.45}
.tl .wait{fill:var(--wait)}
.tl .dim{opacity:.22}
.tl .at{transform:translateX(-50%);white-space:nowrap}
.tl .h{font-size:12px;line-height:16px;color:var(--muted)}
.tl .cutsay{text-align:center;font-size:12px;line-height:15px;color:var(--ink)}
.tl .now{padding:0 8px;border-radius:9px;font-size:12px;line-height:18px;font-weight:600;color:var(--run);border:1px solid color-mix(in srgb,var(--run) 55%,var(--hair));background:color-mix(in srgb,var(--run) 8%,var(--panel))}
.tl .card{display:block;text-align:left;border-radius:6px}
.tl .card strong{display:block;font-size:17px;line-height:22px;font-weight:600;white-space:nowrap}
.tl .card span{display:block;font-size:12px;line-height:17px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl .card span.t{color:var(--ink)}
.tl .card .two{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
.tl button.card:hover strong{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.tl .short{font-size:12px;line-height:16px;font-weight:600}
.tl .short::after{content:'';position:absolute;inset:-4px -6px}
.tl .hit{z-index:2;border-radius:8px}
.tl .scale{z-index:2;border-radius:6px;cursor:ew-resize;touch-action:pan-y}.tl .scale:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
.tl :is(.hit,.scale):focus-visible{outline:2px solid var(--ink);outline-offset:0}
.tl .sum{text-align:right}.tl .sum b{display:block;font-size:15px;line-height:20px;white-space:nowrap}.tl .sum i{display:block}
.tl .pic{line-height:0}.tl .pic svg{display:block}
.tl .name{text-align:right}.tl .name b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl .more{display:inline-flex;align-items:center;gap:5px;min-height:22px;color:var(--muted);font-size:12px;line-height:17px;white-space:nowrap}
.tl button.more{color:var(--muted)}.tl button.more:hover{color:var(--ink);text-decoration:underline;text-underline-offset:4px}
.tl .cv{flex:none;transform:rotate(90deg);color:var(--muted)}.tl [aria-expanded=true] .cv{transform:rotate(-90deg)}
.tl .cell{display:flex;gap:6px;align-items:center;white-space:nowrap;text-shadow:0 0 2px var(--bg),0 0 2px var(--bg),0 0 3px var(--bg),0 0 4px var(--bg)}
.tl .cell b{overflow:hidden;text-overflow:ellipsis}.tl .cell svg{flex:none}
.tl button.cell:hover b{text-decoration:underline;text-underline-offset:4px}
.tl .cell.pin{font-size:13px;gap:5px}
.tl .chip{z-index:3;display:flex;align-items:center;gap:7px;height:34px;padding:0 6px 0 7px;border:1px solid color-mix(in srgb,var(--st) 55%,var(--hair));border-radius:9px;background:color-mix(in srgb,var(--st) 6%,var(--panel));--st:var(--watch)}
.tl .chip b{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;font-size:13px;line-height:15px}.tl-sheet .chip em{display:none}.tl .chip em{font-style:normal;font-size:12px;font-weight:600;color:var(--st);white-space:nowrap}
.tl .chip svg{flex:none;display:block}.tl .chip:hover{border-color:var(--st)}
.tl .chip[data-kind=fail]{--st:var(--ink)}.tl .chip:is([data-kind=run],[data-kind=fresh]){--st:var(--run)}.tl .chip[data-kind=stop]{--st:var(--stop);border:2px solid var(--stop);padding:0 5px 0 6px}
/* What waits for the owner */
.tl .wl{display:flex;align-items:center;gap:7px;color:var(--wait);white-space:nowrap}.tl .wl b{font-size:16px;line-height:21px}
.tl .wn{font-size:12px;line-height:15px;font-weight:600;color:var(--wait)}
.tl .old{display:flex;gap:6px;align-items:center;min-height:24px;max-width:100%;font-size:12px;line-height:17px;color:var(--ink);white-space:nowrap}
.tl .old i{color:var(--muted)}.tl .old b{overflow:hidden;text-overflow:ellipsis;max-width:320px;min-width:40px}.tl button.old:hover b{text-decoration:underline;text-underline-offset:4px}
.tl .list{z-index:6;width:720px;max-height:min(560px,70vh);overflow:auto;padding:8px;border:1px solid var(--hair);border-radius:10px;background:var(--panel);box-shadow:0 6px 24px rgb(0 0 0/.16)}
.tl .list>div{display:flex;align-items:center;gap:10px;min-height:38px;padding:0 6px}.tl .list>div+div{border-top:1px solid var(--hair)}
.tl .list b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tl .list .m{white-space:nowrap}
.tl .list button{flex:none;min-height:26px;padding:0 10px;border:1px solid var(--hair);border-radius:6px;font-size:12px}.tl .list button:hover{border-color:var(--ink)}
.tl .list .gone{color:var(--muted)}.tl .list .gone b{font-weight:400}.tl .list .gone .pic{opacity:.5}
.tl .list>p{margin:0;padding:8px 6px 2px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}
/* One bot */
.tl .who{text-align:center}.tl .who b{display:block;overflow-wrap:anywhere}.tl .who b.line{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl .other{display:flex;align-items:center;gap:8px;width:100%;height:40px;padding:0 6px;border-radius:8px}
.tl .other:hover{background:color-mix(in srgb,var(--ink) 6%,transparent)}.tl .other b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}.tl .other .m{white-space:nowrap}
.tl-dot{position:absolute;right:-2px;top:-2px;width:11px;height:11px;border-radius:50%;background:var(--ink);border:2px solid var(--bg)}
.tl button.tl-dot{right:auto;width:24px;height:24px;z-index:3}
/* Words that may lie over a line */
.tl .over{white-space:nowrap;text-shadow:0 0 2px var(--bg),0 0 3px var(--bg),0 0 4px var(--bg)}
.tl-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px 20px;margin-top:16px}
.tl-chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin-top:14px}
/* In the flow under the picture */
.tl-foot{display:flex;flex-wrap:wrap;align-items:center;gap:6px 28px;margin-top:10px}
.tl .fold{display:flex;align-items:center;gap:10px;min-height:36px;min-width:0;text-align:left}.tl .fold .pic+.pic{margin-left:-16px}.tl button.fold:hover b{text-decoration:underline;text-underline-offset:4px}
.tl .fold .m{min-width:0}.tl .secrets{margin-left:auto;display:flex;flex-wrap:wrap;gap:0 24px}
.tl-key{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:8px;font-size:12px;line-height:18px;color:var(--muted)}
.tl-key span{display:inline-flex;align-items:center;gap:7px}.tl-key svg{overflow:visible;flex:none}
.tl-lock{display:grid;place-items:center;width:30px;height:30px;border:2px solid var(--muted);border-radius:50%;color:var(--muted)}
.sub:empty{display:none}
/* One session */
.tl .big b{display:block;font-size:26px;line-height:32px;white-space:nowrap}
.tl .round b{display:block;font-size:20px;line-height:27px}.tl .round div{display:flex;gap:7px;align-items:center;min-height:24px}.tl .round svg{flex:none}
/* The sidebar: the hours run down */
[data-view=side] .tl{height:100%;overflow:hidden auto;overscroll-behavior:contain}[data-view=side][data-look=timeline] .stage{height:100%}
.tl-top .sdx-top{top:8px;right:8px}
.tl-when,.tl-waits,.tl-rest{margin:0;text-align:center;font-size:13px;line-height:20px;color:var(--muted)}
.tl-when{display:flex;align-items:center;justify-content:center;gap:4px}.tl-when b{color:var(--ink);font-size:15px;white-space:nowrap}
.tl button.tl-step{flex:none;width:28px;height:28px;margin:-4px 0;display:grid;place-items:center;border-radius:6px;color:var(--muted)}.tl button.tl-step:hover:not([aria-disabled=true]){color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}.tl-step[aria-disabled=true]{opacity:.35;cursor:default}
.tl-waits{display:flex;justify-content:center;align-items:center;gap:5px;font-size:12px;color:var(--wait)}
.tl-hour{font-size:12px;line-height:14px;color:var(--muted);white-space:nowrap}.tl-hour.is-now{color:var(--run);font-weight:600}.tl-hour.cut{color:var(--ink);line-height:13px;letter-spacing:-.3px;white-space:normal}
.tl .own{stroke:color-mix(in srgb,var(--c) 70%,var(--bg));stroke-linecap:round}
.tl .tl-block{display:block;text-align:left;font-size:12px;line-height:16px;color:var(--muted);border-radius:6px}.tl .tl-block:hover strong{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.tl-block strong{font-size:15px;line-height:19px;font-weight:600;color:var(--ink);margin-right:6px;white-space:nowrap}.tl-block i{white-space:nowrap}
.tl-block .p{display:flex;align-items:center;gap:5px;color:var(--ink);line-height:0;height:22px}.tl-block .p span{line-height:18px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tl-block .p svg{max-height:22px}
.tl-block .w{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tl .tl-more{display:grid;place-items:center;border-radius:50%;border:1px solid var(--muted);font-size:12px;font-weight:600}
.tl .tl-end{display:grid;place-items:center;border-radius:50%;border:3px solid var(--k,var(--watch));background:color-mix(in srgb,var(--k,var(--watch)) 14%,var(--bg))}
.tl-end:is([data-k=run],[data-k=fresh]),.tl-to:is([data-k=run],[data-k=fresh]){--k:var(--run)}.tl-end[data-k=stop],.tl-to[data-k=stop]{--k:var(--stop)}.tl-end[data-k=fail],.tl-to[data-k=fail]{--k:var(--ink)}.tl-end.me{outline:3px solid var(--c);outline-offset:2px}
.tl-stops{container-type:inline-size;display:grid;gap:10px;margin:8px 14px 4px 58px}.tl .tl-plus{justify-self:start;min-width:24px;height:24px;color:var(--stop);font-size:13px;font-weight:600}
.tl .tl-to{stroke:var(--k,var(--watch));stroke-width:3}
.tl-rest{font-size:12px;line-height:16px;margin:8px 8px 0}
.tl-under>.tabs{margin:10px 6px 0}.tl-under>.tabs button{flex:1;height:36px;padding:0;text-align:center}
[data-view=side] .tl-key{margin:8px 14px;justify-content:center;text-align:center}
.tl-sum{display:flex;justify-content:space-between;gap:12px;min-height:30px;align-items:center;border-top:1px solid var(--hair);font-size:13px}.tl-sum span{white-space:nowrap;color:var(--muted)}.tl-sum b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Only totals */
.tl .bar{height:13px;border-radius:7px;background:var(--c)}
#tl-tip{position:fixed;z-index:30;max-width:300px;padding:8px 12px;border:1px solid var(--hair);border-radius:9px;background:var(--panel);color:var(--ink);font-size:13px;line-height:18px;box-shadow:0 6px 24px rgb(0 0 0/.16);pointer-events:none}
#tl-tip b{font-weight:600}#tl-tip p{margin:4px 0 0;font-size:12px;color:var(--muted)}
/* The bar on top */
.tl-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-right:auto}
.tl-day{display:flex;align-items:center;gap:4px;font-size:13px;white-space:nowrap}.tl-day b{font-weight:600}
.tl-day button{width:28px;height:28px;display:grid;place-items:center;border-radius:6px;color:var(--muted)}.tl-day button:hover:not([aria-disabled=true]){color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}
.tl-day button[aria-disabled=true]{opacity:.35;cursor:default}.tl-day button.link{width:auto;padding:0 6px}
.tl-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;font-size:13px;color:var(--muted)}.tl-crumbs b{color:var(--ink);font-weight:600}
.tl-news{position:relative}.tl-new{display:inline-flex;align-items:center;gap:7px;min-height:28px;padding:0 10px;border:1px solid var(--muted);border-radius:14px;font-size:13px;font-weight:600;white-space:nowrap}
button.tl-new:hover{border-color:var(--ink)}.tl-new i{width:8px;height:8px;border-radius:50%;background:var(--ink)}
.tl-pop{position:absolute;z-index:20;top:calc(100% + 6px);left:0;width:290px;max-width:calc(100vw - 32px);padding:6px;border:1px solid var(--hair);border-radius:10px;background:var(--panel);box-shadow:0 6px 24px rgb(0 0 0/.16)}
.tl-pop button{display:flex;align-items:center;gap:9px;width:100%;min-height:38px;padding:0 8px;border-radius:7px;font-size:13px}.tl-pop button:hover{background:color-mix(in srgb,var(--ink) 7%,transparent)}.tl-pop span:nth-child(2){flex:1;overflow-wrap:anywhere}.tl-pop svg{display:block}
[data-look=timeline] .page{max-width:1440px}
[data-look=timeline] .top{flex-wrap:wrap}[data-look=timeline] .ov-c{flex:1 0 100%;flex-wrap:wrap;justify-content:flex-end}
.tl-bar .tabs button{padding:0 9px}.tl-bar .brief{display:none}
@media (max-width:899px){.tl .old b{max-width:200px}}
@media (max-width:640px){
  [data-look=timeline] .ov-c{position:relative}[data-look=timeline] .ov-c:has(>.tl-bar:not([hidden]))>.ov-gear{position:absolute;top:0;right:0}
  .tl .list>div{min-height:52px}.tl .chip{height:44px}.tl-bar .long{display:none}.tl-bar .brief{display:inline}
  .tl-bar{width:100%}.tl-bar .tabs{flex:1 0 100%}.tl-bar .tabs button{padding:0 2px;font-size:12px}.tl-day button{width:44px;height:44px}.tl-new,.tl-crumbs button,.tl .more,.tl .fold,.tl .list button,.tl .old{min-height:44px}.tl-pop button{min-height:44px}
}
`
