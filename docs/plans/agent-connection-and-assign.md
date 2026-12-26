# Agent connection and assign plan (what is left of batch 1)

Status: **proposed, awaiting approval.** Nothing here is built. Sections 6 and 7 and slices 50
to 53 were added the same day, after a follow-up from Aym. Source of agreement: Aym's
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

Also later: OAuth one-press connect, an email when a connection is made (P5), and tools for
repo facts and plans (P40).

## 6. Start: setting a task going from HQ (added Dec 24, slice 50)

Aym asked, in another session the same day, whether a task can be started from the app. It can,
through one route, and with limits that should be known before it is built.

**The route.** Claude has "routines": a saved prompt, one GitHub repository and a set of
connectors, run in Claude's cloud. A routine can be given an **API trigger**: an address and a
token, and anyone who sends that token to the address starts a new cloud session. Read in
Anthropic's documentation on Dec 24: it is marked experimental and a research preview, it is
"not part of the Claude Platform API surface", it needs a paid Claude plan with Claude Code on
the web, the repository is fixed in the routine, at most 30 starts an hour per routine and 100
per account, the answer gives a link to the session, and there is no documented way to ask
later how the session went.

**Set up once, per project, by the person:**

1. In Claude: make a routine for the project's repository, keep the Founder HQ connector on it,
   paste the saved prompt HQ shows, add an API trigger and generate its token.
2. In HQ, on the project's edit page under "Start in Claude": paste the routine's id and the
   token. HQ asks for proof first ("Confirm it's you").

**Pressing Start on a task:** HQ assigns the task to Claude if it is not already, sends the
routine only the task's reference (`HQ-12`), and shows on the task "Started in Claude, 2:14 pm"
with an **Open session** link. The session reads the task through the connector, takes it,
works in the repository and hands it back. HQ shows progress only from what Claude tells it
(took, notes, handed back), because nothing else can be known.

**Where the token is kept.** It can start sessions that spend the person's Claude usage and
push branches to their repository, so it is treated like a password that HQ must be able to
use. It is stored encrypted (AES-256-GCM) in the `private` schema; the encryption key is a new
server setting, `HQ_TRIGGER_KEY`, kept only in the hosting environment. A copy of the database
alone cannot use it. It is write-only: HQ never shows it again, only "saved on Dec 24", with
Replace and Remove. Only the Start function reads it, and it is never logged. Anthropic's token
covers one routine and gives no read access; removing it in HQ deletes it, and generating a new
one in Claude kills the old one.

**Double press.** Anthropic has no protection against duplicates: every accepted request is a
new session. So HQ has three guards. (1) One decision at a time per task: HQ writes a "start"
row before it calls, and refuses a second Start on the same task while one is under 10 minutes
old or the task is held. (2) HQ never retries by itself. If the call times out, the task says
"This may have started. Check Claude before pressing again." (3) If a duplicate session still
appears, only one can take the task; the other is refused the hold and stops. At most 10 starts
an hour per account.

**What this changes.** P71 says "HQ never runs an agent itself and never stores an AI
provider's key." HQ would still not run an agent, but it would store a Claude token and start
one. That line needs new wording and a yes (Open decisions 4).

## 7. GitHub: what exists and what is missing (added Dec 24, slices 51 to 53)

**Exists and live:** sign-in with GitHub; ticking a task when a pull request merges (P58), through
a webhook the person sets up by hand per repository, with its own secret, a replay guard and a
delivery log (`/settings/github`).

