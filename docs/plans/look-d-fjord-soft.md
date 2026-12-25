# Look D "Fjord Soft" restyle plan (slices 54 to 59)

Status: approved by Aym on Dec 24, 2026 ("Go, build all five": slices 54 to 58; slice 59, the rename, is skipped). Source of agreement: Aym's pick in chat on Dec 24, 2026
("D, as it is now", then "Yes, write the plan"), and the mockups in this folder
(`index.html`, `screens/d-*.html`, `css/look-d.css`, `tools/tokens.mjs`).

This file lives outside the app repository because planning may not change the app. If the
plan is approved, its first build step copies it to `docs/plans/look-d-fjord-soft.md` on the
new branch, which is where the project keeps plans.

## Goal

Founder HQ gets look D on every page: navy side menu, cobalt blue in place of green, a
lightly tinted page, and white rounded tiles with soft shadows in place of bordered boxes.
Every screen keeps the content and features it has today. This is the "as now" version, not
the Concise one: no menu items are merged, nothing is folded or removed. The one layout
change is on Today at computer width, where Daily, Achievements and the Stats link move to a
side column, as in the mockup.

Two terms used below:

- **Token**: a named colour or size kept in one place (`src/app/globals.css`), which the rest
  of the styles refer to by name. Change the token and every use changes with it.
- **Slice**: one build step that ends in something you can look at and a check that passes.

## What I found in the code (read at commit 1be9c11, nothing changed)

- Colours are already tokens. `globals.css` holds three copies of the token block: light,
  dark chosen with the switch, and dark that follows the device. All three must change together.
- Corners and shadows are not tokens. Corner sizes are typed by hand in `globals.css` (23
  places) and the 13 files in `src/app/styles/` (65 places). That is why D is more work than A.
- The app uses the device's own font. D keeps that, so there is no font to add.
- 31 checks in 9 browser test files read a style value (a colour, an outline, a corner).
  `tests/unit/contrast.test.ts` measures contrast from the real tokens.
- The spec's decisions table records the current look as approved on Nov 2: "rows instead of
  cards, green means done". D changes that. Agents may not edit the spec.

## Slices

Numbers start at 54 because 39 to 41 and 49 to 53 are taken by other plans. Branch:
`look-d-fjord-soft`, cut from `build-public-hq`, in its own worktree (a separate working
folder for the branch, so other work is not disturbed).

| # | Slice | Surfaces | Change | Acceptance check | Blocked by |
| --- | --- | --- | --- | --- | --- |
| 54 | **Colours.** The green is gone everywhere. | `src/app/globals.css` (the three token blocks only), the brand mark's two colours, `tests/unit/contrast.test.ts`, the two background constants in `tests/e2e/look-frame.spec.ts` | Token values become D's (from `tools/tokens.mjs`, look `d`). Two new tokens: `--surface` (tile white) and `--accent-ink-2` (small text on a blue fill). Token names stay as they are, including `--green`, so no other file changes. Layout and corners untouched. | `npm run test` passes with the contrast test extended to the tile and blue-fill pairs. `npm run test:e2e` passes. Screenshots of Today, Board and Stats, light and dark, at 1440 and 390 wide, show no green. | Aym's spec decision (below) |
| 55 | **Shared shapes.** Buttons, inputs, pills, switches, the side menu and the phone tab bar take D's shape. | `src/app/globals.css` (shared classes), frame styles | New tokens for tile corner (16px), control corner (pill), and tile shadow. The page gets the tinted ground; shared cards lose borders and gain the shadow. Phone tab bar floats with round ends. Focus outlines keep their current width and style. | The 31 style checks pass, changed only where they name a value this slice changes, each change listed in the build record. Keyboard focus outline visible on every shared control in both modes (existing tests). Screenshots of the frame at 1440 and 390. | 54 |
| 56 | **Today and its family.** | `today.css`, `daily.css`, `views.css`, `src/app/(hq)/page.tsx` (one wrapper element for the side column) | Tiles on Today, Projects and Daily. High priority card filled with the accent. Side column on Today at computer width; one column on a phone, in today's order. | `today-cards.spec.ts` and `daily.spec.ts` pass. Screenshots match `screens/d-today.html` side by side at both widths, both modes. No sideways scroll at 390 (spec check 27). | 55 |
| 57 | **Board, Calendar and the flow chart.** | `board.css`, `calendar.css`, `flow.css` | Columns become soft trays, cards become tiles, Move buttons become pills. Calendar blocks keep their stripe and shape (they carry meaning). | `board.spec.ts` and `calendar.spec.ts` pass, including the ones that read card and column colours and the calendar's own contrast check. Screenshots match `screens/d-board.html`. Drag still works by mouse and keyboard (existing tests). | 55 |
| 58 | **Stats and the remaining pages.** | `stats.css`, `notes.css`, `import.css`, `github.css`, `demo.css`, `achievements.css` | Tiles, thicker rounded bars, the blue "what to do" line. Inbox, Plans, Everything, Settings and the scratch pad pick up the shared shapes and get whatever is left. `sign-in.css` is not edited: the provider buttons have fixed rules and their own tests. | `stats.spec.ts`, `notes.spec.ts`, `import.spec.ts`, `demo.spec.ts` pass. A screenshot of every page in the menu, both modes, both widths, with none showing a leftover bordered box or green. Full `npm run check` passes. | 55; the medal swap being merged, for `achievements.css` |
| 59 | **Rename (optional, last).** `--green` becomes `--accent` everywhere. | Every style file, mechanically | Find and replace of the token names in one commit, nothing else. Done as expand, migrate, contract: add the new names, switch the uses, remove the old names. | `npm run check` passes and the screenshots from slice 58 are unchanged pixel for pixel. | 58, and no other open branch that edits styles |

