# G.2B.3 — Shared folder migration, backup and recovery rehearsal

## Acceptance boundary

This stage does not activate shared folders, change the production schema, mutate live study data, alter localStorage authority, or change the Vocabulary UI. The live repository stays in its accepted F.7 architecture. Run the native synthetic checks and real-data rehearsal before proceeding to G.2B.4.

## Exact-record backup

Open the rehearsal utility on the SAME origin (scheme, host, port) as the existing website using the development server: /scripts/shared-folder-migration.html. Close other study tabs and avoid changes during export. Choose Download backup, keep that JSON file privately, then reselect that file and Run rehearsal. No real data needs to be uploaded to ChatGPT. This is a new exact logical-record backup (format japanese-study-shared-folder-source-v1), not the existing portable legacy recovery format. Keep existing F.7 portable backups too; do not import this new format into the older recovery utility.

Export requires active IndexedDB authority and verifies the frozen legacy source both before and after export. It checks the database name/version and opens existing-only (no database creation/upgrade if missing). It reads all seven Vocabulary stores with pinned revisions, verifies that future folder/Grammar/Kanji scopes remain uninitialized, validates the existing Vocabulary projection and the shared topology, and computes a SHA-256 checksum of the canonical payload. Exact records include stable position gaps, memberships, review event IDs and sequences, scheduler fields, daily usage and settings. The checksum detects accidental changes, not a signature or proof of authenticity. No IndexedDB physical receipt rows, authority markers or browser preferences are included; this is a logical data backup, not a browser profile image. The source revision records the captured point in time; re-export if data changes before future activation.

## Rehearsal

The selected JSON is copied/validated, checksum checked, and all records validated through the accepted Vocabulary migration rules and canonical shared folder rules. Invalid or conflicting hierarchy, membership or normalized records block the operation rather than auto-repairing. A random temporary native IndexedDB database is opened; the exact backup is restored to an isolated collection. The shared migration transaction deletes only private folder rows and inserts identical rows in the shared folders scope. Vocabulary memberships remain unchanged; implicit course/lesson assignments are supplied by the Vocabulary adapter. Grammar and Kanji revisions are guarded as uninitialized; an intervening write causes a conflict. A folderless library requires no move transaction.

The rehearsal verifies all seven stores in both owning scopes, effective assignments, shared tree/order, unique counts, and empty module projections. It verifies idempotent transaction replay and then rehearses the inverse transaction to restore the original private folder rows and remove the shared rows. Complete logical readback must match the backup. The inverse creates new revision/receipt metadata, so it is a record-level recovery rehearsal, not a physical database rollback. The temporary database is closed and deleted even after failure; cleanup failure is reported. No production restore or migration command is exposed in this stage.

## Checks

- npm test: 67 suites, 2145 assertions (25 new).
- npm run storage:migration:test: existing legacy checks (7) plus shared-folder migration checks (28) using disposable synthetic native IndexedDB; expected ALL MIGRATION CHECKS PASSED.
- npm run storage:indexeddb:test: unchanged 200 checks; existing-only option is also exercised by the migration test.
- npm run lint, npm run build, npm run check:architecture, npm run benchmark:test.
- Personal backup/rehearsal: expect ALL SHARED FOLDER REHEARSAL CHECKS PASSED, recordParity/folderParity/moduleIsolation/recoveryParity true; replay true when there are folders, not-needed otherwise. Verify counts and return to Vocabulary to check data unchanged. Keep backup privately for G.2B.4. Owner browser acceptance required.

G.2B.4 must explicitly implement authority fencing, activation, live adapters, and production recovery/rollback handling. Close outdated application tabs before any future cutover. The rehearsal alone is not permission to migrate live data. The exact-record backup must be refreshed if source revisions change before cutover.
