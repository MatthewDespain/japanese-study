# K.3A — Core Kanji Library

Implemented on the K.2C.2 checkpoint, with no changes to the collection database
schema, backup format, scheduler, or generated reference assets.

## Scope

- Shared StudyPageHeader, StudyPageTabs, persistent tab and filter preferences,
  shared folder selection/expansion, LibraryLayout, toolbar, table, pagination,
  row density and folder tags. Kanji uses the existing purple tokens.
- Summary columns: Kanji, Meaning, On'yomi, Kun'yomi, JLPT, Folders. Fixed
  percentages are in `src/features/kanji/library/styles/kanjiLibrary.css`.
- Readings are displayed as whole kana strings. ResizeObserver measures the
  available cell width and reveals a +N button when additional readings cannot
  fit; clicking reveals the remainder. No diagram content is rendered.
- Date added descending is the default; grade-school order replaces Japanese
  alphabetical ordering. Known school grades sort first, unknown/name grades
  remain last. Within-grade ordering uses stroke count and code point, not a
  claimed official lesson sequence. Column sort supports reading and JLPT too.
- Search character, English meaning, kana and romaji readings. JLPT and flagged
  filters, ascending/descending, folder filters and pagination reuse shared UI.
- Add/Edit uses the existing ModalDialog and folder assignment panel. Kanji and
  meaning required; readings and JLPT optional. Kana normalization, duplicate
  rejection and no-okurigana validation are repeated at the repository boundary.
  One academic lesson plus any number of custom folders; default Custom Content.
  Creation writes two independent SM-2 records. Edit preserves progress.
- Context menu supports Edit and selection actions. Clicking JLPT/Folders opens
  Edit, like Grammar. Full management, entry deletion and folder mutation are
  K.3B. Import remains disabled until K.3C. Practice/Review are placeholders.
- Statistics show total entries, total flashcards, and timestamp-due active cards.
  The due counter includes new cards and excludes suspended cards. Queue-specific
  daily-limit and selected-folder eligibility will be integrated with Review.

## Reference loading

The default library path never reads reference assets. Only choosing grade
sorting with at least one stored entry calls the standalone metadata catalog.
No diagram() calls, stroke SVGs, or animation timers exist in the K.3A library.
A missing metadata asset produces a local status message with deterministic
character-order fallback. Future expanded entries will mount a lazy reference
visualization only while open; that is K.3D.

## Acceptance checks

Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit. Also run the existing native
IndexedDB Kanji and collection checks on Windows.
Use DevTools Network to verify no kanji-reference requests when opening an
empty or default date-sorted library, and only manifest/metadata requests
when choosing grade ordering; no diagram-packs requests.
Add 学, 海, 生, confirm readings/duplicates/folder rule and card counts,
edit and reload, verify search/filters and fixed column widths at 20–100px.
Test +N using several readings and a narrow cell, select and clear folders,
switch between modules and return. Browser interaction remains to be verified
locally: this executor has no working Chromium binary.