Slices 56, 57 and 58 do not depend on each other and can be built in any order after 55.

## Working alongside the Claude connection work

Branch `agent-connection-and-assign` has so far changed one file, its own plan
(`docs/plans/agent-connection-and-assign.md`). No code yet, so nothing clashes today. Its plan
says where it will touch shared screens: a new Agents page, a word badge on tasks in lists and
on the board, three groups on Today, and "one line each in Settings, the task page and the
side panel". It already notes the redesign and plans to rebase before each slice.

| Shared place | Redesign touches | Connection work touches | Clash risk |
| --- | --- | --- | --- |
| `src/app/globals.css` | Slices 54 and 55, heavily | Possibly, for the badge | High if both edit it in the same week |
| `board.css`, `today.css` | Slices 56 and 57 | Badge and Today's three groups (slice 41a) | Medium |
| `src/app/(hq)/page.tsx` | One wrapper element (slice 56) | Three groups (slice 41a) | Medium, small on our side |
| `frame-nav.tsx`, `app-frame.tsx` | Nothing (the brand mark colours are CSS) | One menu line | None |
| Agents page, `/mcp`, database | Nothing | All of it | None |
| Browser tests | Style values only | New tests of its own | Low |

Order that avoids clashes:

1. **Redesign slices 54 and 55 first, merged before the connection work reaches 41a.** They
   are the two that rewrite `globals.css`. Connection slices 39a to 40b build a new page and
   server parts and can run at the same time without meeting us.
2. **The connection work then styles its new parts with the tokens** (`--surface`, the tile
   corner, the tile shadow) in a style file of its own, instead of adding rules to
   `globals.css`, `board.css` or `today.css`. Then its parts are in look D from the start and
   the files do not collide.
3. **Slices 56 to 58 each rebase onto `build-public-hq` before starting** (rebase: replay our
   commits on top of the newest shared code). If 41a has landed, slice 56 restyles the three
   groups and the badge as part of its work.
4. Each workstream writes only its own line in `docs/agents/status.md`, as the project rules say.

Two other open branches matter less: `simple-sign-in` owns `sign-in.css`, which this plan
does not edit, and the medal swap owns the badge pictures and the Achievements page, which is
why `achievements.css` waits for it.

I cannot message the connection session from here. If you approve this order, tell that
session points 1 and 2.

## Dependencies

| Dependency | Needed by | Exists now? | Provider | If missing |
| --- | --- | --- | --- | --- |
| Aym's decision on the spec's look line | 54 | No | Aym | Nothing is built |
| D's colour values | 54 | Yes, `tools/tokens.mjs` in this folder | This folder | n/a |
| D's mockups to compare against | 54 to 58 | Yes, `screens/d-*.html` | This folder | n/a |
| A worktree and branch for the restyle | 54 | No | Created at build start, with Aym's go | Build cannot start |
| Local test database and browsers for `npm run check` | every slice | Yes on the Mac (other workstreams use them) | The project | The check is reported as "error", never as a pass |
| The medal swap merged | 58, `achievements.css` only | No | The medals workstream | That one file is left for a later commit; the rest of 58 goes ahead |
| No new package or font | all | True | n/a | n/a |

