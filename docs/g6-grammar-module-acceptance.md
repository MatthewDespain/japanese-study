# G.6 — Grammar Module Acceptance Audit

Baseline: G.5D accepted after the user's full local regression checks.
This is the final Grammar checkpoint before Kanji design. No storage migration,
new dependency, scheduling algorithm change, UI redesign or user record rewrite.

## Acceptance matrix

| Area | Evidence / disposition |
| --- | --- |
| Entry identity and validation | Existing Grammar domain suite; grammar and English meaning required; formation, description, examples and JLPT optional; duplicate normalized name prevention; old recall override ignored on study and omitted on new writes. |
| Library | Shared layout, row density, pagination, sorting, folder tags, search, row selection and context menu. Existing rendering/filtering tests. Search excludes descriptions/examples. |
| Import | Shared parsing/mapping/preview/folder assignment, TSV/CSV and spreadsheet input. New aliases recognize current UI labels (Japanese / Japanese grammar, English meaning, Description) and retain old Grammar / Meaning / Explanation labels. Reordered columns and quoted multiline cells covered. |
| Shared folders | Stable IDs, module-specific membership, fallback Custom Content, shared checked/open state. Grammar index, folder tags and Practice source use membership projection; rename/move/delete preserve unrelated content. |
| Practice | Shared session/window/keyboard/flashcard controls; MCQ uses four distinct compatible choices, preferring selected folder and falling back to the global Grammar pool; intentional flashcard fallback when four unambiguous choices are impossible. Typed answer only Japanese, accepts explicit readings, whitespace and tilde variations; no scheduled history or usage. |
| Review | Accepted G.5D baseline: shared SM-2 v1; both recall directions, due-only, auto-shuffle, rating/undo, local daily limits, exact timestamps, leech and suspension behavior. Targeted atomic writes and three-key-read post-transaction refresh unchanged. |
| Storage and recovery | Shared IndexedDB contracts, revision guards and compact review codec. Full collection backup/restore preserves Grammar entries, card pairs, history, daily counters and memberships; protects Vocabulary data. Added v1 state invariants to hydration/backup validation. |
| Architecture | Shared dependencies point only to shared; no feature-to-sibling dependencies; app composes multiple modules. Windows-portable import naming verified. No duplicated scheduler. |
| UI/accessibility | Existing static presentation/ARIA and interaction tests pass; user accepted G.5D native and manual checks. Modal labeling, live statuses, keyboard and disclosures are retained. No new visual claim: repeat local browser verification for this checkpoint. |
| Performance | Read-only projection benchmark at 100/1,000/5,000/10,000 grammar entries; no new architectural bottleneck for ordinary course-sized collections. Details below. |

## Targeted changes

1. Import aliases prevent a header row matching the current field labels from
   accidentally being interpreted as a grammar entry, and prevent Description
   data from being skipped when auto-mapping recognized headers. Explicit
   mapping and headerless input behavior remain supported.
2. Storage validation rejects impossible approved-version SM-2 states:
   non-new cards with zero reviews, incorrect new/learning ease or lapses,
   inconsistent leech marker, out-of-bounds interval/recovery days, nonwhole-day
   graduated interval, relearning without a lapse, and unrepresentable due dates.
   Creation also rejects calendar-overflow timestamps before committing.
   All legitimate v1 cards produced by the approved scheduler remain valid.
   This is fail-closed validation, not a silent repair. Future scheduler
   configuration changes/reset require version-appropriate validation.
3. Native importer harness had an obsolete 44-check success threshold;
   the existing importer suite now has 46 assertions. Corrected the threshold
   and wait for confirmed disposable database deletion.
4. Grammar page reuses the hierarchy array across one-card snapshot refreshes,
   allowing shared folder-selection memoization to survive review transactions.
   No folder-selection behavior or presentation changes.

## End-to-end lifecycle regression

New app-level suite `src/app/collection/grammarAcceptanceTests.ts` uses two
synthetic collections through real repository/service interfaces rather than
mocking the cross-module contract. 43 assertions cover empty scope,
current/legacy import headers, quoted data and validation, card creation,
library search, all three Practice formats, read-only Practice, review rating,
revision-verified refresh, edit/assignment/rename, stale undo, backup, checksum-
valid corruption, restore into an independent store, deletion cascade and
historical daily usage, Vocabulary isolation, unrelated Kanji scope, stale
folder mutation, calendar overflow preflight and durable corruption recovery.
Native test port uses disposable database names and waits for deletion
confirmation after closing connections. No production collection is opened.

