# K.5C.1 — Review Undo test correction and Kanji reading layout

The Grammar and Kanji Review UI tests previously compared Undo with a card
snapshot taken before setting and clearing its flag. Clearing a flag stores
an explicit false while a fresh card may omit the field. Undo restores the
exact pre-rating record, not the pre-flag record. Both tests now capture cards,
usage and history immediately before rating and verify exact restoration,
including the sibling card. The repository suites also cover unflag/rate/undo.
No scheduler or persistence semantics were changed.

Kanji Japanese-recall English prompts now use the shared three-column
reading row when hints are revealed, placing On'yomi to the left and Kun'yomi
to the right. This shared face is used by Flashcards, MCQ, Typed Answer and
Review. Existing reveal rules and empty-reading placeholders are preserved.
The reading width, gap and meaning column proportions can be adjusted in
src/features/kanji/study/styles/kanjiStudy.css.

Verification in the implementation environment: 111/111 suites, 4039/4039
assertions; lint, build, architecture check, benchmark test and bundle audit
passed. Native browser checks were not executed because the Chromium binary
is unavailable. Run the following locally, stopping each server before the
next:

- npm run storage:kanji-review-ui:test (29 checks)
- npm run storage:grammar-review-ui:test (23 checks)
- npm run kanji:practice-ui:test (82 checks)
- npm run storage:kanji-review:test (85 checks)
- npm run storage:grammar-review:test (75 checks)

Manually verify both hint keys, both recall directions, missing readings,
long English definitions, and keyboard Undo after flagging/unflagging.
