// What goes on moving, in one place. Today that is everything a theme draws so: what works, waits, watches, and the
// marks on their way along the lines.

/** `true`: only the mark of a working session goes on moving; everything else moves once and stands still. */
export const ONLY_WORK_MOVES = false

/** The part of a working session's mark that moves, in each theme and each sidebar, and the round arrow while it reads. */
export const WORKING = '.sea-run .sea-prop,.ck-ses[data-kind=run] :is(.ck-spin,.ck-turn),.fo-ses[data-k=run] .gl,.pr-dots circle,.sf-spin,.dk-sym-run,.t3-s[data-k=run]>.t3-i>svg,.t2-breath,.ov-renew>svg'
/** Comes after all other styles. The small mark of Console has a part that turns, and shows it only here. */
export const onlyWork = `[data-motion=on] :not(:is(${WORKING})),[data-motion=on] ::before,[data-motion=on] ::after{animation-iteration-count:1!important}
[data-motion=on] .ck-ses[data-kind=run] .ck-turn{display:inline;animation:ck-spin 1.8s linear infinite;transform-origin:24px 23.5px}`
