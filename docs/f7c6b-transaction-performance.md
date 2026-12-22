# F.7C.6B — Transaction Performance Benchmarking

Benchmark-only update on accepted F.7C.6A. No changes to production source paths, scheduler, schema, database authority, storage codec, dependencies, or personal study data.

## Running

- `npm run storage:transactions:browser`: opens http://127.0.0.1:5181/scripts/indexeddb-transactions.html. Use the dedicated origin, leave the tab visible, close competing test tabs, and wait for cleanup. Default 10 measured repetitions, 2 warmups. The page supports 1–20 samples, 0–3 warmups. Use default settings for comparable results; for tail analysis 20 samples give one observation beyond p95 (nearest rank). Optional extended dataset may be slow. Download both JSON (raw sample arrays) and CSV (summary); send JSON for acceptance. Partial reports can be downloaded on an error; require every requested case verified and cleanup successful before accepting.
- `npm run storage:transactions:reference -- --out benchmark-results/F7C6B-Reference`: reproducible reference-adapter structural verification, default 3 runs/1 warmup. This is a private staged Map backend, not an IndexedDB implementation, and not a performance baseline for native timing. Outputs never overwrite existing files.

## Dataset and operations

Reuse exact seed-42 F.7C.4B synthetic words, cards, and scheduled review histories. Default cases 100/0, 100/5, 1000/5, 1000/25 words/reviews per card. Optional 5000/5. Largest native case 50,000 events. The 100-word import matches F.7C.4B prepared seed-43 word/card IDs and folder memberships. One stable first due card is used for rating, undo and metadata changes; all measured trials begin with the same domain state for the operation.

| Name | Work timed |
| --- | --- |
| add-one | Prepared one-word, two-card, one-membership append via production session draft/validation/projection/diff and commit |
| edit-one | Prepared first-word edit via same session path |
| import-100 | Prepared compound append via same session path, not parsing, import mapping, validation UI or duplicate detection |
| delete-first-10 | Production deletion plan revalidation, ten words plus cards, memberships, histories and position shifts; plan made outside timing |
| rate-cold-day | Fresh preview, targeted review with absent daily counters, including legacy usage inference and materialization |
| rate-warm-day | Same review with current-day inferred usage already materialized |
| rate-prepared-commit | Direct adapter commit of exact cold-day mutation set; planning excluded |
| undo | Targeted real domain undo using a previously applied review, initialized usage retained |
| flag / suspend | Toggle affected card metadata via targeted session |
| stale-revision | Deliberately incorrect expected revision, one rejected adapter request |
| competing-writes | Two requests at the same actual revision across two native connections, one winner and one conflict, verify winner |

Generic operations use valid prepared snapshots, not UI command construction. Sessions start already loaded, with no-op authority callback; actual legacy-marker reads, UI rendering, preview before deletion, startup hydration, backup and recovery are deliberately excluded. Review previews and targeted review/undo computation are included; fixture expected results are calculated outside timing. Do not interpret this as full interactive UI latency.

## Timing and correctness

- Total: start of session action (or prepared adapter/pair call) through resolved receipt and synchronous session publication.
- Pre-commit: time from measured action entry to repository commit invocation; includes session/domain work and mutation planning, or near-zero for prebuilt direct request.
- Adapter commit: repository invocation through durable receipt; includes validation, freeze/canonicalization, encoding, request hashing, native transaction scheduling and commit completion. Does not isolate physical device flush or separately time internal encode/hash. No production instrumentation required.
- Post-commit: time from receipt to completed command; includes cache update/publication but not a rendered React frame. Conflicts measure total only, pair completion includes both successes/failure as applicable.
- Raw times, min/median/nearest-rank p95/max recorded for each phase. Phases sum per trial, not necessarily across separately calculated medians. p95 with ten repetitions is effectively observed max, not a robust tail SLA. Reference backend times are intentionally separate from browser times.
- Every warmup/measured trial verifies exact mutation targets, session outcome, revision and reads back all changed keys; full store parity verified on first measured success for each ordinary operation and restored baseline after each operation suite. Both conflict profiles verify rejection; pair additionally confirms winner and exact stored entry, then reset. Fixture creation, stage, expected diff, session construction, preparation of direct requests, verification, and inverse reset transactions are all outside timing. A single test database per dataset accumulates receipts from setup/reset as well as measured operations; counts are reported separately. Warmups are never included in sample distributions.
- Domain record envelope bytes = UTF-8 canonical JSON of encoded inserted/replaced records; delete key bytes reported separately, not size of records removed or bytes physically written. Each actual successful commit also writes one revision and receipt (F.7C.6A ordinary sample 85 + 204 JSON bytes); not included in domain-envelope totals. Request JSON bytes include logical mutation plan and revision/operation IDs; pair counts both attempted requests, stale request counts one attempted request despite zero committed domain mutations. Reference short revisions differ from native UUID lengths. Index maintenance, logs, replication, structured-clone format and storage engine I/O excluded.
- Current legacy baseline is F.7C.4B Node private Map whole-snapshot measurement, not browser-localStorage latency. Compare logical encoded data bytes and operation semantics, not claim numerical latency improvement over actual localStorage. Real browser timings are pending.

## Safety and evidence

Native tool requires exact loopback origin, a user click, Web Locks and a random temporary database name. It opens only its assigned fixture and a second connection to that same DB, uses real production adapter (strict durability requested), closes both connections and deletes only the test database in finally. Optional estimated headroom gate stops before setup if <128 MiB free. No production database/localStorage access, no quota stress. Crash/forced exit may leave temporary DB; report cleanup failure, never clear the live origin. Default and extended fixtures are bounded to 50,000 review events; they are not maximum supported sizes. Native browser executable not available in implementation environment; local browser results required.

Regression: 58 suites, 1755 assertions (32 new); lint, production build, strict TypeScript graph, architecture 137 files, benchmark runner 6/6. Reference-run artifacts are labeled non-native; no performance target or browser acceleration claim until local results.

## Reference structural results

Four cases, 12 profiles each, 3 measured/1 warmup: 144 measured operation samples, 48 warmups; 132 measured successful commits, 44 warmup successful commits, 196 setup/reset commits across separate memory datasets. All verified. Selected 1,000 words / 5 reviews-card (10,000 historic events):

| Operation | Domain mutations | Encoded inserted/replaced JSON bytes | Delete key JSON bytes |
| --- | ---: | ---: | ---: |
| Add one | 4 | 1,659 | 0 |
| Edit | 1 | 344 | 0 |
| Import 100 | 400 | 162,650 | 0 |
| Delete first 10 | 3,800 | 1,503,802 | 9,269 |
| Rate cold day | 4 | 894 | 0 |
| Rate warm day | 3 | 816 | 0 |
| Undo | 3 | 634 | 47 |
| Flag/suspend | 1 | 544 | 0 |
| Stale rejection | 0 | 0 | 0 |
| Competing writes | 1 | 345 | 0 |

F.7C.4B same fixture legacy whole snapshot rating 3,689,514 UTF-8 bytes; edit 3,689,248; prepared import 3,875,686. New encoded domain bytes are correspondingly much smaller for typical commands even including ordinary receipt/revision overhead (289 bytes). These are representation proxies, not physical storage write measurements. Deleting the first ten terms shifts positions of remaining ordered records, so the deletion profile demonstrates a genuine larger write set (3,800 mutations; 4,200 at 25 history events/card). Revisit ordering design only after native measurement; no schema change here. Reference adapter generic session timings rise with history size; this suggests a domain preparation bottleneck but the Map implementation has its own overhead. Do not treat as measured native/browser latency.
