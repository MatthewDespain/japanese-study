# F.7C.2A — Shared folder membership indexing

## Implementation

`buildMembershipIndex` groups valid folder IDs by generic entry ID with a Map and Sets. The Vocabulary adapter builds valid and custom-folder sets once per collection operation. Direct, recursive and selected-folder filtering use this snapshot index, rather than scanning all memberships for every word. Study pools and forecasts inherit the improvement. Folder display and Review counts reuse the same indexing primitive. The single-entry `getWordFolderIds` remains unchanged, including its original ordering and fallback semantics; it also provides an independent reference for equivalence tests.

Indexes are built on demand, not stored or cached across operations. No persistence, schema, scheduling, selection behavior, or UI changes. An index must be rebuilt after its membership or folder snapshot changes. The dominant membership lookup work moves from O(words × memberships) to O(memberships + words + matched memberships), excluding tree traversal and other study work. The index uses extra memory proportional to distinct valid memberships. Existing benchmark operation definitions, fixtures, and default stress-test safeguards remain unchanged.

## Verification

26 new assertions (generic index behavior and exact equivalence against the previous single-entry lookup across three seeded fixtures, duplicate/invalid memberships, direct/recursive/selected scopes, removal and immutability). All 849 dependency-independent assertions across 29 suites passed. Strict TypeScript compilation of these suites passed. Architecture: 116 shared files; benchmark runner: 6 tests passed. Full regression expected 42 suites / 1185 assertions; remaining 336 require installed dependencies. Full npm test blocked by missing Vite; lint/build and actual browser interaction not verified.

## Measurements

`benchmarks/f7c2a-membership.json` and `.csv` contain a targeted six-operation run on the Linux container (Node 22.16.0), four sizes, seed 42, history maximum 5, five samples and one warmup. All four fingerprints match both the original container and user's Windows baseline. The report's core profile is a subset of the original core operations. An initial six-size stress attempt reached the 50,000-entry dataset but exceeded the execution limit before report completion; not counted as a completed run. Measurements are indicative: separate runs with variable container load and a different operation order, not a controlled paired experiment. No Windows post-change measurements yet.

| 10,000 words | F.7C.1 median ms | F.7C.2A median ms |
|---|---:|---:|
| Folder selection | 1215.88 | 32.91 |
| Folder display index | 94.70 | 77.31 |
| Practice pool | 1608.93 | 45.66 |
| Review folder counts | 171.92 | 214.76 |
| Review pool | 1711.84 | 96.21 |
| Review forecast | 2251.92 | 93.37 |

Review counts were already indexed before this change; no consistent speedup is demonstrated, and this remains a F.7C.3 investigation. Search and sort changes are deferred to F.7C.2B/C. Retain the original full local baseline and run the identical benchmark configuration after applying this patch. Compare matching fingerprints and operation names, including p95 and medians; five samples provide only a rough tail estimate.

```powershell
npm run benchmark -- --size 100,1000,5000,10000 --seed 42 --history 5 --runs 5 --out benchmark-results/F7C2A-Local
```
