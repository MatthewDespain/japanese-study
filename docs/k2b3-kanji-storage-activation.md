# K.2B.3 — Shared Folder Integration & Storage Activation

## Authority and data safety

Kanji now opens the existing collection through the lazily loaded Kanji route.
The app supplies the same active Vocabulary authority marker, retained legacy
backup verification, and Web Locks name already used for collection recovery.
The connection requires database version 2 and the shared-folder authority
record; it refuses to create, migrate or fence a database. Opening and closing
the page does not write any records, set a new authority marker, or initialize
an empty Kanji scope. No database version change or separate activation utility
is necessary on an already activated origin.

The structured Kanji repository remains responsible for entry/card/settings
transactions. A first meaningful creation initializes Kanji settings and two
independent recall cards per entry. The connection checks authority before
and after logical reads/preparations and before writes under the shared lock.
Repository revisions protect against stale content and hierarchy operations.
An acknowledged commit is not masked by a later authority error; subsequent
reads recheck authority. The route disposes of its connection when unmounted,
including when an asynchronous opening resolves late.

## Shared folders

The shared module hierarchy facade is now used by Grammar and Kanji. Their
content services remain module-scoped. USF Modern Japanese and Custom Content
use the same hierarchy and IDs for all three modules. One explicit academic
lesson and multiple custom memberships are allowed for Kanji. The Custom
Content root fallback remains derived, not a redundant stored membership.
Kanji-only folder counts and entries are calculated by shared projection.
Hierarchy creation, rename and move modify shared folder records; deletion
previews count affected distinct entries in all three modules (including
descendants) and transactionally remove only the folder records and memberships.
Entries, cards, review history and settings are retained. No foreign module
content is edited by Kanji.

## Backup/recovery

The temporary K.2B.2 prohibition on live Kanji restore has been removed.
Export, preview and execute use the same collection authority guard; restoration
still requires exact verified source and safety backup, revisions and explicit
confirmation. V1 files can be verified or rehearsed, but cannot restore over an
initialized Kanji scope (even if it is empty). V2 explicitly describes all
modules and can replace them, including clearing Kanji. Recovery is destructive
when explicitly confirmed; retain private backups. No live restore is necessary
to activate Kanji.

## Scope boundary

The Kanji page opens storage and shows a ready/empty status or an error. This is
not yet the Kanji Library UI; no entry/folder editing controls or practice and
review sessions have been added. A new visit/reload reads the current snapshot;
the placeholder does not subscribe to cross-tab changes. The full library will
reuse shared folder selection, expansion and management components later.

## Verification

- npm test: 92/92 suites, 3291/3291 assertions (22 new activation checks)
- npm run lint; npm run build; npm run check:architecture; npm run benchmark:test
- npm run bundle:audit: independently lazy routes, on-demand Excel and
  Vocabulary authority, no output JS/CSS chunk over 500 kB.
- npm run storage:kanji:test: expected 65 repository + 22 activation checks
  (87 total). Synthetic isolated databases only.
- npm run storage:collection:test: expected 92 checks.
- npm run storage:grammar:test and npm run storage:indexeddb:test: regression
  checks for reused hierarchy and transaction contracts.

Native browser tests must be run on the user's machine: the execution host
has no working Chromium binary. The Node contract and all build checks passed.

Manual: after backing up, restart dev server on the same origin. Open Vocabulary
and Grammar, verify existing entries and shared folders, then open Kanji.
Expect "No kanji added yet." and "Shared storage is ready." (or the stored count
if a V2 backup previously supplied entries). Return to Vocabulary/Grammar and
verify data unchanged. Reload Kanji and verify it still opens. Export and
rehearse a V2 backup without restoring over the real collection.
