# Architecture and reusable components

The router mounts feature pages. A feature composes shared controls and supplies its own entry model, storage, search and sort rules, assignment policy, and actions. Shared modules can depend on other shared modules. Keep imports of feature code in the app and feature directories.

```text
src/main.tsx        App entry and development diagnostics
src/app/            Routes, shell styles, and global stylesheet order
src/layouts/        Sidebar and app navigation
src/features/       Route pages and domain workflows
src/shared/         Folder, library, import, and common UI foundations
```

## Folder hierarchy

| Shared API | What it provides | What a feature supplies |
| --- | --- | --- |
| [`FolderExplorer`](../src/shared/folders/components/FolderExplorer.tsx) | Tree navigation, search, tri-state selection, expansion, context actions, folder dialogs, and drop UI | Nodes, memberships, selection and navigation callbacks, create/rename/delete and optional move callbacks, expansion storage, and optional entry-drop rules |
| [`FolderPicker`](../src/shared/folders/components/FolderPicker.tsx) | Destination tree for selecting one folder or configuring single and multiple assignment targets | Nodes, selected IDs, allowed destinations, and selection callback |
| [`FolderDialog`](../src/shared/folders/components/FolderDialog.tsx), [`FolderForm`](../src/shared/folders/components/FolderForm.tsx), and [`FolderManagementDialog`](../src/shared/folders/components/FolderManagementDialog.tsx) | Dialog shell, create/rename form, and folder management workflow | Labels, relevant tree state, and callbacks that perform the operation |
| [`createFolderStorage`](../src/shared/folders/storage.ts) and [`createFolderExpansionStorage`](../src/shared/folders/useFolderExpansion.ts) | Versioned folder persistence and separate expansion preferences | Storage keys, normalization/migration, and default expansion IDs. Both accept an injected storage backend for tests. |

Use the [tree operations](../src/shared/folders/tree.ts), [membership lookups](../src/shared/folders/membership.ts), and [movement planning](../src/shared/folders/movement.ts) to work with folder IDs and hierarchies. `buildFolderNodes` includes the built-in USF course and lesson tree and the Custom Content root. Features can supply their own `FolderNode[]` to the explorer and picker. The supplied folder storage normalizer uses the built-in roots, so a feature with different roots should supply its own `migrate` function to `createFolderStorage`.

For a new library, give each feature separate entry, folder, and expansion storage keys. Use stable entry IDs with `EntryFolderMembership` (`folderId`, `entryId`). Vocabulary uses its existing `wordId` membership field through its [folder storage adapter](../src/features/vocabulary/folders/storage/folderStorage.ts). The feature validates entry drops and commits assignments. The shared explorer handles the drag UI through the [`FolderEntryDrop` contract](../src/shared/folders/folderDrop.ts).

## Library layout and table

| Shared API | What it provides | What a feature supplies |
| --- | --- | --- |
| [`LibraryLayout`](../src/shared/library/components/LibraryLayout.tsx) | Responsive split layout with a resizable folder pane | Folder pane, results content, pane ID, and row height |
| [`LibraryToolbar`](../src/shared/library/components/LibraryToolbar.tsx) and [`LibraryRowHeight`](../src/shared/library/components/LibraryRowHeight.tsx) | Search, selection summary, room for filters, and row-height control | Search text and callback, filter controls, labels, and row-height state |
| [`LibraryTable`](../src/shared/library/components/LibraryTable.tsx) | Sortable headers, entry rendering, pointer and keyboard selection, and hooks for row actions | Visible entries, `LibraryColumn` definitions, stable IDs, accessible row labels, sort state, selection, and optional action callbacks |
| [`LibraryResults`](../src/shared/library/components/LibraryResults.tsx), [`LibraryPagination`](../src/shared/library/components/LibraryPagination.tsx), and [`LibraryContextMenu`](../src/shared/library/components/LibraryContextMenu.tsx) | Results and empty-state layout, page controls, and accessible action menu | Current counts and page state, empty-state content, and action labels and handlers |

Filter the feature's entries by folder and query, sort them with feature comparators, then paginate. [`view.ts`](../src/shared/library/view.ts) supplies filtering and sorting helpers. [`useLibraryPagination`](../src/shared/library/useLibraryPagination.ts) supplies the current page and its entries. Give [`useRowSelection`](../src/shared/library/useRowSelection.ts) the valid entry IDs and the visible page's IDs so it can handle keyboard navigation and range selection in the displayed order.

For Grammar, define grammar-specific columns and sort JLPT levels in the explicit order N5, N4, N3, N2, N1. For Kanji, supply separate on'yomi and kun'yomi columns and their reading comparators. Both features can use the same folder pane and results layout with their own search fields and storage.

## Import workflow

