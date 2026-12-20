# F.7C.2B — Search indexing

## Implementation

The shared `createSearchIndex` caches derived text with weak object keys and snapshots only the fields used by the preparation function. The Vocabulary adapter retains exactly the previous normalization of the concatenated Japanese spelling, plain reading, romaji and English meaning. The normalized query and folder/POS predicates retain their existing semantics; flag filtering remains outside the text cache. Empty queries skip text preparation. Entries are prepared lazily on first matching-filter lookup; unchanged text fields reuse the result, and replacements or in-place changes rebuild it. No stored data or fixture changes. Weak keys allow abandoned entry objects to be collected; actual reclamation timing is runtime-dependent.

## Benchmark protocol

Run `npm run benchmark -- --size 100,1000,5000,10000 --seed 42 --history 5 --runs 5 --out benchmark-results/F7C2B-Local`. The four original search operation names now represent warmed-cache searches; their pre-optimization timings included preparation each time. Three additional operations measure cold index construction, a cold Japanese query (construction included), and a warm search after replacing one entry. The JSON summary includes the UTF-16 size estimate of the derived search text only, not the actual heap footprint of WeakMap, field arrays, strings and runtime overhead. Fixture fingerprint and persisted payload calculations are unchanged. No speedup is claimed before local measurement.

At 10,000 entries F.7C.2A medians were 242.91 ms Japanese, 203.53 ms romaji, 194.38 ms English, and 34.27 ms combined POS/flags. Targets for warmed searches are 20 ms for each text search and 10 ms combined; cold costs are reported separately.

## Verification

30 dependency-independent suites / 859 assertions passed (including 10 new shared-cache assertions); six benchmark-runner tests and architecture check (118 files) passed. Five new/modified TS files transpile without syntax errors. 27 Vocabulary-specific assertions compare against the previous uncached algorithm and cover edits, filters, imports and deletion. WanaKana and Vite are unavailable here; those assertions, full regression/lint/build and actual production search benchmarks require local execution. Expected regression totals: 44 suites, 1222 assertions. No sorting optimizations or persistent storage changes in this patch.
