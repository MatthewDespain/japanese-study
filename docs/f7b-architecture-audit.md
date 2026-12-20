# F.7B — Architecture and persistence boundaries

## Scope and baseline

Authoritative baseline: `JapaneseStudyWebsite-PreF7.zip` plus the verified F.7A patch. User reported all 1,108 assertions, lint and production build passing. F.7B is a behavior-preserving refactor, not a new feature, database migration, or scheduler replacement. Existing CSS, data keys, schemas, card IDs and scheduling behavior remain intact.

## Boundary audit

| Area | Existing reusable foundation | Remaining feature responsibility / gap |
| --- | --- | --- |
| Library | Generic table columns, row selection, context menu, pagination, layout and sort controls | Feature entry form, search keys, validation, columns, sorts and orchestration |
| Folders | Generic membership, tree, movement, picker, explorer, counts and folder management | Shared USF course taxonomy is intentional; feature adapters map persisted entry IDs and academic assignments. Folder mutation hooks still contain Vocabulary-specific batch operations. |
| Import | Delimited/Excel source parsing, field mapping, validation result types, preview and navigation | Domain field definitions, accepted formats, duplicate detection, entry creation, atomicity of multi-key saves |
| Practice | Generic StudyAdapter, session controller, queue, MCQ/typed history, retry, keyboard, fullscreen and completion | Feature prompt/answer rendering, direction policy, distractor equivalence, answer variants and edit flow |
| Review | Scheduler interface/registry, SM-2, daily limits, queue, forecasts, rating controls and metadata | Feature review persistence is still coupled to VocabularyCard/wordId and SM-2 legacy state; adapt current domain when the next schema is defined rather than invent Grammar/Kanji models now |
| Persistence | Shared folder serialization and now shared revisioned snapshot store | Domain migration, transaction commands, remote asynchronous adapter and multi-key transaction semantics |
| App | Shared navigation, styles, modal and page primitives | Grammar and Kanji pages are still placeholders; do not duplicate Vocabulary page wholesale |

`npm run check:architecture` verifies that shared TypeScript/TSX files (including tests) do not contain relative imports outside `src/shared`. It checks imports using TypeScript's preprocessor. This is a dependency-direction guard, not a full architecture/cycle detector; future path aliases would require corresponding checks. At baseline, production shared files already respected this rule, but the shared Typed Answer test imported a Vocabulary adapter. Its four feature assertions now live in the Vocabulary preference tests. No assertion removed.

## Changes in this patch

- `shared/storage/revisionedStore.ts`: injectable synchronous string-storage boundary; feature-specific empty factory and codec, load snapshot with exact raw revision, unchecked save for existing explicit callers, revision-checked commit, typed conflict error. No storage reads at construction. No on-load writes. A failed commit does not return a new revision.
- `vocabStorage.ts`: preserve v1–v3 migration, original storage key and established public functions. Decode lives in feature module. `useVocabulary` loads data and revision from one read, preventing mismatched initial snapshots when storage changes between reads. Diagnostic raw read uses the same key/API. Folder storage uses the same serialization mechanism; its current unchecked save behavior is intentionally unchanged.
- `useStudyClock`: reusable timer/focus/visibility refresh with listener cleanup; Vocabulary header and Review use it independently, preserving isolated header renders and explicit Review clock updates.
- `StudyCardActions` and `TypedAnswerCard`: neutral defaults with configurable edit label, input instructions and answer language. Vocabulary explicitly supplies its original wording; future features need not fork components.

## Data flow and reuse contract

Feature UI -> feature actions/adapters -> shared pure engines and storage contract -> local storage backend. Shared components receive data, render slots and callbacks; never import feature code. Use a separate storage key per feature and retain stable entry/card IDs. Define domain validation and recall directions before connecting the shared Library, importer or Practice engine. Keep ordinary Practice completely ephemeral. Only scheduled Review and explicit management actions persist changes. Keep transactions at the feature/repository boundary, not in components or scheduler.

## Database preparation (not implemented)

The synchronous `RevisionedStore<T>` is a local seam, not a drop-in remote repository. Local revisions are serialized raw values; a remote repository should use opaque server-issued revisions and asynchronous load/commit operations with explicit loading, error, retry, conflict and cancellation handling. Move multi-entity operations into one server transaction (entry + generated cards + memberships; rating + history + daily usage; deletion + dependencies), enforce user ownership and referential constraints, and make retryable mutations idempotent. Authentication and per-user authorization must be enforced by the database/API, not merely by client filters. Keep preferences and ephemeral Practice state local unless synchronization is explicitly desired. Preserve timestamps, IDs, scheduler version, migrations and historical records on import. Choose a hosting/database provider later; this patch adds no service, network request or schema.

## Deferred risks and audit gates

- F.7C: folder saves currently lack revision checks. Vocabulary compare-before-write is not atomic across tabs; bulk assignment/deletion/import spans separate keys with compensating writes and can have partial outcomes if interrupted. Evaluate conflict detection, rollback failure and storage capacity. The new abstraction does not resolve these risks. Benchmark full eligibility scans, folder membership indexing, MCQ distractors, serialization and long review histories before optimizing.
- F.7D: exercise clock cleanup/refresh, rendered labels and keyboard/dialog interactions in a real app, including accessibility and responsive layouts.
- F.7E: finalize development and migration guidelines. Reassess shared transaction adapters with the first Grammar implementation, when its domain shape is known. Avoid extracting speculative generic CRUD or duplicating all Vocabulary orchestration.

## Verification

- Architecture guard: 115 shared TS/TSX files, no outward relative imports.
- 27 independently runnable suites: 799 assertions passed, 0 failed (22 new shared storage assertions). Existing 777 independently runnable assertions retained.
- 3 new UI rendering assertions and 2 new Vocabulary storage compatibility assertions await local verification. Expected full suite: 40 suites, 1,135 assertions (336 not independently executed).
- Strict TypeScript check of the new storage tests and relocated preference/typed tests passed with the installed global compiler. Full React typecheck, full regression runner, lint, build and browser validation require the project's installed dependencies. No dependency substitute was used to run the 799 assertions.
