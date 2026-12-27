# G.5C — Grammar Review Interface

## Delivered behavior

- Activate the Grammar Review tab. It uses the same LibraryLayout,
  StudyFolderExplorer, StudyCard, ShowAnswerButton, ReviewRatingControls,
  ReviewCompletion, SpacedRepetitionInfoDialog, and keyboard/fullscreen
  hooks as Vocabulary. Preserve shared folder selection and expansion.
- Flashcards only; both independent recall directions; the shared Review
  queue automatically shuffles newly eligible cards and retains the active
  card and remaining order when availability changes. No Practice settings,
  MCQ, typed answer, manual shuffle or Previous/Next navigation.
- Space reveals/hides the card. Number keys 1–4 rate Again/Hard/Good/Easy
  after reveal. Ctrl shows furigana, Shift shows furigana and folder path,
  F expands within the application, Escape exits expansion, Ctrl+Z undoes.
- Shared answer-side details disclosure (not a flip target), existing Grammar
  details and row-density styling. JLPT badges and card typography reuse
  Grammar Practice. Show Answer and Undo are positioned like Vocabulary.
- Ratings display intervals from the approved SM-2 scheduler. Recheck
  displayed interval at actual submission time and again inside repository.
  While saving, block duplicate clicks, rating shortcuts and flip; only
  confirmed storage success records an encounter and advances the queue.
- Undo uses the latest confirmed revision-bound token, restores the previous
  revealed card if still selected and eligible, and rolls back session
  statistics. An intervening Grammar/folder mutation invalidates undo.
- Edit and Study Progress on the card; manual flag and suspension commands
  available in Review and Library Study Progress. Library provides a path
  to resume a card even when no eligible cards remain. Grammar Reset is
  deliberately absent. Practice remains non-scheduled (unchanged).
- The header's global due count, folder counts, due queue and completion
  forecast use the same pinned day and card-level eligibility. New/review
  limits enforced; learning/relearning bypass limits. Completion shares
  Vocabulary statistics, next estimated review timestamp, countdown and
  auto-resumption within the waiting window.
- Empty selection, no eligible cards, limit reached, loading, and storage
  errors are distinct states. Display reload on storage conflict/error.

## Architecture and maintenance

- `Grammar.tsx` integrates the controller and availability projection.
- `study/hooks/useGrammarReviewAvailability.ts` reads only current-day
  settings/usage for the current Grammar/folder revision pair. Async
  responses are discarded on superseding revision, day, or focus refresh.
  It wakes at earliest due/forecast/midnight boundary, with a minute
  watchdog for clock changes, rather than scanning the collection every
  second. Countdown/preview clock is local to Review.
- `study/adapters/grammarReviewPool.ts` caches immutable projection until
  the next deadline or changed source/selection/context; clock rollback
  invalidates. `grammarReviewSession.ts` validates current preview and
  undo eligibility.
- `study/components/GrammarReview.tsx` owns transient session state,
  presentation lock, and confirmed rating/undo dispatch to G.5B. The
  shared queue pauses reconciliation during a new pinned day read (rather
  than mistaking loading for an empty session).
- `study/components/GrammarReviewCard.tsx` reuses GrammarStudyFace,
  GrammarStudyDetails and shared card/footer/panel building blocks.
- Shared progress dialog supports optional reset (Vocabulary retains its
  existing reset). Shared rating controls/card accept optional interaction
  lock; Vocabulary defaults remain unchanged. Shared empty and help text
  use module-neutral wording.
- `useGrammarLibrary` exposes a stable read-day callback, retains the
  existing verified mutation lock and accepts an optional opener only for
  isolated integration tests.
- No schema, codec, scheduling formula, dependencies, Practice preferences
  or legacy storage changes. All ratings still use the targeted G.5B
  transaction, followed by its full verified library snapshot refresh.
  Targeted snapshot publishing can be evaluated in the G.5D audit.

## Verification

- `npm test`: 47 added static presentation/pool/session tests.
- `npm run storage:grammar-review-ui:test`: first-party native React +
  IndexedDB browser harness, 19 expected checks covering reveal, details,
  rating double-click protection, persistent independent scheduling,
  Ctrl+Z, suspension/resumption, folder selection, completion and reopen.
  Uses a randomized temporary database and in-memory selection/expansion.
- `npm run storage:grammar-review:test`: 63 expected native repository
  assertions. `npm run storage:collection:test`: 36 expected native
  backup assertions.
- Run lint/build/architecture/benchmark checks. Verify native tests locally
  because the execution environment has no usable Chromium binary.

## G.5D next

Audit complete session behavior with actual user-created Grammar entries,
folder selection, exact learning/relearning deadlines, day boundaries,
daily usage, stale storage, multi-tab conflicts, undo, backup, accessibility,
responsive layout, visual parity, and Vocabulary/Practice isolation.

## G.5C.1 — Native test cleanup repair

The initial browser harness rejected on the first IndexedDB deletion
`blocked` event. A connection marked close-pending may still be finishing
a native transaction. The repair waits for in-flight fixture opens, unmounts
and closes tracked connections, then waits for deletion success rather than
rejecting immediately on `blocked`. A bounded 15-second timeout prevents
indefinite waiting. Native errors and permanent blockers still fail the suite.

Original interaction assertion counts and any interrupted step are retained
separately from cleanup failures; the report must contain 19 passing checks,
zero failures and `cleanup: "deleted"` to pass. Six regression assertions
simulate immediate deletion, transient blocking, permanent blocking, missing
confirmation and native error. No production code, schema or user data changes.

## G.5C.2 — Synchronize native metadata checks

The repaired cleanup exposed an interaction interruption after 11 passing
checks: the independent verification snapshot was polled immediately after
Suspend, while the controller's write could still change the module revision.
A complete Grammar snapshot spans several revision-pinned reads, so such an
overlap is correctly rejected by the existing consistency guard.

The browser test now waits for the confirmed UI snapshot: unlocked controls,
the expected Suspend/Resume labels on both cards, global due count and session
eligible count. Only then does it obtain an independent persisted snapshot to
check the command. Both suspend and resume use the same synchronization
predicate. It also reports actual UI command errors instead of simply
timing out when they are visible. Six additional regression assertions cover
stale projections, disabled controls, pending writes, and both transitions.

Production commands, revision guards, scheduling, schema, and user data are
unchanged. The native test still requires all 19 interactions and confirmed
database deletion to pass.
