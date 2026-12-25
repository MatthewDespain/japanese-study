# G.3D.2 — Architectural consistency audit

Accepted baseline: G.3D.1. This checkpoint is intentionally a conservative refactor, not a UI redesign, database migration, performance benchmark, or Grammar study implementation. Preserve the established Vocabulary and Grammar domain behavior.

## Audit findings and dispositions

| Area | Observation | Decision |
| --- | --- | --- |
| Library layout/table/selection/context menu | Both use existing shared layout, table, pagination, row selection, and context-menu primitives; feature-specific columns and expanded rows differ. | Keep components and slots; do not create a single giant Library component. |
| Row drag | Vocabulary and Grammar independently implemented selected-ID snapshots, native drag image, MIME markers, target highlighting, cleanup, and drop forwarding. | Extract useLibraryEntryDrag; retain module-specific labels, selectors, destination policies, confirmation, command dispatch and error handling. |
| Folder tree and membership | Shared tree/selection/counts/management, shared folder authority and multi-scope repository already exist. Vocabulary uses implicit academic assignments; Grammar explicit lesson membership. | Keep adapters distinct; do not unify logical membership representation or migrate data. |
| Search/filter/sort | Both use shared search index; Grammar duplicated the inclusion/search predicate loop. | Grammar now uses filterLibraryEntries. Retain separate normalization/fields and sort policies (including unspecified JLPT last). |
| Importer | Shared parser, file loading, mapping, preview, stepper, navigation, limits already exist. Both compute summary/valid inputs independently. | Extract summarizeImportRows and getValidImportInputs. Retain schema, row errors, identity, grouping, and atomic batch command adapters. |
| Importer dialog lifecycle | Existing Vocabulary wizard and Grammar wizard have different modal lifecycle and source-edit/discard/processing handling. | Defer full wizard controller extraction until Kanji provides a concrete third workflow; avoid changing existing navigation/confirmation behavior. |
| Entry forms and expanded details | Simple Vocabulary fields vs structured formation/examples/explanation. | Keep domain forms separate; reuse shared input, FolderPicker, modal, and furigana facilities. Formatting and consistency of presentation are G.3D.3. |
| Repository diff | Vocabulary full-record diff and collection recovery performed identical per-store ID comparison and change construction. | Extract typed diffRepositoryRecords. Preserve exact positions, canonical equality, deterministic mutation ordering, and feature validators. |
| Targeted writes | Vocabulary library/review commands and Grammar allocation-based commands have different context/position semantics. | Keep scoped command builders and optimistic concurrency checks distinct. The full-record diff is not a replacement for targeted writes. |
| Storage integration and recovery | Vocabulary session handles legacy cutover, scoped hydration and review writes; Grammar uses direct repository commands. Collection recovery composes both in app. | Preserve existing authority, revision fences and identical replay; no generic session rewrite until Grammar study workflows exist. |
| Study engine | Shared queues, scheduling, quiz, keyboard, rendering, and clock are available from Vocabulary; Grammar study has not yet been built. | Reuse at the study checkpoint after defining Grammar-specific question/answer and distractor policies. No speculative adapters. |
| Dependencies | Previous guard checked only shared relative imports. | Extend to all feature TS/TSX including type/reexport/literal dynamic imports. No cross-feature dependencies; app/layout composition allowed. Test boundary rules. |

## New reusable contracts

- shared/library/useLibraryEntryDrag.ts: gesture-level state and callbacks. Takes enabled/selection/MIME/label/drop-effect/drop callback plus optional interactive selector and start callbacks. Selected drag retains off-page IDs; unselected drag selects one row. IDs are local captured state, not trusted drag-transfer content. Both original MIME strings, preview labels, interactive-element exclusions and domain policies remain. Two defensive normalizations: target highlight resets at start for both modules, and Vocabulary is inactive during a pending drag confirmation.
- shared/import/validationSummary.ts: one pass over validated rows, independent warning-row counts, and ordered valid-input selection. Grammar duplicate errors and Vocabulary duplicate warnings remain distinct; status precedence and row validation remain feature owned.
- shared/storage/repository/recordDiff.ts: typed full-table before/after comparison. Inserts/replaces ordered by desired rows, deletes by old rows, stores in established repository order. Canonical key-order equality avoids false updates. Assumes complete, domain-validated tables; does not write or validate records. Vocabulary compatibility wrapper diffVocabularyRecords retained; collection backup uses same helper. Do not use for a partially hydrated history.
- scripts/architectureRules.mjs: portable source path policy, tested with import/type-import/reexport/dynamic import fixtures. Shared -> shared only; feature -> same feature or shared; app/layout compose. No internal aliases configured. Guard is not a semantic cycle detector and doesn't infer computed module paths, CSS imports, or runtime API dependency direction. Extend if aliases or new source extensions are introduced.

## Kanji readiness

1. Establish Kanji domain identity, input normalization, required fields, record validators and scheduling directions first.
2. Compose LibraryLayout/Table, shared search index/filter, row selection/pagination/context menu, FolderExplorer and the new row-drag hook; supply Kanji-specific fields, sort and drop policies.
3. Use shared parser/mapping/navigation/preview/summary extraction and implement Kanji-specific validation, duplicate keys and atomic creation. Do not route Kanji through Vocabulary's record or import schema.
4. Use repository contract, per-scope checks and shared folder storage. Extend collection format validator deliberately when Kanji domain exists. Do not accept opaque initialized Kanji records in v1.
5. Reuse shared study foundation for Practice and Review, testing domain answer semantics and preserving scope isolation.

## Checks

74 suites, 2396 regression assertions (21 new reusable-foundation assertions); architecture scan 334 shared/feature TS/TSX files and four boundary-rule tests. Standard lint, build, architecture, and benchmark harness checks pass. This does NOT constitute a performance benchmark or native browser verification. Chromium binary unavailable locally; validate actual drag/keyboard/import UI on owner's browser. Run native collection, Grammar import/management, and Vocabulary repository checks using disposable databases. No schema or activation changes.

Manual: test selected/unselected and off-page selections dragging to custom/lesson/fallback, rejection of invalid roots, cancel/confirm fallback, no drop from form controls, highlight reset and drag cancellation. Check both Library searches/filters/sorts and both import previews (valid/duplicate/invalid/warnings; imported ordering; discard). Verify collection export/rehearsal and normal edits. Do not restore over real data for testing. G.3D.3 visual parity/owner formatting list remains pending.
