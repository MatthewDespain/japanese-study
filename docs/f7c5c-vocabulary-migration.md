# F.7C.5C — Legacy Data Migration and Backup

## Scope and safety

Baseline: F.7C.5B. Implement portable raw backup, validation, conversion, atomic staging, complete readback verification and a disposable browser rehearsal. Do not change production hooks, localStorage keys, or the active database; do not automatically restore/overwrite existing data. No dependencies added. Normal website still uses localStorage. This milestone intentionally does not publish a cutover marker or turn on IndexedDB for live study. Production cutover, writer fencing, and current-record backup/restore after cutover are later integration/recovery gates.

## Backup format

Shared `src/shared/storage/migration/legacyBackup.ts` works with a read-only Storage interface. A version 1 JSON envelope contains format, version, feature, createdAt (exact timestamp), ordered key/value list and SHA-256. The raw strings (including whitespace/old versions) are stored verbatim; missing keys are null rather than empty strings. The digest is canonical JSON of the envelope excluding the digest. Detects accidental modification, not authenticity/signature; don't trust arbitrary external backup files. Raw backup can be exported even when the data cannot be migrated. Vocabulary backup only includes japanese-study-vocab-v1 and japanese-study-folders-v1, not preferences or other features.

Capture reads both keys and compares a second time before hashing and again after hashing. This detects source changes across reads/checksum but is not a cross-tab lock (e.g. ABA or incompatible old tab). Close other study tabs and pause editing for export. Authoritative migration must fence legacy writers and recheck exact raw snapshot before cutover; never use this read-only check alone as atomic fencing.

## Conversion policy

Feature module `vocabularyMigration.ts` verifies backup version/digest and exact key names first. Validate raw object/array shape, known fields, IDs, timestamps, schedule/counter fields (existing scheduler validator), history via v1 compact codec, flag/suspension/reset metadata via existing decoder, daily limits/use, references/directions and folder topology via existing diagnostic checks. Reject duplicate IDs/events, missing/excess cards, orphaned membership, invalid schedule, unexpected fields or corrupt JSON. Preserve lifetime counters as stored (do not reconcile them against history). Detect if folder normalization would drop a membership or reparent a broken hierarchy; stop instead of silently repairing it. Normalizations allowed: existing version 1–3 decoders, legacy furigana/POS/empty lesson handling, legacy root 'main' or null -> root:custom. Report each changed field/legacy schema; obsolete unit/chapter values are retained only in the exact raw backup and not invented as new academic assignments. Invalid nonempty lesson or invalid academic assignment blocks migration.

| Old source | Destination |
| --- | --- |
| words[] | entries, exact ID + position |
| cards[] | cards, exact ID + position, wordId -> entryId, history removed |
| card.history[] | reviewHistory, event ID/cardId/sequence, original timestamps, intervals and optional stage/scheduler fields |
| folders[] | folders, exact ID + position |
| memberships[] | folderMemberships, tuple identity, entryId/folderId + position |
| reviewDays | dailyUsage, exact local date keys and counters |
| dailyLimits | settings, optional as before; reviewDaysPresent preserves absent vs empty map |

All modern record contents reconstruct to normalized original; compare canonical normalized projections before accepting plan. No scheduling state materialization, recalculation, history truncation, date/time conversion or extra timing metrics. Legacy cards without scheduling metadata still require historical inference when integrated later. Review usage fallback for missing days must preserve existing semantics. Stable positions and sequence reproduce original array ordering including equal timestamps and reverse lexical IDs.

## Stage and verify

`stageVocabularyMigration.ts` prepares from verified backup, uses a reserved migration-rehearsal:<source digest> collection (never active collection) and deterministic operation ID, checks all seven stores empty when scope revision is null, and inserts all records in one atomic commit at expected null revision (including singleton settings for empty datasets). Retry same backup on same isolated repository returns original receipt, foreign initialized scope rejected, no overwrite. Single transaction is appropriate for legacy browser-local snapshots, not an unbounded hosted import. Stores verified individually, keyset pages of 500 pinned to committed revision; compare canonical entire record content by ID, exact count, no extras/duplicates/missing records and cursor progress. Positions and sequences are checked as record fields. If any record/reader differs, reject verification even when counts match; source untouched. Atomic insert failures cannot report success; verification failure does not publish a collection.

`rehearseVocabularyMigration` opens a unique random japanese-study-f7c5c-rehearsal-* database, stages and verifies each record, closes and deletes only that allocated DB after success or failure. Cleanup failure is reported with temp DB name; no production delete API. Rehearsals from actual selected local backup are explicit button actions. No upload/network calls by these utilities. Checksum is calculated locally. No production IDB activation or active import; source can change after export (rehearsal still pertains to the checked backup), so repeat export immediately before eventual cutover.

## Local verification and backup procedure

Standard commands:
npm test (53 suites, 1533 assertions; 56 new, 1477 earlier)
npm run lint
npm run build
npm run check:architecture (137 shared files)
npm run benchmark:test (6 checks)

Browser gates:
- npm run storage:indexeddb:test (prior F7C.5B, 62 contract + 25 native assertions; required if not yet verified).
- npm run storage:migration:test (dedicated localhost port 5175, scripts/migration-test.html; expects ALL MIGRATION CHECKS PASSED, 7 passed, 0 failed). Synthetic native fixtures: modern, v1/v2, 501 review paginated readback, empty, tampered checksum, no original fixture change. These use disposable DB names only.
- To export and rehearse actual data, start the normal website with npm run dev. Determine exact scheme/host/port used for the study app. Close other study tabs and pause edits. Open /scripts/vocabulary-backup.html on that same origin (typically http://localhost:5173/scripts/vocabulary-backup.html, NOT the isolated test port or 127.0.0.1 if normal website uses localhost).
- Click Prepare backup, check both key sizes (if both absent, verify origin), click Download JSON backup, keep file securely outside project source. Choose downloaded file, click Verify backup and prepare migration, check reported counts and normalizations, then Run isolated IndexedDB rehearsal. Expect MIGRATION REHEARSAL VERIFIED — temporary database deleted; legacy data unchanged. Normal Vocabulary remains on localStorage. Return to regular app, runVocabularyDiagnostics() and smoke test. No backup file needs to be uploaded to ChatGPT; send only counts/status if desired.
- If any check fails, stop before cutover and retain original file/source. No active restore is attempted in this milestone.

Container checks: standard regression / strict TypeScript / lint / build / architecture / benchmark runner. Native browser executable unavailable in this workspace (prior browser service could not access workspace local dev server); native 7 checks and personal-data rehearsal are not claimed passed here. User local native verification required, as well as any outstanding B browser gate.

Next F.7C.5D: Library integration using qualified migration result, writer fencing / authority marker and rollback planning before live transition. F.7C.5E: Review persistence integration, F.7C.5F: transaction/recovery checks. No stale localStorage fallback after database receives real writes; current database export/restore required before rollback after cutover.
