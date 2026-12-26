# Developing Sea Shanty

In the code, "the owner" is the person who uses the plugin, and "the shell" is the part of a page that
is the same in every theme (`src/ui/app.ts`).

## Files

| File | What it does |
|---|---|
| `src/worker.ts` | The background half: the rhythm, storage, the answers to the pages |
| `src/protocol.ts` | What the pages and the worker say to each other |
| `src/read.ts` | Runs the three Orca commands through an injected runner, checks every field used, drops conversation text and paths |
| `src/where.ts` | Where Orca is on this Mac, or why nowhere |
| `src/run.ts` | The only file that starts a process, and kills it at the timeout |
| `src/model.ts` | Pure functions: owners, states, starts, folds, hidden, pinned and private projects, the snapshot |
| `src/earlier.ts` | What an installation was called before. Empty: this plugin has always had its name |
| `src/self.ts` | The plugin's id, name and page file ending, read from the manifest: the only place that has them |
| `src/click.ts` | Everything a press opens, and the full page's file |
| `src/avatar.ts` | Bot homes, avatar pictures and uploads, each checked before use |
| `src/page.ts`, `src/panel.ts` | The full page and the sidebar: each picks its drawings and starts `app.ts` |
| `src/ui/app.ts` | One page: what is in view, drawing it, and what a press does |
| `src/ui/host.ts`, `src/ui/full-page.ts` | Where a page runs, and what the full page is made of. Another place can show the same page, only to look at: change either with that in mind |
| `src/ui/link.ts`, `src/ui/follow.ts` | The page's side of the contract, and where the owner is |
| `src/ui/cause.ts` | Why Orca cannot be read, in the few ways that differ for the owner |
| `src/ui/graph.ts` | The one adapter from `Snapshot` to what the drawings use |
| `src/ui/words.ts` | The words in the language in use. All of them are in `words-zh.ts` and `words-en.ts`; `tsc` fails when one of the two lacks a word. `word-parts.ts` is what both need |
| `src/ui/themes/`, `layouts/`, `sides/` | The drawings. A theme is one file and one line in `themes/all.ts` |
| `src/ui/shell-css.ts` | What all themes share, also the eight colours of the bots: none is red, amber or blue, and `test/ui/colours.test.ts` measures it |
| `src/ui/sides/glance.ts`, `column.ts` | The sidebar at a glance: pure, what it says; and its drawing |
| `src/ui/motion.ts` | The one switch for what goes on moving: everything a theme draws so, as now, or only the mark of a working session |
| `src/ui/today.ts` | Today's times for that sidebar, asked for once with each new snapshot while somebody sees it |
| `src/ui/time/times.ts` | The timeline on a page: what is looked at, the one question for it, presses, keys, wheel and fingers |
| `src/ui/time/shown.ts` | Pure: a day to what is drawn. Names for ids, without hidden and private projects, cut to the hours in view |
| `src/ui/time/scope.ts` | Pure: bursts, pauses and sums. The worker counts with it too |
| `src/ui/time/clock.ts`, `axis.ts` | Pure: hours and days, and from a time to a place on the line, with cuts and zoom |
| `src/ui/time/queue.ts` | What is for the owner: the sentence, the rows and what is folded |
| `src/ui/time/sheet.ts`, `pieces.ts` | What a view draws on, which keeps elements from one drawing to the next, and what the views share |
| `src/ui/time/all.ts`, `bot.ts`, `session.ts`, `sums.ts`, `side.ts` | The views: all bots, one bot, one session, a day of which only totals are left, the sidebar |
| `src/timeline/orca.ts` | Reads times out of Orca's databases. `SQL` is every statement there is; a test reads them and refuses one that gives text back |
| `src/timeline/lines.ts` | The lines of the files, how each is checked, and what a day is |
| `src/timeline/store.ts` | The files: one writer, no line twice, private projects and bots taken out, old days summed up |
| `src/timeline/day.ts` | Pure: the lines of a day to `TimelineDay`, with bursts and pauses. Usable without the plugin |
| `src/timeline/worked.ts` | When the sessions worked over all days kept, in memory: an item can have waited for a week |
| `src/timeline/timeline.ts` | The look once a minute, what may be written, and the answer to `timeline` |
| `src/types.ts` | `Snapshot` and what leads to it |
| `src/node.d.ts`, `src/node-worker.d.ts` | The few Node calls used here: Orca's typings leave Node out |
| `test/samples/` | Made-up Orca answers |

## Check it

From this folder:

```sh
orca plugin types .                      # once, writes .orca/types
orca plugin test .
npx -p typescript@5.6.3 tsc -p .
orca plugin check . && orca plugin validate .
```

The tests in `test/ui/` draw the pages in a headless browser. They need Node 22.13 or newer and a
Chromium that is already there (from Playwright, Google Chrome, or the path in
`PLUGIN_TEST_BROWSER`, and then no other). Without one they are reported as skipped. With
`PLUGIN_TEST_NEEDS_BROWSER=1` a missing browser is an error.

## Languages

- A page reads `orca.locale`: any Chinese is Chinese, everything else English. A choice in the gear goes
  first.
- The worker has no locale. Every page tells it with `hello` what Orca speaks, and the worker stores it
  for the status bar and its messages. Until a page or the sidebar was open once, these are in English,
  like the manifest, which can only have one language.
- `words`, `ME` and `LOOSE` change with the language: read them while drawing, never when a file loads.
- What English needs more room for is in rules with `:lang(en)`, so that Chinese does not move.
- A place other than Orca that shows the page gives its own `locale` (`src/ui/host.ts`), and keeps
  `language` and `beforeDeepSea` with the other choices it keeps: without the second, Deep sea brings nothing back.

