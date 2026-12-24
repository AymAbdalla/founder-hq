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

## Choices that are Aym's

1. **Columns.** *Pick: Waiting, Ready, Doing, Done, with Waiting and Ready worked out from
   links.* No database change, and nothing to keep up by hand. A hand-set Blocked column
   ("stuck on a person, with a reason") would be a stored state and a spec change; add it
   later only if tasks turn out to be stuck on people more than on other tasks.
2. **Starting a task that is still waiting.** *Pick: allow it, with a warning.* The mockup
   shows the stricter version (Start switched off) so you can see it. Blocking is cleaner but
   will get in the way when real life ran ahead of the list.
3. **Board on a phone.** *Pick: one column at a time, with the four counts as buttons.* The
   spec says stack them; stacked, four columns of 50 tasks is the long page you are leaving.
4. **Done.** *Pick: last 7 days, six shown, "show older" up to 14 days.* Today it is 14 days,
   all shown.
5. **"Stuck in Doing".** *Pick: add the small `doing_since` column now.* The other way is to
   wait for the activity list from slice 40 and work it out from there; that ties stats to
   the other session's timing.
6. **The progress bar.** *Pick: one bar for the filtered board (done this week, doing, ready,
   waiting).* If you meant a bar on each task in Doing, tasks would need steps inside them
   (subtasks), which is a bigger feature.

Defaults taken without asking, cheap to change: Stats and Flow in the side menu on a computer
and reached from Today and the project page on a phone; the Note button bottom right; at most
three suggestions; the reason order (frees others, overdue, due today, started, priority).
