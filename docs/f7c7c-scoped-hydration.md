# F.7C.7C — Scoped Hydration & Lazy History Loading

F.7C.7B accepted by the owner (all regression checks passed). This milestone changes the live repository read model, not the database schema, scheduling algorithm, review limits, history encoding, UI or backup format.

## Read boundaries

- `readVocabularyCore` uses a revision handshake, bounded pages and full core graph/projection validation for entries, cards, folders, memberships, daily usage and settings. No history rows are included in the core record set.
- `readScopedVocabulary` is the default active-session hydration path. It streams review history in pages of at most 500, ordered by card ID, sequence and ID using the existing by-card index. Each page is discarded after reducing it to exact per-card counts and legacy inference facts. A scope count comparison on the first native indexed page prevents records excluded from the index by corruption from disappearing silently. Sequence continuity and orphan ownership are validated; codec fields are validated. All pages are pinned to the same revision.
- The live cards explicitly carry runtime-only `historySummary` (count, fallback daily usage for missing persisted days, inferred scheduler state for legacy cards without saved scheduling). Their `history` arrays are empty because they are **unloaded**, not because they have never been reviewed. The live write-through cache retains no review events. New cards join this scoped representation after a durable add/import. Do not infer event count from lifetime performance counters.
- `readRepositoryPages` is shared, backend-neutral paging infrastructure. The history-order filter is a logical shared query backed by an existing IndexedDB index; no new schema/index or dependency.
- `readVocabularyRecords` stays the complete, verified reconstruction path for activation verification, migration/diagnostics, backup and recovery. Attempting to export a scoped snapshot directly fails rather than exporting empty histories. Runtime summaries are excluded from card persistence and portable projections. No extra storage fields or summary write transactions.

## Commands against the scoped model

- Library edits, imports and folder management require no history reads unless deleting cards. Exact delete preview counts come from the runtime summary; deletion fetches only removed cards' history via the index, retains just event IDs while planning, checks sequence/count, and commits the same atomic cascade. Stable ordering from F.7C.7B is unchanged.
- Review uses the existing domain scheduler and daily usage rules, an exact event-count sequence, and one revision-pinned event-key lookup to reject duplicates across all cards. The card, event and affected daily usage/settings are written atomically. No full per-card history needs to be read or copied. The scoped undo token contains the before/after lightweight card snapshots and just the appended event; undo verifies the exact persisted event using one key lookup. No unrelated history is read.
- History pages are available on demand via `readCardHistoryPage`, bounded by the requested page size. Cursors are bound to query, scope and revision; stale pages are rejected. History is not added to the live cache by reading a page.
- Read preconditions and writes use the same single-flight guard. Revision or authority/read/commit failures prevent partial publication; ordinary duplicate/stale-preview/undo validation rejections do not poison the session. Metadata/reset and daily limits retain the existing targeted write behavior.
- Legacy fallback derives daily usage from the first scheduled event (not first raw event), explicit stage when supplied, inferred stage otherwise, and ignores extra records. Persisted day usage remains authoritative, including after deletion and undo. Legacy stage/lapses/relearning recovery inference shares the original formula; original scheduler fields remain unmodified until a scheduled encounter or explicit reset. The local time-zone identifier is recorded only at runtime; if the OS time zone changes while the session is open, review requests require a reload so inferred historical day buckets remain correct. Normal midnight rollover does not require reload.

## Structural evaluation (seed 42, four F.7C.6C/F.7C.6B datasets)

Actual memory-adapter full and scoped loaders, equivalent reconstructed schedule/usage and core record result verified against the independent fixture oracle. Values are canonical UTF-8 byte sizes of the returned {records, snapshot} object, not heap measurements, browser storage usage, or IndexedDB transfer bytes. Full output includes history both in the record set and domain card arrays, just as the former live hydration path did. The scope output has only per-card summaries. Benchmark fixture intentionally lacks persisted daily usage, so legacy summary maps are retained for missing days. Zero-history case has a small metadata overhead.

| Terms / events per card | Total history events | Full returned bytes | Scoped returned bytes | Reduction |
| --- | ---: | ---: | ---: | ---: |
| 100 / 0 | 0 | 269532 | 279176 | -3.58% |
| 100 / 5 | 1000 | 817619 | 312264 | 61.81% |
| 1000 / 5 | 10000 | 8136062 | 3052407 | 62.48% |
| 1000 / 25 | 50000 | 30098838 | 4381691 | 85.44% |

For all cases, the live session retains **zero full history rows**; the largest startup page is 500 rows, not 50,000 rows. Per-card missing-day summaries can grow with distinct historical days. The compatibility pass still scans all event rows once on startup to preserve legacy inference, exact counts and corruption detection, so total history rows read remain O(history). Startup raw read volume has not been eliminated; this change targets retained payloads, reconstruction overhead and targeted subsequent commands. It adds one key read per review/undo, and indexed reads for removed cards during deletion, in exchange for not caching all events. Do not claim a speedup until native timings are evaluated.

The read benchmark now includes a **scoped-hydration** operation executing the actual production loader alongside the unchanged `full-hydration` and synthetic `library-scoped` operations. Previous reports remain historical baselines. F.7C.7D should compare native timings, read rows and output sizes (new benchmark includes metrics in its returned object; the table above excludes those diagnostics), and rerun transaction benchmarks with attention to the real scoped path.

## Verification and user checks

The prior full-projection regression suites continue to run explicitly in full compatibility mode, and the new scoped suite exercises production authority startup, bounded history pages, exact schedule/daily/eligibility parity, all four ratings and undo, duplicate ID checks, stale cursor/revision, metadata, reset, import/add, exact deletion counts and cascade, backup and no-op recovery, corruption and quota failure. Shared and native repository tests cover cursor isolation and missing-index corruption. No new UI controls.

Standard: npm test, npm run lint, npm run build, npm run check:architecture, npm run benchmark:test.
Native: npm run storage:indexeddb:test (64 contract + 27 native), npm run storage:library:test (152), npm run storage:review:test (60), npm run storage:recovery:test (64), npm run storage:migration:test (56).
Manual: save backup; reload current library, verify review count and order; compare a known reviewed card's schedule; review and undo; add/import a term; open deletion preview for a reviewed test term and verify review-record count, delete it and reload; ensure unaffected words/cards retain study progress; export a fresh portable backup.
