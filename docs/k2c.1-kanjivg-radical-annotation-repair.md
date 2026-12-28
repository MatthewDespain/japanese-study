# K.2C.1 — KanjiVG radical annotation compatibility

User reported K2C converter stopped on 叛 (53db) in the optional radical
validation branch. The manifest was correctly never published. The subsequent
verifier ENOENT was a consequence, not a second storage problem. The exact
downloaded SVG was not accessible to the execution host; the reported branch
can be caused by an unfamiliar classification, absent/long element label,
or an annotation group with no descendant strokes.

KanjiVG stroke geometry and component annotations are separate concerns.
The updated converter validates geometry as before, preserves the source
classification and mapped stroke indices for recognized radical types, and
uses explicit null for an unknown radical label. Multiple recognized
classification tokens are retained. Unsupported classification tokens and
empty groups are reported and omitted, without dropping the stroke diagram.
No guessed radical glyphs are inserted. The browser parser accepts null
labels; the preview labels them "Unlabelled radical". The manifest contains
radicalWarnings with character, group ID and reason; the verifier reports
their count and sample diagnostics. Old manifests without warnings still load.

Genuine invalid stroke geometry, duplicate files, invalid metadata and other
integrity issues remain errors. Geometry failures are aggregated so the user
can see all offending characters in one run. No new manifest is published if
geometry validation fails. If conversion succeeds with optional radical
warnings, the valid stroke diagrams remain available. The converter never
accesses study data. No downloads, migrations or resets are required.

Install K2C.1 over K2C; rerun the same builder command and then the verifier.
If it still fails, send the complete diagnostic or upload the official KanjiVG
archive for exact-source compatibility testing.

Verification:
- 94 suites, 3334/3334 assertions (5 new reference tests).
- 11 Python converter tests including missing labels, combined/unknown
  classifications, empty groups, warning manifest and aggregate failures.
- Synthetic converter/provider end-to-end test recovered an unlabelled radical
  with its stroke mapping and retained the diagram; verifier passed.
- lint, build, architecture, benchmark and production bundle audit passed.
- Full official archive conversion and browser preview remain local checks.