## Scale benchmark

Run:

    npm run benchmark:grammar -- --out benchmark-results/g6-local

Uses the existing benchmark runner, two warmups, seven measured samples per
operation. Synthetic rich entries (formation, description, examples, JLPT,
furigana), two cards per entry, all cards new and due, no history. Warm search
tests previously prepared keys; MCQ generates one question using a single
preferred entry and global fallback; cached measurements are **1,000 calls**,
not per call. In-memory JS/Node computation only: no DOM, IndexedDB latency,
cold import/network, or browser FPS claims. Fixture mutation checked by hash.
Seeded question generation uses a fixed deterministic seed. Raw samples and
runtime information in docs/benchmarks/g6-grammar-acceptance.json and .csv.

Median milliseconds from the execution environment (rounded):

| Entries | Search + sort warm | Practice rebuild | Review rebuild | MCQ one question | Full entry/card validation |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 0.269 | 0.153 | 0.403 | 0.320 | 4.218 |
| 1,000 | 1.520 | 1.257 | 2.554 | 1.664 | 34.599 |
| 5,000 | 10.223 | 6.468 | 12.279 | 7.754 | 122.593 |
| 10,000 | 19.543 | 16.084 | 31.078 | 22.070 | 212.924 |

At 10,000, p95 full validation was 340.422 ms and Review pool rebuild
41.995 ms. 1,000 same-input memo calls took 0.139 ms (Practice) and 0.005 ms
(Review) median in this microbenchmark. These tiny times are JIT/timer sensitive;
use as evidence that collection scans are avoided, not a precise browser speedup.
Logical fixture JSON (not on-disk IndexedDB) was 11,097,098 UTF-8 bytes for
10,000 entries including the cards and folder projections; no history. Original
F.7C storage findings remain relevant. No additional optimization mandated
before Kanji; if large collections become common, profile indexed due queries,
incremental search/sorting and initial validation on actual user hardware.
The worst-case overlap-heavy MCQ search is not represented by this fixture.

## Kanji readiness / deferred work

The Kanji route is still a placeholder; its repository scope remains
uninitialized. Shared folder management, repository contracts, library/row
density/filter primitives, ruby renderer, study controllers, scheduling,
compact history, importer and layout are available for reuse.

**Important prerequisite:** the existing collection backup format v1
explicitly refuses an initialized Kanji scope. Before activating Kanji writes,
extend collection backup validation and recovery to support its new domain;
retain backward compatibility for existing Vocabulary/Grammar backups.
Define Kanji-specific identity, reading representation, recall directions and
answer matching before reusing the generic code; do not assume the Grammar
two-card model is correct for Kanji. Keep modules independent.

Deferred cross-module features: study-limit Settings UI, Grammar reset
semantics (history continuity), Statistics/Dashboard, final visual/responsive
and assistive-technology pass, eventual hosted storage authentication and
server-side transaction validation. Do not conflate these with core Grammar
acceptance. There is no native Chromium executable in the execution
environment, so browser/native tests and visual checks need local confirmation.

## Final local checks

- npm test: 85 suites, 2,942 assertions, zero failures.
- npm run lint, npm run build, npm run check:architecture, npm run benchmark:test:
  pass (existing nonblocking Vite chunk-size warning).
- npm run storage:grammar-acceptance:test: 43 expected native assertions,
  cleanup "deleted". Run before accepting G.6.
- npm run storage:grammar:test (60 assertions), storage:grammar-import:test
  (46 plus cleanup), storage:grammar-management:test (24), storage:grammar-review:test
  (66), storage:grammar-review-ui:test (19 plus cleanup), storage:collection:test
  (36). Repeat on local machine; G.5D was accepted by the user.
- Manual: use test entries to import current labels, detect duplicates, edit and
  organize, search and sort, expand details, move between module tabs, use all
  Practice formats (verify no scheduling writes), rate/undo/reload, confirm
  Vocabulary contents remain unchanged, verify folder selection persistence,
  furigana/keyboard/modal/focus and responsive layout. Use a downloaded
  collection backup for recovery; do not restore a destructive test over the
  real collection.

Accept G.6 after local native and manual checks. Then close Grammar and begin
Kanji design rather than duplicating the Grammar implementation.
