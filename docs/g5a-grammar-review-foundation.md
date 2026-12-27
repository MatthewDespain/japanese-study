# G.5A — Grammar Review Foundation & Integration Audit

## Scope and audit findings
- Grammar already creates two independent SM-2 records per entry with exact dueAt,
  stage, learning step, recovery days, lapses, ease and review count. The approved
  scheduler is shared with Vocabulary and must not change.
- Shared review queue, keyboard, progress, rating controls, completion and
  forecast are reusable. Grammar requires its own record adapter because it
  uses native scheduler records, not Vocabulary's legacy interval/history shape.
- IndexedDB v2 already contains scoped cards, compact reviewHistory, dailyUsage,
  settings and revision/receipt stores. Grammar repository read validates the
  folder authority, settings and cards. Its library commits expressly reject
  review writes; removing that fence prematurely would expose unverified writes.
- Grammar page currently displays a raw due count and a Review placeholder.
  These remain unchanged until a verified storage controller and Review UI
  can use the same eligibility projection. Practice remains unrestricted.

## Implemented in G.5A (no live review writes)
1. Read-only review-day context, isolated to Grammar. Missing usage means zero;
   absent daily limits mean unlimited (existing shared defaults). Validate local
   calendar day, counter shape and settings. Reject a stale day context.
2. Folder-filtered eligible cards, both directions, deduplicated, no suspended
   or orphan cards. Global eligible count and counts per folder and ancestor
   reflect the same card-level eligibility. Do not expand already-resolved
   checked folders. Like Vocabulary, daily limits are checked at rating time,
   not used to reserve slots in advance; learning/relearning bypass the limits.
3. Reuse shared forecast (waiting within ten minutes, blocked, upcoming, next due,
   midnight reset). Projection returns a recomputation boundary that also
   includes the next due card outside the selection for global counts.
4. Preview four ratings through the existing SM-2 scheduler; no new card
   graduation and no formula/configuration changes. Apply as a pure function:
   verify exact original card identity/state, preview day and timestamp, fresh
   eligibility and advertised interval. Compute due timestamp from actual
   submission time with the shared deterministic fuzz seed.
5. Pure result contains before/after card, compact-codec-compatible logical
   event, original local day, and before/after daily counter (null = absent).
   Existing outer dueAt remains canonical; no history or extra fields embedded
   in the card. First new encounter consumes new allowance; graduated encounter
   consumes review allowance; learning/relearning alone does not write a
   redundant zero usage row. Event sequence is the pre-rating reviewCount.
6. Pure undo verifies the exact current card, event and counter before returning
   the inverse. It must be used only with a verified latest committed receipt
   in the future storage integration; it is not itself a durable undo operation.
7. Grammar repository readReviewDay uses settings and a single local-day key,
   pinned to the verified Grammar and shared folder revisions. No all-history
   read, no collection initialization or mutation. Read the day again at
   midnight and after commits/focus as appropriate.

## G.5 implementation checkpoints
- G.5A: domain adapter, eligibility, counts/forecast, previews, pure rating/undo,
  scoped daily counter reads and regression tests (this delivery).
- G.5B: atomic rating and undo persistence; target the one card/event/day,
  validate sequence/identity, reject stale folder/Grammar revisions, retain
  exact-plan replay for uncertain outcomes, and publish only verified snapshots.
  Add memory/native IndexedDB transaction, failure/replay, reload, compact
  history and full collection backup tests. No broad relaxation of library
  transaction validation. Decide history sequence checking and backup integrity
  before activation. Provide metadata commands separately from ratings.
- G.5C: Grammar Review interface and controller integration. Reuse shared review
  queue with auto-shuffle, both directions, flashcards only, Show Answer,
  ratings/interval previews, furigana and folder hints, details disclosure,
  progress, undo, completion and help dialog. Count due eligibility consistently
  in header/folders/session. Reuse memoized data and deadline-based caches;
  avoid rescanning the collection on every clock tick. Guard double submission
  and storage conflicts; do not advance until confirmed commit.
- G.5D: end-to-end audit including native storage, limits, learning/relearning,
  multiple recall cards, folder changes and time boundaries, undo, backup,
  Vocabulary isolation, accessibility and visual parity; plan final fixes.

## Verification
Run npm test, npm run lint, npm run build, npm run check:architecture and
npm run benchmark:test. The 51 new assertions cover exact scheduler parity,
limits, day rollover, immutable changes, compact history codec, inverse undo,
folder filtering/counts/forecast and pinned day reads via synthetic memory
repository. No browser writes or Review UI changes in this checkpoint.
