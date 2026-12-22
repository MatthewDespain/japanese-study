# F.7C.7D — Post-optimization benchmarking

F.7C.7C accepted by the project owner (all regression checks passed). This milestone measures the combined F.7C.7A–C optimizations. It changes only benchmark code, reporting, tests and documentation; no production UI, schema, scheduling or database behavior changes.

## Comparable baseline and methodology

- F.7C.6B native transaction acceptance and F.7C.6C native read acceptance are the historical Windows/Chrome 159 (America/New_York) baselines. The owner-supplied JSON reports are the authoritative baseline for native comparisons. Prior memory-reference reports provide a separate deterministic baseline for logical metrics.
- Same fixture seed 42 (exact history distribution), four standard datasets: 100/0, 100/5, 1000/5, 1000/25 (words / records per recall card); 0, 1000, 10000, 50000 history rows. Optional 5000/5 extends core data size with the same 50000 history rows; do not include when comparing the four default cases.
- Transaction benchmark formerly constructed a full session. It now loads through `readScopedVocabulary`, constructs an isolated live scoped session outside the timed window, and uses its immutable record references, actual scoped deletion confirmation, and real scoped review token for undo. Review setup for undo is outside timing. Exact expected mutations come from the independent complete fixture and stable-label alignment; each trial verifies touched keys and the live scoped fields/counts/scheduler/daily usage, with full readback on the first measured trial and after each operation reset. CAS profiles are still adapter-only; prepared commit is still adapter-only. All fixture staging, hydration for transaction trials, prepared drafts, confirmation preview, undo review setup, verification and reset are outside command timing.
- Reports include `sessionMode: "scoped"`, `commandReads` (calls, history rows and all returned rows), and `timing.commandRead` (nested inside pre-commit, not additive to total). CAS profiles use null for command read metrics. Duplicate ID lookups on review return zero rows, not zero calls. Undo reads one event. Deleting first ten terms reads only the twenty removed cards' histories when nonempty.
- Read benchmark now reports actual `scoped-hydration` beside full hydration, the earlier synthetic `library-scoped` query, and the remaining unchanged profiles. `retainedHistoryRecords` counts domain events retained in hydration outputs, not heap usage or physical disk bytes. The scoped loader still validates all history in bounded pages (500 maximum) because of legacy inference and correctness requirements; total rows read at startup are not reduced. JSON result bytes are deterministic representation size, not heap or transfer measurement; the scoped result includes its small diagnostic metrics object.
- The memory adapter is a test-only Map implementation, not native IndexedDB. Its median/p95 timings are descriptive reference data only; never use them to compute native speedup. Native 10-repeat p95 is the observed sample maximum, not a reliable SLA. User should run native reports on the same machine/browser and timezone, with other workloads closed and the benchmark tab visible. No user study data is read or mutated. Dedicated origins, Web Locks, random disposable database names and cleanup are preserved.

## Reproduction

```powershell
npm test
npm run lint
npm run build
npm run check:architecture
npm run benchmark:test
npm run storage:transactions:browser
```

Click Run isolated transaction benchmark, use 10 measured repeats and 2 warmups, leave extended unchecked. Download JSON/CSV, close tab and Ctrl+C the server. Then run:

```powershell
npm run storage:reads:browser
```

Use the same repeat/warmup settings, download JSON/CSV. Expected files: F7C7D-Transactions-Browser.json/.csv and F7C7D-Reads-Browser.json/.csv. Native report schemaVersion 2 / milestone F.7C.7D. Expected 4/4 verified and cleaned fixtures: 48 transaction operation profiles (480 measured samples, 440 successful measured commits, 88 warmup commits); 48 read profiles plus 4 reopen profiles (520 measured samples). All four cases must be verified, no error. Native performance acceptance is recorded in [the final F.7C acceptance report](f7c7d-performance-acceptance.md).

Optional reproducible reference runs (Map, not IndexedDB):
```powershell
npm run storage:transactions:reference -- --runs 3 --warmups 1
npm run storage:reads:reference -- --runs 3 --warmups 1
```

Use a new --out prefix if previous result files exist. Do not run benchmarks simultaneously. Reports retain all raw timing samples.

