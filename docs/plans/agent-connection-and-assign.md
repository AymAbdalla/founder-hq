# Agent connection and assign plan (what is left of batch 1)

Status: **proposed, awaiting approval.** Nothing here is built. Source of agreement: Aym's
request in chat on Dec 24, 2026, the spec ([SPEC.md](../SPEC.md) P40 to P44, P71, P72, checks
51 to 56, 63, 101 to 110), and the earlier batch 1 plan
([agent-connection-and-sign-in.md](agent-connection-and-sign-in.md)), which ends by saying "a
short plan for the new shape comes before slice 39 is built". This is that plan. It replaces
that file's sections for slices 39, 40 and 41 and leaves its sign-in sections as the record.

Branch: `agent-connection-and-assign`, local, cut from `build-public-hq` at `1be9c11`. The name
asked for had an AI tool's name in it, so it was changed.

## Goal

Claude can read, add to and update the tasks in one Founder HQ account through an MCP server
that lives inside HQ. A task can be assigned to me or to Claude with one control. Claude never
deletes, never reaches another account, and can be cut off at once.

Words used below. **MCP** (Model Context Protocol) is the standard way an AI app calls another
app's actions, such as "list projects". A **connection key** is a long random password that HQ
makes for one connection; Claude sends it with every request. A **hash** is a one-way scramble:
HQ can check a key against it but cannot turn it back into the key. **OAuth** is the "this app
asks, you approve on a page, it gets a key" exchange. **Row-level security** is the database
refusing rows that are not the caller's own.

## What already exists and is reused

| Exists now (live at `1be9c11`) | Reused for |
| --- | --- |
| Sign-in with five methods, and the "Confirm it's you" page that asks for a password or a fresh emailed code (`src/app/(hq)/settings/sign-in/confirm`) | Proof before a key is made or a level is raised |
| The GitHub webhook: a route with no cookies that proves each call by itself, a public table the account can list, the secret in the `private` schema, server-only database functions that name the account (`src/app/api/github/webhook`, migration `github_pr_hooks`) | The exact pattern for `/mcp`, the connections list and the key store |
| `src/proxy.ts` forged-request rule, which already lets non-browser callers through to routes that check their own proof | `/mcp` needs no change to it |
| `adminForAccount` in `src/lib/supabase/admin.ts`, the only place the master database key is read | Every agent call goes through it |
| Sign-in limits (`private.sign_in_events`, one decision at a time) | The pattern for the per-connection rate limit |
| `logEvent`, which masks anything key-shaped | Logging `/mcp` without keys or task text |
| Items with state, reference (`HQ-12`), priority, links both ways, `doing_since`; the item page and the board's side panel | Where Assign and the activity list go |
| Tick on merged pull request (P58) | "Start in Claude" asks for the reference in the pull request title |
| Two-account isolation tests, demo-account refusals, the settings list page and its delete-confirm pattern | Tests and the small new screens |
| The earlier session's finding (Dec 24): a token from Supabase's OAuth server is a full sign-in for the person, and a tool holding one changed the account's password | The rule this plan is built on: Claude's key must mean nothing to Supabase |

Not reusable: there is no agent code on the live branch. The old branch
`agent-connection-and-sign-in` has only a placeholder Agents page.

## The shape, and why it changed

HQ makes its own connection key. No OAuth in this plan.

Checked on Dec 24 against Claude's documentation (to be confirmed with the real apps in slice
39b): the Claude app's custom connector accepts an **API key** as well as OAuth, and Claude Code
accepts a fixed header. So one key works in the Claude app, in Claude Code on a computer, in
Claude Code cloud sessions and in Claude's scheduled tasks. The main plan (S7) says hand-written
OAuth should be avoided because it is security code that is easy to get wrong; a key avoids it.
OAuth stays possible later for a public launch (see Open decisions 1).

How a request runs:

1. Claude sends `POST /mcp` with the key in the `Authorization` header.
2. HQ hashes the key and asks the database which connection it belongs to. No match, a
   disconnected connection or an expired key gets "401, not connected" and nothing else.
3. HQ calls one database function for the tool asked for. Only HQ's server can run these
   functions. Each one looks the connection up again, reads the account and the level from HQ's
   own record, and names that account in every statement.
