# Task links, a calmer board, Today focus, calendar, scratch pad and stats (slices 42 to 49)

Status: **planned Dec 24, 2026, waiting for Aym's go.** Asked for by Aym in chat the same day:
the board has "way too many on there", and the aim is "clean and organzied and concise".
Nothing is built. Branch `board-links-and-focus`, local only, cut from `build-public-hq` at
`88722d2`. Pushing, merging, deploying and any hosted database or settings change each wait for
Aym's yes.

Mockups (made-up data, one file, works on a computer and a phone, light and dark):
`~/aym/agents/outputs/claude/2026-12-24-hq-board-links/mockups.html`, with 28 screenshots in
the `screenshots/` folder beside it. They are outside the repository on purpose: they are not
app code.

## What exists today (checked in the code)

- **Links are already in the database.** `item_waits` holds "this task waits on that task",
  and a database trigger refuses loops (`refuse_waits_cycle`, migration
  `20261102190000_items.sql`). Only the task's own page shows them, and only one way round:
  "Waiting on". Nothing shows what a task is **holding up**.
- **Board** (`src/components/board-view.tsx`, `src/lib/items/board.ts`): three columns, To do,
  Doing, Done (last 14 days). Whole page scrolls; headers scroll away; each card carries its
  Move buttons; a phone stacks all three columns into one long page.
- **Calendar** (`src/components/calendar-board.tsx`): 3 days or a week, blocks stacked under
  each day. The whole page scrolls, so day names scroll away.
- **Board and calendar already read the same tasks.** A move on one is saved to the same row
  the other reads. What is missing is that each shows the other's fact (the calendar does not
  say Doing or Waiting; neither refreshes while the other is open in another tab).
- **Today card page** (`src/app/(hq)/today/[[...card]]/page.tsx`): Overdue, Today, and a closed
  No date group. No suggestions and no view of what holds what up.
- No scratch pad, no stats page, no record of agent runs.

## Reference patterns (Mobbin and the Hermes Agent board, Dec 24)

Patterns only. The screens keep HQ's "Sharp tool" look and nothing is copied.

| Pattern | Seen in | What HQ takes |
| --- | --- | --- |
| Columns that include a "can start" state apart from "not yet" | Hermes Agent (todo, ready, running, blocked, done), Slack Lists (Blocked column) | Waiting and Ready as two columns, worked out from the links, not set by hand. |
| A detail panel that slides over the board, so cards stay small | Jira ("open in sidebar"), Hootsuite, Hermes Agent drawer | Cards lose their buttons; the panel holds state, links, notes. |
| "Waiting on" and "Blocking" named in words on the task | Bonsai, Linear | Two lists in the panel: Waiting on, Holding up, each row with its state in words. |
| Boxes joined by arrows, left to right, for dependencies | Jira Plans dependencies view, Cofounder | One chart per project, with a list version for screen readers and small screens. |
| Day names fixed above a scrolling grid | Amie, ClickUp planner, Motion | Frozen day names; the grid scrolls by itself. |
| A headline number, then a short bar list | Asana dashboard, Toggl Track, Jobber Insights | Each stat is one sentence, one small chart, one "what to do". |

Hermes shows no tokens or cost per task; its run history is one row per attempt. Its docs
describe no automatic trimming of Done, so "Done kept short" below is HQ's own rule.

## Slices, in build order

