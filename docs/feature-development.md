# Grammar and Kanji development — reuse guide

Vocabulary is a worked example, not a template to copy wholesale. Define the domain and user-facing behavior before generalizing implementation. No new Grammar or Kanji schemas or recall directions are approved by this document.

## Boundaries

| Shared foundation | Reuse | Feature responsibilities |
| --- | --- | --- |
| `src/shared/folders` | FolderExplorer, FolderPicker, tree/selection, membership and movement helpers | Defaults, valid roots, assignment validation, scope and transactions |
| `src/shared/library` | LibraryLayout, LibraryTable, pagination, row selection, entry drag gesture, toolbar, sort controls | Fields, columns, search index, comparators, accessible row names, edit/selection callbacks |
| `src/shared/import` | Delimited/Excel parsing, mapping, source/preview steps, navigation, validation summary and valid-row extraction | Accepted fields, aliases, validation, duplicate identity, preview and atomic import |
| `src/shared/japanese` | Furigana and Japanese text facilities | Feature input interpretation and reading validation |
| `src/shared/study` | StudyAdapter, queue, card/window, study clock, quiz engines, retry/completion, keyboard, scheduler | Card directions, prompt/answer slots, accepted variants, distractor policy, eligibility composition |
| `src/shared/storage/repository` | AsyncStudyRepository, scope/revision, queries, paging, stable order, exact complete-record diff, IndexedDB codec and atomic commit | Domain record types, schema validation/projection, scoped authority, migration, command plans and recovery |

The dependency direction is app → feature → shared. Shared files must not import feature code. The architecture guard checks relative imports from shared and feature TS/TSX. Features may depend only on their own feature and shared; cross-feature composition belongs in app. It is not a complete cycle or alias detector. Prefer injecting labels, render slots, policies and callbacks to duplicating React components or adding Vocabulary-specific branches to shared code. Extract a repeated feature-independent workflow only once a second concrete implementation demonstrates the need.

## Proposed development order (subject to owner approval)

1. Grammar domain design: define entry fields, examples, translation/usage rules, JLPT sort order N5–N1, folder assignment and identity/duplicate constraints. Define which recall directions actually test grammar. Do not assume exactly two cards per entry.
2. Grammar repository and Library: implement scope-specific validation/mutations and tests, folder tree, add/edit, search/sort/pagination, importer and deletion. Preserve stable IDs and independent scopes.
3. Grammar Practice/Review: integrate shared engines only after defining prompt/answer semantics and ambiguity constraints. Verify Practice sessions never write schedule/history; Review validates eligibility and persists atomic ratings.
4. Kanji domain design and implementation: decide character identity, meanings, on'yomi and kun'yomi, reading sort and recall directions. Reuse the verified shared foundations and Grammar lessons; do not assume vocabulary readings, duplicate rules or typed-answer normalization fit Kanji.
5. Integrate across features: dashboard, statistics and settings after the domains and storage needs are defined. Decide whether allowances are per feature or across features explicitly. Hosted storage is a later milestone.

## Persistence invariants

- `AsyncStudyRepository` reads opaque revision-pinned key sets/pages and commits serializable units of work. Feature-specific data uses distinct logical scopes; confirm all store/query/index requirements before adopting the existing schema. No ad hoc raw IndexedDB/localStorage study writes in components.
- Preserve stable IDs, references and logical positions (gaps valid). Entry creation and generated cards/memberships, rating/card/history/daily usage, and cascading deletion must be atomic.
- Commit only affected records. Distinguish inserts, replacements and deletes; handle conflicts and unknown outcomes. Retry the identical request with the same operation ID when safe, not a new mutation. A receipt may refer to a historical committed revision.
- Keep current lightweight cards separate from ordered historical events. Do not equate unloaded history with empty history or lifetime counters with event counts. Page history when needed; complete verified reads for backup/diagnostics/recovery. Retain history across explicit progress resets; no new response time or previous due date metrics.
- Preserve exact timestamps, scheduler version, local-calendar daily usage and established history order. Do not change Vocabulary schedule or existing users' records while adding another feature.
- The repository is a trusted internal port, not a public remote API. A future server must derive/verify authenticated ownership and validate domain commands, enforce transactions/revisions/operation IDs, and support exports, recovery and schema migrations.

## Validation gates for each feature

Pure tests for normalization, duplicates, sorting, membership overlap, import errors, card identity, answer collision/acceptance and scheduler adapter; repository contract tests for reference integrity, atomicity, stale revision, replay, quota/unknown outcome and migration round trips; browser checks for reload, keyboard/IME, focus/dialogs, drag-and-drop, responsiveness, empty/loading/error/completion states. Run the shared regression suite, lint, build and architecture guard. Add synthetic performance benchmarks when there is a measured bottleneck, using isolated databases. Keep real user data out of test fixtures and source control.
