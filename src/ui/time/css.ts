// The styles of the timeline: only a theme's colour variables, so all six fit.
export const timeCss = `
.tl{position:relative;color:var(--ink);font-size:13px;line-height:18px}
.tl-sheet{position:relative}
.tl-sheet>svg.w{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.tl-sheet>svg.w path:not(.tl-mote path){fill:none}
.tl-sheet>:not(svg.w){position:absolute}
.tl b{font-weight:600}.tl i{font-style:normal}.tl button{color:var(--ink)}
.tl .m{color:var(--muted);font-size:12px;line-height:17px}
.tl .thin{stroke:var(--hair);stroke-width:1}.tl .hour,.tl .rule{stroke:color-mix(in srgb,var(--hair) 65%,transparent);stroke-width:1}.tl .tick{stroke:var(--hair)}
.tl .bus{stroke:var(--c);stroke-width:2}.tl .trunk{stroke:var(--c);stroke-width:2}
.tl .rest{stroke:color-mix(in srgb,var(--c) 80%,var(--bg));stroke-width:4;stroke-linecap:round}
.tl .busy{stroke:var(--c);stroke-linecap:round}.tl .busy.run{stroke:var(--run)}.tl .ring{fill:var(--panel);stroke:var(--run);stroke-width:3}.tl .pale{opacity:.5}
.tl .work{fill:var(--c)}.tl .work.run{fill:var(--run)}.tl .work.hollow{fill:color-mix(in srgb,var(--c) 14%,var(--bg))}.tl .work.quiet{fill:var(--muted);opacity:.5}
.tl .hollow{stroke:color-mix(in srgb,var(--c) 14%,var(--bg));stroke-linecap:round}
.tl .noon{stroke:var(--run);stroke-width:1.5;opacity:.5}
.tl .torn{stroke:var(--muted);stroke-width:1.5;opacity:.55}
.tl .veil{fill:var(--bg);opacity:.72}
.tl .lost{stroke:var(--muted);stroke-width:2.5;stroke-dasharray:1 5}
.tl .brace{stroke:var(--muted);stroke-width:1}.tl .lead{stroke:var(--muted);stroke-width:1}
.tl .hush{stroke:var(--muted);stroke-linecap:round;opacity:.38}.tl .hush.t{stroke-width:1;opacity:.45}
.tl .wait{fill:var(--wait)}
.tl .dim{opacity:.22}
.tl .at{transform:translateX(-50%);white-space:nowrap}
.tl .h{font-size:12px;line-height:16px;color:var(--muted)}.tl:not(.no-hours) .near{visibility:hidden}.tl time.now{font-size:12px;line-height:16px;font-weight:650;color:var(--ink)}
.tl .th{font-size:12px;line-height:16px;font-weight:550;color:var(--muted);white-space:nowrap}
.tl .hit{z-index:2;border-radius:8px}
.tl .scale{z-index:2;border-radius:6px;cursor:ew-resize;touch-action:pan-y}.tl .scale:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
.tl :is(.hit,.scale):focus-visible{outline:2px solid var(--ink);outline-offset:0}
.tl .pic{line-height:0;position:relative}.tl .pic svg{display:block}
.tl .cv{flex:none;transform:rotate(90deg);color:var(--muted)}.tl [aria-expanded=true] .cv{transform:rotate(-90deg)}
.tl .cell{display:flex;gap:6px;align-items:center;white-space:nowrap;text-shadow:0 0 2px var(--bg),0 0 2px var(--bg),0 0 3px var(--bg),0 0 4px var(--bg)}
.tl .cell b{overflow:hidden;text-overflow:ellipsis}.tl .cell svg{flex:none}
.tl button.cell:hover b{text-decoration:underline;text-underline-offset:4px}
.tl .cell.pin{font-size:13px;gap:5px}
.tl .chip{z-index:3;display:flex;align-items:center;gap:7px;height:34px;padding:0 6px 0 7px;border:1px solid color-mix(in srgb,var(--st) 55%,var(--hair));border-radius:9px;background:color-mix(in srgb,var(--st) 6%,var(--panel));--st:var(--watch)}
.tl .chip b{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;font-size:13px;line-height:15px}.tl-sheet .chip em{display:none}
.tl .chip svg{flex:none;display:block}.tl .chip:hover{border-color:var(--st)}
.tl .chip[data-kind=fail]{--st:var(--ink)}.tl .chip:is([data-kind=run],[data-kind=fresh]){--st:var(--run)}.tl .chip[data-kind=stop]{--st:var(--stop);border:2px solid var(--stop);padding:0 5px 0 6px}
/* What is for the owner: on its own ground, as wide as the window */
.tl{isolation:isolate}
[data-view]:not([data-view=side]) .tl-sheet::before{content:"";position:absolute;z-index:-1;top:0;left:calc(50% - 50vw);right:calc(50% - 50vw);height:var(--queue,0);background:var(--panel);border-bottom:1px solid var(--hair)}
.tl .amber{fill:var(--amber);stroke:var(--wait);stroke-width:1}.tl .start{fill:var(--panel);stroke:var(--wait);stroke-width:3}.tl .chevron{stroke:var(--wait);stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
.tl .first{fill:var(--honey)}.tl .earlier{fill:color-mix(in srgb,var(--hair) 28%,transparent)}
.tl .gap{stroke:var(--wait);stroke-width:2;stroke-dasharray:6 4}.tl .tl-gap{padding:0 8px;font-size:12px;line-height:18px;font-weight:550;color:var(--wait);background:var(--bg)}
.tl .th-you{display:flex;align-items:center;gap:10px;color:var(--wait);white-space:nowrap}.tl .th-you b{font-size:17px;line-height:24px;font-weight:640}.th-you .pic svg{max-width:29px;max-height:29px}
.tl .tq{display:flex;align-items:center;gap:11px;border-radius:6px;text-align:left}.tl .tq>.pic,.tl .tq>svg{flex:none}.tl .tq>svg{display:block}
.tq-t{flex:1;min-width:0}.tq-t b,.tq-t small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tq-t b{font-size:13.5px;line-height:19px;font-weight:560}.tq.is-first b{font-weight:680}
.tl small{font-size:12px;line-height:17px;color:var(--muted)}.tl button.tq:hover b{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.tl .dia{flex:none;width:10px;height:10px;margin:0 5px 0 4px;border-radius:2px;transform:rotate(45deg);background:var(--amber);border:1px solid var(--wait)}
.tl .over{height:34px}.tq.over b{font-weight:450;font-size:13px}.tq.gone :is(.pic,.dia){opacity:.5}.tq.gone b,.tq.gone strong{color:var(--muted)}.tl strong{font-size:13px;line-height:17px;font-weight:660;color:var(--wait);white-space:nowrap}.tq.over strong{font-weight:500}
.tl .tq-x{z-index:3;height:24px;padding:0 8px;border:1px solid var(--hair);border-radius:6px;background:var(--panel);font-size:12px;opacity:0}.tl .tq-x:hover{border-color:var(--ink)}
.tq:hover+.tq-x,.tq:focus-visible+.tq-x,.tl .tq-x:is(:hover,:focus-visible){opacity:1}.tq.gone+.tq-x{opacity:1}@media (hover:none){.tl .tq-x{opacity:1}}
/* While the button is there, the words beside it end before it: on a narrow page only those of the second line */
.tq.gone{--ignore:var(--restore)}.tq.gone:not(.low):has(+.tq-x) .tq-t,.tq.gone.low:has(+.tq-x) .tq-t small,.tq:not(.low):is(:hover,:focus-visible,:has(+.tq-x:is(:hover,:focus-visible))):has(+.tq-x) .tq-t,.tq.low:is(:hover,:focus-visible,:has(+.tq-x:is(:hover,:focus-visible))):has(+.tq-x) .tq-t small{padding-right:var(--ignore)}
@media (hover:none){.tq:not(.low):has(+.tq-x) .tq-t,.tq.low:has(+.tq-x) .tq-t small{padding-right:var(--ignore)}}
.tl .tl-tail{white-space:nowrap}.tl-tail>:is(strong,b,small){display:block;overflow:hidden;text-overflow:ellipsis}.tl-tail b{font-size:13px;line-height:17px;font-weight:560}.tl-tail:is(.run,.stop) b{color:var(--run)}.tl-tail.stop b{color:var(--stop)}
.tl-tail b::first-letter{text-transform:uppercase}.tl-tail.flat{display:flex;max-width:70%;align-items:baseline;gap:6px}.tq-l{flex:none;text-align:right}.tq-l>*{display:block}
.tl .st{display:flex;align-items:center;gap:7px;max-width:100%}.st>svg{flex:none;display:block}.st>span{min-width:0;overflow:hidden}.st small{display:block;overflow:hidden;text-overflow:ellipsis}.st b{font-size:13px;line-height:17px;font-weight:560}.tl .st.run{color:var(--run)}.tl .st.stop b{color:var(--stop)}.tl button.st:hover small{text-decoration:underline}
.tl-held{display:flex;align-items:center;gap:9px;font-size:12px;line-height:20px;color:var(--wait);white-space:nowrap}.tl-held>svg{width:13px;height:13px;margin-left:1px}
.tl-folds{display:flex;flex-wrap:wrap;gap:0 24px}.tl .tl-fold{display:flex;align-items:center;gap:9px;min-height:30px;max-width:100%;font-size:12px;font-weight:560;color:var(--muted);white-space:nowrap}.tl .tl-fold:hover{color:var(--ink)}.tl .tl-fold.w{color:var(--wait)}
.tl-fold::before{content:"";flex:none;width:6px;height:6px;margin:0 3px 0 5px;border:solid currentColor;border-width:1.6px 1.6px 0 0;transform:rotate(45deg)}.tl-fold[aria-expanded=true]::before{transform:rotate(135deg)}
.tl-fold.still{color:var(--wait)}.tl-fold.still::before{display:none}.tl-fold.still>svg{width:13px;height:13px;margin:0 2px}.tl-fold span{font-weight:450;color:var(--muted);overflow:hidden;text-overflow:ellipsis}
.linked{background:var(--honey)}
/* The work */
.tl .tl-h{margin:0;font-size:17px;line-height:24px;font-weight:640;white-space:nowrap}.tl .tl-h small{font-size:13px;font-weight:520}
.tl .tp{display:flex;align-items:center;gap:8px;text-align:left}.tp>.pic{flex:none;width:38px}.tp.few>.pic{width:24px}.tp>b{min-width:0;font-size:13px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl .tn{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;text-align:left;font-size:13px;line-height:17px;border-radius:4px}.tn>*{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tl .tn:hover span{text-decoration:underline;text-underline-offset:3px}
.tl .did{white-space:nowrap;padding-right:8px;background:var(--bg)}
.tl .tl-pj{display:flex;align-items:center;gap:9px;white-space:nowrap}.tl-pj b{font-size:17px;line-height:24px;font-weight:640;overflow:hidden;text-overflow:ellipsis}.tl-pj small{flex:none}.tl-pj .pic{flex:none}.tl-pj.own b{font-size:13.5px;font-weight:560}
.tl .job{gap:9px}
.tl .burst{z-index:2;font-size:12px;line-height:16px;font-weight:550;color:var(--muted);text-align:center;white-space:nowrap}.tl .burst:hover{color:var(--ink)}
.tl-dot{position:absolute;right:-2px;top:-2px;width:11px;height:11px;border-radius:50%;background:var(--ink);border:2px solid var(--bg)}
.tl button.tl-dot{right:auto;width:24px;height:24px;z-index:3}
/* Words that may lie over a line */
.tl .over-line{white-space:nowrap;text-shadow:0 0 2px var(--bg),0 0 3px var(--bg),0 0 4px var(--bg)}
/* In the flow under the picture */
.tl-foot{display:flex;flex-wrap:wrap;align-items:center;gap:6px 28px;margin-top:8px;padding-top:10px;border-top:1px solid var(--hair)}
.tl .fold{display:flex;align-items:center;gap:10px;min-height:36px}.tl .secrets{margin-left:auto;display:flex;flex-wrap:wrap;gap:0 18px;font-size:12px;line-height:18px;color:var(--muted)}.secrets span{display:inline-flex;align-items:center;gap:5px}.secrets svg{width:14px;height:14px}
.tl-key{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:12px;line-height:18px;color:var(--muted)}
.tl-key span{display:inline-flex;align-items:center;gap:7px}.tl-key svg{overflow:visible;flex:none}
.tl-lock{display:grid;place-items:center;width:30px;height:30px;border:2px solid var(--muted);border-radius:50%;color:var(--muted)}
.sub:empty{display:none}
/* One session */
.tl .big b{display:block;font-size:26px;line-height:32px;white-space:nowrap}
.tl .round b{display:block;font-size:20px;line-height:27px}.tl .round div{display:flex;gap:7px;align-items:center;min-height:24px}.tl .round svg{flex:none}
/* The sidebar: the hours run down */
[data-view=side] .tl{height:100%;overflow:hidden auto;overscroll-behavior:contain}[data-view=side][data-look=timeline] .stage{height:100%}
.tl .tl-who-side{min-height:0;height:68px}
.tl-when,.tl-rest{margin:0;text-align:center;font-size:13px;line-height:20px;color:var(--muted)}
.tl-when{display:flex;align-items:center;justify-content:center;gap:4px}.tl-when b{color:var(--ink);font-size:15px;white-space:nowrap}
.tl button.tl-step{flex:none;width:28px;height:28px;margin:-4px 0;display:grid;place-items:center;border-radius:6px;color:var(--muted)}.tl button.tl-step:hover:not([aria-disabled=true]){color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}.tl-step[aria-disabled=true]{opacity:.35;cursor:default}
.tl .tl-ranges button{flex:1;height:26px;padding:0;text-align:center;font-size:12px}
.tl .tl-stop,.tl .tl-first{display:flex;align-items:center;gap:6px;text-align:left;border-radius:4px}:is(.tl-stop,.tl-first) b{flex:1;min-width:0;font-size:13px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tl-stop>svg{flex:none}.tl .tl-stop b{color:var(--stop)}:is(.tl-stop,.tl-first):hover b{text-decoration:underline;text-underline-offset:3px}.tl-stop small{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl-hour{font-size:12px;line-height:14px;color:var(--muted);white-space:nowrap}.tl-hour.is-now{color:var(--run);font-weight:600}.tl-hour.cut{color:var(--ink);line-height:13px;letter-spacing:-.3px;white-space:normal}
.tl .own{stroke:color-mix(in srgb,var(--c) 70%,var(--bg));stroke-linecap:round}
.tl .tl-block{display:block;text-align:left;font-size:12px;line-height:16px;color:var(--muted);border-radius:6px}.tl .tl-block:hover strong{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.tl-block strong{font-size:15px;line-height:19px;font-weight:600;color:var(--ink);margin-right:6px;white-space:nowrap}.tl-block i{white-space:nowrap}
.tl-block .p{display:flex;align-items:center;gap:5px;color:var(--ink);line-height:0;height:22px}.tl-block .p span{line-height:18px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tl-block .p svg{max-height:22px}
.tl-block .w{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tl .tl-more{display:grid;place-items:center;border-radius:50%;border:1px solid var(--muted);font-size:12px;font-weight:600}
.tl .tl-end{display:grid;place-items:center;border-radius:50%;border:3px solid var(--k,var(--watch));background:color-mix(in srgb,var(--k,var(--watch)) 14%,var(--bg))}
.tl-end:is([data-k=run],[data-k=fresh]),.tl-to:is([data-k=run],[data-k=fresh]){--k:var(--run)}.tl-end[data-k=stop],.tl-to[data-k=stop]{--k:var(--stop)}.tl-end[data-k=fail],.tl-to[data-k=fail]{--k:var(--ink)}.tl-end.me{outline:3px solid var(--c);outline-offset:2px}

.tl .tl-plus{min-width:24px;height:24px;color:var(--stop);font-size:13px;font-weight:600}
.tl .tl-to{stroke:var(--k,var(--watch));stroke-width:3}
.tl-rest{font-size:12px;line-height:16px;margin:8px 8px 0}
[data-view=side] .tl-key{margin:8px 14px;justify-content:center;text-align:center}
.tl-sum{display:flex;justify-content:space-between;gap:12px;min-height:30px;align-items:center;border-top:1px solid var(--hair);font-size:13px}.tl-sum span{white-space:nowrap;color:var(--muted)}.tl-sum b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Only totals */
.tl .bar{height:13px;border-radius:7px;background:var(--c)}
#tl-tip{position:fixed;z-index:30;max-width:300px;padding:8px 12px;border:1px solid var(--hair);border-radius:9px;background:var(--panel);color:var(--ink);font-size:13px;line-height:18px;box-shadow:0 6px 24px rgb(0 0 0/.16);pointer-events:none}
#tl-tip b{font-weight:600}#tl-tip p{margin:4px 0 0;font-size:12px;color:var(--muted)}
/* The line on top, and under it the sentence on the ground of what is for the owner */
.tl-bar{display:flex;flex-wrap:nowrap;align-items:center;gap:6px}
.tl-day{display:flex;align-items:center;gap:2px;font-size:13px;white-space:nowrap}.tl-day b{font-weight:600;min-width:44px;text-align:center}
.tl-day button{width:26px;height:28px;display:grid;place-items:center;border-radius:6px;color:var(--muted)}.tl-day button:hover:not([aria-disabled=true]){color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}
.tl-day button[aria-disabled=true]{opacity:.35;cursor:default}.tl-bar>.link{min-height:28px;padding:0 6px;font-size:13px;white-space:nowrap}
.tl-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;font-size:13px;color:var(--muted)}.tl-crumbs b{color:var(--ink);font-weight:600}.tl-crumbs:empty{display:none}
.tl-news,.tl-who{position:relative}.tl-new{display:inline-flex;align-items:center;gap:7px;min-height:26px;padding:0 10px;border:1px solid var(--muted);border-radius:14px;font-size:13px;font-weight:600;white-space:nowrap}
button.tl-new:hover{border-color:var(--ink)}.tl-new i{width:8px;height:8px;border-radius:50%;background:var(--ink)}
[data-look=timeline] .ov-end{margin-left:auto}.tl-pick{display:flex;align-items:center;gap:8px;height:34px;padding:0 8px 0 4px;border-radius:8px;font-size:14px;font-weight:600;white-space:nowrap}.tl-pick:hover,.tl-pick[aria-expanded=true]{background:color-mix(in srgb,var(--ink) 7%,transparent)}
.tl-pick>span:first-child{flex:none;display:grid;place-items:center;width:28px;height:28px;overflow:hidden}.tl-pick>span:first-child>*{display:block;max-width:28px;max-height:28px}.tl-pick>.n{max-width:150px;overflow:hidden;text-overflow:ellipsis}
.tl-pop{position:absolute;z-index:20;top:calc(100% + 6px);left:0;width:290px;max-width:calc(100vw - 32px);max-height:min(560px,75vh);overflow:auto;padding:6px;border:1px solid var(--hair);border-radius:10px;background:var(--panel);box-shadow:0 6px 24px rgb(0 0 0/.16)}:is(.tl-who,.tl-news) .tl-pop{left:auto;right:0}
.tl-pop button{position:relative;display:flex;align-items:center;gap:9px;width:100%;min-height:36px;padding:0 8px;border-radius:7px;font-size:13px}.tl-pop button:hover,.tl-pop [aria-current=true]{background:color-mix(in srgb,var(--ink) 7%,transparent)}.tl-pop span:nth-child(2){flex:1;overflow-wrap:anywhere}.tl-pop svg{display:block}.tl-pop b{color:var(--wait);font-weight:700}.tl-pop small{min-width:62px;text-align:right;font-size:12px;color:var(--muted);white-space:nowrap}
.tl-pop button>span:first-child{position:relative;flex:none;width:28px;display:grid;place-items:center}
[data-look=timeline]:not([data-view=side]){overflow-x:clip}[data-look=timeline] .page{max-width:1440px}
[data-look=timeline] .top{flex-direction:column-reverse;align-items:stretch;flex-wrap:nowrap;gap:0;margin:0}[data-look=timeline] .ov-c{flex-wrap:wrap;gap:6px 8px;padding-bottom:12px}
[data-look=timeline] .ov-t{position:relative;z-index:5;display:grid;grid-template:auto minmax(24px,auto) / auto auto 1fr;gap:2px 0;padding:14px 0 8px;isolation:isolate}[data-look=timeline] .top h1{grid-column:1/-1}.ov-t>.tl-crumbs{grid-area:2/1;margin-right:14px}.ov-t>.sub{grid-area:2/2}.ov-t>.tl-news{grid-area:2/3;justify-self:end}[data-look=timeline] .ov-t::before{content:"";position:absolute;z-index:-1;inset:0 calc(50% - 50vw);background:var(--panel);border-top:1px solid var(--hair)}
[data-look=timeline] .top h1{font-size:23px;line-height:31px;font-weight:620;letter-spacing:-.3px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}.top h1 em{color:var(--wait);font-style:normal;font-weight:700}
[data-look=timeline] .top h1.quiet{font-size:18px;line-height:26px;color:var(--muted);letter-spacing:0}
[data-look=timeline] .ov-gear{margin-left:-2px}
.tl-bar .tabs button{padding:0 8px}.tl-bar .brief{display:none}
@media (max-width:1240px){.tl-bar .long{display:none}.tl-bar .brief{display:inline}}
@media (max-width:899px){[data-look=timeline] .top h1{font-size:19px;line-height:26px}.tl-pick>.n{max-width:110px}}
@media (max-width:640px){
  .tl .chip{height:44px}.tl-bar .long{display:none}.tl-bar .brief{display:inline}
  .tl-bar{width:100%;flex-wrap:wrap}.tl-bar .tabs{flex:1 0 100%}.tl-bar .tabs button{padding:0 2px;font-size:12px}.tl-day button{width:44px;height:44px}.tl-new,.tl-crumbs button,.tl .tl-fold,.tl-pick{min-height:44px}.tl-crumbs button{margin-block:-10px}.tl-pop button{min-height:44px}
}
`
