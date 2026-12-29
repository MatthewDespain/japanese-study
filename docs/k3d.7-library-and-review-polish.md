# K.3D.7 — Additional library and Review polish

- Preserves the user's chosen Noun badge (#f7d8d6 / #9D4C49); no separate
  selected-state Noun badge rule.
- Selected-and-expanded academic tags mix 10% of the active module accent
  into the light module color, down from 22%; use the original accent text.
  Adjust the rule in `src/shared/library/styles/library.css`.
- Every Vocabulary Review answer exposes Vocabulary details, even old entries
  with undefined/blank Notes. The shared NotesPanel displays an em-dash for
  empty notes. Notes are still not shown on the question face. Practice behavior
  is unchanged; the original conditional disclosure remains in Practice.
- Shared LibraryResults adds a compact Top button immediately before the
  Showing count. It scrolls the document to top, smoothly unless reduced
  motion is requested. Does not change filters, folders, selections or page
  index. Existing scroll memory observes the new position.

## Manual checks

1. Select and expand academic entries in all three modules. Check that the
   tag is slightly darker but remains legible, and custom tags are unchanged.
2. Review a Vocabulary word with Notes and one without. Reveal each answer
   and click Vocabulary details; verify formatted notes or an em-dash appear.
   It must not flip the card or change the review state. Advance and confirm
   the next card starts with details collapsed.
3. Scroll down all three libraries and click Top. Compare the footer layout
   and ensure the same current page, filters and selections remain active.
4. With reduced motion enabled, Top should scroll immediately.
