# Sign-in, the agent connection, activity and assigning items (slices 38 to 41)

Status: **asked for by Aym in chat on Dec 24, 2026**, as batch 1 of the next work. Built on the
local branch `agent-connection-and-sign-in`, cut from `build-public-hq` at `fcd48cd`, without a
stop between slices. Local commits are allowed. Pushing, merging, deploying, any change to the
hosted database or its settings, and adding keys each wait for Aym's yes.

The four spec changes Aym agreed to by sending the request are in [SPEC.md](../SPEC.md): P2
(more ways to sign in), P41 (three levels and a separate "tick done" switch), P71 (owner and
hand back) and P72 (activity list), with checks 95 to 110. P3 (first run) was reworded to match
the slice 1 instruction; that one was not on Aym's first list, and Aym confirmed it later the
same day. Slice 38 (sign-in) is released first, by itself, from the branch `simple-sign-in`;
see Open questions and Going live at the end.

## Goal

1. **Slice 38, sign-in.** One page to sign up or log in: GitHub, Claude, Google, an emailed
   code, a password, or the demo. Settings lists the ways an account can sign in.
2. **Slice 39, agent connection proof.** An MCP server inside HQ with one tool, approved on
   HQ's own page, using Supabase's OAuth server. This is the risky slice: it is attacked
   before anything is built on it.
3. **Slice 40, agent tools and activity.** Five tools, an activity list on every item, limits,
   and undo.
4. **Slice 41, assign and hand back.** An owner on every item, three more tools, a hold that
   one session keeps, and "Start in Claude".

Terms used below: **MCP** (Model Context Protocol) is the standard way an AI tool calls another
app's actions. **OAuth** is the standard "this app asks, you approve, it gets a key" exchange.
**OIDC** is OAuth plus a signed note saying who signed in. **Row-level security** is the
database refusing rows that are not the caller's own. A **restrictive policy** is a database
rule that can only take access away, whatever other rules allow.

## Reference patterns (Mobbin, Dec 24)

Looked at for patterns only; the pages are HQ's own look and nothing is copied.

- Sign-in (Pi, Superhuman Docs, Going, Luma, Spellbook): provider buttons stacked first, a
  thin "or" rule, then email. A second method is one quiet link ("Email sign-in code"), not a
  second form on show.
- Approval pages (Superhuman Docs, Dropbox, Canva, Slack): the asking app's name in the
  heading, a short list of what it may do, the address it returns to in small type, and Allow
  beside Cancel with equal weight.
- Assigning (Plane, Bonsai, incident.io, Fabric): the owner is a small named badge at the end
  of the row, and a "your work" view comes first.

What HQ takes: buttons first and the password behind one link; an approval page that names the
tool, shows the full return address and makes the level a choice of three; a word badge for
the owner (never a color or a picture alone).

## Slice 38: sign-in

- **Order on the page:** Continue with GitHub, Continue with Claude, Continue with Google, the
  emailed-code form, "Use a password instead", then the demo. A provider button is hidden when
  that provider is off on this copy of HQ, as the GitHub button already is.
- **Claude** is a custom OIDC provider in Supabase named `custom:claude`, with the issuer
  `https://identity.anthropic.com/users` and the scopes `openid email profile`, as Supabase's
  "Sign in with Claude" guide says. The button uses Anthropic's own HTML, colors, sizes and
  logo; its CSS lives in HQ's style sheet because HQ's content policy has no inline styles.
  Only its light or dark style follows HQ's theme.
- **Google** is Supabase's built-in Google provider.
- **Passwords:** at least 10 characters. A new password is checked against Have I Been Pwned
  from HQ's server by partial hash: HQ sends the first 5 characters of the password's SHA-1
  hash, gets back every known ending, and compares on its own side, so the password never
  leaves HQ. If that service cannot be reached the password is accepted and the miss is
  logged, so a third party being down never locks people out. A forgotten password is reset by
  an emailed 6-digit code. Password tries share the existing limit of five tries per address
  per 15 minutes.
- **Joining rule (P2):** every way in joins an existing account only when the email is
  verified. A provider email that is not verified gets no session and never joins. Signing up
  with a password for an address that already has an account changes nothing on that account.
- **Settings, "Sign-in methods":** lists the email code, the password, GitHub, Claude and
  Google, each as on or not added. A provider can be added (Supabase's "link identity", which
  needs manual linking switched on) and removed. The last remaining method can never be
  removed. A password can be added or changed; it cannot be removed in this slice.
