# K.4E — Kanji Typed-Answer Practice

## Behavior
- Practice now offers Flashcards, Multiple choice, and Typed answer. Review remains separate and untouched.
- Typed answer always uses Japanese recall: the English meaning is presented, and the user supplies the exact stored kanji. The Answer in selector is disabled and displays Japanese; the previously saved English/Mixed preference is restored when leaving Typed answer.
- Reuse the existing kanji domain identity matcher: surrounding whitespace is trimmed; kana, romaji, translations, punctuation, extra characters, alternate kanji, compatibility-folded or variation-selector forms are not accepted. No Unicode normalization is applied by the grader. Readings are hints, not additional valid answers.
- Reuse TypedAnswerCard for automatic input focus, IME-safe Enter, Check Answer, flip animation, read-only green/red response, and exact answer on the answer face. No manual answer reveal or automatic grading on navigation.
- Shared session/typed history preserves submitted answers and unsubmitted drafts on navigation and ordinary format switches. Scores are scoped to the current queue. Explicit restart/retry clears history; character/meaning edits invalidate prior quiz content. Changing format from completion or retry follows existing Grammar restart behavior.
- Preserve shared navigation, shuffle, fullscreen, flags, edit, study progress, Correct/Incorrect/Unanswered totals, retry incorrect, Go back, and Restart with flashcards.
- Use existing KanjiStudyFace and KanjiStudyDetails; CTRL/SHIFT show readings on the question, SHIFT additionally shows folder path. Answer face shows readings and the JLPT badge (or em dash). Reference assets are loaded only after expanding details; existing stroke animation, components, Notes and purple styling remain unchanged.
- Practice responses are ephemeral; no review scheduling or history writes. Explicit entry management actions remain available.

## Architecture
- `kanjiTypedAnswer.ts` adapts the existing domain identity policy to the shared TypedAnswerMatcher contract.
- `KanjiPractice.tsx` integrates the shared TypedAnswerCard, useTypedAnswer, StudyWindow, StudyCompletion, and existing Kanji study pool.
- `kanjiStudyPreferences.ts` enables the third format without altering saved direction preference or default format.
- No dependency, IndexedDB, backup, scheduler, reference data, shared component, or CSS changes.

## Verification
108/108 regression suites; 3838/3838 assertions including 48 new Kanji typed-answer checks. Lint, build, architecture, benchmark and bundle audit checked. Browser harness extends from 53 to 74 interactions; compiled/linted, but browser execution requires local verification.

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
Manual: switch from English/Mixed into Typed answer and back, verify exact target kanji, reject a recorded reading, use Japanese IME, check answer and flip, navigate forward/back through drafts and graded responses, expand reference details, complete with correct/incorrect/skipped questions, retry missed cards, and verify unchanged review schedules.
