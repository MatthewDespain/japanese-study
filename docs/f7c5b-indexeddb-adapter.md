# F.7C.5B — IndexedDB schema, adapter and compact history

## Scope

F.7C.5A is the baseline. This implements the native IndexedDB persistence port and compact history codec, but does not connect production Vocabulary hooks, open the production database at application startup, change localStorage data, implement migration, or alter scheduling. No new npm dependencies. Production database name: japanese-study-records, schema version 1. Only explicit calls to openIndexedDbRepository open a database. No production deletion API.

## Physical schema

Each domain record uses primary key [c, f, i] (collection, feature, existing record ID) and a payload d with the ID removed. Array compound keys prevent delimiter collisions. Folder parent key p uses JSON.stringify(parentId) to distinguish null from strings. Existing domain positions are preserved in the payload; display ordering is still feature-owned.

| Store | Compound indexes (all scoped by c,f; ID tie-break) |
| --- | --- |
| entries | Primary key |
| cards | entry ID; dueAt |
| reviewHistory | card ID + original sequence; timestamp |
| folders | encoded parent ID |
| folderMemberships | entry ID; folder ID |
| dailyUsage | Primary key |
| settings | Primary key |
| _revisions | [c,f], opaque committed revision |
| _receipts | [c,f,operation ID], SHA-256 request digest + original committed revision |

Keys and bounded index pages do not load unrelated records. Page scans use getAll(range, limit+1) and keyset continuation, not offset scans. Prefix bounds use an array sentinel, not a maximum textual ID. Time range is half-open; dueAt uses inclusive upper bound; ID/sequence tie-breaks are explicit. Cursors are bound to scope, store, filter and revision; the last index key must still exist at the same revision. Cross-store reads can require matching revision.

## Transactions and lifecycle

All commit writes, scope revision and operation receipt are in one native readwrite transaction, requesting strict durability. The promise resolves only after oncomplete. Native request errors, failed preconditions or exceptions abort the transaction; no compensating writes. Only IndexedDB request promises are awaited inside a transaction; canonicalization, payload preparation and SHA-256 digest calculation happen before opening it. Read revisions are obtained in the same readonly transaction as data. Native browser durability still depends on browser/device behavior; this is not a backup guarantee.

Requests are canonical JSON with sorted object keys, preserved array order, and absent/undefined optional object fields normalized. Nonfinite numbers, nonplain objects, sparse arrays, cycles and unsupported values reject. Capture a detached snapshot synchronously before hashing. Receipt lookup precedes revision validation; exact equivalent scoped retry returns original receipt even after later commits. Changed payload with same operation ID fails. Retain receipts initially (compact digest and revision, no full payload). No expiry until a safe retry-retention protocol is specified. All write transactions share metadata stores, intentionally conservative serialization across scopes; benchmark real performance later. Revisions are random UUIDs, generated independently of serialized data.

Opening verifies physical stores and indexes, rejects unknown/newer schema versions, handles blocked requests (reject immediately and close/abort delayed success), and closes on versionchange. Explicit reopen required after close/versionchange. Secure context (e.g., localhost or HTTPS) needed for SHA-256 and revision generation. Domain commands, references, duplicate detection, daily limits and scheduler eligibility remain feature-owned, not implemented by generic adapter. No authentication/authorization implied by local scope.

## Review history codec v1

The decoded ReviewHistoryRecord is unchanged. Compact data fields:
z = codec version (1); k = card ID; q = original per-card sequence; t = exact timestamp; r = rating code (Again 0, Hard 1, Good 2, Easy 3); b/a = interval before/after in minutes; m = extra mode 1 (scheduled omitted); u/w = before/after stage codes (new 0, learning 1, review 2, relearning 3); s = scheduler ID (SM-2 = 1, unknown literal string retained); v = scheduler version. Optional legacy stage/scheduler fields omitted when absent, not inferred or materialized. Scope and event ID are stored once in the envelope. Invalid encoding, invalid fields and unknown codec versions fail explicitly. No response time, previous due date, active compression, history truncation or scheduler changes. A representative fully scoped JSON envelope goes from 283 to 149 UTF-8 bytes (47.3% reduction); this compares equivalent verbose and compact representations, NOT measured IndexedDB storage or a universal estimate. Index/receipt/storage-engine overhead is not included.

## Local acceptance

Normal commands from project root:
- npm test (52 suites / 1477 assertions: 1435 existing + 42 codec/envelope tests)
- npm run lint
- npm run build
- npm run check:architecture (136 shared TS/TSX files)
- npm run benchmark:test (6 assertions)

Native browser checks are separate:
1. npm run storage:indexeddb:test
2. Browser opens http://127.0.0.1:5174/scripts/indexeddb-test.html (navigate manually if needed). This uses a dedicated dev-server port; if occupied, stop that server or visit the test page from your existing Vite localhost dev server.
3. Expected heading ALL INDEXEDDB CHECKS PASSED, contract 62 passed / 0 failed, browser 25 passed / 0 failed (87 total). Refresh runs fresh random test DBs; stop server with Ctrl+C after testing.

The browser suite reuses the prior contract, checks true native second-request rollback, separate-connection races, duplicate retries after close/reopen, bounded indexed continuation, raw compact storage, receipt contents, corrupt codec failure, null parent and lifecycle/schema rejection. It only creates/deletes randomly named japanese-study-f7c5b-test-* databases; never accesses localStorage or the production DB. No destructive quota probe or forced crash. Blocked upgrade and actual quota recovery need further browser/failure testing; strict durability is not proof of power-loss safety.

Container verification: all 1477 ordinary tests, strict TypeScript graph check, lint, production build, architecture guard and benchmark runner passed (Node v24.24.0, TypeScript 6.0.3, Vite 8.4.1). Native browser suite is authored and typechecked BUT NOT RUN successfully here: the installed Chromium launcher has no executable behind it; the cloud browser could not reach the workspace's localhost test server. Treat the 87 native checks as a required local acceptance gate, not reported passes. Do not start migration until these pass.

F.7C.5C after acceptance: safe backup/export, isolated schema migration fixtures and parity validation, no premature production cutover. F.7C.5D/E/F integrate Library and Review and verify recovery, including failures/blocked/quota path. F.7C.6 measure real browser performance and storage estimates.