## Regression verification

62/62 test suites, 1909/1909 assertions, eight new benchmark assertions. Lint, build, architecture check (139 shared files) and benchmark infrastructure tests (6/6) passed.

## Reference transaction results (Map adapter, 3 measured / 1 warmup)

All four datasets and 48 profiles verified; 144 measured trials, 132 committed measured operations, 44 warmup commits and 204 setup/reset commits. Independently checked 208 timing summaries, per-trial phase sums and command read-time subset. Compared to the original native and Map reference reports: all 44 non-deletion dataset-operation mutation metrics match exactly (per-store insert/replace/delete, record envelope and deletion-key bytes). Stable deletion removes only the affected records, no replacements.

| Terms / reviews per card | Before mutations | After mutations | Replacement envelope before (bytes) | After (bytes) | Command history calls / rows |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 / 0 | 370 | 37 | 132673 | 0 | 0 / 0 |
| 100 / 5 | 470 | 137 | 135821 | 0 | 20 / 100 |
| 1000 / 5 | 3800 | 137 | 1503802 | 0 | 20 / 100 |
| 1000 / 25 | 4200 | 537 | 1507384 | 0 | 20 / 500 |

All deletion fixtures remove 10 entries, 20 cards, 7 memberships and exact owned events. No surviving record replacement. Envelope bytes exclude deletion keys, revision/receipt metadata and index/physical disk cost, so zero replacement envelope bytes is not zero physical I/O.

At 1000/25, previous/current Map reference median milliseconds (separate runs, descriptive only):

| Operation | F.7C.6B | F.7C.7D |
| --- | ---: | ---: |
| Add one | 506.225 | 11.816 |
| Edit one | 682.074 | 3.881 |
| Import 100 | 597.881 | 24.617 |
| Delete first 10 | 721.591 | 705.105 |
| Cold review | 36.674 | 19.408 |
| Warm review | 6.962 | 12.197 |
| Prepared commit | 6.528 | 21.446 |
| Undo | 6.973 | 10.123 |

Map reads for each card filter and sort the entire table (no actual secondary index); in the 1000/25 delete case command reads represent 640.998 ms median. Real IndexedDB by-card indexing is different. Prepared commit (unchanged behavior) also fluctuated, illustrating why memory timings are not predictive of native latency. Native comparison is required before optimizing further or accepting performance.

## Reference read results (Map adapter, 3 measured / 1 warmup)

All four datasets and 48 profiles verified (144 measured operation trials). Independently recalculated 144 timing summaries and phase sums. All 44 profiles inherited from F.7C.6C match both earlier references exactly for read-call counts, per-store rows and serialized result bytes. New production scoped hydration reads the same rows as full hydration while retaining no event payloads.

| Terms / reviews per card | History rows scanned | Full result bytes | Scoped result bytes (including diagnostics) | Reduction | Full median ms (Map) | Scoped median ms (Map) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 / 0 | 0 | 269532 | 279247 | -3.60% | 18.618 | 15.816 |
| 100 / 5 | 1000 | 817619 | 312340 | 61.80% | 41.824 | 33.956 |
| 1000 / 5 | 10000 | 8136062 | 3052484 | 62.48% | 577.440 | 251.124 |
| 1000 / 25 | 50000 | 30098838 | 4381768 | 85.44% | 3095.097 | 4001.146 |

Important: the largest scoped hydration reference was slower than full hydration in the Map adapter (roughly 29% higher median), despite substantially smaller output. The test adapter sorts all 50000 rows for each page and re-sorts for the by-card-order query; native IndexedDB uses an existing compound index. Do not compare these timings against native or assume a native speedup. At 1000/25 both production hydration modes read 112 calls / 53734 rows, including 50000 history rows. The previous synthetic library-scoped query is NOT the live production startup. Neither reading all event payloads at startup nor receipt retention has been eliminated.

Reference results saved as F7C7D-Transactions-Reference.json/.csv and F7C7D-Reads-Reference.json/.csv. Decision: structural and correctness evaluation passed. The native latency evaluation and formal F.7C.7D acceptance are complete; see [final F.7C acceptance](f7c7d-performance-acceptance.md). No new production changes authorized or made.
