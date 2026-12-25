# G.2B.4 — Shared folder storage integration and activation

## Explicit acceptance gate

Installing this patch does not automatically transfer data. The v1 Vocabulary application continues operating on its existing private hierarchy until the user opens /scripts/shared-folder-migration.html on the same origin, downloads a fresh exact backup, reselects and rehearses it, enters ACTIVATE SHARED FOLDERS, and clicks Activate shared folders. Close other study tabs before downloading the backup and keep them closed until activation completes. The saved backup and source revision are verified before and after the fence.

## Version-only fence and durable authority

Default repository opens now open the current version without requesting a change; a new database still starts at v1. Both v1 and v2 have exactly the same object stores, primary keys, indexes and compact history encoding. An explicit existing-only fence open requests v2, validates the existing schema inside the upgrade transaction, and makes no physical record/schema changes. Existing adapter connections close on versionchange. Old shipped clients explicitly requesting v1 receive VersionError when attempting to reopen a v2 database. A blocked upgrade aborts rather than continuing later. Unknown future versions are rejected. Do not downgrade the application after activation.

After fencing, one atomic multi-scope transaction deletes private folder records, inserts identical shared folder records, and inserts a durable shared-folder authority marker in the folders scope settings store (including source digest). The Vocabulary revision and uninitialized Grammar/Kanji scopes are guards. The marker also exists for folderless libraries. No old localStorage authority marker or frozen legacy bytes are changed. The original backup is tied to a revision and checksum; no automatic repair, stale migration, or silent overwrite. If a response is lost after commit, a retry with the same backup recognizes the active marker and verifies exact logical record parity. If data has changed since activation, no new write is attempted. A v2 database without the shared authority marker cannot launch Vocabulary; use the utility to resume activation with a fresh backup. An interrupted version fence does not transfer any rows. Once fenced, do not try to downgrade to v1.

## Live application integration

The compatibility adapter presents Vocabulary with its existing snapshot and logical repository API while routing folder records to the canonical folders scope. Entries, memberships, card records, history, usage and settings remain Vocabulary-owned. A composite revision pins both physical scopes; commits split folder and nonfolder mutations and guard each scope in a single transaction. The returned composite receipt is replay-safe. Folder creation, editing, moving, assignment, deletion, entry creation/deletion, review, undo, scoped hydration, and lazy history reads retain their existing behavior. No history expansion is introduced in steady-state writes. Canonical shared tree validation occurs on shared startup and changed folder drafts. Grammar/Kanji can use the shared hierarchy and independent scopes in later stages.

Vocabulary's existing delete confirmation only counts Vocabulary entries; therefore destructive folder deletion requires uninitialized Grammar and Kanji scopes. Once another module is initialized, the operation fails atomically until a cross-module confirmation is wired to the G.2B.2 shared deletion service. No other module's membership may be silently deleted. Normal folder rename/move preserves IDs.

## Recovery

- If activation is blocked before transfer: leave the database intact, close old connections, export/reselect/rehearse a fresh backup, retry.
- If activation succeeded but the response was lost: reselect the original file, rehearse, confirm again; the marker/record verification recognizes an already committed activation. Do not replay a different backup over active data.
- If data already changed after successful activation: open the website normally, or use read-only current Vocabulary backup. Never overwrite more recent records with the source backup automatically.
- Current and emergency portable exports read the shared projection after activation. The F.7 in-place portable recovery utility continues to work while Grammar and Kanji remain uninitialized, verifying the canonical restored tree and guarding those scopes at commit. Once another module is initialized, Vocabulary-only replacement of shared folders is blocked; recover on a separate clean origin instead. No version downgrade or live inverse migration is exposed.
- The activation utility can convert a verified exact-record pre-activation backup into the existing portable Vocabulary format for recovery on a clean origin (logical ordering preserved; sparse labels not represented in the portable format). Keep the original exact backup and portable exports. If the underlying database is lost, do not treat the frozen legacy keys as the latest data; use a verified backup. Module-wide hosted/full collection recovery remains a later integration task when those modules exist.

## Verification

- npm test: 68 suites, 2185 assertions, including 40 new activation/adapter assertions.
- npm run lint; npm run build; npm run check:architecture; npm run benchmark:test.
- npm run storage:indexeddb:test: existing 200 assertions; future-version rejection now probes v3.
- npm run storage:migration:test: 7 legacy + 28 shared-folder rehearsal + 44 activation/fence checks, total 79. These use randomly named disposable native IndexedDB databases. Native browser acceptance is required.
- Before real activation, save a fresh backup. Follow the utility steps. Expected SHARED FOLDER ACTIVATION VERIFIED with activated true, recordParity true, folder count, replayed false for a first attempt. Reload the normal website, verify entries, folder selections, nested folder operations, Practice, Review, Undo and current backup; reload again. Do not test destructive restore on personal data just to satisfy acceptance. No real backup needs to be sent to ChatGPT.

The codebase patch is cumulative from G.2A. The physical test database version remains 1 by default; only explicit activation upgrades an existing database to version 2.
