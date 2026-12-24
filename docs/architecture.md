# Architecture and reusable components

## Current architecture (F.7E)

Vocabulary is the implemented Library, Practice and scheduled Review reference. Grammar and Kanji are future feature implementations. The live flow is `Vocab.tsx → VocabularyStorageGate → useVocabulary / useVocabularyRepository → vocabularyRepositorySession → targeted library/review commands → AsyncStudyRepository → IndexedDB`. The shared scheduler and study engines are storage-independent. The live session holds lightweight cards with explicit history summaries; full history is fetched for verified export, diagnostics and recovery. Legacy localStorage keys are retained, not the active source of study data. UI preferences remain local.

See [feature development guidance](feature-development.md), [data management](data-management.md) and [F.7C acceptance](f7c7d-performance-acceptance.md). The earlier milestone descriptions below are historical and explain the evolution of the code; when they describe placeholders, localStorage writers or future stages, they do not describe the current implementation.

The router mounts feature pages. A feature composes shared controls and supplies its own entry model, storage, search and sort rules, assignment policy, and actions. Shared modules can depend on other shared modules. Keep imports of feature code in the app and feature directories.

```text
src/main.tsx        App entry and development diagnostics
src/app/            Routes, shell styles, and global stylesheet order
src/layouts/        Sidebar and app navigation
src/features/       Route pages and domain workflows
src/shared/         Folder, library, import, and common UI foundations
```

## Folder hierarchy

| Shared API | What it provides | What a feature supplies |
| --- | --- | --- |
| [`FolderExplorer`](../src/shared/folders/components/FolderExplorer.tsx) | Tree navigation, search, tri-state selection, expansion, context actions, folder dialogs, and drop UI | Nodes, memberships, selection and navigation callbacks, create/rename/delete and optional move callbacks, expansion storage, and optional entry-drop rules |
| [`FolderPicker`](../src/shared/folders/components/FolderPicker.tsx) | Destination tree for selecting one folder or configuring single and multiple assignment targets | Nodes, selected IDs, allowed destinations, and selection callback |
| [`FolderDialog`](../src/shared/folders/components/FolderDialog.tsx), [`FolderForm`](../src/shared/folders/components/FolderForm.tsx), and [`FolderManagementDialog`](../src/shared/folders/components/FolderManagementDialog.tsx) | Dialog shell, create/rename form, and folder management workflow | Labels, relevant tree state, and callbacks that perform the operation |
| [`createFolderStorage`](../src/shared/folders/storage.ts) and [`createFolderExpansionStorage`](../src/shared/folders/useFolderExpansion.ts) | Versioned folder persistence and separate expansion preferences | Storage keys, normalization/migration, and default expansion IDs. Both accept an injected storage backend for tests. |

Use the [tree operations](../src/shared/folders/tree.ts), [membership lookups](../src/shared/folders/membership.ts), and [movement planning](../src/shared/folders/movement.ts) to work with folder IDs and hierarchies. `buildFolderNodes` includes the built-in USF course and lesson tree and the Custom Content root. Features can supply their own `FolderNode[]` to the explorer and picker. The supplied folder storage normalizer uses the built-in roots, so a feature with different roots should supply its own `migrate` function to `createFolderStorage`.

For a new library, use a distinct repository scope for entry/folder records and a separate expansion preference key. The following legacy storage details describe the original Vocabulary adapter. Use stable entry IDs with `EntryFolderMembership` (`folderId`, `entryId`). Vocabulary uses its existing `wordId` membership field through its [folder storage adapter](../src/features/vocabulary/folders/storage/folderStorage.ts). The feature validates entry drops and commits assignments. The shared explorer handles the drag UI through the [`FolderEntryDrop` contract](../src/shared/folders/folderDrop.ts).

## Library layout and table

