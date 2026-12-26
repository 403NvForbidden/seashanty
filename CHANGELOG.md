# Changelog

## 0.2.0

The sidebar and the timeline, drawn anew. Both say first what is for you, and how long it has waited.

**The sidebar: At a glance**
- What is for you on top, the sessions that need you first. Then who works on what and since when, what was finished last, and the hours of today
- It takes the place of “Plain tree”. The other three sidebars are in the gear as before

**The timeline**
- It begins with one sentence: who has waited longest for you, and for what
- A row for each open item, with its true length also when it began days ago, and whether its work went on since
- The work stands below on the same clock, with how it stands now at the right end. The night is narrow
- The number on top is everything that waits for you and that you did not ignore, except the items of a bot that is only for private projects: their number is on the map and in that bot's sidebar. What has no row there is a quiet line: “1 more, private”, or “1 more that cannot be shown”
- “Answered” is what you answered. What you cancelled or put back is “closed by you”, and what a bot settled by itself is said too
- “Today” is the whole day, whatever hours are in view. What counts only those says “in these hours”
- No tick on a session of which nobody said that it is done
- Ignoring an item can be undone in the line that says it
- Of a moment that is over, such as “08 to 20” in the evening: where others may have waited too (a private project, or something that cannot be shown), it speaks only of items with a title, and never says that nothing waited

**Refresh**
- A round arrow beside the time of the data, or the key R after a click into the page, reads everything at once

**Less work for your Mac**
- With many workspaces and sessions the plugin's own process needs about half the processor time with everything closed or with the map, and about a quarter less with the timeline. With a very long history the timeline needs about as much as before
- The new default sidebar also reads today's hours. It needs about a third less than the old one, but up to 40 % more when your sessions have a very long history
- While nothing changes, a page is drawn again once a minute at most, and nothing is written to its storage. Before, that was with every reading
- With the timeline open, and your changes damaged or your bots' homes not listed, it kept asking Orca without a pause. Now it keeps to its rhythm
- Something that cannot be read for a while is one line in the log, not one each minute

**Also**
- In the timeline, work of a session in a workspace without a bot counts for the bot that handed it out last. When a day becomes a sum, its last hand-out to a session that worked later goes on to that later day, so that this stays right
- “Finished at” is the end of the last work, not only the time of Orca's last word
- A bot that asks twice about one thing has waited once, from the first time
- Eight bots have eight colours, and none of them is red, amber or blue, which say something else
- New in what it reads: whether you or a bot changed the state of an item. Nothing else, and the permissions are the same

## 0.1.1

What people ran into with the first version.

**When something is wrong, it says what**
- When Orca cannot be read, the page, the sidebar and the status bar's hint say why: Orca is not where the plugin looks, it took too long, it answered with an error, or its data has a new format
- Orca in the Applications folder of your home works too. On Windows and Linux it says “Mac only”
- A session that failed says so. It was shown as done

**Easier to read**
- “2 for you” instead of “2 waiting”: in Orca, waiting means that an item waits for something else
- The names beside the timeline can be read, and four sessions at once no longer run into the next line
- In the sidebar a session that needs you has its name, and the number beside “You” counts these too, in red
- The status bar says first how many sessions need you
- On the page of one bot the other bots of a project are one line, “3 more bots”, that opens a list when you press it

**For your first day**
- With one or two bots and projects everything stands together, and fits a narrow window
- An empty page says what to do, and the sidebar has a button for the full page
- A new Orca no longer reads “Not read … So the numbers are too low”

**Private projects**
- An item for you that names no work hides its title when its bot has, or had, something in a private project
- Two copies of the plugin on one Mac no longer lose what the other one keeps private

**Also**
- M opens the menu of the session, project or bot you point at or have selected, as Shift+F10 does, also on a line of the timeline
- Old days keep all their work when they are summed up after your Mac changed its time zone
- With everything closed, the plugin asks Orca for less
- After a restart of Orca, old sessions no longer count as new
- Work that failed is counted as failed, not as handed in
- A new bot shows within seconds, and a sidebar without a bot shows the project's sessions
- When the file with the notes about the times is damaged, the plugin begins a new one instead of stopping. The days stay

## 0.1.0

The first public version.

- A full page for one bot, or for all bots in five layouts
- A timeline of a day, for all bots, one bot or one session, with zoom, what waited for you and answers you have not seen
- A sidebar panel that follows the workspace you are in
- A status bar item that says how many sessions are new
- Six themes, light and dark, with motion on or off; and Deep sea, one press for the theme Sea, dark, with you at the top
- Four changes by right click: give a session to a bot, hide a project, pin it, choose who is responsible
- Private projects, which show only a name and a number of sessions
- Your bots' avatars, also pictures you uploaded yourself
- The times of your sessions, kept on this Mac when Orca deletes them with a workspace: in detail for 90 days, then as sums. The gear switches this off, and deletes them
- English and Simplified Chinese