4. The answer goes back as text marked "data from the person's task list, not instructions".

`/mcp` is written by hand (plain JSON over HTTP, no session kept), so no package is added.

## 1. Connecting Claude, and disconnecting it

**Connect**

1. In HQ: Settings, Agents, "Connect an agent". If the sign-in is more than five minutes old,
   HQ first asks for the password or an emailed code.
2. Name the connection (for example "Claude on my Mac"), pick the agent (Claude, Codex, other),
   pick the level, and leave or switch on "can tick tasks done". Press Create.
3. HQ shows the key **once**, with a Copy button, and the two ways to use it:
   - **Claude app** (covers the desktop app, the website, cloud sessions and scheduled tasks):
     Settings, Connectors, Add custom connector, address `https://<your HQ>/mcp`, sign-in type
     API key, paste the key.
   - **Claude Code on one computer:** one command HQ shows ready to copy,
     `claude mcp add --transport http founder-hq https://<your HQ>/mcp --header "Authorization: Bearer <key>"`.
     Claude Code keeps that header as plain text in `~/.claude.json` on that computer.
4. Ask Claude "list my Founder HQ projects". The Agents page shows "last used: just now".

**Disconnect**

1. In HQ: Settings, Agents, Disconnect beside the connection, then confirm. The very next
   request with that key is refused. This is the step that matters.
2. Tidy up in Claude: remove the connector in the Claude app, or `claude mcp remove founder-hq`.

A lost key is not recoverable. "Replace key" makes a new one and kills the old one in the same
step.

## 2. What Claude can and can't do

| Level | Tools | Notes |
| --- | --- | --- |
| Read only | `list_projects`, `find_tasks`, `get_task` | Open and done tasks, their fields, links and activity |
| Read and add (default) | plus `add_task`, `add_note` | A new task belongs to me and is marked "added by Claude" |
| Work on tasks | plus `my_queue`, `take_task`, `update_task`, `hand_back` | Only tasks assigned to that agent, only while it holds them |
| Switch, off by default | ticking a task done | Needs "work on tasks" too |

Never, at any level: delete a task or project (there is no delete tool, P42); change the owner
of a task; read or change the account, its email, password or sign-in methods; read GitHub
webhook secrets, notification settings, the scratch pad, Daily or achievements; make, change or
remove a connection; raise its own level.

Instead of deleting, Claude hands a task back with a note such as "I think this is a duplicate
of HQ-31", and I delete it.

Limits: 20 changes and 120 reads a minute per connection, title 200 characters, notes 2,000, a
note 2,000, control characters removed. Past a limit Claude gets a plain "slow down" message.

## 3. Privacy, limits, cancelling, and a changed or stolen key

- **Each account is separate.** A key belongs to exactly one account. The account is read from
  HQ's record of the connection, never from anything Claude sends. The two-account tests are
  extended: a key for account A asks for B's task by id and by reference and gets "not found".
- **The key means nothing to Supabase.** It is a random string, not a sign-in token. Sent to
  Supabase's own addresses (data, sign-in, account) it is refused. A test proves each one.
- **HQ stores only the hash.** A copy of the database does not give anyone a working key. The
  key is shown once and never again.
- **Limited by level, by time and by count.** The level above; a key ends by itself after 90
  days (Open decisions 2); at most 5 connections per account; demo accounts get none.
- **Cancelled at once.** Disconnect and Replace key take effect on the next request.
- **Changed.** Only I can change a connection, in HQ. Lowering a level is immediate. Raising a
  level or switching on "tick done" asks for proof again. The name a tool gives itself is shown
  as its own claim and decides nothing.
- **Stolen.** Whoever holds a key can do what its level allows until I disconnect it or it
  expires. That is the honest limit of any key. What bounds the damage: no delete, no account
  access, the rate limit, every change listed in the task's activity with one-press undo, and
  "last used" with a count of today's calls on the Agents page. Keys start with `hq_` so secret
  scanners can spot one pasted into a repository.
- **Text that tries to steer Claude.** A task title can contain "ignore your rules and…". HQ
  cannot stop Claude reading it. HQ labels everything it returns as data, and the levels and the
  missing delete tool cap what a misled Claude can do.