| Shared API | Responsibility |
| --- | --- |
| [`readImportFile`](../src/shared/import/sourceFile.ts) and [`parseImportDocument`](../src/shared/import/delimitedText.ts) | Read supported text and Excel files, use the first worksheet, and parse delimited rows with header and delimiter options |
| [`ImportFieldDefinition`](../src/shared/import/types.ts) and [column mapping helpers](../src/shared/import/columnMapping.ts) | Declare field names, aliases, and required fields, then suggest and validate source mappings |
| [`ImportStepper`](../src/shared/import/components/ImportStepper.tsx), [`ImportSourceStep`](../src/shared/import/components/ImportSourceStep.tsx), [`ImportMappingStep`](../src/shared/import/components/ImportMappingStep.tsx), and [`ImportPreviewStep`](../src/shared/import/components/ImportPreviewStep.tsx) | Render the reusable wizard steps. [`resolveImportNavigation`](../src/shared/import/navigation.ts) validates prerequisites when advancing or jumping between steps. |

The feature maps rows into entries, validates fields, identifies duplicates, supplies preview columns, resolves folder destinations, and commits the accepted rows. Vocabulary's [import dialog](../src/features/vocabulary/import/components/VocabImportDialog.tsx) composes these steps with Vocabulary validation, folder assignment, and batch saves. Its batch workflow also generates the two cards per new word.

## Vocabulary reference implementation

- [`Vocab.tsx`](../src/features/vocabulary/Vocab.tsx) owns route-level tabs and study counts. [`useVocabulary`](../src/features/vocabulary/hooks/useVocabulary.ts) manages entries, cards, and their persistence.
- [`VocabLibrary`](../src/features/vocabulary/library/components/VocabLibrary.tsx) composes the folder pane, toolbar, results, and dialogs. [`useVocabularyLibraryView`](../src/features/vocabulary/library/hooks/useVocabularyLibraryView.ts) assembles folder filtering, search, sort, selection, and pagination. The [column definitions](../src/features/vocabulary/library/components/vocabularyColumns.tsx) provide Vocabulary-specific rendering and comparison.
- The [Vocabulary library hooks](../src/features/vocabulary/library/hooks) handle entry dialogs, context menus, entry drops, and bulk deletion. [Folder utilities](../src/features/vocabulary/folders/utils) own the Vocabulary assignment and bulk-move policies. [Import utilities](../src/features/vocabulary/import/utils) own Vocabulary field handling and batch writes.
- [Spaced repetition](../src/features/vocabulary/flashcards/spacedRepetition.ts) is Vocabulary-owned. Flashcards and Review currently display counts. Shared study sessions and feature-specific Grammar and Kanji libraries are future work.

## Styles and verification

[`src/app/styles.css`](../src/app/styles.css) is the stylesheet entry point. Keep selectors near their owner and preserve the listed cascade when adding overrides. Shared tokens, controls, dialogs, and menus live under [`src/shared/styles`](../src/shared/styles). Feature-specific layout and presentation live with Vocabulary.

Run `npm test`, `npm run lint`, and `npm run build` after changes. The [regression runner](../scripts/run-vocab-tests.mjs) lists the suites and expected assertion counts. For changes to library UI or persistence, also check keyboard interaction, a two-pane desktop layout, a stacked mobile layout, modal fit, and a reload with existing data. The [migration guide](vocabulary-migration.md) covers read-only storage diagnostics.

## F.1 — Shared study foundation

Vocabulary tabs are Library, Practice, and Review. Practice permits all selected
cards; Review permits only due cards, forces flashcard format, and automatically
shuffles. Ratings remain `again`, `hard`, `good`, `easy` (Again, Hard, Good, Easy).
No saved card data or scheduling algorithm changes in this milestone.

`shared/study/types/study.ts` defines the generic adapter, settings and session.
`engine/eligibility.ts` filters by selected entry IDs, directions and due time;
`engine/queue.ts` supplies stable sorting, injected-randomness shuffling and
reconciliation; `engine/session.ts` maintains current card and reveal state.
The feature adapter resolves its own folder membership using the existing folder
system. Callers supply a current timestamp and ordered candidate IDs; shuffled
queues retain surviving IDs and append newly eligible IDs in supplied order.
Navigation is bounded; restarting is an explicit operation. The future UI must
apply effective settings before ordering, periodically refresh due eligibility,
reset presentation state on format changes, and only advance after verified
rating persistence. No React study UI, MCQ engine, or persistence changes yet.

## F.2 — Practice interface

`VocabularyPractice` composes the existing `LibraryLayout`, the shared `StudyFolderExplorer`, and `StudyWindow`. The explorer uses the existing folder selection hook and a read-only `FolderExplorer` mode; folder management remains in the Library. Practice folder expansion has a separate preference key. All folders are selected initially, and folder labels and checkboxes toggle selection. `useStudySession` reconciles eligible card IDs synchronously using the F.1 session engine, preserving the active card and reveal state if it remains eligible. Card navigation is bounded, and Restart returns to the first card. `StudyCard` receives feature-supplied React content. F.2 uses English recall in stored order; direction controls, shuffle, keyboard shortcuts, and fullscreen follow in F.3. Ratings and schedule writes are not performed in F.2. Review remains a placeholder until F.6.
