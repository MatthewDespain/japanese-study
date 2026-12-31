# K.5B — Kanji Spaced Repetition Repository Integration

Baseline: K.5A. This checkpoint integrates durable scheduled review writes,
not the Review screen. Practice remains unrestricted and does not write
review history. No IndexedDB schema change, data migration, dependency change,
reference assets, or scheduler parameter change.

## Shared service and module boundary

- `shared/storage/repository/structuredReviewRepository.ts` extracts Grammar's
  existing revision-guarded Review command implementation. The Grammar adapter
  retains its public API, operation namespace, metadata methods and semantics.
  Kanji supplies its record validators, revision key, feature scope and day reader.
- `features/kanji/storage/kanjiReviewRepository.ts` exposes prepare/commit rating,
  prepare/commit undo, scoped refresh and the pinned day reader. Existing Kanji
  metadata and reset commands remain in the library service (their original
  operation IDs and refresh semantics are unchanged).
- Opening Kanji exposes `reviewService` through the existing collection authority
  gate. Writes run under exclusive authority; reads check authority before and after.
- `useKanjiLibrary` exposes readReviewDay, rateReview and undoReview to the next
  checkpoint. It uses the existing busy lock, exact-plan retry on unknown outcome,
  fail-closed behavior and scoped snapshot publication. A confirmed rating returns
  its undo token only after receipt/snapshot revision verification.
- The general library commit rejects Review transaction IDs. Review does not
  initialize a module, modify shared folders, modify entries, or write another
  module's schedule.

## Transaction semantics

1. Prepare from the caller's module and folder revisions. Read only the target
   card, parent entry, card pair, history tail/next sequence, current usage and
   settings; validate eligibility and preview at actual rating time.
2. Atomically replace the card and append one compact event. Insert or replace
   the daily usage row only when an allowance is consumed. The shared folder
   revision is a read-only atomic guard. The two recall directions are independent.
3. Commit receipt carries the original operation ID and revisions. Retry the
   identical plan after an uncertain result; no double increment or history event.
4. Refresh only the target card, verify its identity and both receipt revisions,
   retain existing entry, folder and unrelated-card references. Stale replay
   receipts cannot overwrite a newer snapshot.
5. Undo verifies exact committed state, event identity, earlier tail and original
   day usage. Atomically restore the card, delete the last event and restore or
   remove its original-day counter. The old token becomes stale. Undo never
   recalculates the scheduler.
6. Reset retains lifetime history sequence offsets; subsequent ratings append
   and undo restores the reset state. Deleting an entry removes both cards and
   their history, while retaining past daily usage.

The compact history format is unchanged: card/event identity, sequence, rating,
timestamp, scheduler ID/version, stage and interval before/after. No response
time or previous due date. Usage is module-scoped, indexed by local review day.
The existing SM-2 engine and selected parameters remain exactly as in K.5A.
Backup V2 test fixtures now rate both Kanji recall cards through real commands,
then flag/reset/suspend through the existing library service; existing backup
validation, checksum, rehearsal and restore checks exercise those actual records.

## Verification

- 74 Kanji repository assertions: bounded reads and scoped refresh; exact replay;
  rating/undo, stale day/folder/card, failure atomicity; limits, learning/relearning,
  leech, reset offsets, deletion, compact codec, authority and closed connection.
- `npm run storage:kanji-review:test`: 84 assertions expected. Native IndexedDB
  uses randomly named synthetic databases, closes owned connections and deletes
  temporary databases; adds reopen/replay/refresh/undo persistence checks.
- Also run `npm run storage:grammar-review:test` (74 expected), 
  `npm run storage:kanji:test`, `npm run storage:collection:test`,
  `npm run storage:indexeddb:test` for cross-module storage regression.
- Browser-native verification is a local acceptance gate; the Node suite uses
  the in-memory repository contract.

Next: K.5C — activate Review UI, due-only queue, automatic shuffle, flashcards
both recall directions, ratings/undo/progress/completion and shared controls,
Kanji readings and expandable lazy reference details. K.5D — acceptance audit.
