# K.3D.4 — Entry editing refinements

- Vocabulary Add/Edit uses one Japanese input with inline bracket annotations. Examples:
  楽[たの]しむ, 余[よ]韻[いん], 余韻[よ][いん], 今日[きょう].
  The preview and saving use the same parser. The existing storage fields
  `japanese` and `furigana` are preserved, as are import contracts and review
  history. Plain Japanese without readings is valid. If readings are supplied,
  use a single reading per contiguous kanji group or one reading per character;
  malformed/incomplete annotations cannot be saved. Unchanged legacy readings
  remain exact, including older readings which cannot be aligned.
- Vocabulary's Add button and form submit say "Add vocab". Part of Speech has
  9px leading padding (previously 5px) in its normal three-column layout.
- All Add/Edit dialogs share `useEntryDiscard.ts` and
  `components/EntryDiscardDialog.tsx` under `src/shared/library`.
  Cancel, Escape, and the close X prompt only when draft values or folder
  assignments differ from the initial values. Keep editing preserves the draft.
  Discard performs no write; the existing entry is unchanged. A previously
  populated but restored form closes normally, as does an untouched form with
  default folder selections. The prompt follows the import warning styling. Since K.3D.5, a fresh Escape
  after the 500ms delay dismisses the warning without discarding the draft.
  Repeated Escape cannot dismiss it. Saving remains protected.

## Customize library column widths

Each table is fixed-layout; use percentages totaling 100%. The last, unlabeled
column contains the expanded details control (and Clear Filters when active).

| Column | Vocabulary | Grammar | Kanji |
|---|---:|---:|---:|
| Japanese / Grammar / Kanji | 23% | 25% | 10% |
| Meaning | 28% | 31% | 22% |
| Part of Speech | 18% | — | — |
| On'yomi | — | — | 14% |
| Kun'yomi | — | — | 14% |
| JLPT | — | 11% | 8% |
| Folders | 26% | 28% | 27% |
| Expand | 5% | 5% | 5% |

Edit the numbered `thead th:nth-child(n)` width rules in:
- `src/features/vocabulary/library/styles/library.css`
- `src/features/grammar/library/styles/grammarLibrary.css`
- `src/features/kanji/library/styles/kanjiLibrary.css`

Column sizing is independent of row density.

## Manual regression

- Add vocabulary in each inline format, inspect the preview, save, then reopen
  and verify existing readings, study cards, and duplicate detection.
- Confirm an invalid annotation cannot be saved; unannotated vocabulary works.
- In all three Add/Edit windows, close unchanged forms normally, including
  preselected folders. Change text, notes, selections, or folders, then try
  Cancel, Escape, and the X. Keep editing must retain everything, while Discard
  must close without modifying storage. Check repeated Escape does not discard.
- Restore the original values and verify no unnecessary warning.
- Edit from Vocabulary/Grammar Practice and Review as well as the Library.
- Confirm checkbox alignment and all column proportions.
