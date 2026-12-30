# K.3E — Kanji Library Acceptance & Architectural Consistency Audit

Accepted baseline: K.3D.13 (owner confirmed local verification and GitHub
checkpoint). Audit used the retained K.3D.13 source snapshot; it is not an
independent checkout or verification of the owner's private GitHub commit.
Scope is the Kanji Library and its foundations, not the yet-unimplemented
Kanji Practice/Review. No production UI, schema, record, schedule, dependency,
reference asset or data changes are made. This checkpoint adds an audit report,
a reproducible benchmark and its results. Browser/native confirmation remains
a local acceptance gate.

## Acceptance matrix

| Area | Evidence / disposition |
| --- | --- |
| Domain (K.1A/K.2A) | One exact Unicode kanji, required meaning, optional normalized ordered kana readings/JLPT/Notes; duplicates rejected at form and repository boundaries. Slash/comma and newline input, no explicit okurigana notation, compatibility characters distinct. Two stable Japanese/English recall cards per entry. No automatic dictionary overwrite of user fields. |
| Storage (K.2B) | Shared async repository, fenced IndexedDB activation, explicit scope isolation, revision guards, atomic create/edit/delete/membership operations, identical-plan unknown-outcome replay, fail-closed conflicts. Shared SM-2 card metadata/reset and targeted card refresh; lazy review history on library reads. V2 collection backup/restore with Kanji scope and V1 compatibility, validated records/history/settings. |
| Library (K.3A) | Shared header, tabs, toolbar/table, folder pane, pagination, row selection, scroll/page-size/filter/density preferences, shared search and sort caches. Kanji-specific grade order (known grades first, stroke count/codepoint tie-break), reading columns, JLPT tags and overflow disclosure. Search matches character/meaning/kana/romaji, not notes. No frequency sort. Columns stay fixed on text size changes. |
| Management (K.3B) | Shared context menu, drag hook, bulk delete preview and confirmation, common folder authority and selection. One academic lesson, multiple custom folders, fallback root; shared folder deletion does not delete other module entries. Edit preserves progress, Study progress supports flag/suspend/reset by card. |
| Import (K.3C) | Shared four-step parser/mapping/validation/preview/assignment/wizard; TSV/CSV and XLSX, header aliases, multi-readings. Distinct exact kanji keys, one-pass duplicate tracking, invalid/duplicate rows skipped, atomic valid batch and two cards each. Notes are not currently mapped (see follow-ups). |
| Reference data (K.2C/K.3D) | Reference data separated from personal entries and backups; local manifest/canonical validation, metadata and packed geometry, cold/default/empty library does not request diagram data; grade sort loads catalog only; expanded row mounts lookup and visualizer. Request coalescing, bounded pack (4) and diagram (128 default) caches; independent missing/unavailable cases and retry, safe SVG paths, collapse ignores stale results. |
| Expanded details (K.3D.x) | Stroke controls, numbering, frequency/unranked, hierarchy and merged split components, reviewed correction registry, linked component outside filters temporarily inserted, Notes always visible, shared text-size policy. No radical section or duplicated attribution footer. |
| Attribution (K.3D.13) | Settings and Kanji help use shared registry/list and ModalDialog; source/license links and adaptation notice retained, public ATTRIBUTION.md remains; no reference fetch for the help button. |
| Architecture | Shared -> shared only, features -> own feature/shared, app composes scopes; no feature-to-sibling imports, portable import names and stylesheet paths checked. Kanji has its own domain/column/import adapters but shares library mechanics and storage service contracts. Keep domain-specific presentation and recall rules independent. |

## Findings and disposition

No blocking source-level functional or dependency findings in the audited
Library scope. The following are bounded limitations / deferred improvements:

1. **Notes import parity.** Kanji Add/Edit and backup support Notes, but
   its five-field importer maps character, meaning, On'yomi, Kun'yomi and JLPT
   only. A Notes column is ignored unless the importer is extended. Grammar
   already maps Notes (legacy Description/Explanation aliases retained).
   Consider a shared optional Notes import field for Vocabulary and Kanji in
   a separate approved enhancement. Not a regression in previously approved
   Kanji import schema.
2. **Large collection validation.** CPU validation is noticeably slower at
   10,000 synthetic entries (see benchmark). Library queries are fast once
   hydrated; real IndexedDB startup/transaction timings are not measured here.
   Do not weaken validation; profile actual hardware and use scope/incremental
   hydration or batching if a production latency budget is exceeded.
3. **Bundle headroom.** Production check passes per-file 500,000-byte budget;
   shared index CSS ~490 KB (largely font CSS and common UI). Monitor before
   adding global styles; route lazy loading and on-demand Excel stay intact.
   Aggregate route bytes can exceed 500 KB, distinct from per-chunk warning.