| Shared API | What it provides | What a feature supplies |
| --- | --- | --- |
| [`LibraryLayout`](../src/shared/library/components/LibraryLayout.tsx) | Responsive split layout with a resizable folder pane | Folder pane, results content, pane ID, and row height |
| [`LibraryToolbar`](../src/shared/library/components/LibraryToolbar.tsx) and [`LibraryRowHeight`](../src/shared/library/components/LibraryRowHeight.tsx) | Search, selection summary, room for filters, and row-height control | Search text and callback, filter controls, labels, and row-height state |
| [`LibraryTable`](../src/shared/library/components/LibraryTable.tsx) | Sortable headers, entry rendering, pointer and keyboard selection, and hooks for row actions | Visible entries, `LibraryColumn` definitions, stable IDs, accessible row labels, sort state, selection, and optional action callbacks |
| [`LibraryResults`](../src/shared/library/components/LibraryResults.tsx), [`LibraryPagination`](../src/shared/library/components/LibraryPagination.tsx), and [`LibraryContextMenu`](../src/shared/library/components/LibraryContextMenu.tsx) | Results and empty-state layout, page controls, and accessible action menu | Current counts and page state, empty-state content, and action labels and handlers |

Filter the feature's entries by folder and query, sort them with feature comparators, then paginate. [`view.ts`](../src/shared/library/view.ts) supplies filtering and sorting helpers. [`useLibraryPagination`](../src/shared/library/useLibraryPagination.ts) supplies the current page and its entries. Give [`useRowSelection`](../src/shared/library/useRowSelection.ts) the valid entry IDs and the visible page's IDs so it can handle keyboard navigation and range selection in the displayed order.

For Grammar, define grammar-specific columns and sort JLPT levels in the explicit order N5, N4, N3, N2, N1. For Kanji, supply separate on'yomi and kun'yomi columns and their reading comparators. Both features can use the same folder pane and results layout with their own search fields and storage.

## Import workflow

| Shared API | Responsibility |
| --- | --- |
| [`readImportFile`](../src/shared/import/sourceFile.ts) and [`parseImportDocument`](../src/shared/import/delimitedText.ts) | Read supported text and Excel files, use the first worksheet, and parse delimited rows with header and delimiter options |
| [`ImportFieldDefinition`](../src/shared/import/types.ts) and [column mapping helpers](../src/shared/import/columnMapping.ts) | Declare field names, aliases, and required fields, then suggest and validate source mappings |
| [`ImportStepper`](../src/shared/import/components/ImportStepper.tsx), [`ImportSourceStep`](../src/shared/import/components/ImportSourceStep.tsx), [`ImportMappingStep`](../src/shared/import/components/ImportMappingStep.tsx), and [`ImportPreviewStep`](../src/shared/import/components/ImportPreviewStep.tsx) | Render the reusable wizard steps. [`resolveImportNavigation`](../src/shared/import/navigation.ts) validates prerequisites when advancing or jumping between steps. |

The feature maps rows into entries, validates fields, identifies duplicates, supplies preview columns, resolves folder destinations, and commits the accepted rows. Vocabulary's [import dialog](../src/features/vocabulary/import/components/VocabImportDialog.tsx) composes these steps with Vocabulary validation, folder assignment, and batch saves. Its batch workflow also generates the two cards per new word.

## Vocabulary reference implementation

- [`Vocab.tsx`](../src/features/vocabulary/Vocab.tsx) owns route-level tabs and study counts. [`useVocabulary`](../src/features/vocabulary/hooks/useVocabulary.ts) manages entries, cards, and their persistence.
- [`VocabLibrary`](../src/features/vocabulary/library/components/VocabLibrary.tsx) composes the folder pane, toolbar, results, and dialogs. [`useVocabularyLibraryView`](../src/features/vocabulary/library/hooks/useVocabularyLibraryView.ts) assembles folder filtering, search, sort, selection, and pagination. The [column definitions](../src/features/vocabulary/library/components/vocabularyColumns.tsx) provide Vocabulary-specific rendering and comparison.
- The [Vocabulary library hooks](../src/features/vocabulary/library/hooks) handle entry dialogs, context menus, entry drops, and bulk deletion. [Folder utilities](../src/features/vocabulary/folders/utils) own the Vocabulary assignment and bulk-move policies. [Import utilities](../src/features/vocabulary/import/utils) own Vocabulary field handling and batch writes.
- [Shared scheduling](../src/shared/study/scheduling) owns the SM-2 variant, registry and eligibility rules. Vocabulary adapts its independent recall cards using [study adapters](../src/features/vocabulary/study). Practice and Review are fully integrated in Vocabulary.

