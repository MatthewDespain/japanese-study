# F.7C.5A — Shared Asynchronous Repository Contracts

## Scope and approved decisions

Baseline: F.7C.4B, with F.7C.4C architecture approved. IndexedDB is the first database; a hosted relational database will be considered after the website is complete. Keep the existing localStorage-backed production application active throughout this contract-only milestone. No data migration, database opening, browser writes, dependency changes, new UI or scheduler changes.

The user approved compact lossless encoding and selective removal of redundant information. Retain complete review history except for existing explicit Undo/deletion behavior. Do not add response-time or previous-due-date metrics. Ordinary Practice encounters continue to be ephemeral.

## Components

- `src/shared/storage/repository/contracts.ts`: feature-neutral, typed asynchronous persistence port; logical record types, store-specific read filters, scope/revision, transaction plan, receipt and errors.
- `src/shared/storage/repository/validation.ts`: validates store, scope, keys, bounded pages, continuation requirement, index filters, mutation targets, deterministic membership identity, logical positions and history sequence/timestamp. Rejects embedded history on cards. Not a complete domain validator or untrusted-input parser.
- `src/shared/storage/repository/tests/memoryRepository.ts`: isolated test-only reference adapter. It stages writes in maps and publishes only after all preconditions succeed. No production import. Not an IndexedDB durability, concurrency scheduling, performance or quota simulation.
- `src/shared/storage/repository/tests/repositoryContractTests.ts`: 62 assertions in reusable `verifyRepositoryContract` suite, plus an entry point for the reference adapter. Reuse on a fresh isolated IndexedDB database in F.7C.5B.
- `scripts/run-vocab-tests.mjs`: registers the async suite (runner already awaits async suites).

The synchronous `revisionedStore.ts`, Vocabulary/Folders adapters, and all feature hooks are unchanged. The new port is not a wrapper that serializes an entire collection.

## Logical record model

The scope is (collectionId, feature). Local collections are not authentication credentials; in a future hosted backend ownership must be server-enforced. Revisions, IDs and queries are independently scoped. The port is an internal trusted persistence boundary, not a client-controlled cloud mutation endpoint.

| Store | Logical key and data | Required read paths |
| --- | --- | --- |
| entries | Existing entry ID, stable position, feature-defined data | IDs, paginated scan |
| cards | Existing card ID, entryId, stable position, dueAt, metadata and feature-defined scheduler state; no embedded history | IDs, by entry, dueAt <= exact timestamp |
| reviewHistory | Existing event ID, cardId, timestamp, per-card sequence, rating/mode/intervals and legacy optional stage/scheduler fields | IDs, by card in sequence order, half-open timestamp range |
| folders | Existing custom folder ID, parentId, position and folder data | IDs, by parent |
| folderMemberships | Collision-free tuple key of entry ID and folder ID, stable position | IDs, by entry, by folder |
| dailyUsage | Existing local calendar day string, new/review counts | IDs, paginated scan |
| settings | Singleton 'study', existing optional daily limits | IDs, paginated scan |

All stores support bounded scan pages. Keys preserve the caller's order and omit missing records. All/equality pages use ID order; time/due/sequence queries use the index key, then ID. This is deterministic code-unit order, not Japanese display collation. Feature adapters use positions to reconstruct original array/folder/card order and preserve existing optimized selectors. New position and sequence fields are ordering metadata, not study metrics. Assign positions and per-card event sequences when preparing/migrating records; validate uniqueness where needed at the domain layer. Keep the existing IDs intact; a history event uses its existing ID plus associated card ID. Generic entry/card interfaces allow feature-specific fields without inventing Grammar/Kanji schemas.

## Contract semantics

- `read(scope, store, query, expectedRevision?)` returns records and revision from the same committed state. Reads across stores must match the same revision, or retry; first read can capture the revision, subsequent reads require it. A page cursor is bound to the original scope, store, filter and revision. Limit is 1–1000 per page, a provisional contract bound, not a browser capacity limit. Cursors do not imply stable snapshots across writes; stale continuations fail.
- `commit({scope, expectedRevision, operationId, mutations})` applies explicit insert/replace/delete changes. Insert requires absence; replace/delete require presence. Reject empty or duplicate-target batches. Feature-level true no-ops should skip the commit. No arbitrary callbacks or raw backend handles.
- Adapter must atomically check expected revision and preconditions, write all records, update revision and persist operation receipt in the same transaction. Resolve only on completed commit. A null revision means a never-initialized scope, not a resettable state after deletion. Revision strings are opaque and never reused.
- Retry an uncertain result using the same operation ID and exact same request. Replays must return original receipt before checking stale revision; different payloads with the same scoped ID must fail. The receipt identifies the revision of the original successful commit, not necessarily the current revision. Persist compact request digests/receipts (not copies of every large payload); define safe durable retention and unknown-outcome behavior before production. The reference adapter uses exact JSON request identity solely for conformance testing.
- Typed error codes: conflict, invalid-request, not-found, already-exists, operation-id-reused, unavailable, quota, corrupt, unknown-outcome. On conflict refresh and revalidate intent; never blind retry a new rating. Never update the UI or count success before the transaction commits.
- Domain commands remain feature-owned. They prepare allowed mutations from a consistent snapshot and validate references, eligibility, scheduler state, daily limits, duplicates, ownership and deletion/cascade policy. The scope-wide revision protects the validated snapshot from intervening commits; future hosted API must revalidate domain commands and authorization server-side. The generic port does not implement scheduler, automatic cascades, folder-cycle checks or authorization.

## Compact history policy (implementation deferred to F.7C.5B)

Expose readable domain fields via the port; store compact fields via a versioned codec at the backend boundary. Proposed stable numeric codes for rating: again=0, hard=1, good=2, easy=3; stage: new=0, learning=1, review=2, relearning=3. Scheduler identifier mapping must be versioned and preserve unknown/legacy values or fail explicitly; never silently reinterpret them. A scheduled mode may be omitted only if the codec schema makes the default unambiguous; preserve extra mode and distinction between missing optional legacy fields and explicit values. Use shorter property names only within the persistence codec, omit duplicated key components only when reconstructible. Preserve every existing event ID, exact timestamp, intervals in minutes, stages, algorithm/version and per-card order. No response time or previous due date field. No compression of active records or truncation. Measure encoded payload and actual backend overhead separately; no claimed byte savings yet.

## Deferred work / acceptance gates

F.7C.5B: actual IndexedDB schema, compound scope/store keys and indexes, codecs, atomic transactions, durable receipts, database lifecycle/versionchange and blocked handling, reusable conformance tests on isolated test database. Verify cursor traversal, rollback, durable retry and real competing transactions. Define backend failure handling; do not connect production hooks yet.
F.7C.5C: legacy export/migration in isolated fixtures; preserve history, IDs, original positions, exact scheduling, daily usage and legacy optional values. Prevent concurrent legacy writes and verify before cutover.
F.7C.5D–F: Library/Review integration, domain command validation, integrity, Undo and recovery checks, async UI state and double submission. No production use until migration safe.
F.7C.6: performance remeasurement including browser persistence; no benchmark claim in this milestone.

## Verification

Reconstructed F.7C.4B baseline and used the available project dependencies (Node v24.24.0, TypeScript 6.0.3, Vite 8.4.1). All 51 suites / 1,435 assertions passed, including 62 new assertions and 1,373 existing. Lint, production build, strict TypeScript check of the contract/test graph, architecture guard (127 shared files), and 6 benchmark-runner assertions passed. No browser persistence tests (no production adapter yet).
