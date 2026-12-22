# F.7C.6C — Read Performance & Query Scalability

Benchmark-only update following F.7C.6B acceptance. Reuses production IndexedDB adapter, repository read contracts, projection and hydration; no changes to production startup, feature state, scheduler, schema, encoding, or authority. Refer to f7c6b-transaction-acceptance.md for accepted findings/backlog.

## Run

- npm run storage:reads:browser opens http://127.0.0.1:5182/scripts/indexeddb-reads.html. Click Run isolated read benchmark. Defaults 10 measured, 2 warmups; allowed 1–20 measured, 0–3 warmups. Optional 5,000-word / 5-review case. Keep visible until cleanup; download JSON and CSV. Require all requested datasets verified and cleanup succeeded. Partial completed datasets retained if error; failing dataset omitted. Browser execution pending owner verification.
- npm run storage:reads:reference -- --out benchmark-results/F7C6C-Local produces JSON/CSV on test-only Map repository; default 3 runs/1 warmup; outputs never overwrite. Compare structure, not timings, to browser. No open-existing timing on memory reference.

## Dataset

Same seed-42 exact fixtures as F.7C.6B: 100/0, 100/5, 1000/5, 1000/25 words/events per card; optional 5000/5. Maximum 50,000 events; not a capacity limit. Two recall cards per term, 32 folders, custom memberships, scheduling histories. Fixture has no materialized daily usage, one settings record. Stage once through actual migration repository and verify before timing. Selected first entry, first card and first membership folder. Use fixed fixture clock, not real time; recent range [fixture now minus seven days, fixture now plus 1 ms). Actual event distribution differs across cases; recent result count need not grow monotonically.

## Profiles

| Profile | Description |
|---|---|
| open-existing | Close and reopen populated DB; includes adapter open/schema verification only. Post-open settings read at expected revision outside timing. Not cold process or filesystem startup; measured after query profiles. Native only. |
| full-hydration | Actual readVocabularyRecords, including initial settings handshake, all seven stores, reconstruction, integrity check, full projection parity validation. |
| library-scoped | Initial settings handshake, same 500-record all pages for six stores excluding history. Returns lightweight domain rows without legacy reconstruction/validation. Hypothetical read model, not production Library behavior; not equivalent in functionality. |
| entry-key | Retrieve one vocabulary entry by ID. |
| cards-by-entry | Indexed two recall cards for the selected term. |
| memberships-by-folder | Indexed memberships for one custom folder, not recursive or academic tree resolution. |
| due-index | All raw card rows with dueAt <= fixed clock, sorted by dueAt and ID. |
| due-scan | Read all card rows then filter and sort to the same exact result. No daily limits or suspension/eligibility logic in either profile. |
| card-history | Indexed selected card events, ordered by sequence and ID; full history for that card. |
| history-first-page | First 100 records from recent timeRange, includes hasMore (not cursor bytes). |
| history-time-range | All recent timeRange results using 500-record pages. |
| history-all | All history, ID order, 500-record pages. |

## Methodology and safety

- Every measured/warmup result checked for exact canonical equality including record values and ordering against independently filtered/sorted fixture rows, with full hydration snapshot compared to reconstructed fixture. Pinned revisions, bounded cursor pagination, repeated/empty continuation checks. Verify all stores unchanged at fixed revision after measured profiles. Read-only proxy rejects commits during measurement. Read calls and records counted per store; settings handshake is counted in addition to returned store rows. Counts refer to returned records, not internal index probes or limit+1 sentinel rows.
- Total time includes actual adapter read/decode, page traversal and profile-specific processing; adapter read is sum of sequential read invocations (including validation, IndexedDB transaction scheduling, cursor, decoding); outside read is residual (collector, sorting, hydration validation etc.), not isolated CPU profiling. Independently computed medians need not add exactly. Verification, canonical payload size measurement, fixture setup, cleanup, UI, authority marker checks and React render excluded. Warmups not in distributions. p95 nearest rank; at 10 repeats is observed maximum. No measured physical device reads or heap/peak memory measurements.
- resultUtf8Bytes is canonical JSON size of returned logical result; full-hydration returns both snapshot and decoded records, so duplicates information intentionally (not wire size, persisted bytes or JS heap). Scoped returns only six store arrays, first page includes hasMore; due results identical. Compare record counts and read calls to understand reduction; result size is an output-shape proxy only.
- Dedicated exact loopback origin, explicit click, random isolated DB name, Web Lock prevents concurrent benchmark run, optional 128 MiB estimated headroom gate, no live database or localStorage. Close each connection and delete only the allocated fixture in finally. Crash may leave temporary fixtures; do not clear real application origin.
- No claim that opening a reopened populated DB is equivalent to first visit, and no native timing claims from reference Map. Current active application still eagerly hydrates all history; scoped alternative needs future domain/cache/recovery and consistency design.

## Reference structural results

Four cases, 11 read profiles, 3 measured/1 warmup: 132 measured, 44 warmup read trials, all verified. At 1,000 words:

| Profile | 10k events calls / rows | 50k events calls / rows |
|---|---:|---:|
| Full hydration | 32 / 13,734 | 112 / 53,734 |
| Library scoped | 12 / 3,734 | 12 / 3,734 |
| Entry key | 1 / 1 | 1 / 1 |
| Cards by entry | 1 / 2 | 1 / 2 |
| Memberships by folder | 1 / 42 | 1 / 42 |
| Due index | 4 / 1,501 | 4 / 1,501 |
| Due scan | 4 / 2,000 | 4 / 2,000 |
| Card history | 1 / 5 | 1 / 25 |
| History first page | 1 / 100 | 1 / 100 |
| History time range | 18 / 8,610 | 9 / 4,114 |
| History all | 20 / 10,000 | 100 / 50,000 |

At 50k events, scoped avoids exactly 50,000 returned events and 100 read calls, 93.05% of returned records. Due index avoids 499 decoded cards with same final output. Reference timings are not a native baseline. Use owner browser report to assess actual savings and priorities; do not accept architectural changes exclusively from these shape metrics.

Regression: 59/59 suites, 1,780/1,780 assertions (25 new); lint, build, strict TypeScript, architecture (137 shared files), benchmark runner (6/6) passed. Native Chromium executable not present in implementation environment; owner browser report required.