## Styles and verification

[`src/app/styles.css`](../src/app/styles.css) is the stylesheet entry point. Keep selectors near their owner and preserve the listed cascade when adding overrides. Shared tokens, controls, dialogs, and menus live under [`src/shared/styles`](../src/shared/styles). Feature-specific layout and presentation live with Vocabulary.

Run `npm test`, `npm run lint`, and `npm run build` after changes. The [regression runner](../scripts/run-vocab-tests.mjs) lists the suites and expected assertion counts. For changes to library UI or persistence, also check keyboard interaction, a two-pane desktop layout, a stacked mobile layout, modal fit, and a reload with existing data. The [migration guide](vocabulary-migration.md) covers read-only storage diagnostics.

## F.1 — Shared study foundation

Vocabulary tabs are Library, Practice, and Review. Practice permits all selected
cards; Review permits only due cards, forces flashcard format, and automatically
shuffles. Ratings remain `again`, `hard`, `good`, `easy` (Again, Hard, Good, Easy).
No saved card data or scheduling algorithm changes in this milestone.

`shared/study/types/study.ts` defines the generic adapter, settings and session.
`engine/eligibility.ts` filters by selected entry IDs, directions and due time;
`engine/queue.ts` supplies stable sorting, injected-randomness shuffling and
reconciliation; `engine/session.ts` maintains current card and reveal state.
The feature adapter resolves its own folder membership using the existing folder
system. Callers supply a current timestamp and ordered candidate IDs; shuffled
queues retain surviving IDs and append newly eligible IDs in supplied order.
Navigation is bounded; restarting is an explicit operation. The future UI must
apply effective settings before ordering, periodically refresh due eligibility,
reset presentation state on format changes, and only advance after verified
rating persistence. No React study UI, MCQ engine, or persistence changes yet.

## F.2 — Practice interface

`VocabularyPractice` composes the existing `LibraryLayout`, the shared `StudyFolderExplorer`, and `StudyWindow`. The explorer uses the existing folder selection hook and a read-only `FolderExplorer` mode; folder management remains in the Library. Practice folder expansion has a separate preference key. All folders are selected initially, and folder labels and checkboxes toggle selection. `useStudySession` reconciles eligible card IDs synchronously using the F.1 session engine, preserving the active card and reveal state if it remains eligible. Card navigation is bounded, and Restart returns to the first card. `StudyCard` receives feature-supplied React content. F.2 uses English recall in stored order; direction controls, shuffle, keyboard shortcuts, and fullscreen follow in F.3. Ratings and schedule writes are not performed in F.2. Review remains a placeholder until F.6.

### F.3 — Study settings and controls

The shared study engine now provides generic preference normalization and storage, seeded shuffle ordering, keyboard and fullscreen hooks, and a settings panel with feature-supplied controls. Vocabulary owns its direction choices and sort comparators. Practice preferences use `japanese-study-vocabulary-practice-settings-v1`; Review should use a separate key and apply the existing mandatory flashcards/shuffle policy. Changing folders preserves retained shuffled order; changing the shuffle seed or sorting policy explicitly reorders the queue. Practice still makes no scheduling writes. MCQ and rating controls remain future milestones.

