# Achievements and a clearer settings icon (slices 36 and 37)

Status: **asked for by Aym in chat on Dec 24, 2026**, to be built in one go on the local branch
`achievements-and-settings-icon`, cut from `build-public-hq`. Local commits are allowed.
Pushing, merging, any change to the hosted database and any deploy each wait for Aym's yes.

## Goal

1. **Settings icon (slice 36).** The gear looked too much like the sun on the light and dark
   switch beside it. It is now two sliders.
2. **Achievements (slice 37).** 112 badges in 14 groups of 8, each with its own picture. They
   are opened from a card on Today and from the side menu on a computer, and live on their own
   page at `/achievements`.

## Decisions Aym made (Dec 24)

- About 110 badges, over 100 in Founder HQ alone.
- Earned from existing tasks and Daily ticks, with no database change.
- Each badge has its own different picture, drawn in code. No paid image generation.
- Its own page, opened from a card on Today and the side menu.

## Reference patterns (Mobbin, Dec 24)

Looked at for patterns only; the page is HQ's own look and nothing is copied.

- Imprint: earned and locked badges in one grid, so what is left is visible.
- stoic.: a count such as 2 of 10 on a badge that is not earned yet.
- Open: badges grouped by kind under a heading.
- Citi Bike and Atoms: each kind has steps that get harder.

What HQ takes: one grid per group, locked badges shown and not hidden, a count on the next
badge in each group only, and words for every state.

## How it works

- **Nothing is stored.** Each time the page or the card is drawn, the badges are worked out
  from the account's own items, projects, Daily ticks and best challenge run. Those rows are
  already limited to their owner by the database's row rules, so no new table and no new rule
  is needed.
- **The 14 groups** each count one thing and have 8 targets: tasks done; days with something
  done; days in a row; high-priority tasks done; tasks done on or before their due date; most
  done in one day; ideas added; features finished; reminders finished; projects created; most
  tasks done in one project; items added; Daily must-dos ticked; and full days in one challenge
  run without a reset.
- **Days are the person's own days**, from the time zone HQ already keeps for them.
- **The earned date** is the day the count first reached the target. For the challenge group that
  is the day the run of full days reached the target, worked out by walking the challenge's
  days the way the Daily day number does. A challenge run counts only days that were ticked:
  days credited to a challenge added with a start date in the past do not count, and a run
  that later ended in a missed day keeps its length. *Changed Dec 24 after the independent
  check: these badges first showed "Earned" with no date, which P67 does not allow.*
- **A badge can be taken back.** Deleting or reopening a task lowers the count, so the badge
  goes back to locked. This follows from storing nothing; see Open questions.
- **Pictures** are small drawings in code (`src/components/badges/`), one per badge, with
  fixed colors on a soft disc so they look the same in light and dark. The picture component
  is a client component so each picture is sent and drawn whole; drawn on the server alone, a
  long page split a picture across pieces and tripped the content policy. A locked badge shows
  its picture in gray. "Earned", "Locked" and the count are always in words.
- **The catalog** (`src/lib/achievements/catalog.ts`) is the one list of names, targets and
  wording. The maths is in `stats.ts` and has no database code in it, so it is tested alone.

## Checks

- Unit: 21 tests on the catalog, every group's rule, dates in the person's time zone, a streak
  across a month end and a clock change, a badge taken back, and that every badge has a
  picture with no inline styles, ids, text or embedded content.
- Browser: a new account shows 0 of 112 with every badge locked in words; seeded finished
  tasks earn the right badges and another account still shows 0; the Today card and the menu
  link open the page; a 390px phone has no sideways scroll in light and dark; no content-policy violation on four
  fresh loads.
- Three older specs changed to match the ninth menu link.

## Not done

- No celebration or notification at the moment a badge is earned.
- No VoiceOver run. The pictures are hidden from screen readers and every state is in words.
- Not tried on a real phone.
- The demo's sample gives 23 earned badges; nothing was added to the sample for this.

## Open questions

- Should an earned badge stay earned after its tasks are deleted or reopened? That needs a
  stored record, which means a database change.

## Needs Aym

- Done Dec 24, with Aym's yes: P66 to P70 and checks 89 to 94 are in `docs/SPEC.md`.
- An independent check in a fresh chat.
- A yes before any push, pull request, merge or deploy. There is no database step.