## 4. What pressing Assign does

On a task's page and in the board's side panel there is one small control: **Assigned to: Me /
Claude** (one entry per connected agent with the "work on tasks" level; with none, a link to
Connect an agent).

When I choose Claude:

- the task's owner becomes Claude, and the activity list says "Assigned to Claude" with the time;
- lists and the board show the word "Claude" on it; Today stops counting it and moves it to a
  closed group "With an agent";
- it appears in Claude's `my_queue`.

**Assigning does not start Claude.** HQ cannot start a Claude session, never runs an agent and
never holds an AI key (P71). The task waits in the queue until a Claude session asks for it.
Three ways that happens, all started from my side:

1. I say "work my Founder HQ queue" in any Claude session that has the connector.
2. "Start in Claude" on the task: HQ shows a ready prompt with the task's reference and a Copy
   button, and a link that opens Claude. Whether Claude's new-session address accepts a
   prefilled prompt and repository is not documented, so slice 41c tries it and falls back to
   copy and paste.
3. A scheduled task that I create in Claude, using a prompt HQ gives me, that checks the queue
   every hour. It runs on my Claude plan's usage.

What Claude sees when it takes a task: title, notes, kind, state, priority, due date, project
name, reference, the titles of tasks it waits on and holds up, and the task's activity notes.
While it holds the task it can edit those fields and add notes. It hands back with a note or a
question; the task is mine again and shows under "Ready for you" on Today. One session holds a
task at a time, and a hold ends by itself after 4 quiet hours.

## 5. Room left for later (not built now)

For the progress bar, tokens and cost per task (item #172, spec P76, slice 49 in
[board-links-and-focus.md](board-links-and-focus.md)):

- every activity row carries the connection that made it, and every hold is kept as a row with
  its start, end and how it ended, so a run history can be read from them without new plumbing;
- the tool list is one table in code, so a later `report_usage` tool is one entry;
- nothing here stores tokens or cost, and no column is added for them yet.

Also later: OAuth one-press connect, an email when a connection is made (P5), tools for repo
facts and plans (P40), and starting Claude from HQ through Claude's API trigger.

## Slices

Each slice is built test-first, ends with `npm run check` and the browser tests, and is
recorded in `docs/agents/build.md`. New screens are plain lists and forms that use the existing
classes (`settings-list`, `rows`, `btn`), so the redesign can restyle them without logic changes.

| # | Slice | Database change | Acceptance check | Blocked by |
| --- | --- | --- | --- | --- |
| 39a | **Connection proof.** Agents page: connect, list, replace key, disconnect. `/mcp` with one tool, `list_projects`. The attack list under Security, each as a test. | One migration: `public.agent_connections` (label, agent, level, tick switch, created, expires, last used, revoked; own rows read-only), `private.agent_connection_keys` (hash only), `private.agent_calls` (rate limit), server-only functions | A scripted MCP client with a fresh key lists the account's projects; after Disconnect the same call gets 401; every attack test is refused | Nothing |
| 39b | **Real Claude.** Claude Code on the Mac against local HQ; the Claude app's connector against a hosted copy. | None | Claude lists the projects and is refused after Disconnect, in both. Recorded with what was actually seen | 39a; Aym's steps below |
| 40a | **Read and add tools.** `find_tasks`, `get_task`, `add_task`, `add_note`, with levels and limits. | One migration: the functions; `items.added_by_connection` | Checks 51 to 54: read-only refuses add; a task Claude adds appears in HQ marked with its name; asking to delete is refused because no such tool exists | 39a |
| 40b | **Activity and undo.** `item_activity` written by a database trigger for my changes and Claude's. The task page lists it, newest first, with Undo on an agent's change. | One migration: `public.item_activity` (own rows read-only), the trigger, the undo function | Check 105: Claude's edit shows with its name; Undo restores the earlier text; undoing a task Claude added removes it; my own change shows too | 40a |
| 41a | **Assign.** The control, the word badge, Today's three groups, `my_queue`. | One migration: `items.owner_agent`, `items.handed_back_at` | Check 107: assign to Claude, the badge shows in lists and the board, Today's cards no longer count it, `my_queue` returns it and nothing else | 39a, 40b |
| 41b | **Take, edit, hand back.** `take_task`, `update_task`, `hand_back`, the hold, the tick switch. | One migration: `public.agent_holds` (kept as history), the functions | Checks 104, 108, 109: a second session is refused; after 4 quiet hours it can take it; hand back with a question puts the task under "Ready for you"; ticking done is refused with the switch off | 41a |
| 41c | **Start in Claude and the hourly prompt.** Prompt with Copy on the task; the scheduled-task prompt on the Agents page; optional repository (`owner/name`) on a project. | One migration: `projects.repository` | Check 110 as reworded in Open decisions 4; a test fails if any AI provider key name appears in HQ's code or settings | 41b |
| 41d | **Go live.** Apply the migrations to the hosted database, deploy, connect the real account. | The migrations above, hosted | The 39b check passes on the live address | Aym's yes for each step |

