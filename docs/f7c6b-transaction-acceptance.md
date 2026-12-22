# F.7C.6B — Transaction benchmark acceptance

Accepted by the project owner on December 21, 2026. Source: owner-supplied F7C6B-Transactions-Browser.json (native Chrome 159 on Windows, seed 42, 10 repetitions and 2 warmups, four default cases). Exact mutation metrics (all stores and encoded domain bytes) matched the F.7C.6B reference for all 48 profiles; timing summaries independently recalculated from raw samples. 480 measured operation trials, 440 successful measured commits, 88 warmup commits, 548 staging/restoration commits; all four datasets verified and cleaned up, no error. Stale writes rejected; competing writes had one winner.

## Observed performance (ms, median)

| Operation | 100/0 | 100/5 | 1000/5 | 1000/25 |
|---|---:|---:|---:|---:|
| Add one | 6.05 | 8.35 | 63.60 | 225.65 |
| Edit one | 4.40 | 8.75 | 67.00 | 218.70 |
| Import 100 | 74.15 | 75.80 | 401.25 | 322.90 |
| Delete first 10 | 80.15 | 106.40 | 1004.95 | 1468.75 |
| Rate cold day | 2.80 | 3.15 | 4.80 | 12.65 |
| Rate warm day | 2.70 | 3.25 | 3.15 | 3.35 |
| Rate prepared | 2.80 | 2.95 | 2.90 | 3.15 |
| Undo | 2.70 | 2.80 | 2.85 | 3.55 |
| Flag | 2.35 | 2.40 | 2.45 | 3.05 |
| Suspend | 2.45 | 2.30 | 2.40 | 3.45 |
| Stale revision | 0.30 | 0.30 | 0.30 | 0.30 |
| Competing writes | 2.65 | 2.40 | 2.65 | 4.10 |

At 50,000 events, edit preparation median 209.80 ms vs adapter commit 7.30 ms; warm review preparation 0.20 ms vs cold 8.35 ms. Deletion shifts positions: 3,800 mutations at 10,000 events, 4,200 at 50,000 events. At 10,000 events, old whole-snapshot rating 3,689,514 bytes vs new 894 domain envelope bytes (approximately 4,127x smaller); edit 3,689,248 vs 344; undo 3,689,297 vs 634 plus 47-byte deletion key; import 3,875,686 vs 162,650. Revision and receipt metadata, indexes and actual physical storage I/O excluded. Prior Node legacy benchmark latency is not comparable to native browser timings. The 10-sample p95 is the sample maximum, not a robust tail SLA. Some individual latencies spike: warm review up to 29.80 ms, edit up to 310.80 ms. UI rendering, import parsing, full startup and live authority checks not included.

## Deferred optimization backlog (not implementation approval)

- High: targeted domain-validated Vocabulary Library commands rather than full-state preparation. Preserve atomicity, undo, duplicate/integrity validation and reusable contracts for Grammar/Kanji.
- High: investigate stable/sparse positions, including independent folder ordering, migration/reorder semantics; avoid unnecessary writes on deletion.
- Medium: scoped/lazy reads and startup hydration (evaluate F.7C.6C before altering production).
- Medium: define safe operation receipt retention/replay and recovery policy before pruning any receipt.
- Low: optimize cold daily usage initialization only if larger workload warrants it; current warm-day targeted review path retained.
- Low: profile intermittent latency spikes with larger sample counts and end-to-end UI measurements.

Decision: accept existing production storage architecture; no schema or scheduler changes from this audit. Continue read/query evaluation. Performance classifications were engineering judgments, not approved SLA thresholds.