**Not built** (main plan slice 11, item #175): one "Connect GitHub" button, choosing
repositories once, matching each to a project, and repo facts (P27 to P33). There is no GitHub
App, and a project has no repository field.

**The plan.** A read-only GitHub App. "Connect GitHub" sends the person to GitHub's own page to
pick repositories; back in HQ they match each to a project or make a project from it (P30). One
app webhook then ticks tasks on merged pull requests for every chosen repository, with no
hand setup. The hand-made webhooks keep working and can be deleted by the person. Disconnecting
in HQ, or deselecting a repository, deletes what HQ stored about it (P33).

Start (slice 50) and GitHub do not need each other. Start's routine names its repository inside
Claude; the GitHub match just fills in the project's repository for the prompt.

## On the live version (added Dec 25)

Slices 39a, 40a and 40b were built on the Dec 24 release. Since then the live version gained the
scratch pad on every page, the focus timer, the Do next card and four colour themes with a light
or dark choice (`build-public-hq` at 60453d1). The local branch `agent-connection-on-live` starts
from that commit and merges `agent-connection-and-assign` (1a166f2) into it. The old branch is
left as it was.

**What the merge needed.** Two record files, `docs/agents/build.md` and `docs/agents/status.md`,
were changed on both sides; both sides are kept. Every code file merged by itself.

**The look.** The agent screens draw their colours and type from the shared tokens, so they took
the current design without a change to their own files. A new browser test,
`tests/e2e/agents-look.spec.ts`, holds that in place: in each of the four themes, light and
dark, every piece of text on the Agents page, the confirm box, the key shown once and a task's
Activity list has a contrast of at least 4.5 to 1, and nothing scrolls sideways at 390, 800 and
1280 pixels wide. The test passed the first time, so it was shown to bite by breaking the styles
on purpose twice (a grey that is too pale, then a box that is too wide); it failed both times
and the styles were put back.

**Migrations and go-live.** The hosted database has every migration up to
`20261225180000_focus_sessions`. Four migrations of this work carry earlier dates, and a
fifth, added Dec 26, carries a later one:

| Migration | Adds |
| --- | --- |
| `20261225100000_agent_connections` | connections, their keys, the call and miss counts |
| `20261225110000_agent_tools` | one column on items (`added_by_connection`), a guard trigger, the find, read and add tools |
| `20261225120000_item_activity` | the activity list, its trigger on items, add a note, undo |
| `20261225130000_agent_limit_fixes` | the fixed limit check and the count of refused calls |
| `20261226100000_item_activity_short_text` | (added Dec 26) the activity list keeps a short piece of text on a person's and HQ's lines, the whole text only on a tool's, and 20 lines a task for a demo account |

The four earlier files keep their names, because the shared local database already holds them
under those names. Go-live (slice 41d) therefore has to do this, in order, each with Aym's yes:

1. Copy the hosted data and check the copy.
2. Run `supabase db push --linked --include-all --dry-run` and see exactly these five listed,
   in the order of the table. A plain push refuses the first four because their dates are
   before the newest hosted one;
   `--include-all` is the option that lets earlier-dated migrations in.
3. Run the same push without `--dry-run`. Nothing else is applied.
4. Deploy.

The four touch only their own tables and functions and the items table (one new column, two
triggers). They do not name the notes table or the focus rounds table, which are what the two
newer migrations changed. That order was also run: in a throwaway copy of the local database's
structure, with the two newer migrations already in, the four were removed and applied again
with stop-on-error, and all four went in. The copy was deleted afterwards. The hosted database
was not touched.

**Fixes after the recheck of Dec 26.** Three, asked for by Aym:

- A key that was made is now always shown. The refresh after Create key re-ran the connect
  page, which sent the person away when the account had just reached five connections, or
  when the sign-in was between 5 and 10 minutes old, and the key was never seen. The refresh
  stays, because without it the Agents list is up to 30 seconds out of date. Making a key now
  sets a mark for one minute (cookie `hq-key-made`, on the connect page's path only), and the
  connect page skips those two courtesy checks while the mark is there. The database still
  refuses a sixth connection and a stale sign-in. Two browser tests in
  `tests/e2e/agents.spec.ts` cover the fifth connection and a six-minute-old sign-in.
- The activity list keeps a short piece (200 characters) of the old and new text on a
  person's and on HQ's lines, the whole text only on a tool's lines, which Undo needs, and a
  demo account keeps 20 lines a task. This is the fifth migration above. It was applied to the
  local database only.
- The go-live list above names five migrations.

**Still open.** Slice 39b (a real tool against HQ) and everything after it are as before.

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
| 50 | **Start.** Per-project routine id and token; the Start button, the session link on the task, the three double-press guards. | One migration: `private.project_triggers` (encrypted token), `public.agent_starts` (own rows read-only) | Against a stand-in for Anthropic's address: Start shows the link; a second press inside 10 minutes makes no second call; a timeout shows the "may have started" line and no retry; the token appears in no log, page or table readable by the account. Then once by hand with a real routine | 41b; decision 4; `HQ_TRIGGER_KEY` set; Aym's routine |
| 51 | **GitHub: connect and choose.** The GitHub App, the Connect button, the list of chosen repositories, disconnect. The return from GitHub is checked against GitHub itself, so nobody can claim another person's installation. | One migration: `public.github_installations`, `public.github_repos` (own rows read-only) | Check 38: choose only the first test repository, the second appears nowhere; a forged return naming someone else's installation is refused; disconnect removes the rows | A GitHub App registered (Aym's yes) |
| 52 | **GitHub: match and tick.** Match a repository to a project or make a project from it; the app webhook ticks tasks on merged pull requests for chosen repositories. | One migration: `projects.github_repo_id`; the delivery log gains the installation | A merged pull request naming `HQ-12` in a chosen repository ticks it with no hand-made webhook; a forged or replayed delivery is refused; an unchosen repository does nothing | 51 |
| 53 | **GitHub: repo facts.** Last commit, open pull requests and the last-checked time on the project, with the stale warning (P27, P31); access ending from GitHub's side (P32). | One migration: `public.github_repo_facts` | Check 39 to 40, 43: push to the test repository and the project shows it within 5 minutes; removing the repository on GitHub's page is explained in HQ and its facts go | 52; the app gains read access to contents |
| 41d | **Go live.** Apply the migrations to the hosted database, deploy, connect the real account. | The migrations above, hosted | The 39b check passes on the live address | Aym's yes for each step |

Slices 39a to 40b can go live as a first release before 41 is built (Open decisions 5). The
build order is the table's order: connection, tools, activity, assign, Start, then GitHub.
Slices 51 to 53 touch none of the agent files, so they could also be built first or by another
session in its own worktree. Plan documents and checkbox counts (main plan slice 12) stay out.

## Dependencies

| Dependency | Needed by | Exists now? | Provider | If missing |
| --- | --- | --- | --- | --- |
| Local Supabase and the test stack | all | Yes | the repo | — |
| Claude Code on the Mac | 39b | Yes | Aym | The proof stays the scripted client and says so |
| Claude app custom connector with an API key | 39b, 41d | Documented; not yet tried | Anthropic | Claude Code only, on computers where the command was run; cloud sessions and scheduled tasks wait for OAuth |
| A public HTTPS address for the connector test | 39b | The hosted dev copy exists | Vercel | 39b's app half waits for 41d |
| Aym pastes the key into Claude | 39b, 41d | — | Aym | An agent must not enter keys for him |
| Claude routines and their API trigger | 50 | Yes, experimental | Anthropic | Start stays hidden; the copy prompt from 41c is the way |
| A routine with a token in Aym's Claude account | 50 by hand | No | Aym | Slice 50 is proved only against the stand-in, and says so |
| `HQ_TRIGGER_KEY`, a new server setting | 50 | No | Aym sets it in hosting; tests make their own | Saving a token is refused |
| A GitHub App (free), one for local tests and one for the hosted copy; its id, private key and webhook secret as server settings | 51 to 53 | No | Aym's yes to register | Tests use the repo's existing fake GitHub; real GitHub is not checked |
| Two test repositories | 51 to 53 | No | Aym's yes | As above |
| Hosted migrations and deploy | 41d | — | Aym's yes each | Local only |

**Costs.** No new paid service or package. Two new kinds of secret: the trigger encryption key
and the GitHub App's keys. Each Start spends the person's Claude plan usage. HQ's hosting stays on the free plans; Claude's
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
- Start (50): the token is encrypted at rest, write-only, read by one function, never logged;
  the fire carries only the task's reference, so no task text rides along; the session link is
  shown only if it begins with Claude's own address; saving or replacing a token needs proof;
- GitHub (51, 52): the app's webhook is checked by signature on the raw bytes and by delivery
  id, as the hand-made one is; an installation is tied to an account only after GitHub confirms
  that the signed-in person owns it; text from GitHub is always plain text;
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
4. **Starting Claude.** Assign by itself only queues. Check 110 would read "…shows a prompt
   that names the task's reference and asks for it in the pull request title, with the
   project's repository when it has one, and a link that opens Claude" (proposed, not agreed).
   The Start button (slice 50) was asked for after this plan was first written. Recommended:
   build it, after assign, hidden until a project has a routine saved, and labelled
   "experimental" in HQ. Reasons to hesitate, so the yes is informed: Anthropic can change or
   remove the route; it works only for GitHub repositories in Claude's cloud; and P71 must
   change to something like "HQ never runs an agent itself. It stores no AI provider's key,
   except a routine's start token the user chooses to save, kept encrypted and write-only."
   (proposed, not agreed).
5. **One release or two.** Recommended: two. Connection, tools and activity go live first and
   get used for a few days; assign follows.
6. **What Claude may read.** Recommended: tasks and projects only. The scratch pad, Daily and
   achievements stay out until asked for.
7. **Email when a connection is made (P5).** Recommended: later, with the rest of P5. A key
   already needs fresh proof to make.

8. **GitHub App access.** Recommended: start with read access to metadata and pull requests
   only (slices 51, 52) and ask for read access to contents only when repo facts are built
   (53). People approve the smaller ask first.
9. **What "lets do that" covered.** The request for Start and GitHub reached this plan through
   another session. Only "lets also build the github integration as well if we havent" was
   plainly visible; the message it followed was not. Both are planned here and neither is
   built. Confirm that Start is wanted.

**Risks**

- The start route is experimental -> slice 50 stands alone, nothing else depends on it, and
  the copy prompt stays.
- The GitHub App details (the install return check, the permission names) are from memory of
  GitHub's documentation -> read again at the start of slice 51, before any code.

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
  F --> S[50 Start button]
  S --> H[41d Go live]
  J[51 GitHub connect and choose] --> K[52 GitHub match and tick]
  K --> L[53 GitHub repo facts]
  K --> H
  X4{{Aym registers a GitHub App}} -.-> J
  X5{{Aym makes a routine and sets HQ_TRIGGER_KEY}} -.-> S
  G --> H[41d Go live]
  X1{{Aym pastes the key into Claude}} -.-> B
  X2{{Aym says yes to hosted migrations and deploy}} -.-> R1
  X2 -.-> H
  X3{{Aym answers decisions 1 to 9}} -.-> A
```

## Approval

Approving this plan authorizes: building slices 39a to 41c and 50 to 53 on the local branch
`agent-connection-and-assign` in its own worktree, with local commits of each finished slice
and its records, against the local database only.

It does not authorize: any spec edit (decisions 1 and 4 propose wording), pushing, opening a
pull request, merging, deploying, any change to the hosted database or its settings, sending
email, entering a key into Claude, creating a scheduled task or a routine in Claude, registering
a GitHub App, creating repositories, setting hosting secrets, or adding a package.
Each needs its own yes.

## Decisions during build

Approved Dec 24, 2026. Aym's words, sent to another session that had summed up this plan and
asked "Should I give it a go with those picks, starting with the connection?": "Go with those
picks". That session's summary named decisions 1, 3, 4 and 5 in full and called the rest
smaller. Read here as: every recommendation in Open decisions 1 to 8 stands, Start is wanted
(9), and the build of the first release (39a, 40a, 40b) may begin. The spec is not edited: the
proposed wording for checks 101 and 103 is shown to Aym with the build report.

### Interpretations

- Dec 24, 2026 (39a): only "Read only" and "Read and add" are offered when connecting and in the
  level menu. "Work on tasks" and the tick switch exist in the database but are not shown until
  slice 41 gives them something to do. Spec check 101 says three levels are offered; that part
  waits for slice 41.
- Dec 24, 2026 (39a): "fresh sign-in" for making or replacing a key, or raising a level, is the
  database's own ten-minute rule. The page sends people to "Confirm it's you" earlier, on the
  existing five-minute rule, so the two never disagree in the person's disfavour.
- Dec 24, 2026 (39a): the first-run screens now list "Connect an agent" as an optional step
  (spec P3), since the page exists. The old test that said it must not appear was replaced.

- Dec 24, 2026 (40a): a tool names a task by its reference (HQ-12) and a project by the id
  `list_projects` gives. Notes a tool writes are capped at 2,000 characters. Fields a tool
  sends that are not on a tool's form (an account, a level) are dropped, not passed on.
- Dec 24, 2026 (40a): "Added by <connection name>" shows on the task's own page only, not in
  lists or on the board. The assign badge in slice 41a is the mark for lists.
- Dec 24, 2026 (40b): Activity lists every change to a task from now on: mine, a tool's, and
  HQ's own (for example a merged pull request). Tasks changed before this have no lines. The
  database keeps a task's newest 200 lines; the page shows the newest 50.
- Dec 24, 2026 (40b): on a task a tool added, the Activity line offers "Remove this item",
  which opens the existing delete page that asks first. A one-click delete was not built,
  because the task may have been edited since. The database function can remove it.
- Dec 24, 2026 (40b): Undo is offered only on a tool's change. When that part of the task has
  been changed again since, Undo does nothing and says so, so newer work is never overwritten.

### Deviations

- Dec 24, 2026 (39a): slice 39a ships one tool, `list_projects`, enough to prove the connection
  end to end. The task tools arrive in 40a as planned.
- Dec 24, 2026 (40b, decided during 39a): `add_note` moves from 40a to 40b, because a note added
  to a task is a change that must be listed and undoable, and that list is built in 40b.

- Dec 24, 2026 (40a, 40b): the two slices share one commit. `add_note` and its tests sit in the
  same files as the 40a tools, so splitting them would have meant committing a half state.
- Dec 24, 2026 (40a): recording the name a tool gives itself when it connects was dropped. The
  name the person typed is what HQ shows, and a self-given name is not to be trusted.

- Dec 24, 2026 (fix round 1, Aym: "Yes, fix and recheck"): two findings of the independent
  check were fixed in a new migration. A right key now always connects: the key is looked up
  first, and only wrong keys from a place that sent 20 in a minute are told to wait. A refused
  call now counts toward the minute's limit, written by the server in a step of its own.

### Tradeoffs

- Dec 24, 2026 (39a): the local Supabase database is shared by every worktree on this Mac, so
  this branch's migrations were applied to it. They only add tables and functions. Other
  sessions' local databases now carry them; the hosted database is untouched.
- Dec 24, 2026 (39a): HQ's rule that refuses writes sent from another website also covers
  `/mcp`. A tool's server sends no such header, so it passes; a browser page on another site is
  refused before the key is read. If the Claude app turns out to send an Origin header, slice
  39b will show it as a 403 and this needs a narrow exception.
- Dec 24, 2026 (39a): the Supabase command-line tool could not parse `if x >= case ... end then`
  in a function, so the rate-limit test is written as two plain comparisons. Same behaviour.

- Dec 24, 2026 (40b): each Activity line keeps the old and the new text of the changed part, so
  a task's notes can be stored several times over (up to 200 lines a task). It is private to
  the account, read-only for it, and deleted with the task. This is what makes Undo possible.
- Dec 24, 2026 (40b): after an undo the task's form starts again from the saved values, so any
  unsaved typing in that form at that moment is lost. Without it the undone text stayed in the
  notes box and the next Save put it back (found by the browser test).

### Open questions

- Dec 24, 2026 (39a): browser tests only pass on port 3100 (27 sign-in tests name that port), so
  two worktrees cannot run them at the same time. Not changed here.
- Dec 24, 2026 (fix round 1): the place a request came from is now read from `x-real-ip`, else
  the last entry of `x-forwarded-for`. That is right on a host that writes those itself, as
  Vercel does. On a host that passes a caller's own `x-real-ip` through, a caller can still
  dodge the slowing of wrong keys. No right key is held back either way. Is that enough?
- Dec 24, 2026 (fix round 1): the local database allows 60 demo starts an hour and every
  worktree shares it, so full browser runs from several sessions in one hour fail the demo
  tests. Not changed here.
