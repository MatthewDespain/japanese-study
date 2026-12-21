# F.7C.4A — Storage Capacity Audit

## Scope

Benchmark-only changes. No production storage reads or writes, schema changes, dependencies, scheduling changes or data migration. F.7C.3C remains the application baseline. This audit measures compact JSON value lengths; it does not measure localStorage quotas, on-disk database sizes, JavaScript heap size or write latency. Keys, other application data and storage-engine overhead are excluded. MiB = 1,048,576 bytes. UTF-16 bytes are estimated as twice the code-unit count; neither this nor UTF-8 bytes necessarily equals browser quota accounting.

## Reproduction

From the repository root:

```powershell
npm run storage:audit -- --out benchmark-results/F7C4A-Local
```

The report writes JSON and CSV without overwriting existing files. Use a new output prefix for another run. `npm run storage:audit -- --help` describes the command. The runner uses the same Vite SSR loading approach as the regression/benchmark runner. No app server or browser is necessary.

The audit measures 36 configurations (100, 500, 1,000, 2,500, 5,000, 10,000 words, with exactly 0, 5, 10, 25, 50, 100 reviews per card) and four controls (100, 1,000, 5,000, 10,000 words with the original uniform 0–5 reviews per card). Seed 42; two cards per word. Stream individual cards instead of retaining their full histories across the dataset. The 2-million-record safety bound remains in place. The original `npm run benchmark` history parameter still means a maximum, not an exact count.

Each card is serialized with and without its records, so the difference includes review objects and record separators. Card metadata retains the empty history property/array and separators between cards. Words, folder definitions, membership records, and top-level JSON envelopes complete the exact base total. Separately modeled daily metadata uses unlimited limits and local-calendar-day counts of scheduled new/review-stage records. The generated fixtures originally omit those optional fields; `totalWithDailyMetadata` adds them and `total` excludes them. The modeled daily usage can differ across timezones. No assertion is made that those fields exactly reproduce the user's existing usage records.

## Results

All 40 configurations completed in the Linux Node 22.16.0 environment, using compiled TypeScript audit logic rather than Vite (unavailable here). Raw reports: `benchmarks/f7c4a-capacity.json` and `.csv`. The four control totals and historical record counts matched the F.7C.3C local report. Recreated standard fixtures independently matched all four SHA-256 fingerprints. The exact-history scenarios process 7,258,000 records across their independent datasets, not a single stored collection.

Estimated UTF-16 MiB (base total):

| Entries | 0 | 5 | 10 | 25 | 50 | 100 |
|---:|---:|---:|---:|---:|---:|---:|
|100|0.25|0.71|1.18|2.57|4.90|9.55|
|500|1.20|3.54|5.87|12.88|24.56|47.91|
|1000|2.39|7.08|11.74|25.77|49.14|95.85|
|2500|5.98|17.75|29.42|64.60|123.18|240.27|
|5000|11.96|35.53|58.89|129.31|246.58|480.97|
|10000|23.92|71.09|117.82|258.74|493.36|962.36|

At 10,000 words and 100 reviews per card the base total is 504,801,463 UTF-8 bytes (481.42 MiB) and 504,551,463 UTF-16 code units (962.36 estimated MiB). Review record contents and separators account for 937.55 estimated MiB (97.42%). Daily metadata adds about 154.12 KiB in this UTC modeled scenario. The repeated JSON property names, textual IDs and scheduling metadata are material contributors. Real entries, IDs, folder assignments, rating histories and daily dates vary, so these are synthetic capacity scenarios, not a measured maximum or universal storage requirement.

## Acceptance

20 new audit assertions and all 970 previously independently executable assertions passed (990/990 across 35 suites). Strict TypeScript compilation and unused-local/parameter checks passed for the new dependency graph. Architecture check: 123 shared files. Benchmark runner tests: 6/6. The Vite CLI and full regression runner cannot execute in the container (missing Vite); local lint/build/full regression and audit CLI execution remain necessary. Expected full regression: 49 suites, 1,353 assertions.

Keep the existing format unchanged during F.7C.4A. F.7C.4B should measure actual persistence processing separately, including whole-snapshot serialization and revision checking; F.7C.4C should evaluate a record-oriented backend and migration strategy. Preserve complete history for Statistics. A 5 MiB planning reference is not a verified browser capacity limit. Do not attempt destructive quota probes or write synthetic collections into the user's browser origin.
