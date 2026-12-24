# F.7E — Vocabulary audit closeout

Prepared December 24, 2026. F.7C was formally accepted December 22. The owner verified F.7D responsive layout at different resolutions and deferred remaining cosmetic refinements until production. The two final requested changes (unconditional import Tab insertion and shared folder state across Vocabulary tabs) are implemented. Final Vocabulary acceptance awaits owner smoke verification and commit.

## Evidence and limitations

The inspected workspace includes the F.7C closeout, documentation preparation, F.7D implementation and final interaction patch. Owner layout confirmation is recorded separately from independent verification. No working local Chromium was available for live browser testing. See [F.7D audit](f7d-ui-browser-audit.md). The final patch changes UI/view state and documentation, not the database schema or scheduler.

Independent verification on the available source on December 24: npm test 62/62 suites and 1,922/1,922 assertions; npm run lint passed; npm run build passed; npm run check:architecture passed (139 shared TS/TSX files); npm run benchmark:test passed 6/6. No native browser or personal study-data operations were performed during this closeout. Prior native benchmark verification: 100 profiles, 1,000 samples, all eight fixtures passed and cleaned up. See [final performance acceptance](f7c7d-performance-acceptance.md). These numbers describe the inspected checkpoint; the owner's local revision may contain additional tests.

| Gate | Status |
| --- | --- |
| F.7A functional/regression audit | Accepted earlier |
| F.7B architecture and feature boundaries | Accepted earlier |
| F.7C performance, scalability, IndexedDB | Accepted December 22 |
| F.7D UI/UX, accessibility and browser interactions | Owner accepts layout; two final interaction smoke checks pending |
| F.7E documentation, reuse and final acceptance | Prepared; owner review and checkpoint pending |

## Completed reference workflows

Library: manual/validated batch entry, grouped/per-kanji furigana, folders/multiple membership, filters/search/sorting, row selection/pagination, bulk moves/deletion, progress/metadata and tab persistence. Practice: unrestricted folder-scoped flashcards, MCQ and Japanese typed answers, keyboard controls, ephemeral results/retries, dynamic queue selection. Review: due-only automatically shuffled flashcards in both directions, scheduler previews and durable ratings, Undo, waiting/completion, flags/suspension/reset. Practice does not generate review encounters or update schedules; explicit management actions may persist.

The implemented scheduler is an Anki-inspired SM-2 variant, not a claim of exact Anki parity: 1m/10m learning steps, initial rating intervals 1m/10m/1d/3d, 10m relearning (Hard 15m), 80% Hard multiplier, 50% lapse multiplier, ease cap 3.5, 730-day max, fuzz and six-lapse leech threshold. See configuration.ts under shared/study/scheduling for the actual implementation; no change is authorized. Daily limit support exists; user-facing Settings configuration is future work.

## Deferred work / risk register

| Area | Disposition |
| --- | --- |
| Startup integrity scan | Accepted: bounded pages still read all history; 50k history fixture scoped median 1.164 s versus 0.729 s same-session full, 85.4% smaller serialized result; revisit incremental metadata only with demand. |
| Undo | Accepted median 10.40 ms vs historical 3.55 ms in largest fixture; no extra tuning. |
| Browser-local data | Keep portable independent backups; origin-specific storage, eviction and device failure remain possible. Backup/recovery utilities currently dev-only. |
| Hosted storage | Future: authenticated server-side ownership, validated atomic commands, conflict and retry semantics, export/restore and schema migration; no provider chosen. |
| Grammar/Kanji | Future: define independent domain schemas/card directions before reusing generic library, importer, study and repository contracts. |
| Dashboard/Statistics/Settings | Future integration and user-facing study limit configuration; no fabricated readiness. |
| Accessibility | Owner verified responsive layouts; remaining cosmetic refinements deferred to production. Not a claim of independent formal WCAG conformance. Continue browser/IME checks on future UI changes. |

## Checkpoint steps

1. Apply final Vocabulary interaction patch to the F.7D working tree, preserving any local-only edits. If the F.7E documentation bundle has not been applied, apply it before the final interaction patch.
2. Final local smoke/regression checks on the actual working tree, including shared folder selection/expansion in all directions and unconditional Tab insertion; use README commands and verify a known data set with read-only diagnostics. Export a fresh portable backup outside source control. Do not migrate or restore simply to establish this checkpoint.
3. After accepting F.7E, commit and push the local project; optionally tag the resulting stable commit. Do not commit user backups or generated build/dependency directories.
4. Start the next feature with a domain/design agreement, not an immediate copy of Vocabulary. [Feature development guide](feature-development.md) proposes Grammar first; owner decides sequence.

The original F.7E documentation delivery had no runtime changes. The final interaction patch adds no dependencies, scheduler changes, automatic migrations, or remote push. Historical audit documents remain records of earlier milestones. See [README](../README.md), [architecture](architecture.md) and [data management](data-management.md) for current instructions.
