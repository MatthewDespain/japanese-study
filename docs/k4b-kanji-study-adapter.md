# K.4B — Kanji Study Adapter & Card Pool

Baseline: accepted K.4A / K.3E code. This checkpoint is the read-only study foundation; Practice and Review tabs still display their existing placeholders. No user data, migrations, dependency changes, reference assets, scheduler formulas, or database schema changes are included.

## Implemented contracts

- `features/kanji/study/adapters/kanjiStudyAdapter.ts`: projects authoritative entry/card IDs, direction, due timestamp and suspension from persisted records, using the shared StudyAdapter contract.
- `kanjiStudyPool.ts`: typed projection of a verified Kanji snapshot; filters the already resolved shared folder selection, respects effective assignments including fallback, and produces stable entry-position/card-position ordering. Japanese recall, English recall and Mixed use the existing independent card IDs. No duplicate memberships, orphan cards, or unsupported direction accepted into the queue. Practice includes future and suspended cards. All-entry and all-card maps support later MCQ fallback and direction remapping.
- `kanjiStudyMemo.ts` and `kanjiStudyLocation.ts`: caches scoped per mounted controller keyed by immutable entries, cards, folder nodes, memberships, resolved selection, and normalized directions. Path selection is academic-first, then deepest actual folder, alphabetical path, stable ID tie-break. No repeated projection from changes to presentation state. No reference requests.
- `kanjiStudyPreferences.ts`: module-specific preference key, default Japanese recall/flashcards, stable order/no automatic shuffle; global format normalization and separate availability gate (flashcards only until MCQ/typed features land). Typed-answer effective directions are Japanese-only, without mutating saved direction preferences.

## Shared extraction

`src/shared/study/engine/structuredStudyPool.ts` contains the ordered selection/pool/cache implementation previously in Grammar's study adapters; `studyLocations.ts` contains the location projection. Grammar's existing exports remain available as typed wrappers. Kanji and Grammar now share these algorithms rather than copying them. Vocabulary's distinct storage model and adapter remain unchanged. Shared code imports no feature. Single-entry cache semantics and immutable inputs are retained. The canonical direction key uses JSON to avoid delimiter assumptions. The generic pool also restricts the requested directions to supported ones.

Database reads and writes remain repository concerns; adapter, pool and memo are pure calculations. Practice does not write review events, limits, scheduling state or flags. Explicit user-initiated edit/flag/suspend/reset will use existing repository commands when UI is wired.

## Owner-approved presentation requirements for future checkpoints

K.4C: match Vocabulary/Grammar window layout, purple styling and control behavior. On every Japanese flashcard face, arrange reading groups **below the Kanji** in a two-column row: On'yomi label left with its katakana readings beneath; Kun'yomi label right with its hiragana readings beneath. Separate several readings with slashes, allow wrapping, omit absent readings gracefully without shifting the Kanji. Retain Japanese-side default visibility; holding CTRL or SHIFT reveals both recorded readings as a hint where hidden (including the English-only prompt), SHIFT also reveals folder location. Hints never reveal the target Kanji itself on an English-only question. No guessed readings. Keep keyboard navigation and IME safe. 

K.4C, K.4D, K.4E and K.5C: expandable **Kanji details** must be available after reveal/submission in **every** Practice format (Flashcards, MCQ, Typed Answer) and Review. Use the existing Kanji library reference components: animated stroke order and controls, stroke numbering, Kanji information (stroke count, school grade, frequency), expandable component hierarchy and Notes. Use the shared answer disclosure rather than nested controls in a flip button. Keep panels collapsed by default, lazy-mount on explicit expansion, and reset on card/answer change. Missing data must not prevent study. Preserve library component links, but omit navigation away from the active study session inside study details. Match library text size/density. No duplicate reference implementation.

K.4D: four distinct valid MCQ choices with whole-library fallback, both directions; K.4E: exact-character Japanese typed answer only. K.5: shared SM-2 with existing approved parameters; full review limits, history and rating/undo transactions remain out of scope here.

## Verification

105/105 regression suites; 3719/3719 assertions passed (67 new Kanji adapter checks and 58 existing Grammar adapter checks). Tests use the actual Kanji content service with the isolated memory repository and shared topology fixture: existing IDs, ordering, multi-assignment deduplication, empty/unknown/partial selections, Custom fallback, direction eligibility, future and suspended cards, optional readings/notes, cache invalidation, direction remapping, retained lookup maps, path policy, preferences and storage isolation, no mutation or review writes. Basic shared review eligibility is tested independently, but daily-limit/review pool eligibility is not yet implemented.

Lint, build, architecture rules (474 TypeScript/TSX files; 38 stylesheets), benchmark runner (6 tests), and production bundle audit passed. No native browser or user-local database/reference dataset tests performed; no UI feature activated. Verify Grammar, Vocabulary and Kanji Library functionality locally after installing. 

Next: K.4C — Kanji Practice Flashcards.
