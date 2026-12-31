# K.5A — Kanji Review Foundation & Shared Integration

Accepted baseline: K.4E.1. As planned for K.5, first establish the verified
read-only foundation, then integrate durable writes and finally the live UI.
Kanji Review continues to show its placeholder at this checkpoint. No user
data migrations, dependencies, reference assets, scheduler parameters, or
database schema changes.

## Architectural audit and implementation
- Kanji and Grammar already use the same native SM-2 card record contract:
  one card for Japanese recall and one for English recall, independent exact
  due timestamps, and a compact history sequence offset across resets.
  The existing Kanji settings, history codec and history validation are
  ready for the rating transaction layer.
- Extract Grammar's tested pure native-record review domain into
  `shared/study/review/structuredSm2Review.ts`. Thin module-specific adapters
  preserve Grammar's API and diagnostics; Kanji now has the equivalent
  adapter. It reuses the approved scheduler without duplicating formulas.
- Extract folder-scoped due pool, counts and deadline cache into
  `shared/study/engine/structuredReviewPool.ts`. Both modules use resolved
  selections, both directions, unique valid card IDs, exclude suspended
  or orphan records, and apply daily allowance independently at rating time.
  Forecast includes due, blocked, shortly, upcoming and next boundary;
  global counts are independent of checked folders. Cache invalidates at
  due/deadline/day changes or source/selection change and on clock rollback.
- Shared `storage/repository/structuredReviewDay.ts` reads only current
  local-day usage and settings, pinned to module and shared folder revisions.
  No hydration of review history and no collection initialization or mutation.
  Missing daily usage means zero and absent limits mean unlimited. Reject
  corrupted counters and stale revisions.
- Rating previews: Again 1m, Hard 10m, Good 1d, Easy 3d for new cards; no
  immediate graduation. Exact timestamp scheduler uses approved SM-2,
  1m/10m learning and 10m relearning, hard 80%, lapse 50%, max ease 3.5,
  max 730 days, fuzz and six-lapse leeches. No algorithm changes.
- Pure rating verifies preview identity, day, interval and eligibility at
  actual submission time; returns before/after card, compact scheduled
  event, original day and usage before/after. New and graduated encounters
  consume their respective limits; learning/relearning may continue at
  exhausted limits. Lifetime sequence includes history offset after reset.
- Pure undo verifies exact after card, event and daily usage, then restores
  the previous card/counter and identifies exact event to delete. This is
  not a durable undo operation until K.5B guards transaction receipts.
- Kanji's library write fence remains unchanged. No rating, undo or history
  write routes activated. Practice remains unrestricted.

## Checkpoints
- K.5A — this read-only foundation and architectural extraction.
- K.5B — atomic rating/undo commands on one card, event and affected day;
  strict history-tail/sequence validation, revision guards, exact plan replay,
  scoped post-commit refresh, recovery and backup validation. Preserve
  existing Kanji flag/suspend/reset functions and library write fence.
- K.5C — live Review UI and availability integration (same shared queue,
  flashcards only, automatic shuffle, two recall directions, progress,
  Show Answer, ratings, interval previews, undo, completion, help,
  CTRL/SHIFT reading hints, Kanji details with lazy reference data).
  Replace raw header count with eligibility-aware count and folder counts.
- K.5D — end-to-end acceptance audit of limits, time boundaries, review
  history, reload, undo, backup, isolation and cross-module UI consistency.

## Verification
109/109 suites; 3903/3903 assertions (60 new Kanji review foundation cases).
Lint, production build, architecture, benchmark runner and bundle audit
passed. Synthetic in-memory test repositories only; no user data changed.
Native browser checks remain local, especially existing Grammar Review
because its pure adapter and day read now use the shared implementation.
