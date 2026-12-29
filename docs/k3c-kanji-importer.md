# K.3C — Kanji Importer

## Accepted baseline

K.3B.2 passed the user-side regression and shared folder drag-and-drop checks.
K.3C adds import to the Kanji Library; Practice/Review and expanded reference
diagrams remain separate milestones.

## Shared architecture

- Grammar and Kanji delegate to `src/shared/import/components/StructuredImportDialog.tsx`.
  The shell owns source, mapping, preview, folder assignment, navigation,
  discard, completion, and in-flight write protection. The pre-existing
  Vocabulary importer continues using the same shared parser, source reader,
  components and styles; its feature workflow is unchanged.
- The Grammar wrapper retains its domain mapping/validation, preview columns,
  wording and folder class (including any locally customized stylesheet).
- Kanji's adapter `src/features/kanji/import/kanjiImport.ts` defines the five
  fields, aliases, positional/header mapping, pure preview and batch builder.
  `KanjiImportDialog.tsx` supplies Kanji-specific content; no Kanji reference
  provider is imported by the importer.
- `useKanjiLibrary.createBatch` calls the existing revision-guarded
  `prepareCreate` and `commit` path. No new stores, schema, card formulas, or
  migration. Both recall directions are independent cards from the existing
  scheduler. The dialog holds a revision snapshot until import commits. A
  concurrent change fails rather than writing against an outdated preview.
- Identity uses exact kanji code points after outer trimming; never normalize
  compatibility ideographs into other characters. Only valid rows reserve
  an identity; invalid earlier rows do not suppress later valid rows.

## Input contract

Headerless positional order: Kanji, English meaning, On'yomi, Kun'yomi, JLPT.
Required: single kanji and English meaning. Optional: both reading lists and
JLPT. Recognized headers support reordering; mapping can be adjusted.
Reading separators: comma, Japanese comma, slash, fullwidth variants, or
newline inside a quoted cell. The domain validator normalizes kana scripts,
deduplicates readings, rejects okurigana notation and non-kana readings.
JLPT labels N5–N1 (case and fullwidth normalized in import); blank accepted.
Unknown mapped-off columns are ignored; surplus cells beyond the source
header/first row are invalid, so quote cells containing a CSV comma.
Shared file support: paste, UTF-8 CSV/TSV/TXT, XLSX/XLS (first worksheet).
Existing limits: 10,000 data rows / 2 million characters / 8 MB file.

## Folder rules and persistence

The batch shares one optional academic lesson and zero or more custom folders.
No selection uses derived Custom Content root. Duplicate and invalid rows are
skipped and never alter stored content, memberships, review progress or history.
Repository preparation validates every input and destination again; valid
entries, their two cards and memberships commit atomically under module and
shared-folder revisions. Retry of the same committed plan is idempotent.
"Import another list" opens a fresh revision/duplicate snapshot.

## Verification

- npm test: 96 suites, 3503 assertions (72 Kanji import, 61 Kanji Library).
- npm run lint, npm run build, npm run check:architecture,
  npm run benchmark:test, npm run bundle:audit.
- New native browser command: `npm run storage:kanji-import:test`.
  Expected 72 passed, 0 failed, cleanup deleted. Uses only a uniquely named
  disposable IndexedDB database. Native browser execution could not be
  performed in the patch environment; run locally. Stop with Ctrl+C afterward.
- Shared shell also passed the existing Grammar importer and Library tests.
- Manual: load sample, review mapping, select one academic plus two custom
  destinations, import and reload. Repeat sample (duplicates), import a mixed
  invalid/valid list and check counts, test a two-column list, upload CSV/Excel,
  test discard and Import another list. Verify existing cards, other module
  libraries, and folder hierarchy remain unchanged. Run a Grammar sample
  through the shared shell, cancel without writing if desired.
