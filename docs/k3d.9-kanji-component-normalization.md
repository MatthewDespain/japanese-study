# K.3D.9 — Kanji Component Normalization & Presentation Refinement

The installed v2 KANJIDIC2/KanjiVG packs, manifest, raw geometry, frequency metadata and IndexedDB schemas remain unchanged. No reference rebuild is needed.

The reusable, pure normalizeKanjiComponents(character, components) function converts the raw annotated source tree into a learner-facing tree. The view memoizes it per diagram.
- Merge only explicit numbered split parts within the same sibling scope and occurrence number. Require a distinct consecutive sequence starting at 1, non-overlapping strokes, and compatible original labels. Keep the first source position, sorted exact union of stroke indices and children from all fragments. Unsplit repeated elements (林, 森, 品), separate numbered occurrences and ambiguous annotations remain distinct.
- Suppress redundant components named after the root or their immediate containing component, promoting their meaningful children. If nothing remains: "No smaller components."
- Promote children from unlabelled structural containers only if the children cover all of the container's strokes and the container has no original-form annotation. Keep unknown leaves and partly described containers with stroke previews and count, not visible placeholder labels. Accessible expansion controls retain a descriptive name.
- Retain the component hierarchy, highlighting, and links to matching entries. Part/occurrence metadata is internal to the source data.
- The normalized tree is a presentation aid, not an invented linguistic or historical decomposition.

## Correction registry
Path: src/features/kanji/reference/kanjiComponentCorrections.ts
Each item specifies the containing character, the exact one-based KanjiVG stroke indices, replacement element, source URL and reason. Only unidentified groups with that exact stroke set are corrected. Existing source labels always win. Add corrections only after checking the source diagram and a reliable component reference. Do not match solely by stroke count or position, or infer labels automatically.

The first reviewed entry labels 毎 strokes [1,2] as 𠂉. The registry is deliberately small and leaves unsupported groups anonymous. No assets or personal records are rewritten. The actual user-installed dataset should be checked locally for matching groups.

## Tests
npm test, npm run lint, npm run build, npm run check:architecture, npm run benchmark:test, npm run kanji:reference-ui:test.
Also manually expand 毋, 毎, 林, 森, 品, a character with a numbered split occurrence (e.g. 圖) and a linked nested component; verify preservation of hierarchy, source stroke highlighting and navigation. The prior 叛 annotation warning is unchanged.
