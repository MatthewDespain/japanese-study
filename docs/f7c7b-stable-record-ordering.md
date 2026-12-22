# F.7C.7B — Stable Record Ordering

F.7C.7A accepted by owner: standard checks, Library native integration, Review and Recovery native checks passed. This milestone preserves the database and portable backup formats while removing contiguous position rewrites.

## Ordering contract

Four ordered stores (entries, cards, folders, folderMemberships) use nonnegative safe-integer labels, unique within each store/scope. They represent relative order, not contiguous array indices. Existing dense labels are valid; no version upgrade, conversion transaction or new dependency. Deletion leaves holes; append uses the next feasible label. Review history sequences and daily usage/settings are unchanged.

Shared stableOrder.ts validates position uniqueness/ID uniqueness/bounds and allocates labels for a desired sequence. For a row at desired index i with old position p, slack p-i must be nonnegative, nondecreasing along retained anchors, and <= MAX_SAFE_INTEGER-(n-1). A longest nondecreasing subsequence finds the maximum number of feasible retained labels in O(n log n); unanchored rows receive consecutive integer positions. Dense insertion/reordering or exhaustion may require relabeling some survivors, but never wraps, creates ties, or changes desired order. No periodic full renumbering. Each store is independent; membership order remains the legacy global sequence (preserves relative order for every folder), not an invented independent per-folder schema. Actual folder commands may change parent without changing order. No new UI ordering option.

Library planner gets labels from committed cache (not array indices) and projects affected rows only. Replaces position on moved records if indispensable. Deletion still visits only deleted cards' events. Review commands already preserve existing card positions. Revision CAS, atomicity, durable publication, authority, validation, rollback/failure policy are unchanged.

## Hydration and recovery

Hydration validates stable positions, sorts each ordered collection, and checks full projection parity using normalized ranks for only the four ordered stores. All non-position data including exact event sequences is still verified. Duplicate, negative or unsafe positions fail closed. Existing migration/staging verify exact original dense positions and receipt semantics, unchanged.

Portable backups contain logical array order, not physical position labels. Safety verification compares the normalized current record set (read pinned at the reviewed revision) with the freshly prepared backup; all domain fields and history remain exact. Active restore aligns desired labels to current positions, so equal backup is a true no-op even when sparse. After commit exact aligned plan is verified at returned revision. Fresh origin restore still stages dense labels, so portable restoration can choose different physical labels while preserving all user data and logical order. Close older tabs; pre-F7C7B builds expect dense positions and may reject sparse data. If downgrade is necessary, use a verified portable backup and appropriate clean-origin recovery instead of overwriting or clearing live data.

## Structural evaluation (seed 42, first ten terms deleted)

Compare exact targeted planner output against aligned full projection diff for all four deterministic F.7C.6B datasets. Zero surviving-record replacements in each case.

| Terms / records per card | Before mutations | After mutations | Avoided replacements | Before inserted/replaced envelope bytes | After envelope bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 / 0 | 370 | 37 | 333 | 132673 | 0 |
| 100 / 5 | 470 | 137 | 333 | 135821 | 0 |
| 1000 / 5 | 3800 | 137 | 3663 | 1503802 | 0 |
| 1000 / 25 | 4200 | 537 | 3663 | 1507384 | 0 |

Largest case now deletes 10 entries + 20 cards + 7 memberships + 500 events. Payload metric excludes deletion keys, revision/receipt metadata, index/physical storage costs; not zero I/O. Native timing claims deferred to F.7C.7D. Transaction benchmark expected data is aligned with committed positions; previous benchmark reports remain historical baselines. Same seed/cases and operation timings can be compared after F.7C.7D.

## Verification

New stable order tests cover deletion/append/gaps/reordering/exhaustion/invalid labels, exhaustive small-case optimality against a brute-force oracle, native-compatible session delete/reload/append/review/undo/reorder and corrupt duplicate-position rejection. Extended recovery tests cover sparse label normalization, no-op restore preserves revision and positions, exact domain recovery with safety backup. Existing Library and transaction benchmark tests use stable expected records. Browser harness remains isolated: npm run storage:library:test (100 checks), npm run storage:review:test (60 checks), npm run storage:recovery:test (64 checks), npm run storage:migration:test (56 checks). Run standard npm test/lint/build/check:architecture/benchmark:test as well.

Manual checks: back up current data, close old tabs; add/edit, delete early term, reload, import additional entries, check Practice folder order, move/delete folders, compare unaffected study progress, review/undo, export portable backup (do not restore live data just for routine testing). No new frontend controls, scheduler settings or storage migration.
