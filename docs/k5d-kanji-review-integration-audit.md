# K.5D — Kanji Spaced Repetition Integration Audit

Baseline: K.5C.1, accepted by the user after local regression checks.
Disposition: implementation audit passes in the memory-repository environment;
native acceptance is pending the local checks below. No production code,
scheduler settings, record formats, migrations, dependencies or reference
assets were changed. This checkpoint adds an integration regression suite,
registers it in the existing Node and native Kanji Review runners, and records
the findings. Existing test coverage remains intact.

## Findings

| Area | Result |
| --- | --- |
| Scheduler | All three modules use shared SM-2 v1. Kanji and Grammar additionally share the native-record review adapter; Vocabulary adapts its older record representation. New ratings are 1m/10m/1d/3d, no immediate graduation; 1m/10m learning, 10m relearning, 80% Hard, 50% lapse, max ease 3.5, max interval 730 days, fuzz, six-lapse leech marker, exact timestamps. No new formula fork. |
| Recall independence | Two cards per Kanji, English and Japanese recall; rate, flag, suspend, reset, undo and history operate on the specific card ID. |
| Due pool | Eligible, unsuspended, valid cards only. Resolved folder selection controls the session, global count does not depend on selection. Multiple memberships are deduplicated. Shared queue auto-shuffles and reconciles at exact deadlines. |
| Daily limits | Per-module current local-day settings/usage, unlimited by default. Allowances consumed at rating time for new/graduated cards; learning/relearning bypass limits. Old-day previews rejected at submission; Undo restores the original day. Configurable via repository; Settings GUI remains pending. |
| Persistence | Shared structured review repository prepares/commits guarded card, compact event and (when consumed) usage atomically. Folder revision is a read-only guard. Exact-plan retry is idempotent. Failed writes, stale receipts, corrupted history tails and authority loss fail closed. |
| Undo | Exact inverse of a confirmed transaction, including the explicit false flag case, original usage and event deletion. Last committed rating only; token invalidated by subsequent module/folder revision changes. Reload recovers saved state, not the session-local Undo token. |
| Metadata / reset | Flag/suspension independent of schedule; reset retains lifetime history offset, leaves daily usage and sibling alone. The scheduler leech marker (isLeech) is distinct from the manually set flag used by the library filter, consistent with prior Grammar/Vocabulary review behavior. A future user-facing leech filter/automatic manual flag policy would be an explicit shared feature change, not a Kanji-only change. |
| History | Compact codec preserves identity, sequence, rating, timestamp, scheduler, stage and interval before/after; no response-time/previous-due-date metrics. Full history read/validation occurs for backup/restore; rating reads bounded tail. Delete cascades history and both cards, retains historical day usage. |
| Practice isolation | Practice pool includes cards regardless of due time and makes no schedule/history writes; explicit metadata/edit actions remain allowed. |
| Folder integration | Shared hierarchy only; module-specific entries, cards and memberships. Actual move of a fixture entry changes folder eligibility without altering its cards. |
| Backup/recovery | Existing 92-check collection suite includes real Kanji rating events, flags, resets, compact records, V2 exact roundtrip, rollback, corruption rejection and legacy V1 guard. Existing module and vocabulary regression suites remain active. |
| UI and reference loading | Shared Grammar/Kanji Review component, queue, clock, rating controls, help, progress, fullscreen, keyboard/Undo and completion. Native Kanji uses shared Practice face and lazy answer-side reference disclosure. Reference data is not involved in eligibility, scheduling or review transactions. Prior K.5C.1 browser tests passed locally per user. |

## Deterministic scale evaluation

New suite creates 250 valid synthetic Kanji entries, 500 independent cards,
one custom folder and overlapping academic membership for half the entries.
It runs identical repository commands on the memory backend and (when invoked
by the native runner) real IndexedDB. The 34 checks verify:
- Deduplication, global/selected counts, shuffle uniqueness and independent cards.
- Bounded preparation reads; exactly three keyed reads for scoped rating
  publication (one changed card plus two scope revision fences).
  Full hydration would read 250 entries, 500 cards, memberships and hierarchy.
  Snapshot contents match full hydration and unchanged references are reused.
- One projection for 59 repeated one-second evaluations; exact one-minute
  learning return; clock rollback; Practice projection leaves revision unchanged.
- Exact replay, wrong receipt/base, stale receipt rejection, targeted Undo,
  daily usage rollback, flag and suspension, post-commit folder revision race,
  reload recovery, actual membership change, exhausted limits, midnight renewal
  and original-day Undo.

The three-read measurement covers scoped publication only, not preparation,
commit, the separate current-day read, or initial collection hydration.
This is logical read amplification evidence, not an actual latency benchmark.

## Remaining architectural boundaries

- Initial hydration and a changed cards array remain collection-sized;
  the cached eligibility projection is not rebuilt on every clock tick.
  Indexed due-range queries may be useful for much larger collections, but
  no new indexes are justified by this audit.
- Daily limits are currently module-specific; Settings UI and any aggregate
  cross-module allowance policy are future work.
- Native latency, browser-specific rendering and actual multi-tab interactions
  remain local acceptance checks. The hosted-database migration will require
  server-side validation, authorization, atomic operations and conflict handling.
- No production changes were warranted. Do not interpret local memory tests
  as proof of native browser interaction or hosted database behavior.

## Acceptance checks

Node suite: 112/112 suites, 4073/4073 assertions, including 34 new audit checks.
Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit.

Native tests (stop each server before the next):
- npm run storage:kanji-review:test — 119 expected (+34 integration checks)
- npm run storage:kanji-review-ui:test — 29
- npm run storage:grammar-review:test — 75
- npm run storage:grammar-review-ui:test — 23
- npm run storage:collection:test — 92
- npm run storage:review:test — 60
- npm run storage:indexeddb:test — existing contract checks

Native runner uses isolated random databases, closes connections and deletes
test databases; no actual collection data is used. Native browser executable
was unavailable in the implementation environment: run locally.

Manual (use disposable entries): review both directions; confirm Practice
does not alter progress/history; Again learning return, ratings and Undo
including completion; reload preserves rating; due counts change when selecting
folders, flagging does not reschedule, suspend hides card and resume restores
eligibility, reset only target card; details and reading hints work and no
reference assets are needed to rate; confirm no cross-module schedule changes.
After acceptance, close K.5 and move to K.6 — Kanji Module Acceptance Audit.
