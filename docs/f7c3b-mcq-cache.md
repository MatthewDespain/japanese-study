# F.7C.3B — MCQ distractor preparation

## Design

`createPreparedEntry` is a generic WeakMap-backed cache for deterministic preparation. It snapshots the relevant string fields and compares them on each lookup; replacement objects are prepared independently and failed computations are not cached. Vocabulary's question builder prepares Japanese answer keys, English variants, and normalized POS categories once per entry until relevant fields change. Course and selected-folder preferences remain live. The original priority scores, candidate order, shared shuffle/choice algorithm, ambiguity rules, fallback behavior (including two- and three-option questions), and seeded random draw sequence are unchanged. Returned key arrays are copied to protect cached values. No persistence, scheduler, UI or Practice history changes.

The cache reduces repeated preparation, not candidate collection traversal; each question still scans the applicable collection and constructs ranked candidates. Cold generation may be slower and runtime heap use increases. Weak keys allow removed entries to be collected. No measured heap-size claim.

## Verification

26 new assertions cover cache reuse/invalidation, failure recovery, exact legacy question JSON and random stream equivalence across both directions and multiple seeds, changed selection/course/POS, edits, imports/deletion, duplicate IDs, insufficient candidates, returned-key isolation, and fixture immutability. All 936 independently executable assertions pass across 33 suites; full expected 1299 across 47 suites. Strict compilation of these suites passed with local TypeScript. Architecture check 122 files and benchmark runner 6 tests pass. Full Vite regression, lint/build and browser checks require local dependencies (Vite missing in container).

## Benchmarks

The paired report `benchmarks/f7c3b-mcq.json` contains 15 samples per operation/direction/dataset, alternating execution order with two warmups. Same-process comparison against the retained original adapter in the test file, exact question JSON checked outside timed regions. Each cold measurement constructs a fresh builder. Warm builder is populated before measurement. Edit benchmark replaces a single entry (array construction is outside the timed region in the paired report; included in the standard runner). Timing variability and GC remain possible; reference preparation occurs outside timed regions but can affect runtime conditions. No browser rendering or actual heap profiling.

At 10,000 words, paired medians: Japanese old 74.667ms, warm 14.837ms, cold 95.335ms, edit 16.509ms; English old 98.008ms, warm 22.539ms, cold 104.657ms, edit 16.875ms. Warm targets of 10ms not met in this container. Cold costs higher; local evaluation required.

Standard runner preserves prior MCQ operation names (now explicitly warmed per fixture) and adds cold generation for both directions and warm Japanese generation after a single entry replacement. Full 45 operations, core 32, fixture generator unchanged.

Local verification: `npm test`, `npm run lint`, `npm run build`, `npm run check:architecture`, `npm run benchmark:test`. Then `npm run benchmark -- --size 100,1000,5000,10000 --seed 42 --history 5 --runs 5 --out benchmark-results/F7C3B-Local`. Retain previous reports. Verify Practice MCQ navigation, fallback, retry, edits, and no persistent study history changes. Reassess cold/warm tradeoff on Windows before accepting.
