# Status

One line per workstream. Each builder edits only its own line; the checker does not edit this file.

| Workstream | Tool | Branch | Owns | Phase | Next |
| --- | --- | --- | --- | --- | --- |
| public-product | Claude Code | build-public-hq | everything in the repo except docs/agents/checks.md (spec edits only with Aym's yes) | slices 1, 2, 2b, 5, 6 checked; slice 8 check findings fixed, VoiceOver run done by Aym | Recheck slice 8; then slice 3 or 4 (each needs its own yes) |
| item-priority-and-speed | Claude Code | item-priority-and-speed (merged, PR 13) | nothing, finished | slices 20 to 23 merged and live Dec 21; slice 23's hosted speed check failed | Slices 24 and 25, workstream wake-near-visitors; 24-hour usage check on Dec 22 |
| wake-near-visitors | Claude Code | wake-near-visitors | src/lib/supabase/proxy-session.ts, supabase/functions/keep-awake, the keep-awake job | slices 24, 25 built | Check in a fresh chat; then merge and release |
| board-calendar-import-autotick-demo | Claude Code | board-calendar-import-autotick-demo | the files of slices 26 to 31 (see its plan); docs/PLAN.md open item for it | slice 26 built; slices 27 to 31 being built side by side | Join the five, full check, helper review, draft pull request; then an independent check in a fresh chat before merge |
