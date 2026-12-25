# Focus timer

Plan for slices 66 and 67. Approved by Aym on Dec 25, 2026 ("build slices 1 and 2 of the Founder HQ focus timer on a new local branch"). Branch `focus-timer`, from `build-public-hq` at `736e1a4`. Local commits only: no push, pull request, merge, deploy or hosted database change without a new yes.

Aym approved the new spec point (P77) and its acceptance check (120) on Dec 25; both are in `docs/SPEC.md`, and their wording is kept at the end of this file.

## What changes on screen

1. **A way in on every page.** On a computer, a tile in the side menu under the project list. On a phone, a Focus button on the left above the bottom tabs (the Note button is on the right).
2. **A small panel.** Pick a split: 25 minutes of focus and 5 of rest, 45 and 15, 50 and 10, or your own (focus 5 to 120 minutes, rest 1 to 60). Pick a task or none. Sound is on unless you turn it off. Start.
3. **The clock stays.** The tile shows the clock and the task. Moving between pages, reloading and opening a second tab all show the same round. The tab's title shows the clock too.
4. **A pop-up when focus time ends.** "25 minutes done. Take your 5-minute break, or power through?" Nothing starts by itself. Until it is answered the clock counts up as extra time.
   - **Take the break** starts the break.
   - **Power through** keeps counting as focus time and asks again after 10 minutes.
   - **No answer for 10 minutes** stops the timer. The round is logged up to the moment that pop-up appeared, so time away from the desk is not counted.
5. **The next round waits.** When the break ends the tile says Break over, and round 2 starts only when its button is pressed.
6. **Every fourth break is three times as long.**
7. **A focus log.** Each round that ends is saved once, with its task and its minutes. Today has a Focus today tile: minutes of focus today and how many rounds ran their whole planned time.
8. **Focus on a task.** Each open task row has a small Focus button (computer only) that opens the timer with that task chosen.

Not included: system notifications, a history page, focus time in Stats or Achievements, the course site's timer.

## How it works

- **Moments, not a countdown.** The timer stores when the phase ends and when the pop-up appeared. Every tab looks at the clock four times a second and works out what is due. That is why a reload, a second tab and a laptop that slept all agree.
- **Where it is kept.** In the browser's own storage (`localStorage`), which all tabs of the site share. The stored timer carries the account it belongs to, so another account signing in on the same browser starts fresh.
- **The rules are plain functions** in `src/lib/focus/timer.ts`: each is given the timer and the moment, and hands back the next timer and what happened. They have no screen and no clock of their own, so the unit tests can check every rule by passing in moments.
- **Saving a round.** The browser chooses the round's id when the round starts. When the round ends it is put in a small waiting list in the browser and sent to the server. It leaves the list only when the server has it. Sending it twice stores it once, because the id is the row's key.
- **The server does not trust the browser.** It checks every field, and refuses a round that claims more minutes than passed between its start and end, that ended in the future, or that is more than a week old.

## The new table

`focus_sessions`, one row per round, in migration `20261225180000_focus_sessions.sql`. Applied to the local test database only.

| Column | What it holds |
| --- | --- |
| `id` | Chosen by the browser when the round starts |
| `account_id` | Whose round it is |
| `item_id` | The task, if one was chosen. If the task is deleted the row stays without it |
| `started_at`, `ended_at` | When the round started and ended |
| `planned_minutes` | The focus length chosen, 5 to 120 |
| `focus_minutes` | Minutes of focus done, 1 to 600 |
| `ended` | `break`, `stopped` or `no_answer` |

Row-level security is on: an account reads and adds only its own rows, and a round can only name a task the same account owns. Rows cannot be changed or deleted through the app. A demo account holds at most 200 rows. The two-account isolation tests are in `tests/integration/focus-isolation.test.ts`.

## Beside the scratch pad

