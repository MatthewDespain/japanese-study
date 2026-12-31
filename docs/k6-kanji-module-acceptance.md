# K.6 — Kanji Module Acceptance Audit

Baseline: accepted K.5D. This audit uses the retained K.5D source snapshot;
it is not an independent checkout of the owner's GitHub repository. The owner
confirmed all K.5 checks passed locally. No production UI, scheduler, data
schema, dependency, storage migration or reference-asset changes are made.
The update adds one cross-module lifecycle suite and its native harness,
a reproducible module-wide benchmark, raw measurements and this report.

## Acceptance matrix

| Area | Evidence / disposition |
| --- | --- |
| Domain/model | Exactly one assigned Unicode kanji and nonempty English meaning required. Optional ordered On'yomi/Kun'yomi, JLPT and Notes; kana script normalization, comma/slash/newline separators, explicit okurigana notation rejected. Exact Unicode identity, no compatibility folding; duplicate prevention in domain, importer and repository. Two independent recall cards only. |
| Library | Shared hierarchy, folder selection, row density, pagination, persisted viewport/filter preferences, search by Japanese/English/readings/romaji, default date-added sort, grade sort from reference data, flagged and JLPT filtering. Fixed columns, overflow disclosure, copy/drag management, Notes and study progress. Existing library and library-reuse regression suites remain green. |
| Importer | Shared parser/mapping/preview/folder workflow, TSV/CSV and spreadsheet input via shared adapter. Current and legacy labels, reordered columns, quoted cells, kana normalization, duplicate/invalid skipping and batch creation covered. |
| Shared folders | Same academic/custom hierarchy, one academic assignment per entry, multiple custom memberships, module-scoped contents and stable folder IDs. Actual lifecycle fixture shares folder with reviewed Grammar and Vocabulary; folder change preserves scheduling and unrelated content. |
| Reference assets | KANJIDIC2 metadata (grade/stroke count/frequency) and KanjiVG stroke/component data kept separate from user records. Packed diagram loads on expanded details; metadata-only grade sort is the intentional exception. Provider caches, absent/failed asset behavior, component corrections, split normalization, self-reference removal, links and animations retain prior contract and tests. Attribution in Settings and Library help. No installed production assets in retained snapshot; verify user's dataset locally. |
| Practice | Shared queue/controls, unrestricted flashcards, four-choice MCQ where unambiguous choices exist (uses other folders, falls back to flashcards when insufficient), Japanese-only typed answer with exact target identity and trimmed outer whitespace. Reading hints and shared face, lazy details. No implicit schedule/history/usage writes. |
| Review | K.5D accepted. Shared SM-2, two recall directions, due-only shuffled flashcards, four ratings, exact timestamps, limits, one-step Undo, flags/suspension/reset, compact events, scoped publication. No algorithm changes. |
| Storage | Shared asynchronous repository and IndexedDB authority, bounded review reads, guarded transactions, exact replay, module isolation, compact history, reset continuity. Full collection Backup V2 includes all three modules and shared hierarchy once; legacy V1 protected. |
| Architecture | App composes modules; domain and feature dependencies pass architecture rules. Shared library, importer, study and storage primitives are reused. No direct feature-to-sibling imports in production, duplicate scheduler or new production bundle. |
| Interaction | Existing static/ARIA and native interaction harnesses cover library/reference/study focus, modifiers, keyboard, reveal, controls and completion. User previously accepted K.5. Native and real viewport checks for K.6 remain local. |
| Performance | Reuses K.3E library benchmark fixture and adds full study projections. 100/1,000/5,000/10,000 entries; benchmark completed, cache reuse verified. Large full validation remains collection-sized. No new optimization required for ordinary course-sized collections. |

## New lifecycle acceptance suite

47 checks in src/app/collection/kanjiAcceptanceTests.ts run actual repository
and study services on synthetic collections. Three isolated databases in
native mode; no production study data. The fixture seeds valid Vocabulary
records via migration projection and a real Grammar entry and rating using
the same entry ID as a Kanji fixture, exercising scope isolation.

Verifies empty scope, current/legacy import header mapping and optional
readings, duplicates/invalid rows, eight independent cards for four entries,
folder counts, reading/meaning search, Practice memoization, MCQ distractor
fallback across preferred selection, exact typed answer, no Practice writes,
review rating and single-card independence, edit/move/rename, private notes,
stale Undo, full collection backup, checksum-valid invalid scheduling
rejection, exact restore, reset lifetime sequence and post-reset rating/Undo,
second restore, delete cascade retaining historical usage, stale folder
mutation, unrepresentable date rejection, synthetic corruption fail-closed
hydration/recovery and foreign module data isolation.