- **First run:** name a project, then two optional steps: Connect GitHub and Connect an agent.
- **Tests with the stand-in.** Supabase refuses a custom provider that is not on HTTPS at a
  public address (checked Dec 24: the admin API, the table and the discovery fetch all refuse
  a local address). So the tests cannot point `custom:claude` at the stand-in. With
  `HQ_TEST_SIGN_IN_STANDINS=1`, set only by the test server, HQ's Claude button uses Supabase's
  built-in Keycloak provider and its Google button uses the built-in GitLab provider, both
  pointed at the tests' stand-in (the same fake that plays GitHub). This proves HQ's buttons,
  routes and messages and Supabase's verified-email joining rule for each button. It does not
  exercise Supabase's custom-OIDC code or its Google code; see Not checked.

## Slice 39: agent connection proof

**Shape.** `POST /mcp` is the MCP server. It is written by hand (JSON-RPC over HTTP, no session
state) so no package is added. `/.well-known/oauth-protected-resource` tells a tool that
Supabase's sign-in service is the approver. Supabase's OAuth server does the OAuth part:
discovery, tool registration, the one-time code with PKCE, and tokens. HQ's page
`/oauth/consent` is the approval page. HQ writes no OAuth code of its own.

**The rule that comes first.** A token Supabase gives a tool is an ordinary signed-in token
plus a `client_id`, so the normal "own rows" rules would let the tool read and write the
account's tables directly, skipping HQ's levels. Before any tool exists:

- every table in the `public` schema gets a restrictive policy `no agent tokens` that refuses
  any token carrying a `client_id`, for reading and writing;
- a check that runs before every database API request (`pgrst.db_pre_request`) refuses such
  tokens outright, which covers functions as well as tables;
- a test lists every `public` table and fails if one has row-level security off or lacks the
  policy, so a table added later cannot be forgotten.

**How a tool's request runs.** `/mcp` checks the token's signature, issuer, audience and
expiry, and requires a `client_id`. It then calls one of HQ's own database functions, which
only HQ's server can run. Each function looks up HQ's own record of that connection
(`agent_connections`: account, client, level, tick switch, revoked or not), refuses if there is
none or it is revoked or the level is too low, and names the account in every statement. The
level is never read from the token or from the request.

**Approval page.** Shows the signed-in account, the name the tool gives itself (as plain text,
marked as the tool's own claim), the full address the person is sent to afterwards, and the
level: read only; read and add (the default); work on tasks. "Can tick items done" is a
separate switch, off by default. Approve writes HQ's record first, then asks Supabase to finish.
Deny writes nothing.

**Disconnecting.** Settings lists connected tools with their level and last use. Disconnect
marks HQ's record revoked (the next request is refused at once) and asks Supabase to revoke
the grant, which ends the tool's stored sign-in.

**Attacks that must be refused (each is a test):** reading and deleting tables directly with a
tool's token; calling a database function directly; a changed return address; a one-time code
used twice; a level raised by the tool itself; a token from another issuer, an ordinary
browser token, and a token for a client HQ never approved; a disconnected tool; a tool's token
used against the sign-in service to change the account's password or email.

**Stop rule.** If Supabase's service cannot meet any of these, work stops and Aym is told.

## Slice 40: agent tools and activity

- **Tools:** `list_projects`, `find_items`, `get_item`, `add_item` (title, kind, project, due
  date, priority, notes), `add_note`. There is no delete tool.
- **Activity (P72).** A new table `item_activity` records what happened to an item: who (me,
  or the agent), what kind (added, changed, note, took, handed back, undone) and the before
  and after values of changed fields. A database trigger writes it for every change, so it
  cannot be skipped. The item page shows the list, newest first.
- **Agent text is data.** Titles, notes and note text from a tool are stored and shown as plain
  text. Control characters are removed. Limits: title 200 characters, notes 2,000, a note
  2,000. Text handed to a tool is wrapped and labelled as data from the person's list, not
  instructions.
- **Limit:** 20 changes a minute per connection, with a plain message when reached.
- **Undo.** An agent's change can be undone from the item's activity list: a change goes back
  to its earlier values, a note is removed, and an item the agent added is deleted.

## Slice 41: assign and hand back

- **Owner (P71).** Every item has an owner: `me` or an agent. Lists and the board show a word
  badge when the owner is an agent. The owner is set on the item page.
- **One agent per maker.** A connection's agent is the first word of the name the tool gives,
  in lower case, so "Claude Code" and "Claude" (the app) are both the agent Claude, though
  they connect separately.
- **Today:** my items first (the cards count only mine), then "Ready for you" for items an
  agent handed back, then a closed group "With an agent".
- **Tools:** `take_item` (needs "work on tasks", and the item must be assigned to that agent),
  `hand_back` (with a note or a question; the owner becomes me again), `edit_item` (only the
  session holding the item; ticking done needs the tick switch).
- **Hold.** One session holds an item at a time. A second session is refused. A hold ends by
  itself 4 hours after the holder's last action on the item.
- **Start in Claude.** A link to `https://claude.ai/code/new` with a prompt and the project's
  repository filled in. The prompt asks for the item's reference (`HQ-12`) in the pull request
  title, which the existing merge webhook (P58) uses to tick the item. Projects gain an
  optional repository field (`owner/name`) for this.
- **Scheduled task prompt.** Settings shows a prompt to paste into an hourly scheduled task.
- **HQ never runs an agent and never stores an AI key.** A test fails if an AI provider's key
  name appears in HQ's settings or code.

## Dependencies

| Dependency | Exists now? | If missing |
| --- | --- | --- |
| Local Supabase with the OAuth server and custom providers | Yes (auth v2.197, checked Dec 24) | — |
| A Claude OAuth app (client id and secret) and the `custom:claude` provider on the hosted project | No; Aym's step, needs a yes | The Claude button stays hidden |
| A Google OAuth client on the hosted project | No; Aym's step | The Google button stays hidden |
| Hosted settings: OAuth server on, approval path, tool registration, manual linking, password length 10 | No; Aym's step | Hosted copy keeps today's behavior |
| Claude Code with HQ added as an MCP server | Tool yes; adding it is Aym's step unless it can be done in a scratch folder | The proof uses a scripted MCP client and says so |

## Security

What is worth protecting: an account's items and projects, the account itself (email,
password, sign-in methods), and the levels the person chose. Who can reach it: any tool the
person approves, any program that registers itself as a tool, and text other people get into a
tool's context. What stops misuse is listed under slice 39 and tested there; slices 40 and 41
add only functions behind the same gate.

