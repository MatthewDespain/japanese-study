# K.4D — Kanji Multiple-Choice Practice

## Behavior
- Practice offers Flashcards and Multiple choice; Typed Answer remains gated until K.4E.
- Japanese recall: English meaning prompt, exact kanji options. English recall: kanji prompt, meaning options. Mixed uses both existing independent card IDs. No reading-only exercises.
- Four distinct choices whenever possible. Prefer selected-folder entries, then other entries in the Kanji library. Exclude explicitly overlapping English alternatives and identical Japanese answers. Do not infer synonyms or normalize compatibility ideographs into different characters.
- If four safe choices cannot be generated, present a flashcard fallback rather than inventing choices or scoring a misleading question. A skipped or fallback question is unanswered in MCQ results.
- Keep the first submitted answer and option order when navigating back, switching formats or revisiting completion; an explicit restart clears history. Character/meaning changes invalidate cached questions so outdated answers are not scored. Notes, readings, flags, scheduling and folder changes do not invalidate content.
- Shared MCQ prompt/choices, correct/incorrect feedback, 0.7 opacity for other disabled choices, score between navigation buttons, keyboard 1–4, shared completion, retry incorrect, restart and Go back. Study does not update intervals or history; explicit management actions still work.
- CTRL/SHIFT or Show readings reveal readings for Japanese choices and prompts; SHIFT additionally displays folder path. The prompt retains the JLPT badge or em dash. A submitted answer exposes Kanji details, with lazy original reference assets, stroke playback, components and Notes.
- Existing purple palette, fixed card layout, 300px character-row width and 20px flashcard column gap are preserved. Kanji-specific MCQ option hint dimensions are at the bottom of `src/features/kanji/study/styles/kanjiStudy.css`.

## Architecture
- `kanjiMultipleChoice.ts`: module-local prepared entry adapter, exact kanji identity, shared four-choice builder and normalized English alternatives.
- `meaningChoiceKeys.ts`: shared explicit alternative parsing extracted from Grammar with no intentional change to Grammar behavior.
- `KanjiPractice.tsx`: shared MultipleChoiceCard, useMultipleChoice, useStudySession, StudyWindow, StudyCompletion and keyboard controls. Reuse existing KanjiStudyFace, KanjiStudyDetails, study pool and metadata actions.
- No repository, migration, scheduling, reference asset or backup changes.

## Verification
107/107 regression suites, 3790/3790 assertions (28 new MCQ checks). Lint, production build, architecture, benchmark tests and production bundle audit passed. Browser interaction harness extended to 53 checks; compile/lint verified but browser execution and visual appearance require local verification.

Run:
```powershell
npm test
npm run lint
npm run build
npm run check:architecture
npm run benchmark:test
npm run bundle:audit
npm run kanji:practice-ui:test
```
Manual: use a selected folder with four distinct kanji, then one with only one entry and four distinct kanji across the library. Verify both directions, Mixed, keyboard/CTRL/SHIFT, answer colors and navigation history, completion and retry, expanding Kanji details with animation and component tree, and unchanged review schedules. Try a collection with fewer than four distinct compatible choices to verify ungraded fallback.