### F.3.1 Practice refinements
Practice defaults to stored entry order and ignores legacy shuffle/sort preferences. The shared session hook tracks visited card IDs (including the active card); Shuffle permutes only unvisited slots. Restart clears visited history while keeping the current queue order. Folder changes preserve a shuffled queue and append new eligible cards; without shuffle they follow stored entry order. Focus mode is an in-page CSS layout that keeps the application sidebar, settings and session mounted. Shift or Ctrl temporarily reveals hints.

### F.3.2 Flashcard presentation
The modifier hook exposes Shift and Control independently. Control reveals readings; Shift reveals readings and the preferred folder path. The Vocabulary adapter reuses existing folder display tags, prioritizing academic locations, then folder depth, then alphabetical path and deterministic ID ties. The location is hidden by default on both sides. The primary card content is centered between flexible location and detail rows; Japanese recall prompts never reveal the Japanese answer through hints.

### F.3.3 study refinements
Practice Shuffle includes the active card and unseen cards, keeps other visited slots fixed, replaces the active card at its existing index, and hides the answer. Card flips and directional entry transitions are presentation-only; reduced motion disables animations. The answer offset is controlled by `--study-answer-offset` in shared study CSS.

### F.3.4 study presentation

Study cards flip vertically (rotateX), use the existing warm beige sidebar token on both faces, retain green top borders and neutral answer text. Previous and Next use primary buttons; settings retain their existing unfilled layout. Vocabulary reuses the Library PartOfSpeechTags component (phrasing-content wrapper for use inside the card button). Shuffle has a static icon; queue behavior and card-entry animations are unchanged.

The card stage permits overflow during vertical rotation. Both navigation step buttons have equal 120px widths and 42px heights.

### F.4 — Practice multiple choice

`shared/study/engine/multipleChoice.ts` owns generic ranked distractor selection,
answer-key collision detection, seeded option shuffling and answer validation.
`useMultipleChoice` owns the active presentation, locks the first submitted answer,
and tracks session-only correct/attempted counts. A feature supplies its question
builder and the existing prompt/answer React content to `MultipleChoiceCard`.
`StudyWindow` accepts an optional alternative presentation while preserving the
existing flashcard component, navigation, folder reconciliation and animations.

Vocabulary builds options from saved entries, preferring matching part of speech,
selected folders and the same course. It rejects duplicate IDs and overlapping
normalized spellings/readings or delimiter-separated meanings, including entries
that share a prompt. This is lexical ambiguity filtering, not semantic synonym
analysis. When fewer than four unique options exist, use two or three; with no
valid distractor, fall back to the original flashcard. Existing cards and their
schedules are never rewritten. MCQ preferences persist only for Practice; the
shared effective Review settings continue to enforce flashcards and shuffle.
Question options and feedback remain stable while the current card survives folder
changes. Navigation, shuffle, restart and format changes create new presentations.
Number keys 1–4 choose an option, and duplicate submissions are ignored. Results
are temporary; durable performance recording and rating policy are Review-only.

### F.4.1 — MCQ presentation and persistent tabs

MCQ feedback stays in the answer choices. Correct and selected incorrect options remain fully opaque, while other locked options use 80% opacity. A screen-reader-only status announces the result. The generic MCQ renderer accepts an optional choice renderer; Vocabulary uses existing FuriganaText for Japanese choices when reading hints are active. The shared navigation hook stores a validated active tab per page, independently of temporary study sessions. Vocabulary uses `japanese-study-vocabulary-active-tab-v1`.

### F.4.2 — Practice completion and recall direction changes

New preference defaults use Japanese recall; valid existing preferences remain intact. The shared completion engine remaps card IDs by stable entry identity when directions change, retaining the current term and prior entry ordering (including shuffle). Mixed mode retains the exact current card when eligible; numeric position can change as directions expand or collapse. The session marks the last-card Next action as finished, and the shared completion component offers restart in the same or alternate format. Flashcard totals count distinct visited entries in the current selection, including prior direction visits; MCQ totals use existing session attempt counts, not skipped cards. Restart resets visit and quiz counts while retaining queue order, selected folders and other preferences. Completion state is temporary. Unselected submitted MCQ choices retain opacity .7.

