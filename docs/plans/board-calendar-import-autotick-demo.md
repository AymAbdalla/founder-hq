# Board, calendar, plan import, pull-request auto-tick and demo (slices 26 to 31)

Status: **asked for by Aym in chat on Dec 22, 2026**, to be built in one go with no stop between
phases or slices ("i don't want to approve every slice … let's just swarm agent deploy to do it
all"). That replaces "stop after each phase" for this job only. Branch
`board-calendar-import-autotick-demo`, cut from `build-public-hq`. One draft pull request into
`build-public-hq`. Merging waits for Aym's "merge".

Limits Aym set: the hosted database (`hq-dev`) is not changed before the merge; migrations and
tests run on the local one; nothing is bought; no AI attribution anywhere.

## Goal

1. **Board.** Items in columns by state, movable by mouse, touch, keyboard and VoiceOver.
2. **Calendar.** Month and week, items on their due date, on phone and computer.
3. **Plan import.** Paste a plan or spec, or choose its `.md` file. Every unticked checkbox line
   becomes an item. Importing the same text again adds nothing.
4. **Pull-request auto-tick.** A signed GitHub webhook ticks an item when a pull request merges,
   only on a clear match, and records every delivery.
5. **Demo.** A "Try the demo" button opens a throwaway account with invented sample data.

## Reference patterns (Mobbin, Dec 22)

Looked at for patterns only; the screens here are HQ's own "Sharp tool" look (rows, fine borders,
green means done).

| Pattern | Seen in | What HQ takes from it |
| --- | --- | --- |
| Columns with a name and a count in the header | Superhuman Docs, Microsoft Loop, Fabric boards | Header shows the state in words plus its count; an empty column keeps its place and says it is empty. |
| A move menu on the card | Craft (phone board) | Every card has a "Move to" control, so moving never depends on dragging. |
| A grouped list instead of side-by-side columns on a phone | Linear Mobile | At phone width the columns stack as sections, with no sideways scrolling. |
| Month grid with a few titles per day and "+N more" | Mailchimp, Bonsai, Givingli calendars | Up to three titles per day on a computer, then "+N more" linking to that week. |
| Week strip above a day list on a phone | Rover, Apple Calendar, Craft | On a phone the month shows a count per day and the list of the chosen day below; the week is a list, one section per day. |

## Slices

| # | Slice | What you can see when it is done | Blocked by |
| --- | --- | --- | --- |
| 26 | **Foundation.** Items get a state (To do, Doing, Done), a short reference number per account (`HQ-12`) and an import key. Rail entries, a List / Board / Calendar switch, a Settings page, and empty pages for the next slices. Local Supabase allows anonymous sign-ins (for the demo). | Ticking an item sets its state to Done and reopening sets it back, in the database. The item page shows its reference. The new pages open. | — |
| 27 | **Board** at `/board`. | Columns To do, Doing, Done with counts. A card moves by drag, by its "Move to" control, by keyboard, and with a screen reader; the move is announced and survives a reload. Moving to Done ticks the item; moving out reopens it. Stacked sections at phone width. Filter by project. | 26 |
| 28 | **Calendar** at `/calendar`. | Month and week, previous / next / today, items on their due date, today marked, done items marked in words. Phone: counts per day plus the chosen day's list; week as a list. A grid a screen reader can read. | 26 |
| 29 | **Plan import** at `/import`. | Paste text or choose a `.md` file, pick a project or the Inbox, see a preview (new, already imported, ticked and skipped), confirm. A second import of the same text adds nothing. | 26 |
| 30 | **Pull-request auto-tick.** `/settings/github` and `POST /api/github/webhook/<hook id>`. | Create a webhook address and secret in HQ, add them to a repo on GitHub. A merged pull request naming `HQ-12`, or whose title equals exactly one open item's title, ticks that item. Every delivery shows in a log with its outcome. Bad signatures, replays and oversized bodies are refused. | 26 |
| 31 | **Demo.** | "Try the demo" on the sign-in page opens a new anonymous account filled with invented projects and items, with a banner saying so. "Reset demo" restores the sample. Demo accounts are deleted after 24 hours. A demo account cannot create webhooks or notification sign-ups. | 26, 27 (sample uses states) |

Slices 27 to 31 are built at the same time by separate builders, each in its own git worktree
and branch, then joined on the feature branch. All five share one local database, so every
change to the `items` table lives in slice 26, and each later slice owns only its own tables.