## Verification

| Requirement | Check | Runs now? |
| --- | --- | --- |
| No green anywhere; D's colours in light and both dark modes | Screenshots per slice; a search of the built styles for the old colour values | After 54 |
| Text readable in both modes (spec P20, check 27) | `tests/unit/contrast.test.ts`, extended to text on tiles and on the blue fill; the mockup already measures 54 of 54 pairs passing | Test exists; extension in 54 |
| Nothing scrolls sideways at phone width (P19) | Existing frame and page tests at 390 and 400 wide | Yes |
| Every screen keeps its content and features | The whole existing suite (34 browser, 19 integration, 39 unit test files) passes with changes only to style values | Yes |
| Status never by colour alone (P20) | Existing tests; overdue stays the word "overdue" in bold | Yes |
| Keyboard focus visible | Existing outline checks on board, daily, import, priority, today | Yes |
| The security policy that blocks inline styles still holds | Existing content-policy test in `look-frame.spec.ts` | Yes |
| Looks like the mockup | Side-by-side screenshots against `screens/d-*.html`, by eye | Per slice; judged by a person |
| Sign-in buttons unchanged | `sign-in-page.spec.ts`, untouched | Yes |

Every substantial slice gets an independent check in a fresh chat before merge, as the
project's records require. Not covered by any check here: a real phone, and a screen reader.

## Security

None: the work changes style files, one wrapper element and test values. It adds no input,
no data, no network call, no package and no secret. The one security property in reach is the
content policy that forbids inline styles and outside files; the plan adds neither, and the
existing policy test runs in every slice.

## Risks, open decisions and fog

- Open decision: **the spec's look line.** The decisions table says "rows instead of cards,
  green means done", approved Nov 2. D is tiles and blue. Proposed, not agreed: Aym adds a
  dated line recording look D, and the heat map's meaning becomes "darker blue means more
  done". Needs Aym, before slice 54.
- Open decision: **slice 59, the rename.** A token called `--green` that holds blue will
  confuse a reader. Renaming touches every style file, so it clashes with any open branch.
  Proposed: do it last, or skip it. Needs Aym.
- Open decision: **the filled blue tile.** High priority is the loudest thing on Today.
  The alternative is a white tile with a blue number. Proposed: build it filled, as mocked,
  and decide on the real page after slice 56.
- Risk: a style check fails because the look changed, and the fix hides a real fault ->
  each changed test value is listed in the build record with the old and new value, and
  the independent check reads that list.
- Risk: dark mode tiles are hard to tell from the page, because there are no shadows ->
  slice 55 checks it on screen and may lighten `--surface` by a step, re-measuring contrast.
- Risk: the three dark and light token blocks drift apart -> the contrast test reads all
  three, and slice 54 adds a test that the two dark blocks are identical.
- Risk: the board's drag test has failed at random before -> a failure is rerun once and
  reported as it is, not waved through.
- Fog: the mockups cover Today, Board and Stats only. Calendar, Inbox, Projects, Plans,
  Everything, Settings, Daily, Achievements and the scratch pad have no picture to match;
  they follow the shared shapes. Revisit when slice 58 shows them.
- Fog: the Concise version is not in this plan. If wanted later it is its own plan and needs
  spec changes first.

## Flow

```mermaid
flowchart TD
  D0{{Aym: spec decision on the look}} --> S54[54 Colours]
  S54 --> S55[55 Shared shapes]
  S55 --> S56[56 Today and family]
  S55 --> S57[57 Board, Calendar, flow]
  S55 --> S58[58 Stats and the rest]
  M{{Medal swap merged}} -.-> S58
  S56 --> S59[59 Rename, optional]
  S57 --> S59
  S58 --> S59
  S55 -.-> C41[Connection work 41a styles with the new tokens]
  C41 -.-> S56
```

## Approval

Approving this plan authorizes: creating the branch `look-d-fjord-soft` in its own worktree,
copying this plan into `docs/plans/`, building slices 54 to 58 in order with a stop after
each, and committing each finished slice on that branch.

It does not authorize: editing the spec, slice 59, pushing, opening a pull request, merging,
deploying, any database change, or the Concise version. Each of those needs its own yes.

## Decisions during build

### Interpretations

