# K.4E.1 — Kanji study reading refinements

## Layout
- Increase maximum face/reading row width from 300px to 480px and reduce horizontal gap from 20px to 12px. Equal reading tracks keep the kanji centered. Text may still wrap responsively for long readings or narrow windows.
- Japanese MCQ options use the full available inner width, with reading-track gap 4px (formerly 8px), inline padding 8px (formerly 12px), and outer button gap 6px (formerly 10px). No shared option styling or font sizes changed.
- Edit `src/features/kanji/study/styles/kanjiStudy.css` variables `--kanji-reading-max-width`, `--kanji-reading-column-gap`, `--kanji-mcq-reading-column-gap`, `--kanji-mcq-option-padding-inline`, and `--kanji-mcq-option-gap`.

## Reveal behavior
- English-recall MCQ: after any submission (right or wrong), the Japanese prompt automatically displays its readings. English choices remain English.
- Japanese-recall MCQ: after submission, the correct kanji option displays its readings automatically. Other options display readings only with the existing hints. Revisiting a graded question preserves this state.
- When MCQ readings are shown, both labels remain present; each missing reading gets an em dash. Prior to reveal, readings remain hidden unless CTRL/SHIFT or Show readings is used. This also applies to the existing small-library fallback.
- Typed answer remains Japanese-only (K.4E policy); the flipped answer already automatically shows the target kanji and its recorded readings. Flashcard reveal behavior remains unchanged.
- No storage, scheduling, shared UI or other module changes.

## Verification
108 regression suites, 3843 assertions passed (5 added). Lint, build, architecture, benchmark, bundle audit checked. Browser interaction harness extended to 82 checks; compiled/linted, local browser execution required.