## Decisions during build

Minor defaults chosen by the builder (cheap to change), and choices this job forced:

- **Three states: To do, Doing, Done.** `done_at` stays the record of when an item was finished.
  A database trigger keeps the two in step, so every existing tick and reopen keeps working.
  Reopening a done item puts it in To do. "Waiting on" stays what it is (a mark on the card),
  not a fourth column.
- **No hand ordering inside a column.** Cards follow the list order (priority, date, oldest).
- **The board's Done column shows the last 14 days.**
- **Phone navigation is unchanged** (five tabs). Board and Calendar are reached from a
  List / Board / Calendar switch at the top of Today, and from the rail on a computer.
- **"Point at a file" means choosing it with the file picker.** A website cannot read a path on
  the computer, and reading files from a GitHub repo needs the GitHub App (slice 11, not built).
- **Import duplicate rule.** An item is the same as an earlier import when the target (a project
  or the Inbox) and the line's text, ignoring case and extra spaces, are the same. Deleting an
  imported item lets a later import add it again.
- **The webhook is per account, with its own secret made by HQ**, not one global secret. There
  is no GitHub App yet (slice 11), so a global secret could not prove which account a delivery
  belongs to, and one account could receive another's pull-request titles. Slice 11's GitHub App
  can replace the hand setup later. `GITHUB_WEBHOOK_SECRET` from the main plan is not used here.
- **Clear match** means one of: the pull request's title or description contains an item
  reference (`HQ-12`) of an open item of that account; or its title equals exactly one open
  item's title, ignoring case and extra spaces. Two or more matches by title tick nothing.
- **Demo accounts are one per visitor**, not one shared account, so a visitor never sees what
  another visitor typed. They are Supabase anonymous users: separate rows with no email, held
  apart from real accounts by the same row-level security.

## Conflicts with the spec (need Aym's decision; the spec is not edited by agents)

- Spec section 4 lists "turning plan checkboxes into HQ items" and "importing tasks from other
  tools" as proposed out of version 1. Slice 29 builds the first at Aym's request.
- Item state, the board, the calendar view, the reference number, pull-request auto-tick and the
  demo are not in the spec. Proposed spec additions are listed in the main plan's open items.
- The main plan gives the GitHub webhook to slice 11 with a GitHub App. Slice 30 is a smaller,
  separate route for merged pull requests only.

## Security

- **Worth protecting:** each account's items; pull-request titles from private repos; webhook
  secrets; real accounts (from demo visitors).
- **Webhook (as S9):** signature over the raw body, constant-time compare, per-hook secret kept
  where only the server can read it; each delivery id stored once (replays refused); body size
  capped; only `pull_request` closed-and-merged acts; the route has no cookie access; text from
  GitHub is stored and shown as plain text; server logs carry no titles or bodies.
- **Import:** size and line caps; text only, shown as plain text; runs as the signed-in account
  under row-level security.
- **Demo:** anonymous users pass the same row-level security; a cap on new demo accounts per
  hour; restrictive policies stop demo accounts creating webhooks or notification sign-ups; a
  scheduled job deletes demo accounts older than 24 hours.
- **New tables** turn on row-level security and get two-account isolation tests.

## Verification

Each slice: tests written first and seen failing; `npm run lint`, `typecheck`, unit and
integration tests, then browser tests against the production build. Screens checked at 390 and
1440 pixels wide, light and dark, plus a 320-pixel overflow check, keyboard-only moves on the
board, and an automated accessibility-tree read. A real VoiceOver run and a real GitHub delivery
need Aym. Separate checker agents review the joined branch (helper review, not an independent
check: a fresh chat still does that before merge).

## Needs Aym (cannot be done by the builder)

- On GitHub: add the webhook address and secret from `/settings/github` to a repo.
- On the hosted Supabase project, after merge: apply the migrations, turn on anonymous sign-ins.
- A VoiceOver pass on the board and calendar on a real iPhone.

## Flow

```mermaid
flowchart LR
  S26[26 Foundation] --> S27[27 Board]
  S26 --> S28[28 Calendar]
  S26 --> S29[29 Plan import]
  S26 --> S30[30 PR auto-tick]
  S26 --> S31[31 Demo]
  S27 -.sample states.-> S31
  S27 & S28 & S29 & S30 & S31 --> J[Join, full check, screenshots]
  J --> C[Checker agents] --> PR[Draft PR]
```