### F.4.3 — Session history
MCQ presentations and first submissions are cached by card ID and format until restart. Completion can be dismissed without resetting the session. Flashcard completion reports distinct visited card IDs alongside terms.


### F.5B — Replaceable SM-2 scheduling engine

`src/shared/study/scheduling` is a pure TypeScript module, independent of React,
Vocabulary and persistent storage. `StudyScheduler` defines initialization,
preview and rating; the typed registry currently contains only `sm2` version 1.
The caller supplies an exact timestamp and stable card-specific seed. Previews
and rating results match for identical state, context and configuration; F.5C/F.6
must retain the presentation context, validate current card revision and eligibility,
and commit the selected interval relative to actual submission time.

The approved default configuration uses new intervals 1m/10m/1d/3d with no
first-rating graduation; subsequent learning uses 1m/10m steps (Hard repeats
step zero at 6m), graduation at 1d/3d, and no learning ease penalties. Review
uses Hard 0.8, Good (I+D/2)*E, Easy (I+D)*E*1.3 with whole overdue days,
whole-day rounding, 1–730d bounds and ease 1.3–3.5. Hard is constrained to
at least one day shorter where possible, Good grows by at least one day and
Easy exceeds Good except at the ceiling. Anki-inspired cumulative fuzz bands
apply to established successful Review intervals only; explicit learning and
recovery delays remain exact. Again schedules 10m and stores 50% of the prior
interval, rounded to whole days. Relearning Again/Hard wait 10m/15m;
Good restores the saved interval, Easy adds one day. Only entry into relearning
penalizes ease and adds a lapse; six lapses flag a leech without suspension.

Daily limit types/defaults are provided (null = unlimited); counting, storage,
migration, atomic due-only submissions, undo and daily limit enforcement are
F.5C. The existing Vocabulary scheduler and all Practice UI remain unchanged
until integration. No durable history is written by this engine. Tests cover
68 assertions including 3,000 interval scenarios and 12,000 preview/rate pairs.

### F.5C — Vocabulary scheduling persistence and review safety

- `shared/study/scheduling/eligibility/dailyLimits.ts` supplies local-calendar-day keys, separate new/review quotas and stage-based exemptions. Limits are independent, nullable (unlimited), and reject negative/fractional values.
- `features/vocabulary/study/review/vocabularyReview.ts` adapts existing flat due dates, intervals and ease into the shared scheduler. New cards initialize through SM-2; legacy cards are migrated lazily, persisting scheduler identity/version and learning/relearning metadata on the first successful scheduled rating. Existing due timestamps and history are not rewritten at load. Legacy review stages/lapses are inferred from scheduled history; legacy extra records are retained but excluded from scheduling counts. Legacy long-term intervals exceeding the new cap are preserved until rated.
- Review previews bind to an exact card snapshot. Submission rechecks existence, due status, limits, revision, and the selected preview interval using the actual submission timestamp. If an overdue boundary changes the interval, the caller must refresh the preview. Every successful review returns new data and an undo token; only the hook's latest committed token is retained. Undo restores the entire previous card and decrements the original day's applicable quota, including across midnight.
- Daily limits and per-day usage live in the same vocabulary storage document as cards; newly recorded daily usage survives deletion of rated cards. Learning and relearning are exempt. Legacy usage is inferred when no day ledger exists. The storage key and schema version are retained because new properties are optional. A storage revision check detects already-completed external writes before saving; localStorage does not provide an atomic multi-tab compare-and-swap, so simultaneous writers remain unsupported.
- `useVocabulary` exposes previewReview, reviewCard, undoReview, getEligibleReviews and setDailyReviewLimits. It updates React state and its undo token only after a successful save. The old extra-rating mutation API is removed; the historical record type remains compatible. Practice receives only content/card arrays as before. F.6 must bind these operations to Review exclusively, reset the undo token when starting a fresh session, refresh due cards, and manage queue selection and error states. Settings UI is deferred.
- The raw due count remains distinct from quota-eligible cards. Eligibility returns candidates while a bucket has capacity, and the submission path rechecks quotas before each rating. F.6 must not treat the candidate count as a reserved quota.