## Not done

- Removing a password (it can be changed).
- Tools for repo facts and plans (plan slice 13).
- An email when a new tool is connected (P5).

## Open questions

None open. Decisions made during the build, all on Dec 24:

- **Sign-in is released by itself**, on the branch `simple-sign-in`, before the agent work.
  Connect an agent is not shown in the first run or in Settings until slice 39 works.
- **P3's new wording is confirmed** by Aym.
- **Slice 39 changes shape: HQ issues its own tool tokens.** The shape written above (Supabase's
  OAuth server gives the tool its token) was tried on the local stack and refused. A token it
  gives a tool is an ordinary sign-in for the person. Stamping it with its own audience and a
  database role with no rights closed the tables and functions, but Supabase's own account
  address ignores the stamp: with that token a tool changed the account's password and signed
  in with it, started adding a login of its own, and signed the person out everywhere. HQ
  cannot put a rule in front of that address. So the tool's token must mean nothing to
  Supabase. A short plan for the new shape comes before slice 39 is built; the section above
  is kept as the record of what was tried.
- **A password is saved only after the emailed code comes back** (slice 38). Signing up with a
  password therefore sends a code to the address, including when it already has an account;
  the first plan was to send nothing in that case. Without the code nothing changes.
- **A password set on an unverified address is thrown away when the address is verified**
  (slice 38, migration `drop_password_planted_before_verify`). Supabase's own sign-up address
  accepts such a password from anyone and would otherwise keep it.

## Going live with sign-in (slice 38)

In this order. Each step is Aym's, and each needs its own yes. Steps 1 to 6 come before the new
code is live.

1. Confirm that "Confirm email" is on in the hosted Supabase settings (Authentication, Email).
   It only needs looking at. If it is off, Supabase treats every address as verified and none
   of the rules below hold.
2. Look for email changes that were asked for or made before the rule existed. This only
   reads:
   `select id, email, email_change, email_change_sent_at from auth.users where email_change_sent_at is not null or coalesce(email_change, '') <> '';`
   HQ has never offered an email change, so every row is one somebody made by calling
   Supabase directly. For each account found, end its sign-ins
   (`delete from auth.sessions where user_id = '<id>';`, which changes data and so needs its
   own yes). A row with `email_change` filled is a change still waiting; step 3 stops it from
   ever completing. A row with only `email_change_sent_at` filled may be a change that already
   went through, so its `email` may not be the address the account started with: look at it
   before deciding anything else about that account.
3. Apply the six new migrations to the hosted database, in this order:
   `20261224100000_has_password`, `20261224110000_drop_password_planted_before_verify`,
   `20261224130000_refuse_email_change`, `20261224140000_password_needs_fresh_sign_in`,
   `20261224150000_new_method_needs_proof` and `20261224160000_refuse_every_email_change`. All
   six are safe to apply before the new code is live.
