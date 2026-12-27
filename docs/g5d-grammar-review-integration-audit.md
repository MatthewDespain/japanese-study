# G.5D — Spaced Repetition Integration Audit

Baseline: accepted G.5C.2 (including successful native user interaction check).
G.5D changes only Grammar Review snapshot publication, tests and documentation.

## Findings and disposition

| Area | Audit result |
| --- | --- |
| Scheduling | Shared SM-2 v1, default initial Again/Hard/Good/Easy = 1 min/10 min/1 day/3 days; new cards remain in learning. Shared 1m/10m learning, 10m relearning, 80% Hard and 50% lapse multipliers, 3.5 maximum ease, 730-day maximum interval, fuzz, six-lapse leech marker and exact timestamps retained. No algorithm fork. |
| Independent recall | One independently scheduled card per direction per grammar entry; sibling remains untouched. |
| Eligibility | Due, unsuspended cards only; selected folder projection controls queue, global count remains independent. Limit check at rating time; learning/relearning bypass limits. New day is local calendar day. |
| Review queue | Auto-shuffle, stable queue reconciliation, exact due boundary, clock rollback, temporary loading does not empty session. Progress reflects confirmed encounters; undo restores one encounter. |
| Transaction integrity | Card, compact event and usage written together; folder revision guarded. Exact-plan replay for uncertain saves; stale plan/receipt fails closed. Undo restores original day, schedule and event. |
| Data integrity | Existing history-tail validation stays bounded per rating. Full sequence/stage/interval/timestamp/tail checks at backup/restore. Daily usage retains historical counts after deletion. |
| Isolation | Grammar uses its own scope and shared read-only hierarchy guard. Practice pool ignores due dates and makes no scheduling/history writes. Vocabulary is unchanged. |
| Scalability | Found full-library hydration after each successful rating/undo/metadata update despite targeted commits. Replaced with verified scoped publication (below). |
| UI/UX | Shared card, reveal, help, keyboard, ratings, progress, completion, fullscreen and folder controls unchanged. Existing native UI regression passed on user's machine at G.5C.2; repeat against this checkpoint. Final visual/responsive and keyboard verification remains manual. |

## Scoped post-commit publication

Before: full verified Grammar snapshot reloaded after each Review write,
including every entry, card, membership and the shared folder projection.

After: `grammarReviewRepository.refreshSnapshot(base, request, receipt)`
requires the exact prior verified snapshot, matching operation identity,
unchanged shared-folder revision, a new Grammar revision, and an approved
single-card review mutation. Read the affected durable card by key at the
receipt's Grammar revision, compare its contents to the committed record,
then pin both scope revisions with two empty-key reads. Reject stale or
mismatched receipts; the hook retains its existing reload-required failure
path after a committed but unverifiable write.

The result replaces only the affected card in a new cards array, advancing
both Grammar revision fields. All other immutable records and folder
projections retain their references. No optimistic publishing, new schema,
storage format, migration, dependency, or scheduler changes. A no-op
metadata command still follows the existing full read path; library/folder
edits, initial open and explicit recovery still fully validate a snapshot.

## Deterministic integration evaluation

The 25 new memory-repository assertions create 250 entries/500 real
independent cards, run review/undo/metadata through repository commands,
and compare scoped refresh to full hydration. The refresh performs three
keyed reads, loads one card and zero entries, memberships, history rows or
unaffected cards. The prior full refresh loaded at least 250 entries plus
500 cards for this fixture (as well as hierarchy and other records). This
is a reduction in read amplification, **not a measured IndexedDB latency
benchmark**. Preparation, atomic writes and the separate daily-usage fetch
are not included in the three-read figure.

Tests also cover exact learning deadline, 59 repeated one-second cache
evaluations without reprojecting, clock rollback, Practice isolation,
replay, wrong operation/base, stale receipt, post-commit folder race,
suspension and reload recovery. Three extra native checks verify scoped
publish and undo after reopening IndexedDB. Existing suites continue
covering scheduler parity, leech, daily limits, scheduled histories,
atomicity, backup/restore, and vocabulary regression.

## Known boundaries / deferred decisions

- The cards array is still copied and the eligibility projection recomputed
  after a confirmed card mutation; it is not recomputed every second. Initial
  hydration is collection-sized. Consider indexed/scoped due-card queries if
  actual collections outgrow this approach; no need to change behavior now.
- Manual flagging and the scheduler leech marker remain separate as before.
  Reset is absent for Grammar because lifetime event sequence and reset
  semantics must be explicitly designed together. Daily limits can be set by
  the repository settings record; a Settings UI remains a future milestone.
- The local persistence contract trusts the local prepare/commit service.
  Hosted database migration will need server-side validation, authorization,
  transactions, and durable conflict handling; no hosting changes here.
- Native browser timing, visual layout at smaller resolutions, multi-tab
  interactions with the real application, and assistive technology are
  not verified by the memory tests. Run native and manual checks before
  acceptance; no native browser execution was available in this environment.

## Acceptance checks

- npm test: 84 suites, 2,899 assertions, zero failures.
- npm run lint / npm run build / npm run check:architecture /
  npm run benchmark:test: pass (existing Vite large-chunk warning).
- npm run storage:grammar-review:test: 66 expected native checks.
- npm run storage:grammar-review-ui:test: 19 expected native checks, cleanup deleted.
- npm run storage:collection:test: 36 expected native checks.
- npm run storage:review:test: Vocabulary storage regression.
- Manual: select different folders; reveal with Space and rate 1–4; verify
  exact due time/learning return, progress, rating/undo and reload, flag and
  suspend/resume, details disclosure and furigana keys, in-app fullscreen,
  help and focus, shared selections, Practice no schedule changes, no
  unexpected Vocabulary changes. Use temporary test entries, not valuable
  cards, for destructive or conflicting actions.

Once accepted, close G.5 and continue with the Grammar module-wide
integration/acceptance audit before starting Kanji.
