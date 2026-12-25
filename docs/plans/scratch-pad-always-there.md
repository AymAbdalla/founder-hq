# Scratch pad, always there (item #193)

Plan for slices 60 to 65. Approved by Aym on Dec 25, 2026 ("build the scratch pad"). Branch `scratch-pad-always-there`, from `build-public-hq` at `74bacd0`.

## What changes on screen

**Today (live now):** a Note button on every page opens a small box, you type, press Save, and the note goes to a separate Scratch pad page. A note is plain text, up to 2,000 characters, with a date. It can be made into a task or deleted. Nothing else.

**After this work:**

1. **Always there.** On a laptop the pad is a column on the right of every page (about a quarter of the screen). Moving between pages does not close it or lose what you are typing. An arrow folds it away to a small "Scratch pad" tab on the right edge, and HQ remembers whether you left it open or folded. On a phone a "Note" button sits above the bottom menu and opens the pad full screen.
2. **Tags.** Each note can have a project, a type (Idea, Note or Later), both, or neither. A note started on a project's page gets that project by default.
3. **Dates.** Notes are grouped by day (Today, Yesterday, then dates), and each shows when it was last edited.
4. **Finding things.** A search box, a type switch (All, Ideas, Notes, Later), a project picker, and a pin. Pinned notes stay at the top.
5. **Writing.** An optional title, bold, highlight and bullet lists. There is no Save button: it saves as you type and says "Saved".
6. **Project pages** get a Notes section showing that project's notes, with a "New note here" button.
7. **Make a task** stays as an extra button on each note, as today.

Not included: photos, folders, sharing notes, custom tag names.

## What the notes table needs

A table is where the database keeps one kind of thing, one row per note. Today a note row has: `id`, `account_id` (whose it is), `body` (the text), `item_id` (the task it became) and `created_at`.

One new migration (a dated file that changes the database, never an edit to an old one) adds:

| New column | What it holds |
| --- | --- |
| `title` | Optional, up to 120 characters |
| `project_id` | Optional link to one of your projects. If the project is deleted the note stays and loses the tag |
| `kind` | Empty, or one of `idea`, `note`, `later` |
| `pinned` | Yes or no, starts as no |
| `updated_at` | When it was last edited. Existing notes start with their created date |

Also in that migration:

- The length limit on `body` goes from 2,000 to 10,000 characters (choice 3 below).
- The access rules (row-level security: the database itself refuses rows that are not yours) gain one check: a note can only be tagged with a project your own account owns. Same pattern the table already uses for `item_id`.
- An index on account and last-edited date, so the list stays fast.
- The two-account isolation test is extended: account B cannot see, tag, pin or edit account A's notes.

Search starts as a simple "contains these words" match on title and text. The pad shows at most 300 notes today; that is plenty for this to be quick. A proper search index can come later if it is ever slow.

**Formatting without raw HTML.** HQ's security rule is that text is never put on the page as HTML. So bold, highlight and bullets are stored as plain text with small marks (`**bold**`, `==highlight==`, lines starting with `- `), and HQ draws them itself.

## How it fits with `agent-connection-and-assign`

That branch is unmerged and was started from `1be9c11`, before look D went live.

- **No overlap in app code.** It does not touch the notes table, the notes page, the Note button or the page frame. I compared the two: zero lines in `src/` or `supabase/` mention notes.
- **Shared files:** only the record files `docs/agents/build.md` and `status.md`, where both add lines. Those merge by keeping both.
- **Migrations:** its four are dated Dec 25, 10:00 to 13:00. The scratch pad migration gets a later date, so the order is the same whichever merges first.
- **AI tools and notes:** that branch lets a connected AI tool read and change tasks. It gives no access to notes, and this plan keeps it that way. Letting a tool read or add notes would be a later, separate decision.

Recommended order: build the scratch pad on its own branch from `build-public-hq`. Whichever of the two merges second picks up the other's record lines.

## Build slices

Each slice is built test-first and ends with the full `npm run check`. Slices 60 to 65.