Native command: npm run storage:kanji-acceptance:test.
Expected 47/47, failed 0, cleanup "deleted". The harness closes its own
connections and awaits confirmed database deletion with timeout. The port is
5196. The native suite is not a UI or visual test.

## Reproducible benchmark

    npm run benchmark:kanji-acceptance -- --out benchmark-results/k6-local

Seven measured samples and two warmups per operation, synthetic characters,
two cards per entry, all initially due, no history or network/reference assets.
Warm search uses precomputed keys. MCQ creates one seeded question; cached
operations measure 1,000 calls, not one. Fixture integrity fingerprint checked.
Raw samples and runtime metadata in docs/benchmarks/k6-kanji-acceptance.json
and .csv. These are JS/Node in-memory computations, not native IndexedDB or
browser FPS/network measurements. Timing varies across runs with execution
load, JIT and garbage collection; smaller datasets are not guaranteed faster
on every measured run. This is a scale check rather than a latency SLA.

Median milliseconds from the repeat benchmark (rounded):

| Entries | Search warm | Grade sort | Import preview | Practice rebuild | Review rebuild | MCQ | Full validation |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 0.137 | 0.113 | 4.246 | 0.337 | 2.159 | 0.151 | 13.734 |
| 1,000 | 1.202 | 7.160 | 27.619 | 4.534 | 7.690 | 3.620 | 91.482 |
| 5,000 | 13.723 | 16.169 | 119.918 | 8.887 | 17.267 | 3.516 | 413.293 |
| 10,000 | 4.089 | 11.200 | 77.079 | 30.401 | 31.110 | 8.315 | 232.364 |

At 10,000, p95 Practice 65.386 ms, Review 35.437 ms, full entry/card
validation 243.377 ms. In an initial run Practice was 18.656 ms and Review
27.105 ms median; repeat run illustrates noise. The 5,000 validation median
exceeds the 10,000 median; do not infer a change in complexity from this.
Cached 1,000 calls at 10,000 entries took 0.355 ms Practice and 0.005 ms Review
median (timer/JIT sensitive). Logical JSON projection 9,319,322 UTF-8 bytes
at 10,000 (about 8.89 MiB), excluding histories and public assets; not actual
IndexedDB disk usage. K.5D bounded rating/Undo refresh still applies.
Worst-case semantically overlapping MCQ choices not represented; full
validation/hydration and pool recomputation remain scalable improvement
candidates if real user collections require them.

## Verification and acceptance

- npm test: 113/113 suites, 4120/4120 assertions (47 new), zero failures.
- npm run lint, build, check:architecture, benchmark:test, bundle:audit: pass.
  Vite bundling step 2.15 sec in this run; not entire tsc+build duration.
- python scripts/test_kanji_reference.py: 16 tests passed.
- Benchmark above passed, fixture integrity unchanged.
- Native executable not available; no claim of actual browser interaction
  execution at K.6. Installed KANJIDIC2/KanjiVG data absent from snapshot.
  Verify on user machine using node scripts/verify-kanji-reference.mjs.
  Existing intentional 叛 annotation warning need not be treated as a failure.
- Run storage:kanji-acceptance:test (47), storage:kanji:test (107 total: 85
  repository + 22 activation), storage:kanji-import:test (72), kanji:reference-ui:test
  (31), kanji:practice-ui:test (82), storage:kanji-review:test (119),
  storage:kanji-review-ui:test (29), storage:collection:test (92).
  Stop each server before launching the next. All use synthetic data.
- Manual (disposable entries): library sort/filter/selection persistence,
  import/edit/drag/shared folders, reference details and stroke controls,
  all Practice formats and Review, independent schedules/Undo, notes,
  reference attribution and lazy network loads, keyboard and viewport.
  Never restore a destructive test backup over the real collection.

## Next development phase

K.6 marks final core-module acceptance after user verification; Vocabulary,
Grammar and Kanji are then functionally complete within the agreed designs.
Remaining cross-module work: Settings (including study limits and future
preferences), Statistics, Dashboard, final cross-module polish/accessibility,
hosting/authentication and database migration, production readiness. The
implemented manual flag and automatic leech marker remain distinct; reading-
only or handwriting exercises and extra grammar practice forms are deferred.
No new features should be added as part of the K.6 acceptance gate.
