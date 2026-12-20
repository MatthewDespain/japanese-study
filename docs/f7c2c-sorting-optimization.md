# F.7C.2C — Sorting optimization

Baseline: F.7C.2B. No persistent schema or interface changes.

- Reuse `Intl.Collator.compare` with exactly the previous explicit locales/options. Default-locale ID tie-break remains unchanged. The Japanese reading key is derived lazily from the trimmed furigana or Japanese spelling and invalidates on source changes. `getPlainReading` is extracted as a dependency-free helper and re-exported from its original module.
- Memoize folder nodes, selected IDs, Library membership selection, scheduling summaries, filters, columns and sorted results using their input references. This relies on the existing immutable React state updates; no persistent cache or data migration. Browser validation still needed.
- Core English benchmark now invokes the exact production comparator. Full benchmark adds `sort Japanese cold (including reading keys)`; existing Japanese sort measures the reusable comparator after warmup. Full profile 40 operations, core 27 unchanged. Fixtures unchanged. Folder sorting measures precomputed folder display, not construction; benchmark does not measure React memoization.
- 18 new assertions compare exact stable order in both directions, cold and warm Japanese sorting, key invalidation and folder tie-breaking. 877/877 independent assertions across 31 suites passed. Full expected 1240 assertions across 45 suites. Architecture 120 files, benchmark runner 6 tests passed. Vite/React/WanaKana unavailable here; local full suite/lint/build and browser validation required.

## Paired comparison

`benchmarks/f7c2c-sorting.json` contains raw measurements from Node 22 Linux using fixture seed 42, history maximum 5, sizes 100/1000/5000/10000, five measured samples and one warmup per implementation. Old reference comparators reproduce the previous source; new comparators are actual production functions. Each timed sort uses the same entries and precomputed folder tags, alternating old/new order, and checks exact reference output outside timing. Japanese cold samples allocate a fresh reading cache; warm samples reuse one. Some independent regression compilation overlapped the benchmark, so absolute timings and speedups are indicative, not controlled hardware guarantees.

At 10000 entries (median ms): Japanese warm 725.20 -> 27.45; Japanese cold 783.37 -> 25.97; English 691.49 -> 17.64; folders 183.38 -> 24.98. Cold and warm medians vary with runtime conditions; do not infer cold is intrinsically faster. Folder target 20 ms not reached in container. No React rendering measured.

## Local verification

Run `npm test`, `npm run lint`, `npm run build`, `npm run check:architecture`, `npm run benchmark:test`. Verify ascending and descending sorting, numeric/case ties, editing/import/deletion, folder rename/move, page navigation, row selection and scheduling sorts after review/flag/suspension. Run:

```powershell
npm run benchmark -- --size 100,1000,5000,10000 --seed 42 --history 5 --runs 5 --out benchmark-results/F7C2C-Local
```

Compare the full profile with F.7C.2B. Targets remain Japanese and English 30 ms, folders 20 ms at 10000 entries. No strict timing assertions are added to regression tests.
