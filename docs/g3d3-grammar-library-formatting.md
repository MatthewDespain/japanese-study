# G.3D.3 — Grammar Library presentation alignment (first pass)

Baseline: accepted G.3D.2. No repository schema, migrations, scheduler, import logic, or grammar entry model changes.

- Shared study page header and navigation: title 32px, Japanese title 24px; shared Library/Practice/Review tab buttons. Grammar has its own persisted active tab; the two study views are explicit placeholders until the study implementation. Folder selection stays in the Grammar page controller across tab switches.
- The Grammar Library no longer uses the outer card; the folder explorer and results table retain their normal panels as in Vocabulary. Library header has the 40–100px row height slider (72px default), Export, Import and Add Grammar controls. Export remains available. Folder counts are hidden in the explorer to match Vocabulary.
- JLPT multi-select moves beside search, with N5–N1 and Unspecified, using the same multi-select interaction as Vocabulary POS; no selection means all levels. Existing sort controls also move into the toolbar. Search fields and filtering semantics are unchanged.
- Shared folder tag renderer shows icon, academic/custom style, full path tooltip, and +N expansion. Grammar labels are indexed from effective memberships, academic first in course/lesson order then custom by natural path order. Multiple explicit academic assignments and fallback root remain supported.
- Shared presentation styles: src/shared/library/styles/library.css (separate sections for the study page, library header, folder tags and multi-select picker). Grammar table/detail-specific overrides remain in src/features/grammar/library/styles/grammarLibrary.css. Existing Vocabulary imports and fullscreen selector were updated, and its POS inline mode kept.
- Automated regression: 11 additional assertions include rendered Grammar Library, tab controls, filter placement, row density and folder tags. Browser visual/keyboard verification should be performed locally for both module pages.

## G.3D.3 Repair

A reported Windows Vite/PostCSS ENOENT for folderTags.css resolved the relative import outside the project. The four new stylesheet imports were removed and their CSS appended to the existing shared library.css in the original cascade order. The old files are now harmless transition stubs, not dependencies. JavaScript, study behavior, and storage are unchanged from G.3D.3.

## G.3D.3 Repair 2 — Windows module resolution

The shared tab component and configuration previously differed only by case and extension (StudyPageTabs.tsx vs studyPageTabs.ts). Windows resolved the extensionless component import to the .ts config file. The configuration is now studyPageTabConfig.ts. Delete the obsolete studyPageTabs.ts file before applying the cumulative repair ZIP: an archive overlay cannot remove it. Keep StudyPageTabs.tsx. No persistent data or UI behavior changes. The architecture checker now rejects ambiguous case-insensitive JS/TS module basenames across the source tree; three targeted rule tests cover this failure and valid names.
