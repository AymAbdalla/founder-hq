# Today cards, a 3-day and week calendar, and Daily (slices 32 to 35)

Status: **asked for by Aym in chat on Dec 22, 2026**, to be built in one go ("build all of it
with agents in parallel where the parts don't overlap. I don't want to approve every slice").
That replaces "stop after each phase" for this job only. Branch
`today-cards-week-calendar-daily`, cut from `build-public-hq`. Commits are allowed on the
branch. Pushing and opening the draft pull request wait for Aym's yes; so do merging, any
change to the hosted database and any deploy.

## Goal

1. **Today** stops being one long list. It shows two master cards (High priority; Medium and
   low), one card per project that has open tasks due today, overdue or with no date, and a
   card for tasks with no project. A card opens its own short page.
2. **Calendar** drops the month. It offers 3 days or a week, with each day's tasks as stacked
   blocks under the day (not placed by time), overdue tasks in their own group, and a way to
   move a task to another day by mouse, touch and keyboard.
3. **Daily** is a new section: challenges (a name, a length, a start date and daily must-dos
   that are ticked off, with a reset on a missed day and a pause that does not reset), and
   standing rules grouped by area. One compact card for it sits on Today.

## Reference patterns (Mobbin, Dec 22)

Looked at for patterns only. The screens are HQ's own "Sharp tool" look: rows, fine borders,
one accent, nothing copied.

| Pattern | Seen in | What HQ takes from it |
| --- | --- | --- |
| A small grid of summary tiles, each a name and one big count, above the lists | Apple Reminders | The two master cards: a label, a count, and a tap opens the list. |
| One row per list with its count and a chevron | Apple Reminders ("My Lists"), Slack ("Assigned to you") | A project card is one calm row-like card: color, name, counts in words, the most urgent task. |
| Overdue as its own titled group above today, in red words | Todoist, ClickUp | Overdue is a separate, named group on a card's page and on the calendar, never mixed into a day. |
| A short strip of days with the tasks listed under each date | Todoist (Upcoming), Craft, ClickUp | The 3-day view on a phone: one section per day, tasks stacked under it. |
| Seven day columns with untimed blocks stacked from the top | Google Classroom calendar | The week on a computer: blocks under each day, not on an hour grid. |
| "Day 1 / 66" with a row of day markers and a short habit checklist with a category under each name | Gymshark Training | The challenge header (day N of M) and must-dos that carry an area. |
| Today's progress as "0 / 5 completed" over the checklist | Anything, Finch | The Daily card on Today: day number and ticks done out of total. |

## Slices

| # | Slice | What you can see when it is done | Blocked by |
| --- | --- | --- | --- |
| 32 | **Foundation.** Each project gets a color from a fixed set of eight (new column; existing projects get one by creation order). A color picker on the project form. "Daily" in the rail. Empty stylesheets and a placeholder Daily card, so the next three slices touch different files. | A new project gets a color by itself; the edit page changes it; the color shows beside the project's name. | — |
| 33 | **Today cards** at `/` and `/today/<card>`. | Two master cards, a card per project, a "No project" card. Each shows counts in words and its most urgent task, and opens a page with Overdue, Today and a collapsed No date group. No long list on Today. | 32 |
| 34 | **Calendar**: 3 days or a week at `/calendar`. | No month view. Stacked blocks under each day with the project's color and name and a priority mark in words. An Overdue group. Tapping a block opens the task. A task moves to another day by drag, by a Move control and by keyboard. The view is remembered; with no choice yet a phone gets 3 days and a computer a week. | 32 |
| 35 | **Daily** at `/daily`, and its card on Today. | Challenges with must-dos ticked per day, the day number, past attempts, reset on a missed day, pause, fixing yesterday. Standing rules by area. The demo account gets made-up examples. Account B cannot read account A's rows. | 32 |

Slices 33 to 35 are built at the same time by separate builders, each in its own git worktree
and branch, then joined on the feature branch. They share one local database, so the only
change to an existing table (the project color) is in slice 32, and slice 35 owns only its own
new tables.

## Decisions during build

Defaults chosen by the builder. Each is cheap to change.

- **What a card counts.** Open items that are overdue, due today or have no date, leaving out
  what Today already left out: items waiting on another item, items of archived projects, and
  ideas with no date. "Next 7 days" and "Later" leave Today; the calendar shows them.
- **Master cards cover every date.** High priority, and Medium and low, open every open task
  of that priority across projects: Overdue, Today, then Upcoming and No date collapsed. Their
  count on Today is still overdue plus today, so the number means "needs you now".
- **Most urgent task** on a card: overdue first (oldest), then today, then no date; inside
  each, higher priority first.
- **The done-work grid moves to the bottom of Today**, under the cards, with "Done today".
- **Project colors.** Eight named colors, no red (overdue) and no green (done). Color is never
  the only signal: the project's name is always written beside it.
- **Calendar overdue rule.** An open task due before today shows once, in the Overdue group at
  the top, not also under its old day. Done tasks stay under the day they were due.
- **Remembering the calendar view.** A cookie on the device, like the theme and the sort
  order. A second cookie says whether the screen is phone-width, so the first visit can pick 3
  days or a week on the server with no flicker.
- **Phone navigation stays at five tabs.** Daily is in the rail on a computer and is reached
  on a phone from its card on Today, like Board and Calendar are from the view switch.
- **A challenge keeps its own time zone**, taken from the browser when it is created
  (for Aym that is America/New_York). The day turns over at midnight there, wherever the
  phone is. Nothing in the product names a zone; tests use America/New_York, including the
  two daylight-saving changes.
- **The day number is worked out, not stored.** From the start date, the must-dos, the ticks
  and the pauses: a finished day adds one; a day that ended with a must-do unticked ends the
  attempt and the next morning is day 1; a paused day does neither. Because it is worked out
  each time, fixing yesterday's ticks today puts the count back.
- **Fix window.** Ticks can be changed for today and yesterday only (in the challenge's time
  zone). The server refuses other days. This is enforced by HQ's server, not by the database:
  an account that wrote to the database directly could only change its own record.
- **Starting in the past.** A challenge whose start date is before the day it was added counts
  the earlier days as done, so someone already on day 12 starts on day 12.
- **Pause.** Starts today or yesterday, with a reason (illness, injury, other). Ends with
  "Resume". Paused days are not counted and do not reset.
- **Links on must-dos** must be `https://` or `http://` addresses. They open in a new tab.
  HQ stores a link to a workout app; it does not log workouts.
- **Real habits stay out of the repo.** Examples in tests, seed data, screenshots and the demo
  are invented.

- **Projects uses the same cards.** Asked for during the build. The Projects list is now a
  grid of the cards Today uses; a card there opens the whole project and counts all its open
  tasks. The table's "Latest done" and "Last 7 days" columns and the summary text left the
  list (they are still on each project's page).
- **Master cards cover every date.** High priority, and Medium and low, show what needs
  attention now as the big number and list upcoming tasks in a closed group. A task with no
  priority is on neither master card; it is on its project's card.
- **A challenge needs at least one must-do**, and the last one cannot be removed. With none,
  no day could be finished or missed and the day number would stand still.
- **Phone menu stays at five tabs.** Daily is reached from its card on Today, and from the
  side menu on a computer.
- **Review.** A helper that wrote none of the code read the whole branch. No serious findings;
  four smaller ones were fixed in ac935fc (must-do required, link check matches the database,
  the demo-limit message only for the demo limit, no pause before a challenge starts).

- **Projects details are behind a link.** Decided Dec 22: cards stay short, and a "Show
  details" link above them adds the last item ticked done and the last 7 days under every
  card ("Hide details" removes them). It is a plain link (`?details=1`), so it works by touch,
  by keyboard and before the script loads, and it is outside the card's own link. The choice
  holds through search and the status tabs; it is not remembered between visits.

## Needs Aym

- Done Dec 22, with Aym's yes: the spec (`docs/SPEC.md`) now matches what is built. P16
  describes the cards and the details link, P14 the Today cards, P56 and checks 72 and 73 the
  3-day and week calendar with no month view, and P60 to P65 with checks 82 to 88 cover
  project colors and Daily.
- Done Dec 22: pushed, draft pull request 17 open.
- A recheck by the independent checker of the two fixes in f88fe7d (title room and tooltip,
  date in the person's time zone).
- Done Dec 23, each on Aym's yes: backup, merge (879932f), the two migrations on the hosted
  database, and the deploy. See slices 32 to 35 in `docs/agents/build.md`.
- A signed-in look at the live copy on a phone, and a try of finger drag and VoiceOver.
