# F.7A — Functional correctness and regression audit

## Baseline and scope

Audited the complete `JapaneseStudyWebsite-PreF7.zip` repository supplied after the user's Pre-F.7.4 local checks and GitHub commit. Earlier patch reconstruction was not used. This stage focuses on functional correctness, not a structural rewrite, performance optimization, database migration, or visual redesign.

The checked-in test runner registers 39 suites / 1,097 assertions at baseline. The user reported all local checks passing. An independent offline run using the installed TypeScript transpiler (CommonJS require hook, no dependency substitutes) executed 26 of those suites: 766 passed, 0 failed. Thirteen suites (331 expected assertions) could not load because React or WanaKana was unavailable. `npm ci --offline` failed on an uncached package; the online installation attempt timed out. The normal Vite test runner, ESLint and production build were unavailable in the sandbox. No claim of full application typechecking or browser verification is made.

## Corrections in this patch

1. **MCQ ambiguity in multiline meanings.** `vocabularyMultipleChoice.ts` previously collapsed whitespace before splitting meaning variants on newlines, so `Geography\nEarth studies` and `Earth studies` could coexist as ambiguous choices. Split normalized input on separators before canonicalizing each variant. Two new assertions reproduced the defect against the original implementation. Four assertions now cover English recall, Japanese recall, valid distinct choices, and fullwidth separators.
2. **Header due count.** The header previously used a due-card snapshot computed when the parent rendered; a card crossing its due timestamp did not by itself rerender the parent. It also used a timestamp-only helper rather than Review's daily eligibility rules. The new isolated `VocabularyDueCount` refreshes every second and on focus/visibility changes, using the same eligibility engine as Review and counting unique card IDs across all folders. It displays an unavailable value (not a misleading zero) when eligibility cannot be determined. The count is of eligible candidates, not daily allowance reservations. Seven new assertions cover exact due boundaries, rating, daily limits, suspension, orphans/deduplication, invalid limits, and read-only behavior. The legacy `getDueCards` API is unchanged.

No scheduler formulas, storage schema, stylesheets, folder assignment behavior, or Practice persistence rules changed. No new npm dependencies.

## Independent test results after patch

26 suites / 777 assertions passed, 0 failed (all 11 new assertions passed). Strict TypeScript 5.8.3 compilation passed for the two modified pure-logic suites and their dependency graphs; TS/TSX syntax checks passed for changed source files. The expected normal regression total is now **39 suites / 1,108 assertions**.

Coverage actually executed: shared scheduling (68), scheduled review integration (49), Review foundation (22), review progress (23), completion/forecasts (22), folder counts/sorting (26), Study progress summaries (15), Practice integration (13), MCQ (31), typed response engine (40), retry rounds (26), quiz history (17), completion/directions (31), shared study foundation (27), preferences (38), persisted page tabs (8), folder foundation (92), bulk assignment calculations (39), bulk assignment storage (40), bulk deletion (33), diagnostics (28), folder display (24), vocabulary drag (10), individual drop (12), bulk movement (18), drag assistance (25).

Blocked suites: Vocabulary Typed Answer adapter (12), extended metadata (43), study UI rendering (28), furigana alignment (14), Review lifecycle/persistence (38), shared folder storage (19), Vocabulary storage (13), folder UI (7), library foundation (24), library entry writes/search (12), import foundation UI (19), Vocabulary import (61), import batch operations (41). These must be verified using the original dependency lockfile, not substitutes.

## Remaining audit work

- F.7A acceptance: run `npm test`, `npm run lint`, `npm run build`, and `runVocabularyDiagnostics()` on the local application. Verify the due count updates without navigating, then compare with the Review counts with all folders selected. Exercise multiline English meanings in both MCQ directions.
- F.7B: inspect ownership of shared and feature-specific hooks, remove unnecessary duplicated eligibility work, define storage adapter boundaries and future async interfaces without migrating user data.
- F.7C: benchmark large libraries and Review clock updates, including the new header eligibility calculation. Examine corrupted/duplicate card IDs, validation of loaded snapshots, multi-tab revision conflicts, rollback failure and interrupted multi-key writes. Revision checks alone do not guarantee atomic multi-tab transactions.
- F.7D: real-browser tests for keyboard shortcuts, focus/IME, modal priority, tab transitions, Review undo, typed retry navigation, responsive heights, and action-button flips. Existing UI suites largely render markup rather than exercising browser interactions.
- F.7E: update architecture/setup documentation and create the stable checkpoint after all gates pass.

F.7A is a partial independent audit pending full local regression and browser verification. Do not treat blocked checks as passing checks.
