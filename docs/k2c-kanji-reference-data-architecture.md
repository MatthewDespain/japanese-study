# K.2C — Kanji Reference Data Architecture

Baseline: K.2B.3.1, accepted by owner. No database schema, stored Kanji entry,
card, scheduling, folder, or backup format changes.

## Selected sources and boundaries

- KANJIDIC2: James William Breen and EDRDG, CC BY-SA 4.0. Official project:
  https://www.edrdg.org/wiki/KANJIDIC_Project.html ; license:
  https://www.edrdg.org/edrdg/licence.html .
  Extract literal, classical radical number, primary stroke count and grade.
  The first stroke count is the accepted dictionary count, not later
  alternate/miscount values. Do not import meanings, readings or JLPT.
- KanjiVG: Ulrich Apel and contributors, CC BY-SA 3.0. Official project:
  https://kanjivg.tagaini.net/ ; releases:
  https://github.com/KanjiVG/kanjivg/releases .
  Convert canonical (non-variant) SVG files to ordered path geometry and
  groups marked as radicals. Components and classical dictionary radical
  numbers are different source concepts; neither silently overwrites the other.
- The two adapted collections are stored separately with respective licenses
  and attribution in public/kanji-reference/ATTRIBUTION.md. Public data does
  not belong in personal study backups or future hosted user tables.

## Install real data locally (one-time setup, Python 3.10+ standard library)

The patch contains the converter, provider, tests and preview but not the full
third-party source archives: the execution environment cannot download the
upstream assets. Full-source compatibility is therefore still to be checked
locally. The official releases can be downloaded by the owner:

1. Download kanjidic2.xml.gz from https://www.edrdg.org/pub/Nihongo/ .
2. Download a non-variant *-main.zip release from
   https://github.com/KanjiVG/kanjivg/releases .
3. Keep both source files outside the project (e.g. Downloads). Run this
   command from the project root, replacing the KanjiVG file name with the
   downloaded one (PowerShell):

       py -3 scripts/build_kanji_reference.py --kanjidic2 "$env:USERPROFILE\Downloads\kanjidic2.xml.gz" --kanjivg "$env:USERPROFILE\Downloads\kanjivg-20250816-main.zip"

   Or use python instead of py -3 if installed that way. No pip packages.
   The builder prints metadata and diagram counts. No user data is accessed.
   Then run node scripts/verify-kanji-reference.mjs to parse every installed
   record and diagram using the browser provider and report coverage.

The builder validates exact character identity, elementary grade codes,
classical radical and stroke ranges, geometry, ordering, duplicate records
and diagram names. It reads the ZIP directly, never extracts paths from it;
only sanitized path strings and mappings are exported (no embedded scripts,
HTML, SVG attributes or external links). Source SHA-256 hashes and version
labels are recorded in a manifest; source hashes pin identity, not authenticity.
Use official downloads. A failed rebuild leaves the previous manifest intact.
Generated files are:

    public/kanji-reference/
        ATTRIBUTION.md
        manifest.json
        v1/metadata/<source-sha256>.json
        v1/diagrams/<source-sha256>/<hex-code-point>.json

The metadata and geometry remain independent versioned assets. Older version
files are kept so open clients can complete requests. Retain attribution on
deployment and publish applicable license notices; do not commit original
ZIP/XML downloads or personal backups. Generated files may be deployed as
public static data separately from the application bundle.

## Runtime architecture

- KanjiReferenceProvider is replaceable and independent of study repository.
- Manifest and one compact catalog are requested lazily and share an in-flight
  promise. Lookup of the literal is O(1) with a map. Grade sorting can use the
  synchronous preloaded map without one fetch per library row.
- Individual diagrams are fetched only on demand, with concurrent lookups
  deduplicated and a 128-entry LRU cache. Failed requests can be retried.
  New provider instances pick up newly installed versions.
- Missing reference data vs failed/uninstalled data are distinct states.
  The Kanji entry is always valid independently of either.
- Local static assets work without external Internet while the website is
  served locally. No remote dictionary API, persistent browser cache, service
  worker or fully offline hosted-app behavior is implemented in this phase.
- Text and geometry are validated on load; render paths as SVG nodes with
  controlled attributes, never inject raw SVG. Preserve exact code points,
  including supplementary and compatibility characters; no NFC folding.

## School order

Existing school grades 1–6 first, then code 8 (secondary-school jōyō).
Codes 9/10 are name kanji, not school grades. They and missing/ungrouped
records sort after school-grade records in either direction. Within each
school grade use ascending stroke count then numeric Unicode code point;
no authoritative lesson sequence within each grade is implied. Descending
reverses school grades only. This policy can be changed independently of
the data/provider.

## Preview

Start npm run dev, navigate to http://localhost:5173/scripts/kanji-reference.html
(or the port shown by Vite). It does not open the study database. Try 山, 水, 語,
漢 and a rarer character. Confirm grade, primary stroke count, classical
radical, stroke animation and optional radical highlighting. A dictionary
stroke count differing from the diagram is reported rather than overwritten.
The preview is a development tool only; it is not the Library UI. Actual
Library/Practice/Review integration will consume the provider in later phases.
A missing dataset emits an understandable message, not a broken study page.

## Regression

- npm test: 94 suites, 3329 assertions (33 new reference contract checks)
- python scripts/test_kanji_reference.py: six synthetic converter tests
- node scripts/verify-kanji-reference.mjs: complete converter-to-provider smoke
  check on a disposable synthetic installation; run on full assets locally.
- npm run lint; npm run build; npm run check:architecture;
  npm run benchmark:test; npm run bundle:audit.
- Existing Kanji repository and Collection Backup checks unchanged.
- Browser and real full-data import verification are local acceptance tasks.