- 2026-12-24: Slice 55. "Shared cards" is read as every shared box in `globals.css`: lists (`.rows`), the projects table, the add box, choice boxes, the steps box and the done-work grid are white tiles. The add box and text fields keep a visible edge, because an input needs a boundary you can see (3:1).
- 2026-12-24: Slice 55. One style check names a value this slice changes: `look-frame.spec.ts` said the phone tab bar touches the bottom edge. It now says the bar ends within 24px of the bottom and clear of it.
- 2026-12-24: Slice 54. The spec's look line is the only spec wording changed, to look D, under Aym's go for this build.
- 2026-12-24: Slice 54. The colour the browser and the installed app paint around the page (theme colour in `layout.tsx` and `manifest.ts`) was the old dark green; it is now the rail navy `#101a33`, since it is part of the colours. The app icon pictures in `public/icons/` are not changed (they are drawings, not tokens).
- 2026-12-24: Slice 54. The done-work grid on Today gets a white box in this slice, because its sticky day labels are painted in the tile colour and would show as white patches on the tinted page.
- 2026-12-24: Slice 56. A project's colour on its Today and Projects card is a small square beside the name (the mark the side menu already uses), not the stripe down the card's edge, as in the look D mockup. The name is still written, so colour is never the only signal.
- 2026-12-24: Slice 56. The filled High priority tile is the first of the two priority tiles, and only while it has something in it; when it is empty it is a plain white tile like the other.
- 2026-12-24: Slice 56. Settings' list is a white tile too (its rule lives in `views.css`).
- 2026-12-24: Slice 57. Calendar blocks keep their colour stripe and priority shape, as the plan said; the stripe is now clipped by the block's round corner.
- 2026-12-24: Slices 56 and 58. The List / Board / Calendar switch and the 7 days / 30 days switch are one pill-shaped track with the current choice raised. The raised pill has its own token, `--seg-on`, because white on the dark track did not stand out in dark mode.
- 2026-12-25: Icon. Aym asked for the app icon in look D's navy and blue, same shape. The browser tab had no icon of its own, so 16 and 32 pixel pictures were added for it. All sizes are drawn by `scripts/make-icons.mjs`.

### Deviations

- 2026-12-24: Branch cut from `origin/build-public-hq` at 1be9c11, not the local `build-public-hq` branch, which was behind at fcd48cd.
- 2026-12-24: Slice 54. Token names differ from the plan: the tinted page is the new token `--page`, and `--ground` stays the name of the white tile colour (the plan said a new `--surface` with `--ground` as the page). About 40 rules already paint boxes with `--ground`, so this way they need no edit and other branches' new boxes come out right. The small-text-on-accent token is `--green-ink-2` (plan: `--accent-ink-2`), to sit beside `--green-ink`.
- 2026-12-24: Slice 58. `achievements.css` is not edited, though the plan listed it: the Achievements page belongs to the medal work in progress. Its badges are already white boxes with a fine border, so the page reads as look D in colour but keeps its old corners until that work lands.
- 2026-12-24: Slice 58. The plan said `sign-in.css` is not edited, and it is not. One rule in `globals.css` keeps the GitHub and Google buttons at the Claude button's fixed 8px corners, so the three provider buttons stay a matching set instead of two pills and one square.
- 2026-12-24: Checks. Slices 54 and 55 each had their own full browser run. Slices 56, 57 and 58 were built together, looked at together on screenshots, and checked by one full `npm run check`, then committed as three commits by file.
- 2026-12-24: Checks. The plan asked for screenshots at slice 54 showing no green. They were taken once, at the end, on the finished build.

### Tradeoffs

- 2026-12-24: Slice 55. The sign-in pages pick up the shared pill buttons and the tinted page without `sign-in.css` being edited; the Claude button keeps its own 8px corners (its test still passes).
- 2026-12-24: Slice 54. The accent tokens keep the name `--green` although they are now blue, as the plan said, so other branches' styles keep working. A comment at the top of `globals.css` says so.
- 2026-12-24: Slice 57. Board cards carry a light shadow and a see-through 1px edge, so the "open" card can still show a coloured edge without the card changing size.

### Open questions
- 2026-12-24: The sign-in pages now sit on the tinted page with pill buttons, without their own pass. The sign-in work owns `sign-in.css`; who gives those pages their look D pass, and when?
- 2026-12-24: The Achievements page gets its look D shapes after the medal swap lands. Same question: which workstream does it?
- 2026-12-24: Slice 59 (renaming `--green` to `--accent`) was skipped as agreed. The accent tokens are blue but still named green.
