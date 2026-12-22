# F.7C.6C — Read benchmark acceptance

Accepted by project owner December 22, 2026. Source: owner-supplied native Chrome/Windows F7C6C-Reads-Browser.json, seed 42, four default cases, ten measured repetitions and two warmups. All 44 query profiles matched reference query scope, per-store counts, read calls and logical result sizes; four native reopen profiles passed. All 136 timing summaries and per-trial phase sums independently verified. 480 measured trials; all fixtures verified and cleaned up, no errors.

## Median latency (ms)

| Operation | 100/0 | 100/5 | 1000/5 | 1000/25 |
|---|---:|---:|---:|---:|
| Open existing | 0.20 | 0.20 | 0.20 | 0.55 |
| Full hydration | 8.10 | 19.45 | 181.40 | 2476.00 |
| Library scoped | 4.10 | 5.35 | 26.25 | 85.05 |
| Entry key | 0.30 | 0.30 | 0.35 | 0.70 |
| Cards by entry | 0.30 | 0.30 | 0.45 | 0.30 |
| Memberships by folder | 0.30 | 0.30 | 0.70 | 1.10 |
| Due index | 1.85 | 2.00 | 17.65 | 57.35 |
| Due scan | 1.50 | 1.80 | 15.70 | 53.35 |
| Card history | 0.20 | 0.40 | 0.30 | 2.45 |
| History first page | 0.25 | 1.20 | 1.30 | 4.55 |
| History time range | 0.20 | 9.35 | 95.05 | 141.95 |
| History all | 0.25 | 6.50 | 59.95 | 1230.10 |

At 50k events, full hydration median 2.476 s (observed maximum 4.3307 s), scoped 85.05 ms, 29.11x ratio / 96.56% reduction in benchmark time. Scoped omits history and full reconstruction/parity checks; not a guaranteed production startup target. Full hydration 1,119.25 ms adapter-read median and 1,455.00 ms outside-read median (independent medians). Scoped 12 calls/3,734 rows vs 112/53,734. Single card and first-page queries are fast; full history should be reserved for full audits/backup and appropriate statistics. Due index retrieves 1,501 vs 2,000 rows but was slower across all cases; the fixture is relatively unselective, actual cause not isolated. Retain index. Date-range result counts vary with distribution; no claim of monotonic timing. Ten-sample p95 is observed maximum; UI/authority and cold-process startup excluded.

## Decision

Accept F.7C.6C. Keep IndexedDB and current schema. Promote scoped loading from medium to high priority. Proceed with F.7C.7A targeted Library transactions first to reduce dependence on full projections; then F.7C.7B stable ordering, F.7C.7C scoped hydration/lazy history, F.7C.7D rebenchmark. No retention, algorithm, study rules or UI changes approved here.
