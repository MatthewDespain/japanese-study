# K.3B — Kanji Library & Folder Management

Based on K.3A. No schema, backup format, reference assets, or scheduling
algorithm changes. Kanji now uses the existing module hierarchy commands
and shared library selection, keyboard, drag/drop, context-menu and
dialog infrastructure.

## Behavior
- Click/Ctrl/Shift selection and keyboard shortcuts match the other libraries.
  Right-click shows Edit kanji, Study progress, Select all displayed,
  Clear selection, Delete selected. Selection can include other pages.
- Drop an entry or selection onto a custom folder to add membership. Drop
  on a lesson to replace only the academic assignment. Drop on Custom
  Content to open the app-styled organize dialog (replace by default);
  empty replacement falls back to Custom Content. Course and USF root
  are not membership destinations.
- Create, rename, move and delete custom folders through FolderExplorer.
  The shared deletion dialog displays descendant and cross-module membership
  counts; confirmation removes only folders and memberships, not study
  content. Protected course/lesson/root folders cannot be deleted.
- Entry deletion is different: prepare the exact revision-pinned cascade,
  show selected rows and counts of cards, memberships and review events,
  then atomically delete only selected Kanji records. No automatic rebasing
  of a stale preview. Unknown commits replay the exact plan once.
- Study progress uses the shared two-direction dialog. Flag/unflag, suspend/
  resume, reset progress operate on a single card. Reset retains historical
  events, daily usage, flags and suspension. Scoped reads verify matching
  card pairs and history tail, and only the confirmed card is replaced in
  the current snapshot. Daily review queue/rating/undo still belong to K.5.
- Existing purple theme, fixed columns, reading overflow, filters, row
  height, shared folder expansion/selection and lazy reference behavior
  remain unchanged. Import stays disabled until K.3C.

## Shared refactoring
Grammar and Kanji now share organization destination policy, the organize
dialog, and prepared-entry deletion adapter. The existing common
StudyProgressDialog, FolderExplorer, SharedFolderDeleteDialog, LibraryTable
and repository primitives are reused unchanged. Generic SM-2 card management
can be reused by future modules without depending on a feature's UI.
Existing Grammar Review rating service remains unchanged.

## Regression and local acceptance
Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test, npm run bundle:audit. Run the native browser
npm run storage:kanji:test (85 repository + 22 activation checks) and
npm run storage:collection:test in separate server sessions.
On a disposable test folder and entries, check custom-folder create,
rename, move, delete/cancel; cross-module assignment preservation;
single/multiple entry drag; academic replacement; Custom Content dialog;
bulk deletion/cancel; directional flag, suspend, reset and persistence;
Ctrl/A, Shift selection, Escape, Delete, selection across pages. Confirm
no diagram pack fetches and test both Vocabulary and Grammar dialogs
after the shared refactoring. Do not test permanent deletion on real
study materials. No working browser binary was available in the executor;
manual interaction verification is still required.
