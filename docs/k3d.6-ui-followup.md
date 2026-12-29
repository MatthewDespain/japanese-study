# K.3D.6 — UI follow-up

- The first Escape on a dirty Add/Edit or unfinished Import opens the discard
  warning. A fresh Escape after 500ms invokes the actual discard callback and
  exits both windows. The warning X and Keep editing preserve the draft.
  Explicit discard is available immediately. Held/repeating Escape is ignored.
  Shared delay: `src/shared/components/discardEscape.ts`.
- The selected Noun badge uses #efbcbc with #893735 text in Add/Edit Vocabulary
  (other POS badges and the unselected Noun style are unchanged).
- All tables attach Clear Filters to the final action-only header. Shared
  positioning anchors the button 16px from the trailing table edge without
  changing column widths or increasing the header height. Edit the shared
  rule in `src/shared/library/styles/library.css` if desired.
- Selected AND expanded rows have academic folder badge backgrounds mixed
  with 22% of the active module accent; text also darkens for contrast.
- Entries per page are durable localStorage preferences by module. The old
  session-only page size is the fallback when no durable preference exists;
  page number and scroll remain session-only. No collection changes.
- Vocabulary Notes are rendered with the same shared Notes panel and study
  disclosure controls as Grammar. The disclosure appears only after
  revealing or submitting an answer, only for entries with nonblank notes.
  It works with flashcards, MCQ, typed answers and Review and collapses when
  the answer is concealed or a different encounter starts. Row sizing
  follows the saved Vocabulary library density as in Grammar.

## Browser regression checklist

1. Try both clean and dirty Add/Edit in each module, and empty and unfinished
   Import. Press Escape, then a fresh Escape before the 500ms delay; the
   confirmation must stay open. After 500ms press Escape again; both windows
   close. Hold Escape; do not discard. Try Keep editing and the warning X;
   the original draft must remain. Try explicit Discard.
2. Compare the right edge of Clear Filters in all three modules at the same
   viewport width. Alter Kanji's column widths; the right inset remains 16px.
3. Toggle Noun. Select and expand a row with an academic folder in each
   module. Verify the badges remain distinct and custom tags unchanged.
4. Set distinct page sizes, switch modules and tabs, reload, and reopen the
   browser at the same site origin. Each library keeps its chosen page size.
5. Add a word with formatted Notes. Verify the disclosure is hidden on the
   question side, appears after an answer in all three Practice formats and
   Review, and toggles without changing the answer or moving the queue.
   Navigate, conceal, restart or rate a card: previous Notes must not remain
   open. Words without Notes do not show the disclosure.