### F.5D — Review lifecycle and persistence regression

The lifecycle suite exercises the production review adapter and vocabulary storage serialization with a temporary in-memory localStorage substitute. It checks exact due boundaries, midnight limits, failed writes and reads, stale revisions, undo and retry, full Learning/Review/Relearning transitions across reloads, independent recall directions, lazy legacy migration, and Practice pool/flashcard/MCQ operations without vocabulary writes. It restores the original storage descriptor in a finally block.

`commitVocabularyRevision` extracts the existing optimistic revision check and write from the Vocabulary hook, returning a revision only after a successful write. It does not provide cross-tab atomic compare-and-swap. Bulk deletion previews now detach scheduling metadata as well as review history. No scheduler parameters or Practice UI have changed. React interaction and real-browser storage behavior remain subjects for local verification and F.6.

Regression baseline: 28 suites, 796 assertions (38 new).

### F.6A — Review interface foundation

The Review tab now mounts `VocabularyReview`, with its own saved preferences and folder expansion keys. The feature adapter `getVocabularyReviewPool` uses the existing scheduled-review eligibility engine against the reactive Vocabulary data snapshot, then applies folder and direction filtering. Its eligible count is a candidate count, not a reservation of daily allowances: the rating API must recheck allowance at each submission. Errors block the preview rather than showing potentially ineligible cards.

`reconcileReviewQueue` and `useReviewQueue` preserve the active eligible card and remaining queue order while randomly ordering new candidates. Review is flashcard-only and always shuffled. `VocabularyStudyFace` extracts identical vocabulary-specific front/back rendering from Practice so both modes share furigana, location and part-of-speech presentation. F.6A is intentionally read-only, with a manual due-card refresh and a visible preview notice. No ratings, review history writes, or navigation past the active card occur until F.6B connects rating-driven advancement and a live clock. F.6C adds detailed completion and waiting states.

### F.6B — Review rating integration

Review now exposes the four scheduler previews after answer reveal, saves ratings through the existing revision-checked Vocabulary API, and advances only after successful commits. A one-second clock refreshes due eligibility and overdue previews; focus/visibility changes refresh immediately. Existing queue order is retained and newly due cards append. A stale preview is rejected and refreshed, and failed submissions leave session counts unchanged. Review-only undo restores the latest saved card and session count; the restored card is shown revealed when still eligible under the current selection. Undo is cleared on entering/leaving Review. Number keys select ratings and Ctrl+Z undoes the latest review. Completion/waiting details remain F.6C. Practice receives no scheduling operations. New shared progress tests cover queue advancement, re-entry, undo and interval labels.

### F.6C — Review completion and waiting states

The shared ReviewCompletion component displays distinct empty selection, no matching flashcards, waiting, limit reached, completed and caught-up states. Session totals distinguish terms, independent cards and rating encounters; undo removes the latest encounter from all totals. The feature forecast includes future cards using the same folder and direction filters, with read-only scheduling metadata and daily usage. It estimates next eligibility assuming unchanged limits and no additional study; zero quotas do not promise a midnight return. The existing live clock provides a ten-minute countdown and automatically resumes eligible reviews. No scheduler or storage changes. Preserve the F.6B state declaration order lint fix. Regression baseline: 31 suites, 848 assertions (22 new).


### F.6.1 — Pre-audit Vocabulary refinements

Review enforces both independent recall directions, Flashcards, mandatory queue shuffle, and no always-on prompt furigana regardless of legacy preferences. Its settings panel and preference-storage dependency are removed; CTRL/SHIFT hints, answer-side furigana, folder selection, ratings, undo and the live clock remain. Practice settings are untouched. Review eligibility and forecasts use both directions, with no scheduling changes.

