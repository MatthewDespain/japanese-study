# K.3B.2 — Shared folder drop and Kanji reading/form repairs

## Folder drop handling
The shared hover-expansion helper previously cleared temporary branches in a
document-level capture listener, before a native drop reached React's folder
row. That can remove a hover-opened lesson destination. The handler now
stops scroll tracking synchronously but schedules expansion cleanup after
the drop dispatch. A coordinate-less final dragleave no longer prematurely
closes the tree. Folder rows also validate dragenter and dragover identically.
No module-specific storage paths or folder rules were changed.

Academic lessons, not the USF root or course containers, receive assignments.
Dropping an entry on a lesson replaces its previous academic lesson while
retaining custom memberships. The Custom Content root retains its existing
confirmation behavior. The patch does not change checked folder filters:
an entry moved to an unchecked lesson may disappear from a filtered library.

## Kanji
- Both slash and comma separators (including fullwidth forms) are accepted
  at the input boundary. The normalized stored representation remains an
  ordered array of individual readings. Okurigana punctuation stays invalid.
- Add/Edit use the requested example placeholders, slash-formatted existing
  readings, and two section separators. The divider knobs live in
  `src/features/kanji/library/styles/kanjiLibrary.css`:
  `--kanji-section-divider` and `--kanji-divider-padding`.
- Slash prefixes are included in the width measurement for the reading-cell
  overflow control; no dangling slash is rendered before +N.

## Verification
- npm test: 95/95 suites, 3425/3425 assertions
- npm run lint, npm run build, npm run check:architecture,
  npm run benchmark:test, npm run bundle:audit
- Browser-only synthetic interaction fixture:
  start npm run dev, open /scripts/folder-drop-test.html and keep the tab in
  the foreground. Expected 39 passed checks, 0 failed. This fixture exercises
  the real shared React drag and folder components using temporary in-memory
  data. It does not access the production repository. Browser execution was
  unavailable in the patch-building environment; run this check locally.
- Manual native drag: in each module, select all folders, drag a test entry
  from one lesson to another (first already expanded, then hover-opened),
  verify the Folders tag and reload. Test bulk selection and confirm custom
  memberships persist. Drop on the USF root or course must not write.
