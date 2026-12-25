# Scratch pad as a box

Asked for by Aym on Dec 25, 2026, after seeing the mockup of the box in both sites. This plan covers Founder HQ only. It sits on top of the focus timer (`focus-timer` at `e688bcf`).

## What changes

The scratch pad on a computer stops being a column fixed to the right edge and becomes a box.

| Screen | Before | Now |
| --- | --- | --- |
| 1960 pixels or wider | (from 1460) a 340px column on the right edge | A 440px box standing open in the empty space beside the page. It touches neither the page nor the screen edge, and stays in view while the page scrolls. |
| 761 to 1959 pixels | (to 1459) a tab on the right edge; a full-height panel slides over | The box starts folded as its title bar in the bottom right corner, and opens over that corner. |
| 760 pixels and under | A Note button opens the pad over the whole screen | The same. |

- **The box** has a title bar ("Scratch pad" and a fold button), a slim strip down the left, and the list or the open note beside it.
- **The strip** has a circle to add a note, a circle for search and the full list, and a circle for each of the 12 latest notes (pinned ones first). A circle shows the first letter of the note's title or first line; its full name is the tooltip and the name a screen reader says.
- **Folding** leaves the title bar alone, in the same place. Pressing the title bar opens the box again.
- **Remembering:** on a very wide screen, open or folded is remembered, as before. On a narrower screen it starts folded on every load, as before.
- **No dragging.**

Everything else the pad does is unchanged: notes, titles, tags, search, filters, pins, formatting, making a task, the Scratch pad page, project pages, and all of the saving behaviour (retry after a failed save, the save on leaving a page, keeping both versions when two tabs disagree, "Save as a new note").

## Why 1960 pixels

The widest page is 1240px (Today), the side menu is 232px, and the box needs 488px (440 plus a 24px gap on each side): 232 + 1240 + 488 = 1960. From 1960 to 2448px the page moves left just enough to leave that room while the box is open. From 2448px the gap beside a centred page is already wide enough, so nothing moves and the box sits in the middle of the gap.

## Beside the focus timer

The timer's tile is in the side menu and its panel opens beside the side menu, on the left. The box is on the right.

- From 1064px the two are clear of each other where they stand.
- From 761 to 1063px the timer panel moves to the left edge while the box is open (it already did this up to 999px), and the box is narrower (333px at 761), so they never touch.
- On a phone nothing changes.

## Slice

| Slice | What | Acceptance |
| --- | --- | --- |
| 67 | The scratch pad as a box | At 1960, 2000 and 2560px the box is open, clear of the page and the screen edge, 440px wide, and in the same place after scrolling. Folding leaves the title bar in the same place; pressing it opens the box; the choice survives a reload. The strip has a circle per note, one to add a note and one for search and the list. At 1024, 1440 and 1959px the box starts folded 20px from the bottom right corner, opens over that corner without changing the page's width, and Escape folds it. At thirteen widths from 761 to 2560px the open timer panel and the open box do not cover each other. Phone behaviour and every earlier pad test still pass. |

## Proposed spec wording (needs Aym's yes; `docs/SPEC.md` is not changed)

**P74**, replacing the second, third and fourth sentences ("On a screen 1460 pixels or wider ... over the whole screen."):

> On a computer it is a box with a title bar, a strip of circles (one to add a note, one for search and the list, one for each of the latest notes) and the list or the open note. On a screen 1960 pixels or wider the box stands open the first time in the empty space beside the page, clear of the page and the screen edge and in view while the page scrolls; it folds down to its title bar, opens again when the title bar is pressed, and remembers the choice. On a narrower computer screen it starts folded in the bottom right corner and opens over that corner when called. On a phone a Note button opens it over the whole screen.

**Check 118**, replacing the first two sentences ("On a wide screen ... after a reload."):

> On a screen 1960 pixels or wider, type half a note on Today and open the board: the box is still open with the words, and after a reload the note is saved. The box touches neither the page nor the screen edge. Fold it: only its title bar is left, in the same place, and it stays folded after a reload; press the title bar and it opens. Press a note's circle in the strip: that note opens. On a laptop-width screen the box starts folded in the bottom right corner and opens over that corner.

## Open items

- The spec wording above waits for Aym's yes.
- The course site's box is built separately.
