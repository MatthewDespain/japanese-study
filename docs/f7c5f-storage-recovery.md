# F.7C.5F — Transaction, recovery and persistence verification

Baseline: F.7C.5E accepted. No database schema/version change, scheduler change, new dependencies, or automatic migration. Existing activated databases remain active; retained legacy keys are never written. Practice remains unrestricted and does not record encounters.

## Recovery utility

Open the Vite development utility at the same origin as intended data: `/scripts/vocabulary-recovery.html`. It is linked from the backup page and storage activation/error screens. These development utilities are not yet deployed production routes.

1. Select a portable Vocabulary JSON backup (legacy or current IndexedDB export). The migration validator checks checksum, schema, references, normalization and record parity. Preview reports counts, changes, and mode. It does not write study records.
2. For replacement of an initialized database, download the generated pre-restore safety backup and reselect the exact file. It must match the reviewed checksum and capture every current record.
3. Close all other app tabs, confirm the origin, acknowledge replacement, and type RESTORE VOCABULARY. Revalidation checks the source, authority, retained legacy and expected revision again. An intervening write blocks replacement.
4. Replace only changed records in one compare-and-commit transaction covering entries, cards, review history, folders, memberships, daily usage and settings. All seven stores are then verified at the committed revision. No retry with a new ID or automatic rollback if outcome is uncertain. A no-op does not generate a new revision.
5. Reload website and run diagnostics. Keep both original and safety backups.

## Modes and failure handling

- **Replace:** active and healthy database; requires safety copy and explicit confirmation.
- **Recover missing:** active marker and genuinely empty, uninitialized Vocabulary scope; require valid retained legacy digest and explicit source backup. No destructive operation.
- **Fresh:** new origin with no authority, no legacy keys, and genuinely empty scope. Write a restoring journal marker before inserting records; publication of active authority follows successful exact readback. If interrupted, normal startup blocks. Select the exact same source file to resume; deterministic operation receipt prevents duplicate insertion after the commit but before publication.
- **Blocked:** pending legacy activation, malformed/inconsistent authority, unactivated legacy data, initialized database with no authority, retained legacy modification, corrupt/unreadable data, uninitialized scope containing orphan records. No silent fallback or destructive repair.
- **Emergency export:** explicitly export the readable verified database even when authority is broken, or download retained raw legacy bytes (may be stale/invalid). Restore a verified backup at a separate clean origin rather than clearing the damaged one. If neither backup nor readable data exists this tool cannot reconstruct lost data.

Normal backup and diagnostics reject inconsistent or pending authority instead of labeling stale legacy bytes as current. Diagnostics now exposes stored review event and daily usage record counts. Recovery verification uses the existing repository contracts, record projection and migration verification helper. Legacy/IndexedDB backup format is unchanged. Only Vocabulary data within the local-user scope is replaced; other collections and UI preferences are excluded.

## Guarantees and limits

A successful repository transaction applies all mutations or none, including revision and receipt. Authority is a separate localStorage marker; the fresh-restore journal handles the cross-storage publication boundary. Web Locks serialize updated startup and recovery utilities, not legacy tabs or arbitrary storage writers. Close other tabs; CAS rejects stale revision writes from updated tabs. Do not clear browser storage, delete markers, or revert code to solve recovery failures. No-op restores preserve revision and do not invalidate other sessions. SHA-256 detects corruption, not authenticity or malicious modification. Browser eviction/hardware errors remain possible; retain independent backups. Full restore preview and validation intentionally uses full verified snapshots and memory; hosted-database transfer and large streaming imports are deferred.

## Verification

Run npm test (56 suites, 1692 assertions including 59 recovery assertions), npm run lint, npm run build, npm run check:architecture, npm run benchmark:test. Native test: npm run storage:recovery:test; expected ALL RECOVERY REPOSITORY CHECKS PASSED; 59 passed, 0 failed. The page uses randomly named temporary databases with simulated legacy storage, and deletes only its own fixtures. It exercises real IndexedDB transactions, same test logic as memory runner. Native browser not available in implementation container; run locally.

On normal website origin, back up current database via /scripts/vocabulary-backup.html, verify and rehearse it, run await runVocabularyDiagnostics() in Vocabulary and confirm backend indexeddb, healthy true. Do not restore over real data just to test. Optional UI test: start a separate Vite server on a previously unused port e.g. npm run dev -- --port 5179 --strictPort; navigate to http://localhost:5179/scripts/vocabulary-recovery.html. Check fresh mode; restore a disposable fixture (e.g. backup exported from another isolated origin), verify via normal application and diagnostics on that same port. Add a disposable word/rating; restore the prior backup following safety steps, then verify reloaded counts and history. Stop server afterward; do not clear production storage. Ports/hostnames are separate origins; always check the displayed origin. Keep all backups outside tracked source.

Next stage: final storage acceptance/review of architecture and local verification results before moving on.
