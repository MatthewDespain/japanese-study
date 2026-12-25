# G.2B.2 — Shared Folder Repository

## Scope and ownership

Adds an independent shared domain/service above the accepted multi-scope repository. One collection owns a canonical hierarchy under feature 'folders'. Built-in USF Modern Japanese course/lesson nodes and Custom Content are generated using the existing shared tree utility; only custom folder records are persisted. Each study feature (vocabulary, grammar, kanji) owns its entries and explicit folder membership records in its own scope. Entry IDs may coincide across features without linking the entries. No physical IndexedDB schema change, production migration, UI wiring, or authority switch occurs in this stage.

Vocabulary keeps its existing implicit academic assignments via an injected adapter (production adapter wiring deferred). Grammar and Kanji use explicit lesson memberships. Custom folders are shared, including existing custom folders nested beneath academic nodes. Course and root nodes are selection targets, while Custom Content root is also the derived fallback for entries with no effective assignment. Counts are unique within each subtree and module, not sums of overlapping memberships. Existing custom folders and study entries are not modified by installing this patch.

## Domain and repository

- sharedFolderDomain.ts validates canonical topology, stable ordering, protected IDs, parents, cycles, normalized sibling-name uniqueness, timestamps and membership references. Persisted invalid data is rejected rather than silently repaired.
- sharedFolderRepository.ts reads pinned revisions with paged reads and projects the selected module. It refuses a feature that still owns private folder records. This is a safeguard, not an activation or authority-fencing mechanism.
- prepareCreate, prepareRename and prepareMove validate protected nodes and destinations and produce a single-scope revision-checked commit. Custom folder moves retain IDs and memberships.
- prepareMemberships replaces explicit memberships for supplied entry IDs in one module, retaining stable record positions where possible. The shared hierarchy revision is included as a guard in the multi-scope commit; stale destinations cannot be committed.
- prepareDelete resolves the entire selected custom subtree and previews unique affected entry counts for each of the three study modules. It returns an exact plan guarded by all four scope revisions, including uninitialized modules. A caller can display the preview before submitting that plan. If any scope changes before confirmation, the caller must refresh the preview and obtain new confirmation. Only folder and membership records are deleted; entries, cards, schedules and history remain. Unassigned entries become accessible under Custom Content.

These are preparation methods, not auto-commit commands. Submit the returned single-scope plan with commit or multi-scope plan with commitAcrossScopes on the trusted repository; a null plan means no mutation needed. Preserve the identical plan for unknown-outcome retries; on known conflict, re-read and prepare again. The service does not authorize remote callers. A future hosted adapter must enforce trusted validation and authorization.

## Verification

- npm test: 66/66 suites, 2120 assertions passed (62 new shared-folder assertions).
- npm run lint; npm run build; npm run check:architecture (146 shared TS/TSX files); npm run benchmark:test (6/6): passed.
- npm run storage:indexeddb:test runs the 62 shared-folder assertions on a real IndexedDB repository in addition to existing contract (64), multi-scope (46), and native-only (28) assertions. Expected total 200, no failures, ALL INDEXEDDB CHECKS PASSED. Only disposable synthetic databases are accessed. Native browser execution remains owner acceptance.
- Verify normal Vocabulary Library, Practice and Review remain unchanged.

## Next

G.2B.3 — migration, backup and recovery rehearsal. G.2B.4 — integration/activation after migration acceptance. Do not activate shared folders or delete old records as part of G.2B.2. Migration must preserve existing IDs, ordering, content, memberships and review data; authority fencing is required before enabling shared-folder writes.
