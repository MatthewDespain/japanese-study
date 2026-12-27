# G.4E — Grammar Typed-Answer Practice

## Scope
Grammar Practice now supports Flashcards, Multiple choice, and Typed answer.
As of G.4E.1, Typed Answer uses Japanese recall only. Flashcards and MCQ retain
Japanese, English and Mixed (two independent cards per entry). The saved direction
preference is restored when leaving Typed Answer. Practice does not submit scheduler ratings, write review events,
or change intervals, daily usage, or due dates. No new storage schema or dependencies.

## Answer policy
- Japanese: canonical grammar name is always the source; ignore whitespace and
  optional ASCII/fullwidth/wave-dash tildes, normalize Unicode width and compare
  hiragana/katakana equivalently. Valid bracket furigana contributes the
  explicitly recorded reading; partially annotated names can keep unannotated
  kanji. No inferred readings, romaji transliteration, guessed conjugations, or
  automatic removal of meaningful qualifiers or punctuation. A supplied spelling
  can contain valid inline furigana; input reading is not used as an alternative
  to excuse an incorrect base spelling.
- Empty input is not graded. Enter on a blank field skips as in Vocabulary.
- The same Grammar answer-key normalization is reused for MCQ collision checks.

Examples: `〜間[あいだ]に` accepts `間に`, `あいだに`, `アイダニ`,
`～ 間 に`. English responses are not accepted in Typed Answer.

## Session integration
- Shared TypedAnswerCard owns focus, keyboard/IME handling, passive flashcard,
  correct/incorrect styles, and Check Answer. Optional answerFooter renders the
  Grammar details toggle only after submission, using StudyWindow's disclosure.
- Shared typed engine and hook accept an optional matcher. Default behavior is
  unchanged for Vocabulary; Grammar supplies its Japanese matcher.
- Drafts, first submitted responses and scores are held
  transiently by card ID, including Previous, Go back, normal in-session format
  changes and folder selection changes. Queue-scoped counts exclude unselected
  cards; unanswered drafts do not count as attempts.
- A retry contains only the incorrectly answered card IDs. Restart and retry
  bump the session epoch and clear responses; switching formats on a completion
  screen or in a retry round restarts the full session. Changes to grammar name,
  meaning, or the set of entries invalidate the active quiz history in both
  formats (shared content revision with G.4D). Optional details, folder edits,
  and scheduling edits do not invalidate quiz history.
- Keyboard: Enter checks a nonblank answer, then advances; while typing,
  Space and arrows behave as editing keys. IME conversion/Enter, repeated and
  modified keys are not treated as submissions. After submit, the answer is
  read-only and the correct answer revealed. CTRL / SHIFT retain the usual
  hints; users can use the normal study buttons.

## Files
- Grammar-specific adapter: `src/features/grammar/study/adapters/grammarTypedAnswer.ts`.
- Shared Grammar answer keys: `src/features/grammar/study/adapters/grammarStudyAnswerKeys.ts`.
- Integration: `src/features/grammar/study/components/GrammarPractice.tsx`.
- Shared matcher injection: `src/shared/study/engine/typedAnswer.ts`,
  `src/shared/study/hooks/useTypedAnswer.ts`.
- Shared answer footer: `src/shared/study/components/TypedAnswerCard.tsx`.
- Tests: `src/features/grammar/study/tests/grammarTypedAnswerTests.tsx`.

## Verification
Run npm test, npm run lint, npm run build, npm run check:architecture,
npm run benchmark:test. The typed-answer suite covers normalization, exact
matching, Japanese-only pool and saved direction preservation, immutability, retry/reset, IME key
handling and server-rendered actual Grammar Practice plus submitted UI states.
Live browser interaction and visual parity should be verified locally.

## G.4E.1 — Grammar entry form
- Add/Edit Grammar share the same Description heading and right-aligned Bold,
  Italic, Bullet list and Numbered list controls. The redundant Explanation and
  usage label is removed. The textarea retains an accessible Description label.
- List buttons operate on the current line or all selected lines, use the existing
  Markdown renderer, replace existing list markers and preserve surrounding
  text. Numbered lists continue an immediately preceding numbered line.
  No automatic Enter continuation is introduced.
- JLPT level reuses the existing grammar-form-section class, so the new
  separator follows the same Grammar-only CSS spacing block and preserves
  the user's 12px divider and JLPT option padding customizations.