## Rules the worker keeps

- `refresh` is one round for all who ask: a press during one gets its answer, and one within 2 s after it the same. It joins
  a reading that is under way (`read`, `readSlow`) and never starts a second. The rhythm goes on from its end.
- Work of a session of no bot counts in the timeline for whoever handed it out last before it, on any day that Orca still has a
  record of. Two at the same moment, somebody unknown, or a bot that is only for private projects: nobody. One that worked for
  two bots on a day is there once for each (`partsOf` in `src/timeline/day.ts`). A hand-out counts once, by its id (`oneEach`):
  Orca first, and where it does not know the bot any more the files, also those of other days (`reachGivers`). A bot that is
  private now is nobody, whatever a file says.
- A day is built once for each minute, unless something new was found (`built` in `src/timeline/timeline.ts`). Whatever can
  change a day has to be in its key, or raise `news`.
- Every open item is a row, ignored, or in `waiting.withheld`: a number by bot, of private ones and of those nobody can say
  anything of. Where Orca's own command counts more than its records say, the rest is there too.
- The wait planned with a read is kept: when the last page closes, the next read still comes after
  10 s. The model lights a start only when the gap is at most twice the planned wait.
- Orca lists a session or workspace a moment before it is complete. Such a row is left out, or shown
  by its agent when only the name is missing, and the read goes on. Only a field that is missing on
  every row means that Orca changed its format.
- After a restart, a sleep or a failed read, new sessions are only "found", never lit.
- A reading with nothing new builds no picture: the one before gets the new time and version (`nextSnapshot`). The pages
  still hear of it, because the time is news and a timeline looks for its day with every version. A new field of the state
  counts as a change by itself; one that changes with every reading has to be left out in `drawnOf`.
- The starts are stored when a restart would miss something (`lastingStarts`), not with every reading.
- An answer to a page must never cause a read that is news again: news makes the page ask. See `findPlaces`.
- Orca's first answers after its start can lack sessions it still has. So those of the stored baseline are awaited (`waiting`) until a
  read has them: only what was never there is new.
- The page holds the 8 s of a start itself, from the first frame it drew, and draws it in one place.
  A page that was hidden or cut off lights only what was found less than 30 s ago.
- Changes are stored first, one at a time, and only then shown. The state itself is never stored: it
  holds session names.
- The settings are written on the first start, before anything else. If they are missing later, or
  nothing can be read although there is a storage file, the worker shows nothing and offers `reset`:
  a private project could come out otherwise.
- The plugin API names a workspace `identity:<key>`, not by the CLI's id. A page sends the id it has
  to `focus`, and asks again after each new snapshot.
- The timeline waits until the projects and the bots' homes are known: before that nobody can say what is
  private. What belongs to no known project is not written, and asked for again later.
- When in doubt it is private. For an agent in a terminal the map, the work it was handed and its folder are asked:
  one private answer is enough, and a folder deeper than any workspace is no answer. An item is private when
  one of its dispatches was. A bot is private when the owner made it responsible for private projects only.
- A chat counts for the project it is in now. What was written before it moved stays, without a new name. Out of a
  private project, only what begins after it was first seen elsewhere counts: `sessions` in `about.json` knows since when,
  so that a restart changes nothing.
- A look that was under way when the owner chose other private projects, or switched the times off, writes nothing.
- Orca closes a database it does not need, and removes its `-wal` file. Such a one is read as `immutable`, without a
  lock, and again when it changed meanwhile.
- A source whose file is not there, or has no table at all, is an Orca that has not begun with it: nothing is missing
  then. One with other tables but not ours was changed, and one that was there a moment ago cannot be read.
- What was read without a lock is handed on only after the check that nobody wrote meanwhile. Disturbed, or called broken
  by SQLite, it is read once more at once.
- `about.json` that is empty or makes no sense is set aside, and a new one begins (`mend`), with everything that is private by the
  settings to hide again. One that only cannot be read just now is left alone: nothing is read or written until it can be.
- `about.json` is changed only through `changeAbout`, by one copy of the plugin after the other. It is written before the
  files are tidied. When it cannot be read nothing else is read or shown: it says what is private.
- A source of the timeline whose fields changed is off, with one line in the log such as
  `timeline-off turns: turn_completed_at`; the others go on. Without the chats' turns, what the map sees at work
  stands in as an estimate.
- Storage has one key that is shown nowhere: `timeline`, with `import` and `days` (how long the detail is kept, 90
  without it). `import` is the path of a file with turns from before that Orca does not have any more, read at every
  start; what is known already is skipped. One JSON object a line: `v` (1), `session` and `workspace` (Orca's ids),
  `start` and `end` (ms), `state` (of an `interrupted` one 15 minutes count at most).
- Old days are summed up together, by the clock of now, and all sums are written to `folding.json` before the first file is
  replaced: a file has the name of the day it was in the time zone of then.
- Sums are for good, so nothing is summed up before Orca was read (`sumUp`), as long as the times are on. And before a file is
  replaced, the last hand-out of each session goes on to the next file that names this session (`carry` in
  `src/timeline/store.ts`), day after day: else the work of that later day would be nobody's in its sum. Version 0.1.1 reads such
  a line as any other and shows nothing of it, because it ended before that day.
- A day gets its sum when it is older than `days` and the plugin ran on seven days since, by their files or by
  `used` in `about.json`: one wrong clock must not cost a year. `used` holds the last eight, also while the times are off.