4. **Reference coverage.** The owner's prior installed schema-v2 report showed
   13,108 metadata records, 6,431 diagrams / 51 packs, 108 source stroke-count
   disagreements and one unlabeled radical annotation for 叛. This is not
   newly reverified here; missing diagrams, count disagreement, and unlabeled
   components are explicitly tolerated/displayed. Do not invent geometry or
   labels. Preserve existing correction registry and license data.
5. **Final visual/accessibility pass.** Native pointer/keyboard, sizing,
   ResizeObserver overflow, modal dismissal and browser layout require local
   verification; defer responsive polish per owner's earlier decision.
   Grade ordering within a grade is a deterministic approximation, not a
   canonical Japanese school curriculum sequence.

## Performance benchmark

Run `npm run benchmark:kanji -- --out benchmark-results/k3e-local`.
This reuses the shared runner, 7 measured samples after 2 warmups at each
of 100/1,000/5,000/10,000 unique synthetic kanji. Two new cards per entry, no
history, synthetic grade data preloaded, default 50-row page, warm search
keys, preview validates an already parsed/mapped source; duplicate case uses
existing collection identities. Fixture result counts and input fingerprints
checked. Synthetic readings/grades are not Japanese learning data. Timings
measure Node CPU work, not browser rendering, IndexedDB, asset download,
cold search normalization, import parse/file loading, or end-to-end save.
Raw reports: docs/benchmarks/k3e-kanji-library-acceptance.json and .csv.

Median milliseconds:

| Entries | Default page | Warm search + sort | Grade sort | Card summaries | New import preview | Duplicate preview | Validate entries + cards |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 0.050 | 0.085 | 0.065 | 0.091 | 1.127 | 0.685 | 2.445 |
| 1,000 | 0.086 | 0.407 | 0.916 | 0.232 | 6.929 | 5.814 | 19.389 |
| 5,000 | 0.392 | 1.701 | 4.094 | 2.292 | 35.607 | 34.449 | 115.569 |
| 10,000 | 1.115 | 3.405 | 10.283 | 3.031 | 74.633 | 168.956 | 620.600 |

At 10,000, p95 search 4.235 ms, grade sort 11.352 ms, duplicate
preview 176.955 ms, entry/card validation 666.787 ms. With 7 samples,
p95 is the maximum measured sample. Logical JSON user-data projection at
10,000 is 9,319,322 UTF-8 bytes (~8.89 MiB), not IndexedDB allocation or
public reference asset size. No history is included. These findings support
normal course-sized library use, not a large-collection performance guarantee.

## Verification

- npm test: 104/104 suites, 3652/3652 assertions, zero failures. Includes
  Kanji domain (121), records (34), repository (82), activation (22),
  reference contracts (55), component normalization (26), importer (72),
  library (65), reference presentation (34), Settings sources (3) and
  shared collection recovery (92). Additional shared and cross-module tests.
- npm run lint, npm run build, npm run check:architecture, npm run
  benchmark:test, npm run bundle:audit: pass.
- python scripts/test_kanji_reference.py: 16 tests pass.
- Actual native/browser tests not rerun locally; Chromium binary unavailable.
  Installed reference assets not present in this snapshot; only ATTRIBUTION.md
  is retained. Run `node scripts/verify-kanji-reference.mjs` on owner's
  installed dataset; do not rebuild or delete a valid dataset for this audit.
- Native owner checks: storage:kanji:test (85 contract + 22 activation),
  storage:kanji-import:test (72 + cleanup deleted), storage:collection:test
  (92 + cleanup deleted), kanji:reference-ui:test (31). Run individually,
  close test server/tab before the next test. Shared folder drop browser
  check /scripts/folder-drop-test.html on the dev server (81). Disposable
  databases only. Do not restore a rehearsal backup over real study data.
- Manual: add/edit optional fields and reject duplicate, test readings overflow,
  filter/sort/clear, folder assignment and cross-module shared selection, drag/
  copy text/Ctrl-drag, persistence of library scroll/page/text size, expand
  stroke playback and component links, empty notes, source help/Settings,
  backup download/rehearsal and unchanged Vocabulary/Grammar. Verify DevTools
  Network: default view and attribution open request no reference assets,
  grade sort fetches metadata only, expansion requests required pack; repeated
  open can use cache.

## Next gate: K.4A — shared study architecture and Kanji integration audit

The storage/card foundation already creates exactly two recall cards per
entry; Practice and Review are still intentional placeholders. Do not claim
Kanji scheduling/answer handling is fully integrated yet. Reuse shared study
session, card presentation, MCQ/history, typed-answer controls, folder pool/
memoization, keyboard shortcuts, scheduler and repository contracts. Define
Kanji adapter and exact Japanese-character typed matching before composing
Practice; reading-only exercises, writing practice and additional card types
remain deferred. Use the already-approved SM-2 scheduling parameters and
actual Kanji Review transaction/rating/undo tests at the Review checkpoint.

Recommendation: accept K.3E after local verification; no new production
changes required before K.4A.