| Screen width | Scratch pad | Timer panel |
| --- | --- | --- |
| 1460px and wider | Its own column on the right | Beside the side menu, bottom left |
| 1000 to 1459px | Slides over the right 372px | Beside the side menu; they do not touch |
| 761 to 999px | Slides over the right 372px | Moves to the left edge, over the side menu, while the pad is open |
| 760px and under | Fills the screen | A sheet from the bottom; hidden with its button while the pad fills the screen |

Browser tests measure both boxes at 761, 800, 900, 1024, 1280, 1459, 1460 and 1600 wide, and the phone buttons at 320 and 390 wide.

## Slices

| Slice | What | Check |
| --- | --- | --- |
| 66 | The timer on screen, nothing saved: tile, phone button, panel, splits, pop-up, power through, no answer, next round waits, long break, across pages, reload and tabs, clear of the scratch pad | Unit tests for the rules; browser tests for the screen at eight computer widths and two phone widths |
| 67 | The focus log: new table with its access rules, saving with retry, Focus today tile, Focus button on task rows | Unit tests for what the server accepts; two-account isolation tests; browser tests that read the rows |

## Choices made while building (choices 1 to 4 confirmed by Aym on Dec 25)

1. A round stopped early is logged with the minutes done (if at least one), marked `stopped`. Its minutes count in Focus today; it does not count as a round.
2. The Focus button on a task row is an icon, on computers only. On a phone the timer's own task picker does the same job.
3. A task can be chosen before a round and between rounds, not during one, so a logged round always names the task it was started on.
4. The pop-up also has a quiet "Stop for now" button, which stops the timer and logs the round.
5. Between 761 and 999px wide, with the scratch pad open, the timer panel covers the side menu until one of them is closed.

## Known limits

- A browser slows the timers of a tab nobody is looking at. After about five minutes hidden, Chrome lets a tab act once a minute, so the ping and the pop-up can come up to a minute late in a hidden tab. The logged minutes are still right, because they are worked out from moments.
- Sound needs one click or key press on the page after a reload before the browser allows it.
- The timer is per browser. A round started on a laptop does not show on a phone; its logged minutes do, once the round ends.

## Spec wording (approved Dec 25, now in the spec)

- **P77. Focus timer:** A focus timer is on every signed-in page: a tile in the side menu on a computer, a Focus button above the tabs on a phone. It offers 25 minutes of focus with a 5-minute break, 45 with 15, 50 with 10, or the user's own split (focus 5 to 120 minutes, break 1 to 60), an optional task, and a sound that can be turned off. The clock keeps its place across pages, a reload and other tabs of the same browser. When focus time ends a pop-up asks whether to take the break or power through, and nothing starts by itself. Power through keeps counting as focus time and asks again after 10 minutes. A pop-up left unanswered for 10 minutes stops the timer and logs the round up to when that pop-up appeared. After a break the next round starts only when asked. Every fourth break is three times as long. Each round that ends is saved once with its task and minutes, private to the account; a round stopped early saves its minutes if there is at least one. Today shows the day's minutes of focus and how many rounds ran their whole planned time. An open task's row has a Focus button that opens the timer on that task. The timer never covers the scratch pad, and the scratch pad never covers it, at any screen width.

- **120. (P77)** Start a 25 and 5 round from the side menu tile, open another page and reload: the clock has kept its place. When the 25 minutes end, a pop-up asks and no break starts. Choose Power through: the pop-up goes and comes back 10 minutes later. Choose Take the break: a 5-minute break runs, one round of 35 minutes is saved with its task, and Today's Focus today tile shows it. When the break ends, round 2 does not start until its button is pressed. Leave a pop-up unanswered for 10 minutes: the timer stops and says so, and the round is saved with the planned minutes. The fourth break is three times as long. With the timer panel and the scratch pad both open, neither covers the other at 761, 1024, 1459 and 1600 pixels wide; at phone width the Focus and Note buttons do not overlap. A second account sees none of the first account's rounds.
