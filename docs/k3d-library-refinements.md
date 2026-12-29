# K.3D.1 — Shared Library Refinements & Notes

Accepted baseline K.3D.

- Shared folder deletion details retain the impact grid, count placeholders
  and reserved status line while the async preview is calculated. Permanent
  deletion is disabled until the pinned preview is ready. No storage or
  deletion semantics changed.
- Shared preference reset restores empty query/categories, unflagged filter,
  default Date added descending, all folders and page one. Sort-only changes
  also make Clear Filters available.
- Ctrl (or Command) + mouse drag from a summary row sweeps across visible
  entries. The shared selection model adds every crossed row, preserves
  off-page selections and avoids toggling a row repeatedly. A small (4px)
  movement threshold distinguishes an ordinary Ctrl-click. Pointer capture
  and the drag-start guard prevent native folder drag from competing.
  Unmodified drag remains normal folder assignment; buttons are excluded.
  No visual selection rectangle is rendered.
- NotesEditor, NotesText, NotesPanel, formatting and textarea-autosize
  logic are shared under src/shared/library/notes. Grammar keeps the
  existing persisted explanation field and displays Notes. Vocabulary and
  Kanji have optional notes strings; existing entries without notes remain
  valid. The formatting is the existing safe subset: bold, italic, bullet
  and numbered lists, inline furigana. Notes are not included in search
  or answers. Grammar import recognizes Notes as well as old headers;
  Vocabulary and Kanji import columns are unchanged.
- Vocabulary expands at the right and displays Notes, including an empty
  state. Column widths become 23/28/18/26/5 (5% for disclosure). Kanji
  displays a Notes panel when notes exist, alongside the reference data.
  Grammar omits an empty description/notes panel as before.
- The vocabulary legacy decoder and backup migration permit notes, and
  malformed types fail validation. Kanji validates optional notes at the
  domain and stored-record boundaries. Collection export/restore fixtures
  exercise notes in all three modules. No new store, database version,
  migration, reference-data change or new package dependency.

## Verification
npm test: 99 suites, 3550 assertions.
npm run lint, build, check:architecture, benchmark:test, bundle:audit.
Manual browser tests: compare deletion window size before/after preview;
  verify filter sort reset even with sort alone; Ctrl-click, Ctrl-drag
  forward/backward, Ctrl-drag across already selected rows, drag selected
  entries into a folder without Ctrl; ensure normal buttons work.
Add/edit notes in all modules, including multiline, bold, furigana and
lists; reload, edit, clear notes; confirm no changes to cards or history.
Check Vocabulary and Kanji expansion, Grammar existing text and notes
formatting. Run storage:collection:test, storage:kanji:test, and
kanji:reference-ui:test in the user's browser. Native browser execution
was unavailable in the patch environment.