Part-of-speech options use unique explicit checkbox associations and dropdown row activation without duplicate checkbox toggles. Shared folder drag scrolling uses a 12px edge zone only where the viewport clips the tree; fully visible tree ends do not trigger scrolling. The Custom Content root drop uses the shared FolderDialog and holds the reviewed assignment plan until confirmation; Cancel makes no assignment writes and execution revalidates the plan against current data. Other destinations keep their existing assignment behavior.

Regression baseline: 31 suites, 853 assertions (five new drag-edge assertions; Review policy tests updated). Browser interaction checks remain required.

### F.6.2 — Vocabulary usability refinements

Add/Edit validation is visible above the scrollable form; shared folder selection actions are used by Library, Practice and Review. Practice tracks explicit study actions separately from displayed cards and counts only distinct studied card IDs in the current selection. Returning from completion uses the Previous animation. Desktop sidebar width is 210px (180px at the intermediate breakpoint); typography is configured in `src/app/App.css`. Review scheduling is unchanged.

### F.6.3 — Final pre-audit refinements

Review progress counts saved encounters against encounters plus currently eligible cards. Practice separates traversed card IDs from explicitly revealed card IDs, scoped to the active selection. Restart clears both. MCQ retains correct/incorrect results. Shared furigana accepts either one annotation for an entire contiguous kanji run or one per kanji; ambiguous partial grouping is rejected. Existing group readings remain valid. Import and form validation use the same parser.

## F.6E.1 — Extended card metadata

`shared/study/metadata/cardMetadata.ts` supplies optional, algorithm-independent `flagged`, `suspended`, and `lastResetAt` fields, validation, immutable flag/suspension operations, and a single-card update helper. Missing fields mean false/false/never reset; existing storage versions and card IDs are retained. No write occurs on load. Invalid metadata fails closed on load.

Vocabulary adapts the shared helpers in `study/review/vocabularyCardMetadata.ts`. `useVocabulary` exposes `setCardFlag(cardId, flagged)`, `setCardSuspended(cardId, suspended)`, and `resetCardProgress(cardId)` through the existing revision-checked storage commit. No-op flag/suspension updates do not write. Successful changes to the last reviewed card invalidate its pending undo so a previous snapshot cannot overwrite the new metadata; the UI should reflect this in F.6E.2. Failed writes leave data and undo unchanged.

Suspension excludes cards from due counts, scheduled eligibility, rating previews/submissions, and forecasts. Practice remains unrestricted. Resume retains the original due timestamp; flagging does not affect scheduling. Reset uses the scheduler initializer, sets the due time to now, clears the active learning cycle and streaks, and records `lastResetAt`. It retains the card ID, direction, flags, suspension, historical ratings, lifetime counters, last review date/rating, and daily usage. A reset card consumes new-card allowance on its next rating; no allowance is refunded. Historical review count and scheduler cycle review count intentionally differ after a reset. Reset confirmation and UI controls belong to F.6E.2.

### F.6E.2 — Study Progress and card actions

The shared StudyProgressDialog accepts presentation-only card summaries and persistence callbacks. Vocabulary maps its two independent cards to those summaries, hiding scheduler internals. Reset confirmation uses a separate sibling modal and preserves historical records via the F.6E.1 backend. StudyCardActions renders sibling buttons outside the flip button and can be reused by Grammar and Kanji. Practice and Review reuse the existing VocabForm and folder assignment save operation; editing preserves scheduling and card IDs. Practice edits invalidate cached MCQ questions to prevent stale answer choices; the flashcard session position remains intact unless folder eligibility changes. Flagging is a manual persistent action, not a study encounter. Review invalidates its visible undo control when flagging the last reviewed card, matching backend metadata transaction rules.

### F.6E.3 — Library sorting and Review folder counts