| # | Slice | What you can see when it is done | Database | Blocked by |
| --- | --- | --- | --- | --- |
| 42 | **Links, both ways.** One shared piece of logic says for any task: Waiting or Ready, what it waits on, what it holds up, and how many tasks finishing it would free. The task page gains "Holding up" and a picker that works in both directions. Lists and cards show "Waiting on 2" and "Holding up 3" in words. | Open a task: both lists, each row with its state. Add a link from either side. A loop is refused in words. | None. Uses `item_waits` and its loop guard. | — |
| 43 | **Flow chart per project**, at `/projects/<id>/flow`, linked from the project page. Left to right; tasks in other projects appear marked with their project; unlinked tasks are counted below. A list version sits under it. | The chart for a project, readable at phone width inside its own scroll box. Tapping a box opens the task. | None. | 42 |
| 44 | **Board.** Four columns: Waiting, Ready, Doing, Done. Headers stay put; each column scrolls by itself; small cards; a side panel for detail and moves; filters for project, priority and search; Done shows the last 7 days, six at first; one progress bar for the filtered board. A phone shows one column at a time. | The mockup's Board screen, on real data. | None if Waiting and Ready are worked out (choice 1). | 42 |
| 45 | **Today card.** Opened, a project card shows "Start here" (up to three tasks, each with its reason), "Also today", and two closed groups: Holding others up, All open tasks. | The mockup's Today card. Reasons are plain: "Frees 8 tasks", "overdue by 1 day", "already started". | None. | 42 |
| 46 | **Calendar.** Day names stay put; the grid scrolls by itself; each block says its state (Ready, Doing, Waiting, Done) and opens the same side panel as the board. A change on the board or calendar shows on the other as soon as it is opened or focused. | Move a task to Doing in the panel on the calendar; the board shows it under Doing without a manual reload. | None. | 44 (shares the panel) |
| 47 | **Scratch pad.** A Note button in the frame on every page, a `/notes` page, and "Make task" on a note (pick a project or the Inbox). The note stays, marked with the task it became. | Jot a note from the board, find it on the Scratch pad, turn it into a task that appears under Ready. | New table `notes`: text up to 2,000 characters, the account, created time, and the task it became (cleared if that task is deleted). Row-level security, the two-account isolation test, a demo cap. | — |
| 48 | **Stats**, at `/stats`: five stats (below), for 7 or 30 days. | The mockup's Stats screen, on real data, each with a text version. | One new column on `items`, `doing_since`, set by a trigger when a task enters Doing (choice 5). Everything else comes from columns that exist. | 42 |
| 49 | **What the agent is doing.** Not built in this round. See its own section. | — | New table `agent_runs`, later. | Slices 39 to 41 (held by another session) |

Slices 43, 45, 47 and 48 touch different files and could be built side by side after 42.
Slices 44 and 46 share the side panel, so 44 goes first.

```mermaid
flowchart LR
  S42[42 Links both ways] --> S43[43 Flow chart]
  S42 --> S44[44 Board]
  S42 --> S45[45 Today card]
  S42 --> S48[48 Stats]
  S44 --> S46[46 Calendar]
  S47[47 Scratch pad]
  A[39 to 41 Agent connection, other session] --> S49[49 Agent activity]
```

## The five stats

Chosen because each one can change what you do next. All come from your own tasks.

1. **Where the work went:** tasks done per project. *Is that the project you meant to push?*
2. **Going quiet:** projects with open tasks and the longest gap since anything was done.
   *Do one task there, or pause the project.*
3. **Biggest bottlenecks:** open tasks that hold up the most others, counting chains.
   *Do these first.*
4. **Stuck in Doing:** tasks in Doing for 5 days or more, and how many are in Doing at once.
   *Finish, split or move back.*
5. **Added and done, by week:** eight weeks. *If added stays above done, add less or cut.*

Left out on purpose: streaks (Achievements has them), time of day, priority mix, averages.

## Slice 49: what the agent is doing, and what can honestly be known

It needs the agent connection, the owner on a task and the hold (slices 39 to 41).

- **Progress and run history: knowable.** Once an agent takes a task through HQ's connection,
  HQ sees every call it makes: took it, added a note, edited, handed back. One row per run in
  `agent_runs` (task, agent, started, ended, how it ended) gives a history like Hermes's.
  "Progress" is the last thing the agent told HQ, not a percentage: an agent has no honest
  percentage to report.
