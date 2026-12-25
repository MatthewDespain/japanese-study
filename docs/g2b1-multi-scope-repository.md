# G.2B.1 — Shared multi-scope repository contracts

## Scope

Adds an opt-in MultiScopeStudyRepository port extending AsyncStudyRepository and implements it in the existing native IndexedDB adapter and test-only memory adapter. The single-scope read/commit method signatures, record stores, indexes, database name/version, history codec and existing Vocabulary callers remain unchanged. No migration, application storage authority, folder service or live UI changes are introduced.

## Commit semantics

A MultiScopeRepositoryCommit carries one collectionId, an operationId and at least two unique participants (feature, expectedRevision, mutations). Every participant belongs to that same collection. A participant with an empty mutation array is a read dependency: verify the revision, but do not initialize or change it. At least one participant must write. A participant cannot override the collection. The operation commits in one native readwrite transaction spanning only the required stores plus revisions and receipts. Validate the request and encode records before opening the transaction; SHA-256 hash canonical JSON before any IndexedDB transaction work. All expected revisions are checked before the first write. Insert requires absence; replace/delete require existence. Duplicate targets within a participant are forbidden; identical IDs in different scopes are allowed. On success advance mutated scope revisions and return a revision vector in participant order (guard-only revisions can be null). No partial publication or receipt on abort.

Cross-scope referential validation is a domain command responsibility. A folder service will read and validate relevant entry/folder/membership references against pinned revisions, then include those revisions as participants. The new primitive makes the check and write atomic; it does not by itself enforce a foreign-key schema or provide an application-wide read snapshot. Do not use it as a public remote mutation API. Server authorization and domain validation must precede a hosted transaction.

## Replay and isolation

Multi-scope receipts use the existing _receipts store under [collectionId, '@repository:multi-scope', operationId]. That feature identifier is reserved and rejected by ordinary scope validation; no data records or revision row are stored there. Single-scope receipt namespaces are unchanged; the same operation ID may be used in a single-scope transaction and in a multi-scope transaction. Receipt content is a SHA-256 digest and original revision vector, not the entire plan. Identical retries (canonical object order, array order preserved) return the historical vector before comparing revisions. A different plan reusing the ID fails. Retry an unknown outcome with the identical request and operation ID; never use the returned historical vector as proof of latest state. On a known abort there is no receipt, and the caller may build a fresh validated plan.

No physical schema upgrade is needed. Production callers continue using single-scope commits. The future folder migration must coordinate authority fencing for outdated clients independently; this stage does not activate migration or enable old/new mixed live writes.

## Tests and acceptance

- npm test: 65/65 suites, 2058 assertions (46 new multi-scope tests).
- npm run lint, npm run build, npm run check:architecture (143 shared TS/TSX files), npm run benchmark:test (6/6) passed.
- npm run storage:indexeddb:test now includes the 64 existing contract assertions, the 46 multi-scope assertions (using two native connections) and 28 native-specific assertions, including durable multi-scope replay after reopening. Expected ALL INDEXEDDB CHECKS PASSED. The runner uses randomly named disposable test databases; it does not access personal Vocabulary data. Native tests were not executed in the preparation environment, where the Chromium wrapper has no installed executable. Owner browser acceptance is required.
- In normal Vocabulary, verify Library, folder assignments, Practice and Review still work. No migration or activation is required.

Next: G.2B.2 — Shared Folder Repository, implementing topology and domain-level reference validation above the new multi-scope port.
