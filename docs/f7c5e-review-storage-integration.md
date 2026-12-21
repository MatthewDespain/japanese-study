# F.7C.5E — Spaced Repetition Storage Integration

Baseline F.7C.5D accepted by user (live IndexedDB activated and local tests passed).

## Scope
Normal Vocabulary data remains authoritative in IndexedDB. Same database, scope, authority marker, schema version, compact review-history codec, and migration/backup format. No new dependencies, migration, reactivation, or changes to approved scheduler configuration or UI. Do not clear legacy keys or browser data. Practice still records no encounters; explicit card management actions persist only card metadata/scheduling state.

## Architecture
F.7C.5D already wrote just changed records, but projected and diffed all seven collections including every history record for every rating, undo, and metadata change. F.7C.5E replaces that preparation path with:
- VocabularyRecordCache: private per-store ID maps derived from the verified loaded revision. Global event-ID uniqueness checks use the history map; the ordinary rating/undo path does not enumerate it. Cache is updated only after confirmed receipt. Generic Library commands can still reconstruct full record arrays for their existing diff path.
- vocabularyReviewCommands: uses existing domain review/undo and card management functions, then builds targeted mutations for one card, one appended or removed compact event, and a changed daily usage row. The singleton settings record is updated only when daily usage presence changes or explicit limits change.
- VocabularyRepositorySession: one write guard, authority verification, expected-revision transaction, cache update and publication shared by both command paths. Review/undo return only after durable receipt. Failed domain preconditions (e.g. stale preview, suspended card, daily limit) do not block retry; transaction/authority errors block until reload. No automatic replay with new IDs. Uncertain outcome resolved by reload, not optimistic publication.
- useVocabulary routes rating, undo, manual flags/suspension/reset and future daily limit setting to targeted commands directly, avoiding a nested generic transaction. Undo is installed/cleared only after confirmed success. History remains in memory for the session; preview validation remains exact for the selected card. Reuse a single calculated usage value inside fresh submission validation and scheduling. No need to scan unrelated eligible cards at submission.
- readCardHistoryPage(cardId,limit,cursor): indexed, bounded query of logical events in per-card sequence order, revision-pinned; old cursor cannot continue after any committed revision change. Available for future history/statistics consumers, no new history browser UI in this stage.

## Changed records
Normal new/graduated review: card replace, event insert, daily counter insert/replace (3). If reviewDays was absent, first review also replaces settings presence bit (4). Learning/relearning encounters typically write 2; a missing day still gets its own explicit usage row, even if zero. Undo: restore exactly previous card, delete only event, update day counter when changed; leave explicitly materialized usage after undo exactly as the prior approved domain behavior. No history renumbering for append or latest-event undo. Metadata flag, suspension, reset: at most 1 record, no history or daily counter changes. Limits: at most 1 settings record. Unchanged records produce no writes.

The repository still encodes each history event using the approved compact codec. No response timing or previous due dates introduced. Exact timestamps, order, flags, suspension, counters and scheduler state persist across reload.

## Limitations / deliberate compatibility decisions
Full verified history is loaded during initial session startup and current backup export. Bulk deletion preview requires histories and legacy scheduling/daily usage inference depends on old history; lazy startup hydration would require a new read model and is deliberately not included in this live-storage update. When a day has no stored usage, the established legacy inference scans historical scheduled events; the first review materializes the day's usage. Once a day has stored usage, routine targeted reviews and undo do not scan or copy unrelated history. The changed card's own array and exact preview/undo comparison are still proportional to that card's history length; immutable card-array updates remain proportional to card count. Generic library changes still use complete projection/diff. No numerical time improvements claimed without local measurements.

## Tests
npm test: 55 suites, 1633 assertions, 60 new. Native review integration page uses same 60 tests with isolated randomly named IndexedDB databases and fake legacy/authority storage. Checks include:
- exact domain parity, Again/Hard/Good/Easy and mature/lapse; daily counters, legacy fallback, calendar day boundaries;
- exact mutation counts; no repository reads on rating; unrelated histories not accessed once usage is materialized;
- undo and repeated undo, history cursor order with timestamp ties and revision invalidation;
- metadata, settings, mixed targeted/generic writes, backup parity, unchanged retained legacy keys;
- stale preview, suspension, daily limit, stale tab, quota/unknown outcomes and deferred commit single-flight guard.

Container: run npm test, npm run lint, npm run build, npm run check:architecture, npm run benchmark:test, strict TS dependency graph. Native browser unavailable locally (Chromium executable missing); user must run native page and live UI smoke checks.

## Local verification
1. Extract onto F.7C.5D. Stop old dev server/tabs, run npm test, npm run lint, npm run build, npm run check:architecture, npm run benchmark:test.
2. npm run storage:review:test opens http://127.0.0.1:5177/scripts/review-repository-test.html. Expect ALL REVIEW REPOSITORY CHECKS PASSED (60 passed, 0 failed). This uses disposable test databases; does not modify live study data. Stop server afterwards.
3. npm run dev and revisit the normal website origin. Existing authority stays active; no migration prompt should appear. On Vocabulary run await runVocabularyDiagnostics(); confirm backend indexeddb and healthy true.
4. Add disposable test vocabulary in a temporary folder (two cards), review a new card, verify interval/counters after reload; undo a separate rating in same session before reload; check card restored and history count (via deletion preview or backup, without actually deleting any existing study data). Flag/suspend/reset only a disposable card; confirm history retained. Practice a card and confirm no new event. Remove temporary words/folder and verify other progress unchanged.
5. Download current IndexedDB backup from same-origin /scripts/vocabulary-backup.html. Verify it with backup tool. If errors appear, retain old/current backups and database; do not clear browser storage, remove marker, or revert to older code.

F.7C.5F is recovery/transaction/persistence verification, including safe current backup recovery and storage-failure checks. No active restore functionality introduced here.
