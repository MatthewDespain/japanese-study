# Current data management — Vocabulary

This guide supersedes the legacy localStorage-only instructions in vocabulary-migration.md for activated installations. It describes the F.7C accepted IndexedDB architecture.

## Authority and origin

The current live store is IndexedDB, with a separate localStorage authority/activation marker and retained raw legacy data. UI preferences remain local. The storage gate checks authority and verified records before mounting Vocabulary. There is no automatic fallback to stale localStorage if the active database is unavailable. Use the same browser/profile/origin, including hostname and port. Browser data can be lost through eviction, clearing, corruption or device failure; Git is not a backup of browser study data.

## Existing installations

1. Before switching versions, close other study tabs and finish pending edits. Open the development backup utility at `/scripts/vocabulary-backup.html` on the current origin.
2. Download the verified portable JSON backup and retain it outside Git. If activation has not happened yet, follow the storage gate: save a fresh legacy backup, then explicitly activate IndexedDB. Follow the migration verification instructions in [F.7C.5D](f7c5d-library-storage-integration.md). Do not activate over unrelated/uncertain data.
3. After activation, reload and compare known word/card counts, assignments and reviewed card schedules; run `await runVocabularyDiagnostics()` on the development app. Check `backend: 'indexeddb'` and `healthy: true`.
4. For already activated installations, normal upgrades should continue using the existing active database, not rerun migration. Do not remove markers, rewrite legacy keys or clear the database.

## Verified export and restore

The development utilities are not production routes. Open them through the local Vite development server at the correct origin. The backup utility exports the complete verified authoritative data, including history and daily usage, using the portable format. Legacy raw copies may be stale. A scoped live card with an empty history array is unloaded, not a history-free card; never export it directly.

For migration to a different browser/origin or recovery, use `/scripts/vocabulary-recovery.html` on the destination and select a verified portable backup. Prefer a clean origin. Preview is read-only; verify counts, origin and mode. Replacing initialized data requires the generated pre-restore safety backup, reselection, explicit acknowledgment and typing RESTORE VOCABULARY. Close other tabs, keep all safety copies, and verify the exact result after reload. A conflict or uncertain outcome must be investigated rather than blindly retried or forced. No automatic merge of independent libraries is implied.

See [recovery details](f7c5f-storage-recovery.md) for fresh, replace, missing, blocked and emergency-export states. If authority is inconsistent, retain original data, use available emergency exports and recover on a clean origin; do not clear browser storage or downgrade to an old writer. No utility can reconstruct data absent from all readable stores and backups.

## Verification and future hosting

The migration and recovery tests use disposable isolated databases; never restore over personal data simply to test the workflow. Verify the active backend, structural health, counts and a known schedule. Do not check private backup files into Git. A checksum detects accidental changes, not authenticity. Current scope IDs are logical partitions, not authentication credentials. Before hosting, implement server-side authenticated ownership, atomic validated domain commands, idempotency and revision checks; verify complete round-trip parity of IDs, chronology, schedules, daily usage and metadata. No synchronization or hosted storage exists at this checkpoint.
