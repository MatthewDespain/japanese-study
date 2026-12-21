# F.7C.3C — Study pool and folder memoization

## Scope

Based on F.7C.3B. No persistence, scheduler, UI styling, or dependency changes. Practice continues to have no persistent review history or schedule updates.

- `memoizeStudyCalculation` retains the latest successful result for identical immutable arguments, with no cache entry for failed calculations. Each mounted study tab owns its adapter instance. The forecast reader uses the existing weakly keyed time-boundary cache. Treat derived results as read-only and replace input objects/arrays on updates.
- Practice reuses its ordered card IDs, card lookup, selected-word IDs, display index, typed answer keys and MCQ score keys. The original basic Practice pool was already memoized; this extends reuse to its derived values. The shared session hook memoizes retry-pool and queue comparisons, while direction changes still remap entries and retries still reset as before.
- Review uses the F.7C.3A eligibility snapshot, now with `asOf` recording its computation timestamp. The selected pool, eligible-folder aggregation and folder display are reused until their inputs change. Word lookups preserve first-match behavior; pool IDs are already unique. Review queue reconciliation and encounter progress are memoized. Rating previews still run with the current clock, and submissions still validate fresh eligibility and storage revisions.
- Forecast reuse ends at the earliest future due timestamp, entry into the 10-minute waiting window, next prospective eligible time, local midnight, or calendar-context change. Rewinding time outside the cached interval forces a recomputation. The countdown itself is computed from live `now`. Errors retain the existing UI handling.

## Verification

34 new assertions: pool and count equivalence, ordering, lookup maps, stable identity reuse, scope/data/membership changes, typed direction, deletion, rating and Undo, due-time and waiting-window boundaries, clock rewind, midnight quota reset, invalid/duplicate forecast records, failure recovery, immutability. All 970 independently executable assertions in 34 suites passed; expected full total 1,333 in 48 suites. Strict independent TS compilation, 12 modified/new TS/TSX syntax checks, architecture (123 shared files), and six benchmark-runner tests passed. Full npm test is blocked by unavailable Vite; full lint/build and React interaction tests must be performed locally. No claim of verified browser CPU or heap measurements.

## Benchmarks

Seven new study operations: five warmed derived lookups, changed selection with an already computed eligibility snapshot, and changed data (new data identity after a synthetic rating, fresh eligibility plus pool construction). Existing named operations remain full calculations for continuity; the forecast now also computes its validity boundary. Fixture generation unchanged. Full profile has 52 operations, core 39; four standard datasets yield 208 full-profile operation measurements and 1,040 timing samples with five runs. Benchmark setup explicitly prepares warmed values outside the timed region. It also prepares these values for larger datasets, so very large runs still incur initialization costs even when expensive operations are skipped.

`benchmarks/f7c3c-study-memo.json` records independent paired fresh-versus-warm measurements for the five derived calculations, plus changed selection/data. Linux Node 22.16.0, seed 42, max 5 history records/card, 15 measured repetitions with 2 warmups; alternating order. Fresh measurements use a new adapter instance and exclude its construction; Review pool/count comparisons use an already prepared eligibility snapshot in both paths. Warm samples average 100 calls; they are not comparable to individual-call p95 values or end-to-end renders. Equality verified outside timed regions. Changed-data timing includes eligibility scan but excludes rating computation and storage; changed-selection timing uses a partial selection. Synthetic data is not written to browser storage.

At 10,000 entries (ms): Practice derived pool 49.166 fresh / 0.000053 warm; Review pool 23.881 / 0.000088; Review counts 83.980 / 0.000084; folder display 32.587 / 0.000082; forecast 80.803 / 0.065970. Very small cache-hit numbers are indicative only; batch averaging and runtime effects preclude precise latency claims. Changed data 62.761 ms, changed selection 39.178 ms. Actual React render timings and memory overhead remain unmeasured. Queue and rating-preview correctness require local manual verification.

## Local checks

Run `npm test`, `npm run lint`, `npm run build`, `npm run check:architecture`, `npm run benchmark:test`, plus `runVocabularyDiagnostics()` in browser console. Check Practice directions, retry/restart, previous answers, folder changes; Review ratings, Undo, Shift folder location, suspension, newly due cards, waiting-window transition, midnight quota and countdown. Run `npm run benchmark -- --size 100,1000,5000,10000 --seed 42 --history 5 --runs 5 --out benchmark-results/F7C3C-Local`.
