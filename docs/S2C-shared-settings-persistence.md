# S.2C — Shared Settings Persistence

## Scope and storage decisions

S.2B is the accepted base. The live Settings route now lazily initializes and
hydrates the active local profile and account settings. It does not apply new
defaults to study pages or migrate old preferences yet. No new controls are
introduced; the existing Settings placeholder and data-source credits remain.
Loading errors are visible in the Preferences section with a retry action.

The new IndexedDB database is `japanese-study-user-settings` at version 1,
separate from `japanese-study-records`. This isolates low-volume settings
revisions and avoids an upgrade, fence change, data rewrite, or history
transaction in the established study database.

- `documents`: compound key [userId, kind]; document, revision and scope.
- `operations`: compound key [userId, kind, operationId]; request SHA-256
  digest and committed revision. No full copy of old settings in receipts.
- Document kinds: profile, user (account defaults), device (browser-local
  overrides), session (remembered browser view state). The last two are
  optional and are not initialized or integrated with legacy preferences yet.
  These are local browser layers, not user-synchronized account settings.
- Each document has its own revision. Daily limits remain authoritative in
  each study module and are not duplicated here.

## Code and contracts

- `settingsRepository.ts`: asynchronous typed read/commit contract by user
  and settings layer.
- Existing `shared/profile/repository/profileRepository.ts`: asynchronous
  profile read/commit contract.
- `documentTransactions.ts`: shared document validation, owner checks,
  revision and operation replay protocol.
- `userDocumentPorts.ts`: typed profile and settings interfaces over the
  common document transaction mechanism.
- `indexedDbSettingsRepository.ts`: native schema/open/lifetime adapter,
  reuse of existing strict IndexedDB transaction helper; local-profile-only
  production entry point.
- `initializeSettings.ts`: read all layers before initialization; create
  only absent account/profile documents using null revision. A simultaneous
  initialization conflict is resolved by reading the winner. Initialization
  is independent per document rather than a cross-document transaction;
  a partial successful initialization can safely resume on next open.
- `usePersistedSettings.ts`: lazy route hydration with retry and connection
  cleanup, including Strict Mode/unmount handling.

## Safety and concurrency

Unknown versions, malformed envelopes/revisions, wrong owners, corrupted
receipts, stale revisions and invalid writes fail explicitly. Known-version
preference fields normalize on read according to S.2A; reads do not rewrite
records. An explicit write must contain a canonical validated document. The
profile creation timestamp is immutable and updates cannot move backwards.
The document and operation receipt commit in the same strict transaction,
with replay checked before revision conflicts. Retrying an identical accepted
operation ID returns its original receipt without applying changes again.
Different requests using the same operation ID fail. Request values are
normalized and captured before digesting; transaction work only waits on
IndexedDB requests. Connections close on version changes and on route exit.

This is logical owner isolation, not authentication. The live opener rejects
foreign or authenticated profiles until server-authorized account storage
exists. The backend must enforce authorization and derive owner identity.
The current provider is fixed to the existing local user; no account
switching is exposed.

## Regression instructions

Run npm test (116 suites, 4371 assertions, 51 new), npm run lint, npm run build,
npm run check:architecture, npm run benchmark:test, npm run bundle:audit.
Run npm run storage:settings:test separately. It serves a browser rehearsal
on port 5197 and expects 48 assertions and deletion of the randomly named
temporary database. Tests exercise revisions, idempotent replay, independent
layers and users, conflict races, data durability, corruption and closure.
The memory suite also exercises simulated transaction rollback and concurrent
default initialization. The browser rehearsal does not open the live settings
database or any study database.

On the live site, visit Settings, then reload. The browser Application >
IndexedDB panel should contain japanese-study-user-settings / documents,
with two rows for local-user (profile and user). Revisions should remain
the same after reload. The operations store should likewise not grow on
repeated visits. Check existing study features and legacy preferences still
behave as before.

## Deferred scope

S.2D integrates existing browser preferences and their ownership scopes.
S.2E extends backup/recovery to include settings and performs acceptance;
Collection Backup V2 still covers study collections only and does not export
this new database. No migration, settings edit UI, scheduling changes,
cross-tab reactive UI synchronization, hosted auth, shared curriculum
provisioning or operation receipt retention policy is introduced here.
