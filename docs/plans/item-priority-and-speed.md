# Item priority and speed plan

Status: **approved by Aym on Dec 21, 2026** ("Approve, go"). Source of agreement: [SPEC.md](../SPEC.md) P51, P52 and checks 64 to 67 (added Dec 21 with Aym's "Yes, go"), and Aym's answers in chat on Dec 21: ping a page to keep the app awake ("1, ping it") and remember tabs for 30 seconds ("1, remember tabs").

Branch: `item-priority-and-speed`, started from `build-public-hq` at `709520e`, because `main` only holds the first commit. The merge target is `build-public-hq`. Slice numbers continue from [PLAN.md](../PLAN.md) (1 to 19), so the agent records stay unambiguous.

## Goal

Let a user say what matters most and see it first: each item can be High, Medium, Low or none, set in one tap from a list. Make HQ quick after a break: today the first page takes about 2 seconds after the app has been idle, and every tab click waits on the server.

## What was measured on Dec 21

Times are to the first byte from hq-dev.vercel.app, signed out, unless noted.

| Finding | Evidence |
| --- | --- |
| The server sleeps when idle (a cold start) | First request 2.06 s, 1.87 s and 2.17 s after 7 or more idle minutes. Requests right after: 0.17 to 0.26 s. |
| It stays awake for at least 4 minutes | 0.37 s after 1 idle minute, 0.26 s after 4 (one try each). |
| The every-minute reminder job does not keep pages awake | It ran 1,440 times in 24 hours, and the pages were still cold. |
| The database is slow at first too | In one signed-in visit, the first list requests took 590 to 651 ms. The same requests 1.6 s later took 52 to 95 ms. |
| Tabs are not loaded ahead or remembered | Next.js skips preloading for per-request pages with no `loading.tsx`, and HQ has none. Its default is to remember such pages for 0 seconds. (Read in the installed Next.js docs.) |
| More than one server copy may be waking | That visit fetched the sign-in key four times. Likely, not proven. |

Not measured: each tab while signed in, and the Vercel project's own cold-start figures.

## Slices

| # | Slice | Surfaces | Change | Acceptance check | Blocked by |
| --- | --- | --- | --- | --- | --- |
| 20 | **Set a priority** | New migration, item rules and data code, add box, edit page, item rows | A `priority` column that is empty (none) or `high`, `medium` or `low`. A Priority choice in the add box and on the edit page, and a small control on every open row that saves at once. | Spec check 64. The database refuses any other value. Account B cannot read or change account A's priority. | — |
| 21 | **Priority sets the order** | Today, Inbox, project pages, Everything, Projects "Next step" | Lists sort by priority, then date, then oldest, inside today's groups. One "Priority / Date" switch, remembered on that device for every list. | Spec checks 65, 66 and 67. | 20 |
| 22 | **Tabs respond at once** | Loading screens, Next.js setting, every action that saves | A loading screen for each tab, so a tap shows the new page's title straight away. Tabs are remembered for 30 seconds. Every save clears them, including the ones that don't today: Mark done and Delete on an item's page, "waiting on" changes, and all project changes. | With the server's answer held back 2 seconds in a test, the tapped tab's title and loading screen show before the answer. Returning to a tab within 30 seconds makes no server request. After each kind of save, every other tab shows the change on its next visit. | — |
| 23 | **Keep the app awake** | New migration (scheduled job) | Every 4 minutes the database asks for HQ's public sign-in page. | Locally: with no address stored the job does nothing; with a test address it makes one plain request with no secret in it. On the hosted copy, after release: first response under 0.7 s after 8 or more idle minutes, in 3 tries out of 3 (proposed target). | — |

Tests are written first and watched failing. `npm run check` passes before a slice counts as built. The builder stops after slice 23 for Check.

### How priority looks

Five patterns were studied on Mobbin, for ideas only:

| Example | What works |
| --- | --- |
| [Plane, list](https://mobbin.com/screens/418d01d1-95a4-4d63-98a7-fbc561af4029) | Every row shows a mark and a word, and "None" is visible, so an unset item can still be set from the list. |
| [Jira, list](https://mobbin.com/screens/d0bc0aa9-c933-435f-9e71-6f6a2ec78344) | The value on the row is the control. You change it without leaving the list. |
| [Fabric, phone](https://mobbin.com/screens/599cbf77-c2b4-4735-a10a-4f73b466a9f1) | Three levels in one short list, with a clear way to remove the priority. |
| [Tiimo, phone](https://mobbin.com/screens/e0497409-3a81-4cf6-b9e8-3c9fee7f26d3) | Shape and word carry the level as well as colour. |
| [Evernote, sort menu](https://mobbin.com/screens/ebe3b398-6051-423c-b60f-209cddf62948) | Sorting is one small control above the list, and finished tasks stay at the bottom. |

HQ's own version:

- **On a row:** a small word chip before the date. High is a filled dark chip, Medium an outlined chip, Low plain grey text. None is a faint "Priority" label: always visible on a phone, and on hover or keyboard focus on a computer.
- **No red or amber.** The approved look keeps those for overdue and due soon.
- **The chip is the browser's own drop-down**, so it opens the phone's normal picker and works by keyboard and VoiceOver, with no new package.
- **After a change** the chip updates at once and the row moves to its new place. If the save fails, it goes back and says so in words, like the tick box.
- **The switch** sits at the top right of the list area: "Priority" and "Date".

### Defaults chosen (cheap to change)

- Finished items keep their order, newest first, and show no priority control.
- In date order, "Next step" still follows priority, because P52 defines it that way.
- The switch is saved in a plain browser cookie, like the theme.
- The sort happens in HQ's code, so the database needs no extra index.

## Dependencies

| Dependency | Needed by | Exists now? | Provider | If missing |
| --- | --- | --- | --- | --- |
| Local Supabase in OrbStack | Tests in all slices | Installed, not running on Dec 21 | Aym opens OrbStack | Database and browser tests cannot run, so no slice can be called built |
| Hosted address in the database's secret store (`hq_notify_url`) | 23 | Yes | — | The job does nothing |
| Vercel sign-in for deploying | Release | Not confirmed: the saved command-line login did not answer, and the Vercel connector is not authorized for the team | Aym signs in | No deploy |
| Vercel usage page | Usage check | Only through Aym's sign-in | Aym, or the connector once authorized | The usage check is reported unavailable, and the ping is switched off until it can be read |
| A signed-in hosted visit | Final speed check | Only with Aym's sign-in | Aym | Signed-in times are reported unavailable |

## Verification

| Requirement | Check | Runs now? |
| --- | --- | --- |
| P51, check 64 | Browser test, plus input-rule and database tests | After OrbStack is open |
| P51, privacy | Two-account test: B's update of A's item changes nothing | After OrbStack is open |
| P52, checks 65 to 67 | Unit tests for the order and next step, plus browser tests | After OrbStack is open |
| Priority works by keyboard, at 400 px, in light and dark mode, never by colour alone | Browser tests and screenshots; contrast test | After OrbStack is open |
| Loading screens and 30-second memory | Browser tests against the production build, counting requests | After OrbStack is open |
| Saves clear remembered tabs | One browser test per kind of save | After OrbStack is open |
| Existing behavior still works | The full `npm run check`, including the content-policy tests | After OrbStack is open |
| Keep-awake job | Database test locally; timed requests on the hosted copy | Hosted part only after release |
| Usage stays inside the free plan | Vercel usage after 24 hours, multiplied to 30 days | Only after release |

## Security

**Worth protecting:** each account's private items, sign-in sessions, and the job secret in the database's secret store.

| Risk | What stops it |
| --- | --- |
| One account changes another's priority | Row-level security stays on. The existing "own rows" rules cover the new column, and the two-account tests are extended to it. |
| A made-up priority value or item address | Checked on the server and again by a database rule. |
| Remembered tabs show one person's list to the next person on the same browser | Signing out must clear them. Browser test: A signs out, B signs in, and none of A's items appear on any tab or with the Back button. |
| Preloading tabs skips the step that renews a sign-in, which could sign someone out | Browser test with an expired sign-in: preload every tab, then click one, and stay signed in. If it fails, preloading is turned off and the loading screens stay. |
| The keep-awake job leaks a secret or is misused | It asks for a public page with no secret, cookie or account data. The function lives in the `private` schema, and only the database's scheduler can run it. |

## The scheduled job

| Question | Answer |
| --- | --- |
| Is it worth automating? | Yes. It runs all day, its result is a status and a time, it has a hard budget, and the database records every run. |
| Trigger | The database scheduler (pg_cron), every 4 minutes: about 10,800 requests in 30 days. |
| What it may change | Nothing. It reads one public page. |
| Record of each run | The scheduler's run history and the stored response status. |
| Budget | Vercel's free plan includes 1 million requests and 4 hours of processor time a month, and does not charge for idle time ([Vercel, read Dec 21](https://vercel.com/docs/functions/usage-and-pricing)). The ping alone would need more than 1.3 s of processor time per request to reach 4 hours; a whole awake response takes about 0.2 s. |
| Stop rules | One request per run, no retries, 10-second limit. If the 24-hour usage check points to more than half of any monthly limit, the job is turned off with one command and Aym is told. |
| How it is judged | It stays only if the hosted acceptance check passes. |

It is run once by hand before it is scheduled on the hosted copy.

## Release order (each step needs its own yes)

1. Copy the hosted projects, items and "waiting on" links to a private file outside the repo. The hosted copy now holds real items, and the free database plan keeps no backups.
2. Apply the two migrations. The live app keeps working, because it does not read the new column.
3. Deploy the app. Doing this before step 2 would break every list.
4. Time the hosted app cold and warm, then check usage after 24 hours.

**To undo:** redeploy the previous version, and turn the job off. The empty column can stay; nothing depends on it.

## Risks, open decisions and fog

- Risk: the "remember tabs" setting (`staleTimes`) is marked experimental by Next.js -> it is one line, covered by tests, and can be removed on its own.
- Risk: a second server copy still starts cold -> loading screens cover the wait. The ping keeps one copy awake, not all of them.
- Risk: the first database requests may still take about 600 ms -> measured again after release, not promised.
- Risk: preloading adds server requests -> the project links in the side menu are not preloaded, only the five main tabs.
- Risk: a list jumps when a priority changes -> keyboard focus must stay on the changed item, checked in a browser test.
- Conflict for later: slice 7 (live updates, P13) must also clear remembered tabs, or another device's change could take up to 30 seconds to show. Recorded in PLAN.md.
- Fog: whether to keep the ping once HQ moves to a paid Vercel plan; revisit at slice 19.
- Open decisions: none.

## Flow

```mermaid
flowchart TD
  S20[20 Set a priority] --> S21[21 Priority sets the order]
  S21 --> C[Check in a fresh chat]
  S22[22 Tabs respond at once] --> C
  S23[23 Keep the app awake] --> C
  C --> R1[Copy hosted data]
  R1 --> R2[Apply migrations]
  R2 --> R3[Deploy]
  R3 --> R4[Time it and check usage]
  D1{{Aym opens OrbStack}} -.-> S20
  D1 -.-> S22
  D1 -.-> S23
  D2{{Aym says yes to each release step}} -.-> R1
  D3{{Aym signs in to Vercel}} -.-> R3
```

## Approval

**Approving this plan authorizes:** committing the spec and plan changes, building slices 20 to 23 on `item-priority-and-speed`, running the local database and tests, and committing each finished slice with its agent records on that branch.

**It does not authorize:** pushing, opening a pull request, merging, touching the hosted database, deploying, or adding a package.

## Addition, Dec 21: stay awake near the visitor

Status: **approved by Aym on Dec 21, 2026** ("Approve, go"), including the early live test. Source of agreement: Aym's "lets fix the speed and bring that live as well" and "Go, both fixes" (Dec 21). Branch: `wake-near-visitors`, started from `build-public-hq` at `ff7ad5f`, because slices 20 to 23 are merged. Everything above this section stays as approved.

### Why slice 23 was not enough

Slices 20 to 23 went live on Dec 21. Slice 23's hosted check **failed**: after about 9 idle minutes the first response took 1.12 s and 0.94 s, against a target of 0.7 s. A third try (0.19 s) does not count, because the app had been used under 4 minutes earlier.

Every page passes through two servers:

- **The page server** runs in Oregon next to the database. The ping keeps it awake.
- **The proxy** (`src/proxy.ts`) runs near the visitor, and Vercel does not let its region be chosen ([Vercel, read Dec 21](https://vercel.com/docs/functions/configuring-functions/region)). The ping starts in Oregon, so it wakes a copy near San Francisco. A visitor in the eastern US gets the copy in Washington DC, which had gone to sleep: Vercel recorded cold starts of 737 and 686 ms in those two tries, while the page server was awake.

The proxy also waits on the database's sign-in service. In one signed-in visit it spent 1.17 s renewing the sign-in and fetching the key that verifies it. The renewal is needed about once an hour. The key is not: every page verifies the sign-in again itself.

### Slices

| # | Slice | Surfaces | Change | Acceptance check | Blocked by |
| --- | --- | --- | --- | --- | --- |
| 24 | **Ping from the East** | A small Supabase function, a new migration | The 4-minute job calls a function that runs in Virginia, and the function requests the public sign-in page. One request then passes through both the proxy near eastern visitors and the page server. Without the new settings, the job pings directly, as today. | Proof first, before anything depends on it: three calls 4 minutes apart arrive through Vercel's Washington DC side, and a visit after them finds the proxy awake. After release: first response under 0.7 s in 3 tries out of 3, each after 9 minutes in which Vercel shows no other visit. | — |
| 25 | **A proxy that doesn't wait** | `src/lib/supabase/proxy-session.ts` | The proxy renews an expired sign-in, as today, and no longer fetches the verification key. | Test against a stand-in sign-in service: a current sign-in causes no requests from the proxy; an expired one causes exactly one renewal and saves the new sign-in; a forged sign-in still ends up on the sign-in page. | — |

If the proof in slice 24 fails, the builder stops and tells Aym before building the rest of it.

### Expected result

| Visit | Now | Estimate after |
| --- | --- | --- |
| Back after 10 to 60 minutes | about 1 s or more | about 0.3 s |
| Back after more than an hour, signed in | 1.2 s or more | about 0.8 to 1 s, so probably still over 0.7 s |

The second row is measured and reported, not promised. It needs the sign-in renewed in Oregon.

### Dependencies

| Dependency | Needed by | Exists now? | Provider | If missing |
| --- | --- | --- | --- | --- |
| Supabase functions on the free plan (500,000 calls a month) | 24 | Yes, none used yet | — | — |
| Running a function in a chosen region ([Supabase, read Dec 21](https://supabase.com/docs/guides/functions/regional-invocation)) | 24 | Documented; proven in the first step | — | Slice 24 stops |
| Two new entries in the database's secret store: the function's address with its region, and a new shared secret | 24 | No | The builder makes the secret on Aym's Mac and never shows it | The job pings directly, as today |
| Vercel's 30-minute detail view | Final timing | Yes, on the free plan | — | Idle gaps can't be proven, and the result is reported as unproven |

### Verification

| Requirement | Check | Runs now? |
| --- | --- | --- |
| The function requests only the sign-in page, and only with the right secret | Unit tests against a small local web server | Yes |
| The job calls the function when set up, and pings directly when not | Database tests in local Supabase | Yes |
| The proxy makes no needless requests and still renews | Tests against a stand-in sign-in service | Yes |
| Signing in, staying signed in and signing out still work | The full `npm run check`, including the expired sign-in and next-person tests | Yes |
| Speed after a break | Timed on the hosted copy, with Vercel's record of each idle gap | After release |

### Security

| Risk | What stops it |
| --- | --- |
| A stranger calls the function to use up the free allowance | It answers only to the shared secret, compared in constant time, and does nothing else. |
| Someone makes the function request another address | The address is a setting on the function. Nothing in the request can change it. |
| The proxy stops checking that a sign-in is genuine | It never decided who gets in. Every signed-in page verifies the sign-in, and the database checks it again on every request. A forged sign-in is tested. |
| The new secret leaks | It is separate from the reminder job's secret, kept in the function's settings and the database's secret store, and never in files, logs or commands. |

### The scheduled job, changed

Still one run every 4 minutes with no retries and a 10-second limit: about 10,800 function calls in 30 days, 2% of Supabase's free allowance, and the same number of Vercel requests as today. Slice 23's stop rule and 24-hour usage check still apply. To go back to the direct ping, remove the function's address from the secret store.

### Release

After an independent Check, and in this order: merge (needs the word "merge"), store the settings, apply the migration, deploy the app, then time it. Aym's "bring that live as well" covers the live steps. To undo: remove the stored address and redeploy the previous version.

### Not included

- Moving the database and server to the eastern US. It would also fix visits after an hour away, but needs a new database project, moving the data and signing in again. **Decide at slice 19**, when the region is chosen anyway.
- Visitors far from the eastern US, whose proxy copy can still be asleep. Revisit when HQ has other users.

### Flow

```mermaid
flowchart TD
  P[Proof: Virginia ping wakes the right copy] --> S24[24 Ping from the East]
  S24 --> C2[Check in a fresh chat]
  S25[25 A proxy that does not wait] --> C2
  C2 --> M[Merge]
  M --> G[Settings, migration, deploy]
  G --> T[Time it after real idle gaps]
```

### Approval

**Approving this addition authorizes:** building slices 24 and 25 on `wake-near-visitors`, committing them with their records, and one early live step: putting the small function on the hosted Supabase project with its secret and calling it by hand for the proof. Nothing calls it on a schedule until release.

**It does not authorize:** pushing, a pull request, or merging.

## Decisions during build

### Interpretations

- 2026-12-21: "Directly from a list" means every open row on Today, Inbox, project pages and Everything; finished rows have no control, because their order does not depend on it.
- 2026-12-21: the Priority / Date switch shows only when a page has two or more items to order; with one or none it would do nothing.
- 2026-12-21: in Everything, finished items stay below open ones, newest first, in both orders, as before.
- 2026-12-21: "a loading screen for each tab" is one shared file that takes the tab's title from the address; item and project pages get the same grey rows without a title.
- 2026-12-21, slice 24 proof, passed on the hosted copy: three calls 4 minutes apart ran in us-east-1 and entered through Washington DC, and each found the proxy awake (33, 51 and 48 ms). A real browser visit 2 minutes after the third call, and 10 minutes after any visit but the function's, also found it awake for its home page (24 ms). A second copy started cold for a background file (614 ms), which does not hold up the page. The builder's own test visit came after that browser visit, so it is not counted.

### Deviations

- 2026-12-21: the add box's "Added …" message now wraps long words; a 200-character title with no spaces pushed the page to 2,542 px wide on a phone. The fault was there before this work, and slice 20's phone test found it.
- 2026-12-21: three existing input tests that compare whole items gained `priority: null`, because P51 adds the field and starts it at none.
- 2026-12-21: links other than the five tabs are no longer loaded ahead at all; Next.js was already asking the server about project and page links, and a loading screen would have added every visible item.
- 2026-12-21: saves now also refresh the side menu's project list, which used to keep a new, renamed or archived project's old state until a full reload.
- 2026-12-21: the keep-awake job reads the site's address from the notification job's stored address instead of a new secret, so releasing it needs no extra setup.
- 2026-12-21: after the independent check, the add box was fixed with Aym's yes ("Yes, add the six missing tab tests and fix the add box"). Adding an item cleared every field, including text typed for the next item while the save ran. Testing that found a second fault with the same effect: React put the drop-downs back on screen after every save, so a failed add also lost the chosen kind, project and priority. Both faults were there before this work.
- 2026-12-21, slice 24: the keep-awake tests now pause the local database's own scheduler while they run. It fired in the middle of one full run and made that test fail; the job itself was right.

### Tradeoffs

- 2026-12-21: the row's drop-down is invisible and lies over a word chip, instead of showing the browser's own box; this keeps the chip as narrow as its word and still opens the phone's normal picker.
- 2026-12-21: React keeps a loading screen up for at least 300 ms once it shows. Measured locally, a first visit shows its title after about 15 ms and its content after about 310 ms; going back to a remembered tab takes about 15 ms. A very quick first answer therefore shows slightly later than it could, in exchange for an instant response to every tap.
- 2026-12-21, slice 25: the proxy only renews a sign-in and no longer checks that it is genuine. The pages already do that, so a comment in the file and a test with a forged sign-in now guard the rule that the proxy never decides who gets in.

### Open questions

- 2026-12-21: `npm run audit`, part of `npm run check`, already failed on `709520e` before any change here: new advisories for semver (moderate, inside Next.js's image package, so it counts as shipped), cross-spawn (critical, development tools, Windows only) and minimatch (low). Fixing them changes package versions, which this plan does not cover. **Answered Dec 21 ("Yes, update them"):** semver (6.3.2 and 7.8.6) and cross-spawn (7.1.2) updated in the lockfile only, all published more than 14 days ago; the audit passes. minimatch (low, development only) does not fail the audit and was left alone.