`LibrarySortControls` provides a generic sorting toolbar and optional flagged-only filter. `summarizeCardSort` indexes independent recall metadata by entry; scheduling sorts use the earliest due timestamp or shortest interval among active cards, with missing values last in either direction. Flags include suspended cards. Existing Japanese, English, part-of-speech and folder comparators remain available in the toolbar.

`countFolderItems` rolls distinct item IDs through valid ancestor paths. Vocabulary builds the input from `eligibleVocabularyReviews` and existing folder assignment rules. Review-only counts reflect current eligibility independent of folder selection and update on the existing live clock. Counts across sibling/root branches are not additive where memberships overlap; daily allowances are checked but not reserved per candidate. No storage or scheduling writes occur.

### F.6E.4 — Typed Answer Practice

The shared `typedAnswer` engine owns immutable draft/first-submission history, exact normalized matching, scoped scores and the Enter/IME guard. `useTypedAnswer` keeps this history in memory, keyed by card ID and reset epoch. `TypedAnswerCard` renders the prompt, controls, and feedback without exposing the answer before submission. Feature adapters provide accepted answers; Vocabulary accepts the stored spelling and the complete validated furigana reading (including okurigana), never guesses a reading or accepts romaji. Typed Answer uses only Japanese recall; the saved direction preference remains intact for other formats. Switching into or out of Typed Answer restarts Practice, and editing clears cached results to avoid scoring stale content. Previous/Go back retain responses; skipped questions are shown separately from incorrect answers. No study activity is saved to review history or scheduling state. Manual flag and edit actions use the existing persistent operations. Incorrect-answer retry remains F.6E.5.

### F.6E.4.1 — Practice interaction refinements

- All format changes trigger the shared entry motion, with reduced-motion CSS retained.
- Enter advances Practice; a nonblank typed draft first submits, then Enter/Right Arrow advances from the read-only response. Blank Enter skips; IME and modified/repeated key events are guarded. Review has no next shortcut.
- Typed answers use the shared non-interactive card rotor and input-level result colors; the answer cannot be manually revealed.
- MCQ question cards use the shared Flag/Edit controls. MCQ scores use the active queue, and unanswered counts include unsubmitted cards (including fallback cards without a quiz response).
- No changes to scheduler, review persistence or storage schemas.

### F.6E.5 — Incorrect-answer retry rounds

- Shared `study/engine/retry.ts` selects unique incorrect card IDs, intersects retry scopes with eligible Practice cards, and starts/restarts rounds with a new response-history epoch. MCQ and typed histories supply incorrect IDs without storing persistent results.
- A completed MCQ or Typed Answer round can retry only its submitted incorrect answers. Unanswered cards (including MCQ fallback flashcards) are excluded. Each retry is independently scored; repeated retries narrow to the latest missed subset. Go back preserves the active round. Restart restores the full currently selected pool; format/direction changes exit retry mode. Folder changes intersect the retry scope with the current selection. MCQ distractors still use the full vocabulary pool.
- Retry controls and round labels are shared. No scheduling, daily allowance, persistent history or metadata changes are made by retrying. Regression runner: 26 new pure assertions and five additional UI rendering assertions.

### F.7B — Shared persistence and feature boundaries

See [F.7B architecture audit](f7b-architecture-audit.md) for the reuse contract and deferred migration risks. `shared/storage/revisionedStore.ts` provides synchronous local snapshots and revision-checked commits using an injectable string-storage backend and feature codecs. Vocabulary uses a single-read snapshot; folder serialization reuses the same backend without changing its save semantics. Existing keys and schemas are preserved. Shared study clocks and configurable action/input labels avoid duplicating Vocabulary-specific behavior. `npm run check:architecture` checks relative imports from shared source and tests for outward dependencies. Remote persistence still needs asynchronous adapters, server-enforced revisions, ownership checks and transactions; no database migration was performed. Expected regression baseline: 40 suites, 1,135 assertions.
