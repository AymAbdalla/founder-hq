# Founder HQ

A free web app for people building several projects at once, often with AI tools: projects, to-dos, reminders, ideas and features in one place. An AI tool you connect can read your list and add to it, and a merged pull request can tick the task it was for. Nothing assumes a project is software.

Try it at [hq-dev.vercel.app](https://hq-dev.vercel.app): "Try the demo" opens a throwaway account with made-up data, with no sign-up.

This repository is public to read. The code is not licensed for reuse: see [LICENSE](LICENSE).

- What it does: [docs/SPEC.md](docs/SPEC.md)
- How it is built, slice by slice: [docs/PLAN.md](docs/PLAN.md)
- Rules for coding agents: [AGENTS.md](AGENTS.md)

## Screens

Invented sample data, not anyone's real projects. Taken in November from the production build, in a 1440-pixel window and an iPhone-sized one. The look, the menu and the Today page have changed since, so the demo shows the current version.

**Desktop.** Today, as it was in November: the year grid of done work, the add box, then what is overdue, due today, due this week or undated.

<img src="docs/screenshots/desktop-today-dark.png" alt="Desktop Today view in dark mode: a side rail with the five views and three projects, a year grid of done work, the add box, and overdue, today, next 7 days and no-date lists">

| A project page | Light mode |
| --- | --- |
| <img src="docs/screenshots/desktop-project-dark.png" alt="Desktop project page in dark mode: status, kind and summary, edit, pause, archive and delete buttons, the project's own year grid, its add box, and its to-dos, features and ideas, one of them waiting on another"> | <img src="docs/screenshots/desktop-today-light.png" alt="Desktop Today view in light mode, the same layout on a white page"> |

**iPhone.** Installed from the Home Screen, it opens like an app with a tab bar.

| Today | Projects | Everything |
| --- | --- | --- |
| <img src="docs/screenshots/phone-today-dark.png" width="260" alt="Phone Today view: year grid, add box and an overdue item"> | <img src="docs/screenshots/phone-projects-dark.png" width="260" alt="Phone Projects view: active, paused and archived tabs, search, and a row per project with its open count and a seven-day strip"> | <img src="docs/screenshots/phone-everything-dark.png" width="260" alt="Phone Everything view: search, kind, status and project filters, and every item with its project and due date, one waiting on another"> |

Today now starts with the one most urgent task, then a card for each project, above a year grid shaded by how much was ticked done each day. Everything is every item with search and filters. Anything added without a project lands in the Inbox.

## Status (Dec 30, 2026)

Early, and live at [hq-dev.vercel.app](https://hq-dev.vercel.app) on Vercel and Supabase. I run my own projects in it. It has not launched and has no other users yet.

Live now:

- **Sign-in:** a 6-digit emailed code or link, or a password, with limits per address. GitHub, Claude and Google sign-in are built but not switched on here yet.
- **Projects and items:** to-dos, reminders, ideas and features, with priorities, due dates, and "waiting on" between items.
- **Views:** Today, Inbox, Projects, Everything with search, a board, a 3-day and week calendar, and stats.
- **Daily work:** challenges with daily must-dos, a focus timer, a scratch pad and achievements.
- **AI tool connection (MCP):** a connected tool can list projects, find and read tasks, add a task, and add a note. It cannot delete anything. Each connection has its own key, shown once, stored only as a hash and good for 90 days, with limits per minute. Every change a tool makes is listed on the task and can be undone. Claude connected on Dec 30, read tasks and added one.
- **GitHub:** a merged pull request can tick its task, through a signed webhook you set up. It is tested, but not connected to a real repository yet.
- **Plan import:** the unticked checkboxes of a Markdown plan become items.
- **Demo:** a throwaway account with made-up data, deleted after 24 hours.
- **Settings:** four color themes, light and dark mode, and installing it on an iPhone or a Mac.

The database is built by 31 migrations. All 16 tables the app can reach through Supabase's API have row-level security, and two-account tests check that one account can't read or change another's data.

The last full run, on Dec 26, passed 1,310 unit and database tests and 363 browser tests. The results of each slice are in [docs/agents/build.md](docs/agents/build.md). The independent check of the first version is in [docs/agents/checks.md](docs/agents/checks.md).

Not built yet: assigning tasks to an AI tool, reminder notifications (only a test notification sends today), repo activity from GitHub, the helper program, live updates across devices, export and account deletion, offline mode, and launch.

## How it is built

| Part | Choice |
| --- | --- |
| Website and server code | Next.js with TypeScript, hosted on Vercel |
| Database and sign-in | Supabase: Postgres with row-level security, Supabase Auth |
| AI tool connection | An MCP server inside the app (`src/app/mcp/`), with its tools in `src/lib/agents/` |
| Phone notifications | Standard web push (`web-push`), sent by a route that a database scheduler calls every minute |
| Tests | Vitest unit tests, Playwright browser tests against a production build, and two-account isolation tests |

The security rules every change follows are in [AGENTS.md](AGENTS.md): no raw HTML, the master database key read in one file only, no secrets behind `NEXT_PUBLIC_` names, forged requests refused, plain logs, secrets in environment variables only.

The build runs in slices from the plan. Coding agents follow AGENTS.md. Each slice is recorded in `docs/agents/build.md` and checked by a separate, independent session, which writes `docs/agents/checks.md`.

## Folders

| Folder | What is in it |
| --- | --- |
| `src/` | The app: pages, components and the server-side library |
| `supabase/migrations/` | Every database change, as a new file each time |
| `tests/` | `unit/`, `integration/` (two-account isolation) and `e2e/` (browser) |
| `scripts/` | The build-secrets check and the local Supabase GitHub-mode switch |
| `docs/` | Spec, plan, research and the agent records |
| `public/` | Icons and the service worker for the installable app |

## Run it

Needs Node 20.9 or newer.

```
npm ci
npm run dev
```

Then open http://localhost:3000. `npm run check` runs every test and check.

Sign-in and the tests need local Supabase: start OrbStack (or Docker), then `npm run supabase:github-fake`, and write `.env.local` as [AGENTS.md](AGENTS.md) describes. Sign-in emails land in the local mail catcher at http://127.0.0.1:54324.

### GitHub sign-in on your computer

Register your own GitHub OAuth app for local use at https://github.com/settings/applications/new:

- Homepage URL: `http://localhost:3000`
- Authorization callback URL: `http://127.0.0.1:54321/auth/v1/callback`

Generate a client secret, then put both values in `supabase/.env` (git ignores it) and restart Supabase:

```
GITHUB_OAUTH_CLIENT_ID=
GITHUB_OAUTH_CLIENT_SECRET=
```

The live site uses a separate GitHub app, because each app has one callback address.

GitHub sign-in has two local modes. The browser tests need **fake** mode, where a small fake GitHub (started by the tests) stands in for github.com, so a whole sign-in can be tested, including how a matching email joins an account. To try "Continue with GitHub" with your own account, switch to **real** mode, and switch back before running the tests. Both keep your local data.

```
npm run supabase:github-real
```

```
npm run supabase:github-fake
```

## License

Copyright (c) 2026 Ayman Abdalla. All rights reserved. You can read the code here; you may not copy, change or reuse it without written permission. See [LICENSE](LICENSE). The app itself is free to use when it launches.