- **Tokens: not visible to HQ by itself.** HQ never runs the agent, so it never sees the model's
  usage. Tokens can reach HQ in two ways. (a) The agent's tool reports them at hand-back. That
  is self-reported and an agent often does not know its own totals. (b) A small script on your
  computer reads the tool's own session records when a session ends and sends the totals to HQ
  with the task's reference. Claude Code keeps per-message usage in its session records and
  can also export usage figures; the exact fields must be confirmed against its documentation
  before this is built. Route (b) is the reliable one, and it only covers sessions on a
  computer where the script is installed.
- **Cost on a subscription is an estimate.** A subscription is a flat fee, so no task has a
  real cost. HQ can show "about $X at API list prices", worked out from tokens and a price
  table that HQ must keep up to date. It will be labelled as an estimate everywhere, and
  tokens shown beside it, because tokens are the measured part.
- Tokens are counted per session. A session that works on two tasks cannot be split fairly;
  HQ will show it against the task it was started for and say so.

## What is risky

- **Spec changes.** P14 (Today card), P55 (board: four columns, Done 7 days, one column at a
  time on a phone, where the spec says the columns stack) and P56 (calendar) change, and
  links both ways, the flow chart, the scratch pad and stats are new. The spec is read-only
  for agents: the wording goes to Aym for a yes before slice 42 starts.
- **Board rewrite.** Mouse drag, arrow keys, Move buttons and screen-reader announcements all
  work today (checks 70, 71) and must still work in four columns with two of them worked out.
  A card dragged onto Waiting or Ready means "To do"; which of the two it lands in is decided
  by its links. The drag test has failed at random before (`board.spec.ts:196`).
- **Side panel in this Next.js version.** The repo warns its Next.js differs from the usual.
  The panel must work with no script (a plain link to the task page) and be read from
  `node_modules/next/dist/docs/` first.
