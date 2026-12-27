# G.4D — Grammar Multiple-Choice Practice

## User behavior
- Grammar Practice now offers Flashcards and Multiple choice. Japanese remains the default answering direction; English and Mixed use the two existing independent card IDs. Typed answer is deferred.
- MCQ reuses the Vocabulary question pane, two-column answer controls, feedback colors and opacity, navigation, score, settings, fullscreen and animations. Choices use inline furigana and respect Ctrl/Shift and Show furigana.
- The first answer is locked. Previous/Next, Go back, folder changes, shuffling and switching between Flashcards and MCQ mid-session preserve cached questions and responses for the current practice round. Restarts and retries begin new rounds.
- Grammar details are optional and shown only after the answer has been submitted (or revealed for a fallback flashcard). The disclosure uses the existing transparent centered label and density-matched detail panel. No answer-side flip in normal MCQ.
- Completion displays correct, incorrect and unanswered cards; supports retrying incorrect cards, restarting the full session, restarting in the other format, and Go back. Fallback cards have no quiz submission, so count as unanswered, not incorrect.
- If the entire Grammar library lacks four valid distinct choices, show a clearly labeled flippable card rather than inventing or duplicating answers. Outside-folder distractors never add cards to the selected practice queue.

## Architecture
- `src/features/grammar/study/adapters/grammarMultipleChoice.ts`: deterministic cached preparation of prompt/answer keys, exact name/reading collision normalization, full English keys plus explicit alternatives outside qualifiers, selected-pool ranking, and content identity.
- `src/shared/study/engine/multipleChoice.ts`: new strict four-choice helper, separate from existing Vocabulary's 2–4-choice policy. It randomizes equivalent-priority candidates, finds three pairwise compatible distractors while minimizing outside-folder choices, deduplicates identical key sets, and prunes impossible fallback budgets before searching. The original Vocabulary builder is unchanged.
- `GrammarPractice.tsx`: uses the existing shared quiz history hook and card/session controller. A name/meaning/add/delete content change invalidates cached questions and their submissions (because any entry may provide a distractor). Folder/membership changes and optional explanation edits do not invalidate them. The content epoch is computed once per relevant snapshot, not per render.
- `StudyWindow.tsx` and `MultipleChoiceCard.tsx`: optional answer-details footer for custom presentations, backward-compatible with existing Vocabulary callers.
- User input names and meanings are the only source of answer choices. Exact normalization cannot identify unstated semantic synonyms; ambiguous wording should be edited by the user. No NLP, generated distractors, vocabulary/kanji choices, or learning history writes.
- No database schema or scheduler changes. Edit entry and read-only Study Progress remain available; Grammar flag/suspend/reset and Review are deferred.

## Acceptance
- 77/77 suites, 2,643/2,643 assertions (45 new), lint, build, architecture and benchmark checks.
- Tests cover strict four-choice compatibility and priority, 10,000 outside-pool candidates, ambiguity, inline annotations, stable deterministic selection, content invalidation, history/scoring/retry, persisted MCQ preference, rendered page in Japanese/English/Mixed, fallback and disclosure.
- Manual: inspect the same Vocabulary and Grammar resolution; test choice keyboard/mouse, Ctrl/Shift, previous/back, format/direction switch, small folder borrowing, insufficient library fallback, full screen, long choices, details, retry and stored review progress unchanged.
