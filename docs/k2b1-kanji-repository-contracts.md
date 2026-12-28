# K.2B.1 — Kanji Record Models & Repository Contracts

Baseline: K.2A. No live Kanji opener, page integration, schema upgrade, collection backup format change, reference dataset, or review rating commands. All Kanji repository tests use injected memory or randomly named disposable native IndexedDB repositories.

## Storage model

- KanjiEntryRecord = KanjiEntry + stable position. Canonical domain fields only.
- KanjiCardRecord = shared SM-2 v1 card record with English-recall or Japanese-recall direction. Card IDs are JSON tuples [entryId,direction], independent of the entry character. Cards hold indexed dueAt once, scheduler ID/version, compact scheduling state and optional user card metadata/history sequence offset; no embedded history.
- KanjiSettingsRecord = {id:'study',kanjiVersion:1} plus optional daily limits.
- Existing reviewHistory, dailyUsage, folderMemberships, and folder stores/keys remain unchanged. The reference dataset is not stored in personal records.
- New cards use the already approved SM-2 initialization. No scheduler parameters or formulas change.

## Shared implementation

- shared/storage/repository/sm2Records.ts extracts the existing Grammar v1 record shape, ID generation, initialization, state invariants and settings validation. Direction list and label are supplied by the feature.
- sm2ReviewHistory.ts extracts the existing Grammar history event/sequence/reset/tail checks and uses the existing compact codec. Kanji exposes its own typed validation wrappers for later backup/review integration.
- structuredStudyRepository.ts extracts Grammar's revision-pinned library preparation/commit pipeline for Grammar and Kanji. Feature policies specify record creation, normalization, uniqueness, validation and editing. Grammar retains existing public names, revision shape, review-day read, and behavior. No direct imports between features.
- Kanji has an additional strict one-academic-lesson invariant on stored membership projection and validates the selected cards' complete history before cascading deletion. Shared folder authority must already exist. Any future folder-management integration must use the Kanji repository membership policy or equivalent validation; K.2B.3 will activate the live workflow after backup V2.

## Transaction semantics

Read does not initialize the Kanji scope. A first meaningful create prepares entries, their two cards, explicit memberships, and the settings marker in one atomic multi-scope commit, guarding the shared folder revision without changing it. Stable order survives ordinary append/delete/edit. Duplicate checks occur against the pinned snapshot and within a batch. Concurrent writers must reload and re-prepare after conflict. Exact replay of a previously submitted plan uses the existing durable receipt (including when the caller lost the first result); never assign a new operation ID on uncertain outcome.

Edits retain stable ID, creation time, card state and history, including if the user intentionally corrects the literal character. A UI warning/reset choice can be added later; edits do not reset progress silently. Membership-only changes preserve content, timestamps and study data. No-op edits/assignments return null. Entry deletion reads only selected cards' paginated history and atomically deletes those events, cards, memberships and entries; daily usage and other entries remain intact. Folder deletion affects membership references, not the entries themselves.

The repository service is a trusted internal command planner, not an external client mutation endpoint. A future hosted adapter must validate ownership and commands server-side.

## Verification

New tests:
- 34 record/SM-2 history assertions.
- 62 memory repository transaction assertions, plus 3 native reopen/replay checks (65 expected in the browser runner).
- Covers synthetic 501 coherent events, strict history validation, rollback, stale revisions, duplicate batches, operation replay and reuse, cross-module isolation, shared folder revision guards, and corruption rejection.
- npm test (91 suites / 3213 assertions), npm run lint, npm run build, npm run check:architecture, npm run benchmark:test, npm run bundle:audit.
- npm run storage:kanji:test (native IndexedDB browser rehearsal; disposable names, close/delete in finally).
- Run npm run storage:grammar:test and npm run storage:grammar-review:test as focused native regressions for the extracted shared services. The live app is not required to test Kanji storage.

Next: K.2B.2 — Collection Backup V2 & Recovery. Existing v1 backup explicitly rejects Kanji content. Keep live Kanji writes disconnected until the v2 format, v1 safety policy, and rehearsed recovery are approved.
