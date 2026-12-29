# K.3D.2 — Shared library selection and Notes polish

## Behavior

- Ctrl/Command + pointer sweep adds traversed rows to the selection, without a
  focus outline on the initial pointer-focused row. Keyboard focus remains visible
  when navigating by keyboard. Short Ctrl-click retains the toggle behavior.
- Captured mouse movement near or past the vertical edge scrolls the existing
  scroll surface using the same 60px edge zone and 500px/s maximum as folder drag.
  Selection follows newly exposed rows. Release, cancellation or window blur stops
  the scroll loop. No drawn selection rectangle.
- All Notes editors start at two visible lines and grow with content; the four
  28×26px toolbar buttons have 13px icons.
- Expanded Grammar and Kanji entries always include a Notes panel. Empty Notes
  display an em dash. Vocabulary's Notes panel uses the same empty state.
- No repository, scheduling, reference assets, or schema changes.

## Add/Edit dialog styling

### Shared form conventions

The active common Add/Edit layout is imported by `src/app/styles.css` from
`src/features/vocabulary/library/styles/entryForm.css`. The similarly named
shared stylesheet is not the active import; edit the active file.

- `.study-dialog .vocab-entry-fields`: gap 14px (Vocabulary and Kanji).
- `.study-dialog .vocab-entry-heading`: gap 6px, margin-bottom 14px.
- `.study-dialog .vocab-form-grid:has(> .vocab-folder-assignment-field) .vocab-entry-fields > .form-field`: gap 3px.
- `.vocab-form-grid:has(> .vocab-folder-assignment-field) .form-field`: gap 5px for nested fields.
- `.study-dialog .vocab-form-grid:has(> .vocab-folder-assignment-field)`: column-gap 20px and final row-gap 28px.
- At desktop widths, `.study-dialog .vocab-form-grid > .vocab-folder-assignment-field`: vertical divider via border-inline-start, plus padding-inline-start 24px.
- `src/shared/styles/forms.css`: .form-field span (13px label); .form-field input/select/textarea (14px); Japanese inputs 17px unless overridden by a module.
- `src/shared/styles/studyDialog.css`: shared dialog title/header/footer styling.

### Notes in all three modules

`src/shared/library/notes/notes.css`, at the top: edit the variables within
`.vocab-form-grid`. Label 13px, input 14px, line height 20px, field gap 8px,
divider padding 12px, divider 1px solid var(--color-border), toolbar width 28px,
height 26px and icon 13px. Grammar inherits its own section gap (6px) and divider
variables; Kanji inherits its own divider variables. For Vocabulary only,
set overrides in `.vocab-form-grid:not(.grammar-form):not(.kanji-form)`.
Set --notes-section-divider: none and --notes-divider-padding: 0px to remove
Vocabulary's horizontal Notes dividers. For Grammar/Kanji, change their
respective module divider variables below to remove all their section dividers.
The initial row count is `rows={2}` in NotesEditor.tsx.

### Grammar

`src/features/grammar/library/styles/grammarLibrary.css`: the Grammar-only
spacing block (`.grammar-form`) controls entry gap 14px; heading gap 4px,
heading margin 8px, label gap 2px, section gap 6px, editor gap 6px,
editor padding 8px, JLPT gap 5px and option inline padding 12px.
--grammar-section-divider and --grammar-divider-padding (12px) control horizontal
lines; use none and 0px to remove. Text sizing: .grammar-form-section h3 (13px),
.grammar-one-line and .grammar-detail-input (14px), shared labels (13px).

### Kanji

`src/features/kanji/library/styles/kanjiLibrary.css`: the .kanji-form block
controls --kanji-section-divider and --kanji-divider-padding (12px).
Use none and 0px to remove horizontal lines. Input sizing is the .kanji-form
.form-field input:not([type=checkbox]) rule (14px); labels use shared 13px.
Kanji currently inherits the 14px shared entry gap; to change Kanji only, add
`.study-dialog .kanji-form .vocab-entry-fields { gap: 12px; }` in this file.

## K.3D.3 — Final layout adjustments

- Vocabulary and Grammar entry section gaps are 14px. Kanji inherits Vocabulary's 14px gap.
- Vocabulary Part of Speech choices use three columns and two rows above 420px,
  preserving the one-column fallback on narrow screens. The JLPT choices are unchanged.
- Kanji first-column header and row cells use a 16px leading inset, like the other libraries.
- For the maximum Ctrl-drag scrolling speed across all libraries, edit
  `MAX_DRAG_SCROLL_SPEED` in `src/shared/folders/folderDragAssist.ts` (500 CSS px/s).
  The same setting also controls folder drag auto-scroll. `DRAG_EDGE_SIZE` (60px)
  controls the edge activation zone.

## Verification

Run npm test, npm run lint, npm run build, npm run check:architecture and
npm run benchmark:test. In each library, test Ctrl-sweep down and up beyond the
viewport with sufficient rows; verify no initial outline, no accidental folder
drag, and stopping on release. Test short Ctrl-click and keyboard Tab/Arrow
navigation. In each Add/Edit dialog, verify two lines, typing/pasting more lines,
shrinking after deleting lines, and formatting toolbar icons/actions. Expand a
Grammar entry with no optional fields and a Kanji entry with no Notes.
