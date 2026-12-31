# K.5C — Kanji Review Interface

Baseline K.5B (accepted). Kanji's Review tab now uses the actual spaced
repetition repository. No schema, scheduling configuration, reference
asset or dependency changes. No history is written merely by opening
Review, selecting folders or revealing a card. Practice stays unrestricted.

## Shared implementation

- `shared/study/hooks/useStructuredReviewAvailability.ts`: generic revision-
  and day-pinned availability read and deadline-aware cached projection.
  Grammar and Kanji have thin typed adapters with independent scopes.
  Global due statistic, folder counts, selected cards and next deadline
  come from the same authoritative pool. Midnight/focus/visibility changes
  re-read the day; no history hydration. Same-day refresh retains the last
  verified display without permitting writes. Errors fail closed.
- `shared/study/components/StructuredReview.tsx`: common due-only session
  using the existing queue, ratings, progress, completion, keyboard,
  fullscreen, help and folder explorer. Stable feature components supply
  the card face, Study Progress and Edit Entry dialog. Grade/undo go through
  the K.5B confirmed transaction flow. No manual shuffle, MCQ, typed-answer
  or next/previous controls.
- `shared/study/components/StructuredReviewCard.tsx`: shared vertical flip
  and separate answer-only details toggle, with lazy mounting on expansion.
  Grammar's existing public component interfaces remain available.
- `features/kanji/study/components/KanjiReview.tsx`: binds Kanji-specific
  record, controller, card, edit and management components.
- `KanjiReviewCard.tsx`: reuses Kanji Practice face and reference details.
  English recall shows Kanji, Japanese recall shows English; hints reveal
  On'yomi and Kun'yomi without revealing a hidden target. The answer includes
  readings with the same side layout. SHIFT includes the folder path.
  Empty JLPT uses an em-dash. Notes, stroke animation, numbering, controls,
  school grade, frequency and hierarchical components are lazy; no navigation
  away from the active review. Reference loading is independent of scheduling.
- The header due count now honors eligibility (suspension, deadlines, limits)
  instead of counting every timestamp in the past.

## Controls

Space / click: reveal or conceal. Ratings appear only when revealed.
1 / 2 / 3 / 4: Again / Hard / Good / Easy. Ctrl+Z: undo the last valid
committed rating (not a multi-step history editor). CTRL: readings.
SHIFT: readings and location. F: expand within the app; Escape exits.
Study Progress: flag, suspend/resume, reset. Edit Kanji: existing editor.
Focused stroke and component controls keep their own keyboard behavior.

Visual design follows Grammar and Vocabulary, using Kanji's existing purple
theme and existing semantic rating colors. The Show readings checkbox matches
Grammar's Show furigana checkbox and Kanji Practice. No new CSS overrides.

## Verification

Node suite: 111/111 suites and 4034/4034 assertions, including 57 new Kanji
Review interface/availability assertions. Existing Grammar interface,
repository, backup and Kanji Practice assertions retained. Static markup does
not substitute for native interaction testing.

`npm run storage:kanji-review-ui:test`: 29 checks expected in an isolated
random database. Real repository connection, shared-folder version fence,
real controller, synthetic Kanji and reference data, no production storage.
Checks initial queue/global count, reading modifiers, lazy loading,
stroke step, component expansion, rating and undo, duplicate click,
retained DOM during flag refresh, suspend/resume, folder changes, completion,
reopen and confirmed temporary database deletion.
Run the existing `storage:grammar-review-ui:test` (23 checks), since both
modules use the extracted common UI. Browser-native checks require local
verification. Also run the repository and collection checks from K.5B.

Next: K.5D — end-to-end Spaced Repetition Integration Audit, then K.6 Kanji
Module Acceptance Audit.
