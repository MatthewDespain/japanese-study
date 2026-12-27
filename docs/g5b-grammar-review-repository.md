# G.5B — Spaced Repetition Repository Integration

## Scope

Building on G.5A, the existing Grammar IndexedDB partition now has a dedicated
review command service. No new database, migration, schema version, scheduler
formula, UI, or dependency is required. Vocabulary's storage and scheduling
remain unchanged. The Review tab remains a placeholder until G.5C. Practice
does not write review history.

## Files and interfaces

- `src/features/grammar/storage/grammarReviewRepository.ts`: scoped command
  service. `prepareRating / commitRating` produces a confirmed receipt and
  latest-transaction undo token; `prepareUndo / commitUndo` persists the inverse.
  `prepareMetadata / commitMetadata` changes an individual card's manual flag
  or suspension separately from rating. No schedule-reset command is introduced
  here; reset semantics for Grammar's lifetime history require a separate design.
- `src/features/grammar/storage/grammarReviewHistory.ts`: deterministic event ID
  from card ID + zero-based sequence; validate current tail and full history.
- `src/features/grammar/study/review/grammarReview.ts`: validate serialized
  transitions with the existing scheduler and original-day count; no formula
  changes.
- `src/features/grammar/storage/openGrammarRepository.ts`: expose the review
  service on the same connection as the library and folder services.
- `src/features/grammar/library/hooks/useGrammarLibrary.ts`: expose read-day,
  rate, undo and metadata methods through the existing mutation lock, exact-plan
  retry and verified snapshot publishing. Receipt revisions must match the
  refreshed snapshot. UI activation is intentionally deferred.
- `src/app/collection/collectionBackup.ts`: validate Grammar event identities,
  sequence, stage/interval continuity, timestamps and terminal scheduler
  state in full backup and restore. Pre-G5B unreviewed cards remain valid.

## Transaction behavior

Preparation is read-only, pinned to the Grammar revision and shared folder
revision. It reads the target card, its entry and pair (at most three cards),
  the preceding and next event by deterministic key, settings and the requested
  local calendar day. For a new card only, it also checks for unexpected history
  with a one-row index query. It does not scan historical records. The shared
  hierarchy is a revision guard, not a write participant.

Rating replaces one card and inserts one compact logical event, plus a targeted
day row insert or replace only if allowance is consumed. New consumes the new
allowance, graduated review consumes the review allowance; learning and
relearning consume neither. Exact dueAt is stored only on the card. Compact
history uses the shared existing codec, not response time or previous due
timestamp. There is no writing to Vocabulary or Kanji.

Undo verifies the committed card, exact event, original day counter and prior
history tail before applying the inverse in one transaction. It restores the
previous scheduling state, deletes the single event, and replaces or deletes the
original day row as needed. It does not refund daily counts for unrelated
deletions. Undo is only for the latest confirmed rating, with strict revision
guards: a later Grammar or folder mutation invalidates the token. Undo tokens
are transient controller state; do not persist them across a browser reload.
The service can still replay the exact serialized plan after a lost receipt.
A previously replayed receipt is not proof of a current snapshot.

The existing shared repository contract is a trusted local persistence port;
plans/tokens are not an untrusted hosted API. A hosted implementation must
validate commands, authorization and authoritative revisions server-side.
Runtime checks are bounded and verify the current tail and next slot, not every
past event. Full-chain checks are performed by backup/restore. Grammar had no
live persisted history before G5B, so no event-id migration is needed.

## Verification

- `npm test`: 56 new review repository assertions and four added collection
  backup assertions. Synthetic memory adapter checks actual storage behavior,
  both independent recall directions, history continuity, limits, leech state,
  rollback, receipt loss/replay, undo, rollover, metadata and isolation.
- `npm run storage:grammar-review:test`: native IndexedDB, 63 expected checks
  (the 56 contract checks plus seven reopen/replay/undo checks). Uses randomly
  named synthetic rehearsal DBs, cleans them up; never opens user data.
- `npm run storage:collection:test`: native collection backup/restore,
  36 expected checks including rated Grammar.
- `npm run lint`, `npm run build`, `npm run check:architecture`,
  `npm run benchmark:test`.

## G.5C next

Wire the existing Review placeholder to the shared review session components,
with automatic shuffle, both independent directions, flashcards only, ratings,
undo, progress, help, detail disclosure, and dynamic due eligibility. Use the
controller's confirmed token, block repeated submissions and reload on stale
revision. The current hook refreshes the library snapshot after a successful
command; it does not hydrate history, but this full library refresh is a
scalability opportunity for a later targeted snapshot update. The review
interface must not advance until storage success has been confirmed.