- **Flow chart layout.** Drawn by hand as SVG, no new package. Long arrows can pass behind
  boxes (visible in the mockup's Ledgerly chart). Limit: 60 boxes per chart, then "show the
  list". If it reads badly on real data, the fallback is the list version alone.
- **Another session is changing the same area.** Slices 39 to 41 add an owner to tasks, new
  tables and a database rule that every public table must carry ("no agent tokens"). The
  `notes` table and `doing_since` must be given that rule once it lands; whichever merges
  second rebases. This branch does not touch sign-in, `/mcp` or agent files.
- **Speed.** "Frees N tasks" walks chains. Accounts hold up to a few thousand tasks; the walk
  is done in memory on links already loaded, and is unit-tested at 2,000 tasks.

## How each slice is checked

Every slice: the test is written first and seen failing; `npm run check` passes; screenshots
at 390px and on a computer, light and dark; no sideways scroll; no content-policy violation.

| Slice | Checks |
| --- | --- |
| 42 | Unit tests on the link logic (waiting, ready, holding up, chains, a done blocker frees the task). Browser: add a link from each side; a 2-step and 3-step loop refused in words; account B never sees A's links. |
| 43 | Unit tests on the layout (a task is always right of what it waits on; no two boxes overlap). Browser: chart and list show the same tasks; keyboard reaches every box. |
| 44 | Checks 70 and 71 rerun on four columns. New: headers stay visible after scrolling a column; a column scrolls without the page; filters narrow and the counts follow; Done shows six, then older; a task whose blocker is ticked moves from Waiting to Ready. VoiceOver run by Aym. |
| 45 | Unit tests on the ranking and the reason words. Browser: check 82 still passes; the top suggestion is the task that frees the most. |
| 46 | Checks 72 and 73 rerun. New: day names visible after scrolling; a state change in the panel shows on the board. |
| 47 | Two-account isolation test on `notes`. Browser: save from the frame on three different pages; make a task; delete a note; a 2,001-character note refused in words with the text kept; text shown as plain text. |
| 48 | Unit tests on each stat with a fixed clock. Browser: numbers match a seeded account; each chart has a text version. |

Each batch of two or three slices gets an independent check in a fresh chat before any merge.

## Security

- `notes` holds free text typed by the user: stored and shown as plain text, length-capped,
  private to the account by row-level security, covered by the isolation test, capped for
  demo accounts, and included in export and account deletion when those are built.
- No new package, no new secret, no new outside service, no new public route.
- The flow chart and stats render task titles as text nodes only (no raw HTML, as lint enforces).
- Slice 49, later: tokens sent from a computer use that computer's own key, write-only, and
  HQ stores counts, never prompts or code.

## Not in this round

Live updates across devices (plan slice 7), a hand-set Blocked column with a reason,
ordering cards by hand, subtasks, per-task progress bars, a month view, estimates or dates
worked out from links (the spec rules those out), and slice 49.

## Decisions (Aym, Dec 24, 2026: "Use its picks")

1. **Columns:** Waiting, Ready, Doing, Done. Waiting and Ready are worked out from the links.
   No hand-set Blocked column for now.
2. **Starting a task that is still waiting:** allowed, with a warning that names how many
   tasks it still waits on.
3. **Board on a phone:** one column at a time, with the four counts as buttons.
4. **Done:** the last 7 days, six shown, older on request up to 14 days.
5. **"Stuck in Doing":** add the `doing_since` column in slice 48.
6. **Progress bar:** one bar for the whole filtered board.

The mockups match these (Start is "Start anyway" with a warning on a waiting task).

Defaults taken without asking, cheap to change: Stats and Flow in the side menu on a computer
and reached from Today and the project page on a phone; the Note button bottom right; at most
three suggestions; the reason order (frees others, overdue, due today, started, priority).

## Proposed spec wording (not in docs/SPEC.md yet; needs Aym's yes)

"Task" below is what the spec calls an item.

### Changed

**3.3, "Waiting on"**

- Old: "While it waits, it shows "Waiting on:" with their titles and stays out of Today. When
  the last item it waits on is ticked done, it becomes ready by itself. There are no chains,
  timelines or calculated start dates."
- New: "While it waits, it shows "Waiting on:" with their titles and stays out of Today. When
  the last item it waits on is ticked done, it becomes ready by itself. An item also shows
  what it is **holding up**: the open items that wait on it. A link can be added from either
  item. Items can never wait on each other in a loop. There are no timelines or calculated
  start dates."

**P53, State** (one sentence changes)

- Old: ""Waiting on" stays a mark on the item, not a state."
- New: ""Waiting on" stays a mark on the item, not a state. A To do item is shown as
  **Waiting** while an item it waits on is open, and as **Ready** otherwise. An item that is
  still waiting can be moved to Doing; HQ warns and says how many items it waits on."

**P55, Board**

- Old: "A board shows items in three columns, To do, Doing and Done, each with its name and a
  count. ... The Done column shows the last 14 days. ... The board can be filtered by project.
  At phone width the columns stack as sections."
- New: "A board shows items in four columns, Waiting, Ready, Doing and Done, each with its
  name and a count. Waiting and Ready are the To do items, sorted by HQ from their links, so
  a card moved to either one becomes To do and lands where its links put it. The column names
  stay in place and each column scrolls by itself. A card shows the title, project, priority,
  due date and, in words, how many items it waits on and holds up. Choosing a card opens a
  side panel with its details, its links and its moves; the panel's task link works without
  the script. A card can still be moved by its Move controls, by the Left and Right arrow
  keys, or by dragging with a mouse, and each move is announced to screen readers. Moving a
  card to Done ticks the item; moving it out reopens it. Done shows the last 7 days, six
  cards at first, with older ones on request up to 14 days. A bar above the columns shows, in
  color and in words, how many items are done this week, doing, ready and waiting. The board
  can be filtered by project and priority and searched by title; the counts and the bar
  follow the filter. Cards follow the list order (P52) and cannot be ordered by hand. At
  phone width one column shows at a time, chosen from four buttons that carry the counts."

**P56, Calendar** (two sentences added, nothing removed)

- Add: "The day names stay in place and the days scroll by themselves. Each item also shows
  its state in words (Waiting, Ready, Doing or Done) and opens the same side panel as the
  board, so a change made on the calendar shows on the board, and the other way round, the
  next time that view is opened or returned to."

**P14, Today** (the sentence on what a project card opens)

- Old: "A project card shows the project's color, its counts in words and its most urgent
  item, and opens that project's items for today with the undated ones in a closed group."
- New: "A project card shows the project's color, its counts in words and its most urgent
  item. It opens to **Start here**: up to three of the project's ready or started items, each
  with its reason in words (it frees other items, it is overdue, it is due today, it is
  already started, it is high priority), then **Also today** for the rest that are overdue or
  due today. Two closed groups follow: **Holding others up**, and **All open tasks**, which
  includes waiting and undated items."

**3.4, where views are reached** (one line added)

- Add: "Stats and the scratch pad are in the side menu on a computer; on a phone Stats is
  reached from Today, a project's flow chart from the project's page, and the Note button is
  on every page."

### New

- **P73. Flow chart:** Each project has a flow chart of its linked items, drawn left to
  right so an item is always to the right of everything it waits on. Each box shows the
  title and the state in words. An item from another project is shown with that project's
  name. Items with no links are left out and counted below the chart. The same content is
  given as a list. A chart of more than 60 items shows the list only.
- **P74. Scratch pad:** A Note button on every page saves a short note (up to 2,000
  characters) without leaving the page. The scratch pad lists notes, newest first. A note can
  be made into a to-do in a chosen project or the Inbox; the note stays, marked with the
  item it became. A note can be deleted. Notes are private to the account (P1) and shown as
  plain text.
- **P75. Stats:** A Stats page shows five things for the last 7 or 30 days, each with a
  sentence, a small chart with a text version, and a suggestion: items done per project;
  projects with open items and the longest time since one was done; the open items that hold
  up the most others, counting chains; items in Doing for 5 days or more; items added and
  done per week for eight weeks. Everything is worked out from the account's own items.
- **P76. Agent runs** *(later, after P71)*: An item worked on by an agent shows each run:
  when it started and ended and how it ended. Tokens show only when the agent's tool or a
  script on the user's computer reports them. Cost is always labelled as an estimate at list
  prices.

### New acceptance checks

111. Make X wait on Y from Y's page. X shows "Waiting on: Y" and Y shows "Holding up: X". Making Y wait on X is refused in words.
112. **(P55)** With X waiting on Y: X is under Waiting and Y under Ready. Tick Y: X is under Ready with no other action. Start X while it waits: a warning names what it waits on, and X is under Doing.
113. **(P55)** Scroll a column with 30 cards: its name and the other columns stay in place. Done shows six cards and offers the older ones. At 400 pixels wide one column shows, and the four buttons carry the counts.
114. **(P55)** Choose a card: the side panel shows its details, Waiting on and Holding up. Filter by project: the counts and the bar change to match.
115. **(P14)** Open a project card: the first item under Start here is the one that frees the most other items, and its reason says so. All open tasks is closed and lists every open item of the project.
116. **(P56)** Scroll the calendar: the day names stay in place. Set an item to Doing in the calendar's panel: the board shows it under Doing.
117. **(P73)** A project with A, then B waiting on A, then C waiting on B shows A, B, C left to right, and the list under it names the same three.
118. **(P74)** Save a note from the board and from a project page: both are on the scratch pad. Make one into a to-do: it is in the chosen project and the note says which item it became. Account B sees none of A's notes.
119. **(P75)** With a seeded account, each of the five stats shows the expected number and its text version agrees with its chart.

## Going live (slices 42 to 48)

Nothing here has been done. Each step needs Aym's yes at the time; none of it is covered by
the approval to build. The order matters: `src/lib/items/data.ts` reads `items.doing_since`
in every item list (Today, the board, the calendar, a project's page, Stats), so the new code
shows an error on all of those pages if it is deployed before the column exists.

1. **Independent check passed** on the commit to be merged, and Aym says "merge".
2. **Look at what the hosted database already has**: list its migrations and compare with
   `supabase/migrations/`. Any earlier file that is missing there (for example the sign-in
   ones from another branch) goes first, in file-name order, under that branch's own go-live
   list.
3. **Apply the two new migrations to the hosted database, before any deploy**, in this order:
   1. `20261224170000_notes.sql` (the `notes` table, own-rows rules, a 200-note cap for the
      demo account).
   2. `20261224180000_items_doing_since.sql` (the `items.doing_since` column, filled from
      `updated_at` for tasks already in Doing, and the trigger that keeps it).
   Both only add things. The code that is live at that moment does not know about them and
   keeps working, so there is no gap for people using the site.
4. **Confirm they are in place** on the hosted database: `notes` exists with row-level
   security on and its policies; `items.doing_since` exists; the trigger `items_set_doing_since`
   is on `items`; every task in Doing has a `doing_since`.
5. **Only then merge and deploy the code.** If merging to `main` deploys by itself, the merge
   waits for step 4.
6. **Look at the live site signed in**: Today, the board, the calendar, a project's flow
   chart, the scratch pad (save a note, make it a task, delete it) and Stats all open, and a
   board move survives a reload.
7. **If something is wrong, go back by redeploying the earlier build.** The two migrations
   stay: the earlier code ignores them, and removing `notes` would delete people's notes.

If slices 39 to 41 land first, their "no agent tokens" rule must be added to `notes` in a new
migration before step 3 (see What is risky).

## Decisions during build

### Interpretations

- Dec 24, slice 42: "Holding up" lists every task that waits on this one, with Open or Done
  beside each, the same way "Waiting on" does. Counts and the facts line count only open ones.
- Dec 24, slice 42: list rows keep "Waiting on: <titles>" (existing tests rely on it) and add
  "Holding up N" as a count.
- Dec 24, slice 43: the chart starts from the project's open tasks that have a link and adds
  what they link to directly, done or not. A chain that is finished from end to end is left out.
- Dec 24, slice 43: the list under the chart is always open (the mockup had it folded), so the
  text version needs no click.
- Dec 24, slice 44: the three filters are a plain form in the address (`?project=`, `?priority=`,
  `?q=`) with a Show button, as the project filter already was. They work without script.
- Dec 24, slice 44: a card's Move to buttons say To do, Doing and Done. "To do" lands the card
  under Waiting or Ready from its links. The Left arrow does nothing on a Waiting or Ready card.
- Dec 24, slice 44: Done lists the newest finished first (the other columns keep the list
  order), so "six at first" are the latest six. Its count is everything done in the last 7 days.
- Dec 24, slice 44: a plain click on a card's title opens the side panel. With a modifier key,
  or before the page's code has loaded, the same link opens the task's own page.
- Dec 24, slice 44: the warning for starting a waiting card shows in the board's status line
  (amber, and read out) and in the side panel. The side panel's button says "Start anyway".
- Dec 24, slice 44: on a phone the page scrolls and the four column buttons stay at the top.
  On a computer each column scrolls inside itself, as tall as the window allows.
- Dec 24, slice 45: the new layout is on real project cards only. The No project card and the
  two priority cards keep their date groups, because P14 says "a project card".
- Dec 24, slice 45: the order under Start here is the task that frees the most others first
  (check 115), then the more urgent: overdue, due today, started, high priority. A task with
  no reason to give is not suggested, so Start here can hold fewer than three.
- Dec 24, slice 45: "Frees N" counts tasks in other projects too.
- Dec 24, slice 46: on a computer the days scroll inside their own box and each day's name
  stays at the top of its column. On a phone, where the days are stacked, the page scrolls and
  the name of the day being read stays at the top of the screen.
- Dec 24, slice 46: on the calendar Waiting and Ready are worked out from the tasks on screen
  plus the links loaded with the page, the same way the board does it.
- Dec 24, slice 47: a note made into a task becomes a to-do whose title is the note's first
  line (cut to 200 characters); the whole note goes in the task's notes when the title does not
  say it all. The scratch pad shows the newest 300 notes.
- Dec 24, slice 47: the Note button sits at the bottom right of every page (above the tabs on
  a phone) and opens a small panel; before the page's code loads it goes to the scratch pad.
  Deleting a note asks first. A demo account holds at most 200 notes.
- Dec 24, slice 48: the 7 or 30 day choice changes "Where the work went" only. The other four
  describe the tasks as they are now (quiet projects, blockers, time in Doing) or a fixed eight
  weeks, as the plan's list of five stats defines them. The page opens on 30 days.
- Dec 24, slice 48: days are counted in the person's own time zone. Weeks run Monday to Sunday.
  "Last 7 days" is today and the six days before.
- Dec 24, slice 48: tasks in archived projects are left out of all five, as on the board.
  "Going quiet" lists active projects only (a paused project is quiet on purpose); one that has
  never finished a task is counted from its first task.
- Dec 24, slice 48: `doing_since` is set by the database when a task enters Doing and cleared
  when it leaves; a signed-in request cannot write it. Tasks already in Doing when the column
  was added start from their last change, the best that is known.
- Dec 24, slice 48: on a phone Stats is reached from a line under the cards on Today (a third
  card would not fit the two-card row), and the Today tab stays marked.
- Dec 24, fixes after the first independent check (Aym: "Fix all of them"):
  - "Saving" is shown beside the board's move message from the click until the server has
    answered, in the same place on a computer and a phone. It is hidden from screen readers,
    which already hear the move and, if the save fails, the alert. It does not stop a tab
    being closed mid-save; it tells the person the save is not finished.
  - "Returned to" (P56) is read as: the tab becomes visible again, or the page is brought
    back by the browser's Back button. The board and the calendar then ask the server for
    their data again. They wait if a move of their own is still saving, because that save
    redraws the page when it lands. Nothing refreshes on a timer.
  - Dec 24, after the recheck (Aym: "Fix Back first"): the board and the calendar also ask
    the server again every time they are shown through a link or the Back button, because the
    app remembers a page for 30 seconds and Back always uses the remembered copy. Only the
    first showing after a full load of that address is skipped, since the server has just
    drawn it. Cost: one extra request each time either page is opened from inside the app.
  - On the Stats page a row's name keeps at least 45% of the row and a long right-hand text
    wraps in the rest; this applies to all four lists, not only Going quiet.

### Deviations

- Dec 24, slice 44: before the page's code has loaded, a Move to button still saves through
  the server but shows no warning for a waiting card, and a phone shows the four columns
  stacked instead of one at a time. Both right themselves once the code loads.

### Tradeoffs

- Dec 24, seen in the final screenshots: on a computer the Note button sits over the bottom
  right corner of the page, so it can cover the last card of the last calendar or board column
  until the column is scrolled. Kept, because the approved mockup puts it there and the spec
  wants it on every page.

- Dec 24, slice 42: every `Item` now carries `holdsUp`, loaded in the same request as
  `waitsOn` (one link query returns both ends). No extra trip to the database.
- Dec 24, slice 43: titles in a box are cut at 24 characters with the full title as a tooltip
  and in the list. SVG text can't wrap by itself, and the page allows no script or inline style.
- Dec 24, slice 44: the progress bar is drawn as SVG, because the content policy allows no
  inline styles and a bar's widths can't come from a stylesheet.
- Dec 24, slice 44: the side panel shows details and links but not the task's notes, to keep
  the board's page small with many cards. "Open task" shows everything.

### Open questions

- Dec 24, found in slice 47, answered Dec 24: on the board a card moves on screen at once and
  is saved a moment later. The independent check found that a move followed by a reload is
  saved but can show the old column, and that closing the tab within about 5 ms of the click
  can lose it. Aym: show "Saving" until the move lands. Built (see Interpretations).

- Dec 24, slice 45: check 23 says an idea with no date is absent from Today; check 115 says
  All open tasks lists every open item of the project. Built to check 115: an undated idea is
  not on the card, not counted and not suggested, but it is inside the closed All open tasks
  group on the project card's page. Aym to confirm, or say ideas stay out of that group.
