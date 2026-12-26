# Security

This plugin runs with full access to your Mac, like every Orca plugin that runs a command. What it reads,
runs and stores is listed in the [README](README.md#what-it-reads-runs-and-stores). If you find that it does
anything else, that is a security problem.

## Report a problem

Please do not open a public issue. Use **Security → Report a vulnerability** on
[this repository](https://github.com/403NvForbidden/seashanty/security/advisories/new). Say which version of the plugin and of Orca you
use and how to see the problem, with made-up names instead of your real ones.

Only the newest version gets fixes.

## Where to look in the code

| File | Why |
|---|---|
| `src/run.ts` | The only place that starts a process |
| `src/read.ts` | The three commands that read, and what is kept of their answers |
| `src/click.ts` | Everything that opens after a press, the page's file, and the one command that is not only reading |
| `src/timeline/orca.ts` | Every statement that is asked of Orca's databases. None gives back the text of a chat. Of who changed an item it asks only for the kind, you or a bot, never for a name; and `test/timeline/statements.test.ts` checks that |
| `src/timeline/timeline.ts` | When it looks into them, and what may be written |
| `src/timeline/worked.ts` | When the sessions worked over all days kept, for “work since”. Only in memory, from the plugin's own files |
| `src/timeline/store.ts` | The files with the times of your sessions, and who may read them |
| `src/avatar.ts` | Which files are read for avatars, and how each is checked: a bot's `bot.json`, its `avatar.png` when you uploaded a picture (a square PNG of at most 2 MB that matches the code in `bot.json`; it goes to the page only as an image, and is neither stored nor sent anywhere), and the drawings inside the Orca app |
| `src/worker.ts` | When it reads, what is stored, and the text in the status bar, which changes without a press |
