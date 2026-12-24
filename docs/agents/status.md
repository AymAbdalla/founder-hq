# Status

One line per workstream. Each builder edits only its own line; the checker does not edit this file.

| Workstream | Tool | Branch | Owns | Phase | Next |
| --- | --- | --- | --- | --- | --- |
| public-product | Claude Code | build-public-hq | everything in the repo except docs/agents/checks.md (spec edits only with Aym's yes) | slices 1, 2, 2b, 5, 6 checked; slice 8 check findings fixed, VoiceOver run done by Aym | Recheck slice 8; then slice 3 or 4 (each needs its own yes) |
| item-priority-and-speed | Claude Code | item-priority-and-speed (merged, PR 13) | nothing, finished | slices 20 to 23 merged and live Dec 21; slice 23's hosted speed check failed | Slices 24 and 25, workstream wake-near-visitors; 24-hour usage check on Dec 22 |
| wake-near-visitors | Claude Code | wake-near-visitors | src/lib/supabase/proxy-session.ts, supabase/functions/keep-awake, the keep-awake job | slices 24, 25 built | Check in a fresh chat; then merge and release |
| board-calendar-import-autotick-demo | Claude Code | board-calendar-import-autotick-demo | nothing, finished building | slices 26 to 31 built; helper review done and its confirmed findings fixed; draft pull request open | An independent check in a fresh chat; Aym's three spec decisions; then merge, and the hosted steps in the plan's Needs Aym |
| today-cards-week-calendar-daily | Claude Code | today-cards-week-calendar-daily (merged, PR 17) | nothing, finished | slices 32 to 35 checked (second recheck passed on 0f75787), merged and live Dec 23 | Aym's signed-in look on a phone; finger drag and VoiceOver still untried |
| achievements-and-settings-icon | Claude Code | achievements-and-settings-icon | src/lib/achievements, src/components/badges, src/app/(hq)/achievements, the Achievements card and menu link, the settings icon | slices 36 and 37 built; spec updated Dec 24; draft pull request open | An independent check in a fresh chat; Aym's yes before any merge or deploy (no database step) |
| simple-sign-in | Claude Code | simple-sign-in (local, not pushed) | src/app/sign-in, src/app/auth, src/app/(hq)/settings/sign-in, src/app/(hq)/welcome, src/lib/auth/password*, src/lib/supabase/providers.ts, the four Dec 24 migrations, src/lib/supabase/proxy-session.ts, src/components/signed-in.tsx | slice 38 built, then the seven findings of its independent check fixed; self-check: npm run check exit 0 | A recheck by the independent checker; then Aym's yes for each go-live step in docs/plans/agent-connection-and-sign-in.md. Slices 39 to 41 wait for Aym's go, on agent-connection-and-sign-in |
