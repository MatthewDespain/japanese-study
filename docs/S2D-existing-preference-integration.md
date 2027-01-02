# S.2D — Existing Preference Integration & Migration

## Scope

S.2C is the accepted base. Application startup now hydrates the fixed local
profile and the device/session preference documents before mounting modules.
The sidebar and application shell remain visible during this short hydration.
No study database schema, card scheduling, review history, memberships,
curriculum or stored entries are changed. No new Settings controls are added.

The existing UI hooks use a synchronous compatibility-shaped port over the
hydrated typed documents. UI updates remain immediate. Existing legacy keys
are read only during first migration, and kept intact afterwards as a
pre-migration recovery snapshot; they are no longer updated by the live site.
Standalone component tests without the app bootstrap can use their isolated
browser storage as before.

## Scope mapping

| Existing preference | New document field |
| --- | --- |
| Shared folder pane width | device.appearance.folderWidth |
| Shared Flagged only | session.folders.flaggedOnly |
| Expanded folders (v2, with v1 fallback) | session.folders.expandedIds |
| Checked folders and navigated folder | session.folders.selectedIds, navigatedFolder |
| Module text size and entries per page | device.library[module] |
| Module query, categories, sort | session.library[module] |
| Module page, scroll and active tab | session.library[module] |
| Module Practice format, recall and reading visibility | session.practice[module] |

The previous selection store was in-memory only, so there is no historical
checked-folder value to import after a reload. The new store persists future
changes, including null (all folders) versus [] (no folders) and navigated
folder. Actual nodes filter nonexistent IDs at use time. Explicit empty
expansion overrides the older expansion v1 key. Legacy part-of-speech aliases
are normalized via the shared taxonomy, while retired generic categories
are not reintroduced. Invalid stored values use the existing normalizers.
Session pagination's page-size fallback is used only when no valid persistent
size is present. Existing saved recall direction is preserved in Typed Answer;
the effective Japanese-only behavior remains unchanged.

Previously page/scroll were physical-browser-tab sessionStorage preferences.
They now hydrate from the browser-local, user-scoped session document and
can survive browser restart. Separate physical tabs can hold different
in-memory current views; later reloads read the most recently saved setting.
There is no real-time cross-tab view synchronization.

## Migration safety

Each missing device/session document is a durable one-time migration marker.
Existing documents, including empty overrides, win over legacy data. A
partially completed migration creates only the missing document on retry.
Revision conflicts during initialization read the winner. No old preference
key is deleted; unrelated study keys are never imported. Missing/blocked
legacy storage prevents first migration rather than silently marking defaults
as migrated. When settings loading fails, a warning is shown and the study
routes remain available with temporary in-memory preferences.

The v1 session document gains additive optional query/categories/navigatedFolder
fields. Older v1 documents remain valid; no IndexedDB version change is needed.
The account settings document is not mutated by the view-state migration.

## Live persistence

- preferenceMapping.ts: logical key allowlist, scope mapping, legacy
  normalizers, and reverse adapter for the existing UI hooks.
- preferenceMigration.ts: read-only source collection and one-time
  revision-protected document initialization.
- preferenceRuntime.ts: synchronous optimistic cache, 100 ms coalescing
  of unsent changes, serialized writes, bounded conflict retry and exact
  operation replay. A commit reads the latest document and applies queued
  control changes to it. Different control keys merge; same-control changes
  use the most recent successful write. Compound folder-pane changes may
  require two independent document commits.
- preferenceBridge.ts: one application-lifetime local identity runtime.
- PreferenceBootstrap.tsx: application hydration fence, global save errors
  and retry, pagehide flush.

The small pending-write journal is scoped by user and stored in sessionStorage,
which survives a same-tab reload. It holds only unsent view changes and the
exact in-flight operation request/coverage until the commit resolves. It is
not authoritative storage, contains no study data, and is removed after
success. A sudden close of the entire tab/browser before the debounced
transaction commits is not guaranteed to recover uncommitted changes;
if sessionStorage is blocked, reload recovery is unavailable. A failed write
is surfaced and the in-memory changes remain usable. Older localStorage
values are not dual-written, avoiding write amplification and divergence.

Future account switching must establish its own runtime/cache lifetime.
Account settings editing and applying the configurable retention toggles
will be part of the Settings feature work. Backup integration follows S.2E;
Collection Backup V2 does not yet include the preferences documents.

## Acceptance

- npm test: 117/117 suites, 4411 assertions, zero failures (40 new).
- npm run lint, npm run build, npm run check:architecture,
  npm run benchmark:test, npm run bundle:audit: passed.
- npm run storage:preferences:test: new isolated native browser rehearsal,
  expected 39 assertions with temporary database deletion. Uses synthetic
  storage and a randomly named database. Native browser verification must
  be completed on the user's machine.
- npm run storage:settings:test: unchanged S.2C rehearsal (48 assertions).

Manual: open the website on the same origin and browser as before; verify
existing preferences, set a new folder width/selection, text size, filter,
sort, page size, active tab and Practice recall/format, switch modules/tabs,
then reload. Inspect japanese-study-user-settings / documents; profile/user,
device/session should exist for local-user. Verify legacy storage keys are
unchanged, and reload no longer recopying legacy state. Verify library and
review progress remain unchanged. No user-visible reset or migration prompt
is expected on success.