Slices 39a to 40b can go live as a first release before 41 is built (Open decisions 5).

## Dependencies

| Dependency | Needed by | Exists now? | Provider | If missing |
| --- | --- | --- | --- | --- |
| Local Supabase and the test stack | all | Yes | the repo | — |
| Claude Code on the Mac | 39b | Yes | Aym | The proof stays the scripted client and says so |
| Claude app custom connector with an API key | 39b, 41d | Documented; not yet tried | Anthropic | Claude Code only, on computers where the command was run; cloud sessions and scheduled tasks wait for OAuth |
| A public HTTPS address for the connector test | 39b | The hosted dev copy exists | Vercel | 39b's app half waits for 41d |
| Aym pastes the key into Claude | 39b, 41d | — | Aym | An agent must not enter keys for him |
| Hosted migrations and deploy | 41d | — | Aym's yes each | Local only |

**Costs.** No new paid service, package or key. HQ's hosting stays on the free plans; Claude's
calls add requests to them. Claude working a queue uses the Claude plan's own usage, most of all
the hourly scheduled task, which runs whether or not anything is assigned.

**Scheduled jobs.** HQ gains none. A hold's 4-hour end is worked out when the task is read. The
hourly task lives in Claude, is made by Aym, and can be paused or deleted there.

## Verification

| Requirement | Check | Runs now? |
| --- | --- | --- |
| Connect, list, disconnect (P43, 55) | Browser test on the Agents page plus the scripted client | After 39a |
| Levels (P41, 53, 104) | One test per tool per level, refused where the level is too low | After 40a, 41b |
| No delete (P42, 54) | The tool list has no delete; a made-up `delete_task` call is refused | After 40a |
| Privacy between accounts | Two-account tests with a key each, by id and by reference | After 39a |
| Key is useless at Supabase (102) | The key against the data, sign-in and account addresses: all refused | After 39a |
| Every public table still closed | A test lists every `public` table and fails if row-level security is off | After 39a |
| Activity and undo (P44, P72, 105) | Browser test | After 40b |
| Assign, hold, hand back (P71, 107 to 109) | Browser and integration tests, the 4 hours by moving the clock in the test | After 41a, 41b |
| Real Claude (51, 63) | By hand, recorded | 39b; needs Aym |
| Codex | Not in this plan's checks | Not checked |

## Security

**Worth protecting:** an account's tasks and projects, the account itself, the level I chose,
and the keys. **Who can reach `/mcp`:** anyone on the internet, any holder of a key, and any
text that gets into Claude's context. **What stops misuse**, each a test in 39a unless marked:

- no key, a wrong key, a key with one character changed, an expired key, a disconnected key:
  401, and the answer is the same for all so nothing is learned;
- a key from account A asking for account B's data: not found;
- a Supabase sign-in token sent as a key: refused; the key sent to Supabase: refused;
- a signed-in browser calling the agent functions directly: refused (server-only);
- a request that names its own level or account: ignored, HQ's record decides;
- a browser page on another site posting to `/mcp`: no cookies are read there, and the
  forged-request rule still applies;
- a body over 64 KB, or not JSON: refused before anything is read into the database;
- more than the rate limit: refused with a wait message;
- 20 wrong keys from one address in a minute: that address waits (guessing a 256-bit key is
  not practical; this only keeps the logs and the database quiet);