| Slice | What | Done when |
| --- | --- | --- |
| 60 | **Table.** The migration above, plus the isolation tests | Old notes still show; account B cannot touch account A's notes |
| 61 | **Always there.** The pad as a column in the page frame, fold and remember, the phone button and full-screen pad. Shows existing notes; typing saves by itself | Type half a note on Today, open Board: the text is still there. Reload: still there |
| 62 | **Tags and dates.** Project and type on a note, grouped by day, "edited" time | A note made on a project page carries that project |
| 63 | **Finding things.** Search, the two filters, pin | Search plus a filter narrows the list; a pinned note stays on top |
| 64 | **Writing.** Title, bold, highlight, bullets, drawn without raw HTML | The three marks show in the pad and survive a reload; pasted HTML shows as plain text |
| 65 | **Project pages and Make a task.** Notes section on each project; Make a task pre-fills the note's project | The project page lists only its own notes |

Slice 61 is the biggest and the riskiest: it changes the frame every page sits in.

## Decisions (Dec 25)

1. **Push or cover.** On a wide screen the pad takes its own column and the page gets narrower. At 1,100 pixels wide and under it slides over the page.
2. **Open the first time**, then remembered on that device. On a phone it always starts closed, behind the Note button.
3. **Note length:** 10,000 characters, up from 2,000.
4. **Types:** fixed at Idea, Note and Later.
5. **The Scratch pad page stays**, as the same pad at full width.
6. **Branch:** `scratch-pad-always-there`, from `build-public-hq` at `74bacd0`, separate from `agent-connection-and-assign`.

## Open items

- **Spec P74 and check 118 still describe the old scratch pad** (plain text, 2,000 characters, a Note button that saves and closes). The spec is read-only for agents, so it has not been edited. Suggested wording is in "Decisions during build" below. Needs Aym's yes.

## Decisions during build

- **The pad's own column starts at 1460 pixels of screen, not 1,100** (changes decision 1). Open beside the page at 1440 it left Today one card across and cut text on Projects, and two existing tests caught it. From 1460 the page keeps at least 888 pixels, more than any page's narrow-screen rule expects. Below that the pad starts folded and slides over the page when called; there it is not remembered as open.
- **The pad is 340 pixels wide as a column**, 372 when it slides over.
- **The edited time moves only when the title or words change.** Pinning, tagging or making a task does not reorder notes.
- **The pad needs JavaScript.** The old Note form that worked without it is gone.
- **Typing the marks by hand formats too**: `**word**` is bold, `==word==` is highlighted, a line starting with a dash and a space is a bullet.
- **Search covers the 300 most recently edited notes**, in the browser.
- **The project page section is called "Scratch pad notes"**, because that page already has "Notes" for the project's own notes field.
- **A task made from a note gets plain text**: bold and highlight marks are taken out, bullets stay as dashes.

## Reference patterns looked at (Mobbin)

Used for patterns only; the design is original and in look D's colours.

- [ClickUp notepad](https://mobbin.com/screens/6f5fb0bb-83f7-4234-8799-c6c1d54fe99a): a personal notepad that opens beside any page, with search and close in its header. Taken: the pad lives in the frame, not on its own page.
- [Bonsai side document](https://mobbin.com/screens/f6852881-c5df-4667-91a3-d66a0da486c5): a document open on the right with the page still visible, tags under the title and "Edited" date at the top, plus an arrow to fold it. Taken: tags directly under the title, edited date in the header, fold arrow.
- [Voicenotes list](https://mobbin.com/screens/5e5227fc-114a-42f8-a5a9-f263990c3bb8): date above each note, tag chips below, filter chips above the list. Taken: one filter row above a dated list.
- [Evernote home](https://mobbin.com/screens/cfb392bd-9059-4c76-bea9-6edd1a5faa62): scratch pad and tagged notes as separate things. Taken as a contrast: here they are one thing, so a quick jot can gain a tag later.
- [Linear mobile editor](https://mobbin.com/screens/5b199b2b-0424-47ed-acfd-9ece3ff1415d): large title, then a short one-row formatting bar. Taken: three formatting buttons only.
