# Sea Shanty

**One calls, the crew pulls together. A map for agent workflow orchestration in Orca.**

Sea Shanty shows your agents at work: which [Orca](https://www.onorca.dev) bot is in which project, which
Claude Code and Codex sessions it has there, which of them need you, and when each of them worked.

![Four bots on the left, drawn as sea animals. Lines lead to three submarines, the projects, and on to the agent sessions in each; one says: Needs you](images/cover.png)

## Install

**Mac only**, with Orca 1.4.318 or newer in an Applications folder.

1. In Orca press **Plugins**, the icon at the left edge of the window.
2. Search for “Sea Shanty” and press **Review & install**. Read what it may do, then press **Install & enable**. Orca asks
   whether you trust where it comes from: press **Install**.
3. Press **Sea Shanty** in the status bar.

Or in a terminal. The first command installs nothing yet: it shows what the plugin may do, and prints a second command
that ends in `--approve` and a code. Run that one when you agree.

```sh
orca plugin install 403NvForbidden/seashanty
```

When you open its page for the first time, it adds a project named “Sea Shanty” to Orca and hides it, because Orca opens
pages only for files of a project. [Remove it](#remove-it) says how to take that away again.

### Update

**Installed in Plugins:** Orca installs a new version by itself, as long as **Update plugins automatically** is on in the “⋯”
at the top right of **Plugins**. It asks you first only when a version wants to do more than you approved. To ask for one
now: **Plugins → Installed**, open the “⋯” of Sea Shanty and press **Check for update**.

**Installed with the command:** Orca does not update it by itself and has no such button for it. Run this now and then:

```sh
orca plugin update 403nvforbidden.seashanty
```

What changed is in the [changelog](CHANGELOG.md).

### If it does not work

First press the round arrow, at the top right or beside the time of the data: it reads Orca again at once.

| What you see | What to do |
|---|---|
| The search finds nothing | Press the round arrow beside the search (“Refresh catalogs”) and search again, or use the command above |
| “Orca was not found” | The plugin looks for Orca only in `/Applications` and in `Applications` in your home folder. Move it to one of them and start Orca again |
| “Mac only” | It does not run on Windows or Linux yet |
| The picture is grey | Orca could not be read just now. The heading says why and how old the picture is; it goes on by itself when Orca answers, and the round arrow tries now |
| “Cannot understand Orca’s data” | An Orca update changed the format. Update the plugin |
| No bot, or only one | That is fine: sessions without a bot are under **No bot**, and bots appear when you create them in Orca |
| Sessions under **No bot** that belong to one | You opened their workspace yourself. Right-click the session and choose the bot |

*Unofficial community plugin, not made by the Orca team.* · [简体中文](README.zh-CN.md)

**Today it is a view.** It draws, and it opens what you press. It starts no agent and gives none any work. Hooks
for the life of a session are planned.

The list you approve is wider than what the plugin does: it also speaks of renaming workspaces, reading
terminals and running Orca's commands, because Orca gives such permissions only as a group. What it really does
is [below](#what-it-reads-runs-and-stores).

## Why the name

A sea shanty is the work song of a ship's crew. One calls, the crew answers, and all pull at the same moment.
With a few bots, each with its own sessions, you are the one who calls, and it gets hard to say who works where
and who needs you. So the map draws **bot → project → sessions**, from Orca's own records.

A session belongs to the bot that opened its workspace. Sessions in workspaces you opened yourself are under
**No bot**, until you [give them to a bot](#what-you-can-change). In the timeline the work of such a session counts
for the bot that handed it out last.

## First steps

1. Press **Sea Shanty** in the status bar, or run **Sea Shanty: open the full page** from the command palette. There is nothing to set up: the picture comes from what Orca already knows.
2. The first time you see the bot with most items for you, of those that have a project. When no bot has one, you
   see your sessions under **No bot**. Choose another bot on the left, or **All bots** at the top right.
3. Open **Sea Shanty** in the right sidebar. It follows you from workspace to workspace, and says first what is for you.

If a session is under **No bot** but belongs to one, right-click it and choose the bot.

The words are English or Simplified Chinese, like Orca, and the gear has a setting for it. Only the plugin's name and its
command in Orca's own lists are always English.

## What you see

| View | What it is for |
|---|---|
| **One bot** | Its projects, and in each the sessions going on. Finished ones are folded into one line, and so are the project's other bots: “3 more bots” opens the list |
| **All bots** | Which projects several bots share. Press a bot or a project to see only its lines, Escape ends that. In a narrow window it says when there is more to the right |
| **Timeline** | What has waited for you and how long, and on the same clock who worked when. [More below](#the-timeline) |
| **Sidebar** | The bot whose workspace you are in, at a glance: what is for you, who works on what and since when, what was finished last, and today's hours |

![One bot with its projects and sessions](images/one-bot.png)

- **Red:** the session *needs you*. It stopped and waits for an answer.
- **Blue:** it is working. **Watching** means that it is done, but something it started still runs.
- **A cross, “Failed”:** its last turn ended with an error. It is neither done nor waiting for an answer.
- **Amber number:** how many items are *for you*, such as a question the bot left. In the picture above it is the amber
  2 beside **Release bot**; where there is more room, as on the cover, it reads “2 for you”.
- Beside **You** are the sums of all bots: items in amber, sessions that need you in red. The status bar says how many
  sessions need you too.
- **“1 of 3 sessions”:** one of the project's three sessions belongs to this bot.
- A session that has just started is lit for 8 seconds. If you were looking elsewhere, its bot keeps a mark.
- Press a session to go to it. For a chat, Orca opens its workspace.
- **The round arrow** beside the time of the data, or the key R after a click into the page, reads everything at once instead of waiting for the
  next turn. The time always changes, also when nothing else did. It changes nothing in Orca.
- When Orca cannot be read, the last picture stays, in grey, with its age and the reason. A number that is not known
  reads “?”, and “3+” means at least 3.

### The sidebar

![The sidebar beside a chat: the bot, one session that needs you and one item with how long each has waited, the sessions that work and since when, the last finished ones, and a strip with the hours of today](images/sidebar.png)

From top to bottom: the bot; what is for you, first the sessions that need you, in red, then its items, the longest wait
first; what goes on now, by project; what was finished last; and today's hours, with the way to the timeline. The
session you are in is marked **Here**. The “⋯” opens the full page and the settings. The gear has three other sidebars.

### The timeline

**Map** or **Timeline**, at the top, shows *who works where* or *when*. The timeline is there to find where your work is
stuck. One day at a time, from top to bottom:

- **One sentence**: who has waited longest for you, how long, and for what.
- **For you**: a row for each open item, the longest wait first. What began before today stands in a narrow part on the
  left. “1 h 25 min work since” means that the sessions its work went to went on; “no work since” that they stand still.
  Without such a link nothing is said. The number counts everything that waits and that you did not ignore: an item about
  a private project is one quiet line, “1 more, private”, and so is one of which nobody can say what it is about. Only
  the items of a bot that is there for private projects alone are not in it: their number is on the map and in that
  bot's sidebar. Of a moment that is over: where others may have waited too (a private project, or something that cannot
  be shown), it speaks only of items with a title, and never says that nothing waited. What you answered or closed today
  is one line that you can open.
- **The work**, on the same clock: a line for each bot in each project, or for one bot a line for each session. At the
  right end is how it stands now.

![A day of all bots: on top four items with how long each has waited, two of them from days before; below a line for each bot in each project, thick where it worked](images/timeline.png)

![The same day of one bot: its sessions by name, each on a line of its own, and at the end of each whether it works, is done or needs you](images/timeline-one-bot.png)

Press a line to see that bot, a session to see its rounds, a burst to zoom in; Escape goes one step back. Turn the
wheel on the hours to zoom, or use + and −, with two fingers on glass. Another bot, or all of them, you choose at the top
right. **Ignore** takes an item out of this picture only. The sidebar has a timeline too: choose it in the gear.

What it does not know: sessions that were deleted before the plugin first read them; when an agent in a terminal
really worked, so that is judged by its messages and drawn hollow; hours in which Orca was closed, which are dotted;
why a session stands still; and whether work handed out again was a correction or something new. After 90 days only
totals are left.

It starts in the theme **Sea**, as in the pictures here, light or dark as Orca is. The gear has six themes, five
layouts for all bots, four kinds of sidebar, light and dark, motion on or off, and English or Simplified Chinese.
**Deep sea**, beside the themes, sets three of these at once: Sea, dark, and the layout with you at the top. The next
theme you choose brings back the layout and the light you had.

![The six themes](images/themes.png)

## What you can change

Right-click a session, a project or a bot, press the “⋯” beside it, or press M or Shift+F10 on it:

- **Give a session to a bot**, when Orca's record is missing or wrong.
- **Hide** a project. It comes back by itself while a session in it needs you or has just started; a
  private one does not.
- **Pin** a project to the front.
- **Choose the projects a bot is responsible for**, so that its line is there before it has a session. One that
  Orca does not have any more stands in that list as “A deleted project”, until you take it out.

Each of these four can be undone right after.

In the gear you can also choose a **main bot**, the one you talk to most: it stands beside you at the top. And
**private projects**: such a project shows only a lock, its name and its number of sessions, and a line only
to a bot you chose for it. These two have no undo; choose again to change them. What an item for you is about, the plugin
can only tell from work that was handed out for it. Without such work it shows only a number when the bot has, or
had, something in a private project. If a bot that never worked there asks you about one, nobody can know that, and the
title shows.

Under **Times of the sessions** you switch off that it [keeps them](#the-times-it-keeps).

All of this changes only the plugin, nothing in Orca.

![The menu of a session, and a private project](images/menu-and-private.png)

## What it reads, runs and stores

**Why full access.** Orca's plugin API does not tell which bot a session belongs to, so the plugin asks the
`orca` command. A plugin that runs a command needs Orca's *full access*, and Orca cannot limit that to a
list. This is the list, and the code is here to check it:

| | |
|---|---|
| **Runs** | `orca worktree ps`, which only reads: every 10 s while its page or sidebar is open, every 30 s otherwise, and sooner after a change of an agent, a press, or the round arrow |
| | `orca bot list` and `orca bot item list`, which only read: every 60 s, and only while its page or sidebar is open, and at once when there is a new bot or you press the round arrow. Also once at the start, as soon as Orca has answered (when `orca bot list` fails then, again once a minute until it works), and when you press a bot that Orca does not find |
| | `orca plugin open`, when you open its page for the first time, or when Orca has lost it |
| **Reads** | The answers of these commands. They contain pieces of your conversations, which are dropped at once |
| | From Orca: its lists of workspaces and projects, which workspace you are in, and that an agent's status changed |
| | Files: each bot's `bot.json`, for its avatar; the avatar pictures inside the Orca app; `avatar.png` in a bot's own folder, when you gave the bot a picture of your own; and the names of the folders in Orca's `plugins-data`, to find its own. Also a file of earlier times, but only when you name one in its storage by hand: see [DEVELOPING.md](DEVELOPING.md) |
| | Orca's own databases, once a minute, and about every 10 s while the timeline of today or the sidebar **At a glance** is on screen; for another day only the titles on it, once, when you open it. Not at all when the times are switched off. Without changing them: times, ids, states, folders, the names of sessions and agents, the titles of items that wait for you, and whether you or a bot changed the state of an item. The text of a chat never leaves the database: it is only compared there with the session's name |
| **Stores** | In its own data folder: random ids, times, counts, your changes and settings, which items you ignore, and the names of your private projects |
| | In a folder of its own: [the times of your sessions](#the-times-it-keeps), with most of their names, unless you switch that off. No conversation text and no paths anywhere, and none of all this in a log |
| **Adds to Orca** | One empty file in its data folder, and that folder as a project named “Sea Shanty”, because Orca opens pages only for files of a project. It hides this project from your sidebar right away. Both only when you first open its page |
| **Changes in Orca** | The text of its own item in the status bar |
| **Opens** | A session, a workspace, a bot or its own page, only when you press something |
| **Does not** | Use the network, send messages, start agents, or change a bot, an item or any project of yours |

### The times it keeps

Orca deletes a session's times together with its workspace, so Sea Shanty keeps its own, unless you switch that
off in the gear. It stores:

- **For each session:** when it worked, and when it stood still for a question; its name, agent, project and bot; and
  who set it to work: you, another agent, a schedule or a command, never what was said.
- **Only for a bot's own chat:** how many messages came in, by kind of sender: you, another agent, a schedule or a
  command.
- **For work that was handed out:** when, to which session, by which bot, and when it came back; whether it failed, or
  went to a session that had handed in before; and when the session asked back.
- **For an item that waited for you:** its number and bot, from when to when, whether you answered or closed it, or a bot
  ended the wait, and which projects and bots its work went to. Not its title.
- **In which minutes it looked**, and what it could not read then.

A name that stands in a message is left out, and so is every name of an agent in a terminal: then only the agent and
the time stand there.

Of a private project it stores only how many sessions worked on a day. The same goes for the chats of a bot that you
made responsible for private projects and no others; its sessions in open projects are kept without it. A project that
is gone from Orca counts as an open one, unless you had made it private, until you take it out of the bot's list. When it is in
doubt whether a session belongs to a private project, it keeps none of its times. Of a session that moves out of one it
keeps only what begins afterwards, without its name. To know these again it notes a code for each private session,
made from Orca's random id, and since when it is open. For each private project it also notes which bots have, or had,
something in it, only by their random ids: that is how it knows whose titles to hide.

The files are in `~/Library/Application Support/Sea Shanty/timeline/`, one for each day, and only your account can
read them. After 90 days, once Orca was used on seven newer days, only a sum per bot and project stays of a day.
Only the last work handed to a session that worked later is noted again on that later day, until that one is a sum too.
Days become sums also when you switch the times off and leave the old ones: then it notes in `about.json` the last eight days on
which it ran, and nothing else about them, and still which projects and bots are private.
**To delete them**, switch the times off in the gear and choose “Delete them”; or, when the plugin is uninstalled, delete
the folder. If you delete it while times are kept, a new one begins with what Orca still has. Backups such as Time
Machine keep old copies, also of what you deleted or made private later. **On another Mac**, copy the folder there
before you install the plugin: old days keep the names of their projects, and bots that Orca does not know there have
none.

The first time, it reads everything Orca still has. That takes a few seconds, in which the page may stand still for a
moment.

## Limits

- **Mac only**, with Orca in `/Applications` or in `Applications` in your home folder.
- Only sessions in Orca **on this Mac**: nothing from remote servers, and nothing that runs outside Orca.
- **Not on your phone**: Orca's phone app shows no plugins yet.
- The map leaves out sessions that another project session started, in the same project or not, and misses one that
  opens and closes between two reads. The timeline has both, as long as Orca still has their record when it looks. So
  the two can show different numbers.
- Bot avatars come from the Orca app on your Mac, and your own pictures from the bot's folder there. A new one
  shows within a minute. If an Orca update moves them, you see the first letter of the bot's name.
- The commands' answers are not a fixed format. If an Orca update changes them, the plugin says so and draws
  nothing until it is updated.

## Remove it

1. If you ever opened its page: at the bottom of Orca's sidebar open **Hidden projects**, show **Sea Shanty**
   again, and choose **Remove Project** in its menu.
2. In **Plugins → Installed**, open its “⋯” and press **Remove…**. Orca deletes its data folder too.
3. Delete `~/Library/Application Support/Sea Shanty`, with the times it kept: Orca leaves that folder.

## Build and test

There is no build step and no package to install. With Orca on your Mac, from this folder:

```sh
orca plugin types .        # once
orca plugin test .
orca plugin check .
```

The tests use made-up data only. How the code is arranged is in [DEVELOPING.md](DEVELOPING.md). Bugs and
ideas are welcome as issues; please do not paste real session names. For security see
[SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). All pictures here show made-up bots and projects. The sea animals in them are drawn for this plugin; in
Orca you see your own bots' avatars, which belong to Orca's makers or to you, are not part of this repository, and are
not covered by its licence. Names of products belong to their owners.
