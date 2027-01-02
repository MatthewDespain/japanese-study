# S.2E — Backup, Recovery & Foundation Acceptance

## Scope

Completes the local settings foundation, without introducing authentication,
hosted storage, a new scheduling algorithm, or the editable settings sections.
The existing application and study database schemas are unchanged.

## Collection backup V3

The development-only Collection Backup & Recovery utility now uses
`fullCollectionBackup.ts` above the existing V1/V2 study backup implementation.
The envelope contains format, version 3, createdAt, four study scopes,
settings, and a SHA-256 checksum over the complete logical payload.
The user-settings documents are canonical versioned envelopes for the stable
local owner: profile, user, device, session. Profile and user are required;
device/session may be omitted (explicit null) to make the backup portable.
Device/session include view preferences (e.g. folder width, filters, tabs,
pagination, scroll and practice preferences), not active study sessions.

Existing V1/V2 backups remain readable and rehearseable. Their restore
preserves all destination settings; V1 still cannot erase initialized Kanji.
A portable V3 preserves omitted layers, while a complete V3 replaces all
four. All safety backups are complete V3 regardless of selected source.
Study authority/provenance remains destination-owned, and no operation
receipts, revisions, pending browser journals, or auth credentials are
transferred. Shared academic content is currently represented by existing
study/folder records; the future hosted shared curriculum model is separate.

## Recovery guarantees and limits

- Validation includes checksum, study graph invariants, known format
  versions, canonical settings values and matching owner. SHA-256 detects
  accidental corruption, not an adversarially modified and resealed file.
- Snapshot capture verifies unchanged settings revisions around the
  existing revision-fenced study capture. Restoring requires a fresh preview,
  exact reselected safety backup, and explicit confirmation.
- Study replacement is atomic across study scopes; restoring settings
  uses one transaction for all included documents, revision guards,
  recovery epoch and operation receipt. Ordinary profile changes still
  protect creation date and monotonic update time; explicit recovery can
  restore the backed-up timestamps.
- The two databases cannot participate in a single IndexedDB transaction.
  Study is verified first, then settings are restored and read back.
  A failure in the second step is explicitly reported as a partial restore,
  not success. Retain the original safety file; inspect the collection and
  prepare a fresh preview of the original source or original safety file.
  No implicit rollback or blind retry after unknown outcomes. Exact
  operations may be replayed after a lost receipt.
- An app-lifetime shared Web Lock excludes live backup/recovery while a
  normal study tab is open. Close all other tabs before using the utility;
  navigate directly to it on the same origin. Returning to a cached
  document forces a reload. The epoch invalidates stale preference
  journals after V3 restoration.
- Rehearsal reproduces the source checksum in randomly named, disposable
  IndexedDB databases, then deletes them. It never targets live data.
- Backup files contain personal study and profile data. Store privately,
  outside Git. The tool is not a public account export service; no remote
  authentication or cross-account authorization is implied by local IDs.

## Acceptance checklist

Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit. Native browser checks:
npm run storage:collection:test, npm run storage:settings:test,
npm run storage:preferences:test, npm run storage:settings-backup:test.
Stop each test server after the result.

Open the normal dev website once to initialize S.2D preferences. Go to
Settings > Collection Backup & Recovery on the same origin and close all
other study tabs. Prepare, download, verify and rehearse a complete V3
backup; repeat with the include-device/view checkbox unchecked if desired.
Check the profile/user documents and optional device/session layers.
Return to the website and verify libraries, current progress and retained
preferences are intact. Actual destructive restoration is not required for
acceptance on a live collection.

Local automated acceptance: 118 suites / 4,445 assertions, including 34
new assertions on backup and recovery. Native test uses synthetic databases
and checks cleanup and Web Lock behavior. Native browser execution requires
a functioning local browser; it remains a user-side acceptance check.

## Foundation status

S.2A domain/defaults/validation; S.2B stable local profile and ownership;
S.2C versioned asynchronous settings storage; S.2D existing preference
migration and live integration; S.2E full backup, verification, rehearsal
and guarded recovery. All infrastructure remains separated from features
and replaceable for future hosted accounts. User-facing settings sections
are the next development stage.

### S.2E.1 — Stored vocabulary compatibility fix

Collection validation previously compared the legacy-migrated vocabulary
projection verbatim. Older IndexedDB entries can contain former POS labels
or the prior category ordering, so the legacy decoder's canonicalization
could block an otherwise valid backup. Only the temporary comparison copy
now canonicalizes the stored POS string as the legacy decoder already does.
The original entry remains unchanged in both export and restore; no database
migration, write, or bulk word edit is performed. Non-string or missing POS
and unrelated changes remain rejected. If another field causes a mismatch,
the error reports the store, record ID and differing field names.

Five additional regression assertions cover exact V2/V3 exports,
read-only capture, invalid/missing POS and unrelated-field validation.
The existing roundtrip, rehearsal and restore tests now exercise a
historical POS value. Expected: 118 suites, 4,450 assertions; native
settings-backup tests expect 39 checks.
