# R.2A — Structural reorganization

This is the historical R.2A checkpoint. See the [current architecture guide](architecture.md) for the completed refactor.

Checkpoint: 6dcc6e93b448d555d6ad531fc8c608a261c961c7.

R.2A moved files and rewrote module paths. The [relocation map](R2A-file-map.tsv) records the original and relocated paths, including files subsequently removed during R.2B.

## Ownership
- `src/main.tsx`: entry point, global CSS and development diagnostic registration.
- `src/app`: router and app CSS.
- `src/layouts`: navigation.
- `src/features/{vocabulary,grammar,kanji,dashboard,statistics,settings}`: page ownership.
- `src/shared`: currently independent PageHeader, Japanese text rendering, course data, global CSS. Shared code must not import feature code.
- `src/features/vocabulary`: library, folders, import, flashcard scheduling, storage, diagnostics, types, data and feature hooks. Folder and library code stays here until its vocabulary-specific dependencies are removed.

## R.2B cleanup

Removed empty flashcard, review, and import components, superseded vocabulary and folder UI, the legacy selection hook and its unused peers, unreferenced starter assets, and the stray tracked diff. A search of the retained modules confirmed that none imported the removed files. The first-party folder foundation suite is now included in the main regression runner.

## Future shared architecture (not implemented here)
Library: reusable folder tree and entry table, configurable columns, comparators, search predicates, row selection, pagination and actions. Vocabulary keeps its exact behavior. Grammar supplies JLPT N5–N1 sort rules and grammar fields; Kanji supplies on-yomi and kun-yomi sort rules and character fields. Use separate module storage and stable IDs; shared course definitions may be reused.

Flashcards: separate pure session selection, answer evaluation and spaced-repetition scheduling from UI and persistence. Support normal and spaced-repetition modes with module-specific card generation and rendering adapters. Inject time/randomness for deterministic tests. Existing vocabulary card IDs and scheduling state must remain compatible.

Review: consume persisted mistake events or compatible review history; separate mistake selection, quiz session logic and feature-specific prompts/evaluation. Do not conflate normal practice, scheduling and mistake review. Define data contracts when feature requirements are established.

Do not create speculative implementations or empty shared folders. R.3/R.4 extract shared folders/library; flashcards and review receive shared engines when implemented.

## Verification
The R.2A comparison checked relative imports against their new destinations and verified that the remaining source content and stylesheet declarations matched the baseline. The combined regression runner covers 409 assertions across 12 suites.