4. Confirm the migrations took. This only reads:
   `select event_object_table as "table", trigger_name, string_agg(event_manipulation, ', ') as "on" from information_schema.triggers where event_object_schema = 'auth' and event_object_table in ('users', 'identities') group by 1, 2 order by 1, 2;`
   It must list `new_method_needs_fresh_sign_in` on `identities`, and
   `drop_password_planted_before_verify`, `password_needs_fresh_sign_in` and
   `refuse_email_change` on `users`. If one is missing, stop: do not go on to deploy.
5. Required, straight after step 4: blank every password on the hosted database
   (`update auth.users set encrypted_password = '' where encrypted_password <> '';`). The
   trigger from step 3 only drops a password at the moment an address is verified, so it never
   cleans an address that was verified before it existed. HQ has never offered passwords, so
   no account loses one it chose through HQ. After this, the only way to have a password is to
   set one through HQ's pages.
6. Hosted Supabase settings: minimum password length 10; manual linking on (Settings needs it
   to add a provider). The emailed code, GitHub and the callback address are already set up.
7. Merge and deploy. With nothing else done, the page shows GitHub, the emailed code and the
   password link; Claude and Google have no button.
8. Later, optional: Google (a Google OAuth client, then the Google provider in Supabase) and
   Claude (an OAuth app at Anthropic, then a custom OIDC provider named `custom:claude` in
   Supabase). The keys go into Supabase's settings, not into HQ. Each button appears within a
   minute of its provider being switched on.

Optional, any time: shorten the sign-in token's life in the hosted settings (it is one hour).
See "Old sign-ins" below for what that would add.

### Fixes after the independent check (Dec 24)

- **An account's email address never changes.** Supabase lets any signed-in account, a demo
  included, ask to take any address and mails that address a link. The database now refuses
  the request and would refuse the change itself (migration `refuse_email_change`). Supabase
  sends its email before it saves, so the address asked for can still get one message; the
  link in it does nothing. HQ has no demo-to-real conversion: a demo ends at sign-up, which
  makes a new account, so nothing HQ offers is lost. One side effect: the sign-in method an
  account's address came from can't be removed while no other method uses that address,
  because Supabase would move the account to another address. Settings says so in words, and
  says the other methods keep working. (The second round let that move through for a verified
  address; the third round took it back, see below.)
- **Old sign-ins end when the password changes.** Chosen: ask the sign-in service, not a
  shorter token life. Every signed-in page now asks the service whether the sign-in is still
  open, and so does the proxy for every request that changes data; a password reset or change
  ends every other sign-in to the account. Why: it cuts off at once instead of after some
  minutes, and it needs no hosted setting. Cost: one more call to the sign-in service per page
  and per change. What it does not cover: a sign-in token copied out of a browser and sent
  straight to Supabase's data address still works until it runs out (up to an hour), because
  the database only reads the token. Shortening the token life is the fix for that and can be
  added later as a hosted setting.
- **A password is set only right after proving who you are.** Settings asks for the current
  password, or a code emailed to the account's address. The database backs it up (migration
  `password_needs_fresh_sign_in`): a new password is refused unless the account signed in
  within the last ten minutes, so an open or copied sign-in can't set one by calling Supabase
  directly. Within those ten minutes after a real sign-in, another open sign-in to the same
  account still could.
- **A demo account can't add a provider**, password lock-outs say "try again" and not "ask for
  a new code", and on a phone every link and button on the sign-in pages and under Sign-in
  methods is at least 44px tall.

### Fixes after the recheck (Dec 24, second round)

- **Adding a sign-in method needs the same proof as a password.** An open or copied sign-in
  could add its own GitHub by calling Supabase directly, get a fresh sign-in back, set a
  password, and keep that GitHub through a password reset. Now the database refuses a new
  method unless it is the account's first, or the provider has verified the account's own
  address (the P2 join), or the account signed in within the last ten minutes. Settings asks
  for the current password or a fresh emailed code when the sign-in is more than five minutes
  old, on a page called "Confirm it's you", then offers "Continue to <provider>".
- **The sign-in check has a time limit of four seconds.** A failure or a slow answer is not
  treated as signed out: a page says sign-in is unavailable, that nobody was signed out, and
  offers to try again. The cookie is kept. For a request that changes data, a failure or slow
  answer leaves things as they were (the database still checks the token).
- **The go-live list looks for earlier email changes** (step 2 above).

### Fixes after the second recheck (Dec 24, third round)

- **Every email change is refused again** (migration `refuse_every_email_change`). The
  exception added in the second round let someone with a sign-in a few minutes old add their
  own GitHub, remove the emailed-code method and move the account to their own address. A test
  walks that exact sequence. The proof before a new method is added stays.
- **A demo account that opens "Confirm it's you"** goes back to Settings with the usual
  message, not to a not-found page.
- **The go-live list confirms the triggers are in place** after the migrations (step 4).

