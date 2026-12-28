# G.7 — Application bundle optimization

Baseline: G6.8.3. No storage migrations, changes to card scheduling, user data,
folder semantics, or UI styling were introduced.

## G.7A — Audit

The previous build eagerly imported Vocabulary and most other routes.
Grammar and Excel already used dynamic imports. The initial JS chunk was
512,812 bytes, above the 500,000-byte warning threshold. Global CSS was
522,212 bytes. Fontsource defined both WOFF and WOFF2 representations for
524 font faces (Inter and Noto Sans JP, normal weights 400/500/600/700).

## G.7B — Route splitting

All six page components now use React.lazy at the application composition
boundary (src/app/App.tsx). The sidebar and router stay mounted, and the
main region has a shared accessible loading fallback. The entry's production
manifest contains all six dynamic route imports. Excel and Vocabulary storage
authority remain separate on-demand imports. Shared study dependencies are
automatically factored by Vite/Rolldown; no manual vendor grouping or raised
warning threshold is needed.

## G.7C — Fonts and CSS

Vite's PostCSS configuration removes only the redundant Fontsource WOFF
fallback when its WOFF2 source is present. This targets modern browsers that
already support the application build. All 524 WOFF2 files are byte-identical
to the previous build; all 524 font-face declarations (family, weight, style,
display, unicode ranges) match after excluding WOFF fallbacks. No characters
or weights are removed. No external font service or dependency is introduced.
Older browsers without WOFF2 will use CSS fallback fonts; they are outside
the intended browser support target.

Shared CSS import order and selectors are intentionally unchanged: Grammar
uses several of the Vocabulary-named style rules, so moving those styles
behind Vocabulary would break direct Grammar navigation.

## G.7D — Build results

Measured local builds using the same installed dependencies (decimal kB).
These are static artifact measurements, not browser timings.

| Metric | G6.8.3 | G.7 |
| --- | ---: | ---: |
| Main JS chunk | 512.812 kB | 268.973 kB |
| Dashboard static JS closure | 512.812 kB | 270.511 kB |
| Largest JS chunk | 512.812 kB | 357.784 kB (Excel, lazy) |
| Main stylesheet | 522.212 kB | 486.464 kB |
| WOFF asset count | 524 | 0 |
| WOFF2 asset count | 524 | 524 |
| All output files | 28.785 MB | 13.971 MB (includes new manifest) |

The full JS payload across all chunks is slightly larger (1.033 MB to
1.036 MB), a normal small segmentation cost. Direct Vocabulary/Grammar
visits still require their own route and shared study code; this is not a
universal 47% reduction in every page's transfer cost. Fonts were already
selected by Unicode range in browsers; total deployment size is not what
users download per visit. Gzip sizes in the audit use Node's gzip settings.

Checks: npm test (88/88 suites, 3003/3003 assertions), npm run lint,
npm run build (no chunk-size warning), npm run check:architecture,
npm run benchmark:test, npm run bundle:audit.

Run `npm run build` then `npm run bundle:audit` to inspect the entry
and each route's static dependency closure. The audit fails if a known
route is eagerly linked, Excel or Vocabulary storage is statically linked,
any JS/CSS output exceeds 500 kB, or expected modern font assets are missing
or legacy WOFF assets are emitted. The audit is separate from npm test and
requires a fresh production build.

Browser-level validation remains necessary: use npm run preview, visit all six
routes (including direct URL reloads), switch Library/Practice/Review, test
folder and filter persistence, add/edit/import a sample with rare kanji and
ruby text, confirm the existing data and review progress remain intact.
The execution environment lacks a working Chromium executable; browser
rendering and load-time measurements were not performed here.