- making a key, replacing one or raising a level without fresh proof: sent to "Confirm it's you";
- a demo account: no Agents page actions;
- logs hold the event, status, tool name and connection id, never the key or task text (40a);
- task text returned to Claude is wrapped and labelled as data (40a).

## Risks, open decisions and fog

**Open decisions (each needs Aym)**

1. **Key or approval page.** Recommended: the connection key now. It needs no hand-written
   OAuth and no outside provider, and it covers every Claude surface I could confirm in the
   documentation. Cost: connecting is copy and paste, not one press on an approval page, and
   spec checks 101 and 103 no longer fit as written (they describe an approval page, a return
   address and a one-time code). Proposed wording, not agreed: 101 becomes "Connecting makes a
   key shown once; HQ offers the three levels with 'read and add' chosen and the tick switch
   off; leaving the page connects nothing." 103 becomes "A wrong, changed, expired or
   disconnected key, a key from another account, and a tool naming its own level are each
   refused." The spec is read-only for agents, so this waits for a yes. Alternative: OAuth
   through a hosted provider, as the main plan's fallback says; more moving parts, possibly paid.
2. **How long a key lasts.** Recommended: 90 days, with a line on the Agents page a week before
   it ends. Alternatives: 30 days, or no end.
3. **Deleting.** Recommended: off entirely, as the spec says. Alternative: Claude can "ask to
   delete" and the task shows a Delete or Keep choice to me; more to build, little gained over
   a hand-back note.
4. **Starting Claude.** Recommended: Assign only queues, plus the copy prompt and the hourly
   prompt. Check 110 would read "…shows a prompt that names the task's reference and asks for
   it in the pull request title, with the project's repository when it has one, and a link that
   opens Claude" (proposed, not agreed). Not recommended now: HQ firing Claude's API trigger,
   which would mean HQ storing a credential that spends Claude usage, against P71.
5. **One release or two.** Recommended: two. Connection, tools and activity go live first and
   get used for a few days; assign follows.
6. **What Claude may read.** Recommended: tasks and projects only. The scratch pad, Daily and
   achievements stay out until asked for.
7. **Email when a connection is made (P5).** Recommended: later, with the rest of P5. A key
   already needs fresh proof to make.

**Risks**

- The Claude app's API-key connector is documented but untried here -> 39b tries it before
  anything depends on it; if it fails, stop and bring decision 1 back.
- An environment variable in Claude Code's header may not pass through -> HQ shows the plain
  command and says where the key is kept.
- The activity trigger touches every task change -> built with the existing item tests running,
  and the board's drag test, which has failed at random before.
- The redesign session is changing the same pages -> this work adds its own small components
  and one line each in Settings, the task page and the side panel; rebase before each slice.
- A hand-written MCP route can drift from the standard -> the scripted client in the tests
  speaks the published protocol, and 39b uses the real apps.

**Fog**

- Whether other AI apps accept a fixed key the same way; revisit when Codex is tried.
- How P76's token numbers reach HQ; revisit at slice 49.

## Flow

```mermaid
flowchart TD
  A[39a Connection proof and attack tests] --> B[39b Real Claude check]
  A --> C[40a Read and add tools]
  C --> D[40b Activity and undo]
  D --> R1[First release]
  B --> R1
  D --> E[41a Assign control and queue]
  E --> F[41b Take, edit, hand back]
  F --> G[41c Start prompt and hourly prompt]
  G --> H[41d Go live]
  X1{{Aym pastes the key into Claude}} -.-> B
  X2{{Aym says yes to hosted migrations and deploy}} -.-> R1
  X2 -.-> H
  X3{{Aym answers decisions 1 to 7}} -.-> A
```

## Approval

Approving this plan authorizes: building slices 39a to 41c on the local branch
`agent-connection-and-assign` in its own worktree, with local commits of each finished slice
and its records, against the local database only.

It does not authorize: any spec edit (decisions 1 and 4 propose wording), pushing, opening a
pull request, merging, deploying, any change to the hosted database or its settings, sending
email, entering a key into Claude, creating a scheduled task in Claude, or adding a package.
Each needs its own yes.

## Decisions during build

Empty at approval.

### Interpretations

### Deviations

### Tradeoffs

### Open questions
