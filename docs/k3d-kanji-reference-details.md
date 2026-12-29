# K.3D — Kanji Reference Data & Expanded Entry Integration

Accepted baseline: K.3C. The six named Kanji Library columns remain, with
a narrow seventh (unlabelled) disclosure column. Folders changes from 26%
to 21%, the remaining five widths are otherwise unchanged. Expansion uses
the shared LibraryTable row/detail slot, with independent row selection,
keyboard-accessible disclosure, sortable columns, and fixed table layout.

## Reference lifecycle
- No catalog or diagram request is made by an initially collapsed library
  using the default date sort, nor by an empty library. Grade sorting is
  the existing deliberate exception: lightweight catalog only.
- Expanded visible rows mount KanjiReferenceDetails. Its effect requests
  the selected character's metadata and diagram independently. Late
  promises are ignored following collapse/unmount, retry, or character/provider
  change. The source may finish an already in-flight fetch; no hidden SVG
  or animation is retained when the row is collapsed.
- Grade sorting and details use one inert local provider instance.
  Manifest/catalog are single-flight; the existing packed-provider cache
  keeps at most four packs and 128 individual diagrams. A pack can contain
  128 characters, but no other characters' SVGs are rendered.
- Missing indexed characters require no diagram request. Failed requests
  can be retried; absence and transport failure are distinct. Metadata-only,
  diagram-only, missing grade, unlabelled radicals and differences between
  source stroke counts are supported. Do not modify original study entries.
- No dataset changes or regeneration, schema changes, new dependency,
  backup changes, study changes or repository writes.

## Rendering
The reusable reference component is under features/kanji/reference/components.
SVG path geometry is rendered in order, using pathLength=1 and native path
nodes; no raw markup injection. The animation begins automatically on
mount, Replay restarts only the animation. Reduced motion displays the
completed diagram. Radical thumbnails highlight exact source stroke ranges
even if disjoint. KANJIDIC2 classical radical number/symbol is separate from
KanjiVG annotations; both source names and licenses are linked inline.

Tuning:
- reference/styles/kanjiReferenceDetails.css:
  --kanji-stroke-diagram-size (190px), stroke-width, detail section spacing,
  thumbnail size, animation and reduced-motion CSS.
- reference/components/KanjiStrokeDiagram.tsx:
  STROKE_DURATION_MS (450) and STROKE_GAP_MS (100).
- library/styles/kanjiLibrary.css: fixed column widths and expanded-row
  connection styling. Detail density obeys shared libraryRowMetrics
  (40–100 spacing; 20–40 text scaling); diagram remains legible.

## Verification
npm test: 97 suites, 3529 assertions, including 24 new reference
presentation assertions and two new collapsed Library checks.
npm run lint / build / check:architecture / benchmark:test / bundle:audit.
New browser fixture: npm run kanji:reference-ui:test (port 5192,
18 expected checks). No personal database or installed reference assets
needed. The fixture uses actual Library components with synthetic reference
data and tests first expansion, collapse, deferred fetch, retry, replay,
cache reuse, partial data, radical highlighting and grade sorting.
Native browser could not run in patch environment (Chromium executable
missing). Run this check and the following manual checks locally.

Manual: expand a known kanji (e.g. 山), replay, check colored radical
thumbnails; expand a second entry, collapse either row, change row height;
select, right-click, edit and drag as before. In DevTools Network with a
fresh page and default date sort, filter "kanji-reference": no requests
until expansion, then manifest/catalog and a diagram pack. Collapse and
reopen within cache; no repeated fetch. Grade sorting alone should request
only metadata. For 叛 the unlabelled source annotation should still
highlight its strokes. Verify reference assets are already installed and
use a metadata-only kanji to check missing diagram behavior.
