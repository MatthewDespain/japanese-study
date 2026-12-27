# G.4A — Shared Study Architecture & Integration Audit

Status: audit complete; implementation proposals awaiting owner acceptance.
Baseline: G.3D.10 source. The owner locally adjusted the two Grammar-only CSS
variables for JLPT padding and divider padding to 12px. This audit does not
overwrite that stylesheet, any executable code, or any user data. Grammar
Practice and Review are still placeholders. This is not a performance benchmark
or a native-browser acceptance test.

## 1. Findings and reuse decisions

The shared foundation is sufficient. Reuse the existing mechanisms, not the
Vocabulary feature as a dependency. The architecture guard requires shared
code to be feature-independent and features to import only their own feature
or shared code. Keep Grammar entry/answer semantics, persistence and form
composition within Grammar. Avoid one giant configurable study page, generic
record conversion to VocabularyWord, or premature Kanji-specific contracts.

| Concern | Evidence in current source | Disposition |
| --- | --- | --- |
| Cards and identity | `grammar/storage/grammarRecords.ts`, `grammarRepository.ts`: both directions are created atomically on entry creation; ID is JSON.stringify([entryId,direction]); card position and scheduler state are already persisted. Edits preserve cards. | Reuse existing records; no regeneration, new schema, or migration. |
| Study adapter | `shared/study/types/study.ts`, `engine/eligibility.ts`: generic ID/direction/due/suspension callbacks; Practice ignores due/suspension, Review filters them. | Add a Grammar adapter over GrammarEntryRecord and GrammarCardRecord with entryId, not wordId. |
| Membership | `shared/folders/repository/sharedFolderDomain.ts` and `grammarRepository.read()`: verified, ordered entries and cards, effectiveFolderIds, shared nodes, feature-local memberships, counts and pinned revisions. Vocabulary retains implicit lesson assignments. | Consume the existing projection. No second hierarchy, no Vocabulary folder lookup, no separate per-tab folder state. |
| Folder presentation | `shared/library/folderTags.ts`, `shared/folders/sharedFolderViewState.ts`, `StudyFolderExplorer.tsx`. | Shared checked/expanded state and explorer. Use Grammar effective memberships and existing tags. Extract a small location-selection helper only if needed. |
| Practice pool/order | `vocabularyStudyPool.ts`, `vocabularyStudyMemo.ts`: select entries, filter cards, order from entry array, build by-ID maps; memoize immutable inputs. | Implement Grammar pool with persisted entry/card order, shared eligibility and memo helper. Can extract a small generic ordered projection if both feature adapters benefit; avoid copying Vocabulary's Review methods into Grammar Practice. |
| Session | `engine/session.ts`, `queue.ts`, `completion.ts`, `retry.ts`, `hooks/useStudySession.ts`. | Reuse unchanged: reconcile dynamic folders, keep current card where possible, remap direction by entry, active/unseen shuffle, finish/back/restart/retry, encounter tracking. |
| Preferences | `engine/preferences.ts`, `useStudyPreferences.ts`; Vocabulary directions, format policy, and key live in vocabularyStudyPreferences.ts. | Separate Grammar preference key; default Japanese, flashcards, current stable order, no automatic Practice shuffle. No schedule/state/history in localStorage. |
| Rendering | `StudyWindow`, `StudyCard`, `StudySettingsPanel`, `ShowAnswerButton`, `StudyCompletion`, `StudyFolderExplorer`, `LibraryLayout`. | Reuse presentation slots and controllers. Feature supplies title, labels, error state, face, and settings. VocabularyPractice remains an integration example, not a module dependency. |
| Rich detail | StudyCard is a single flip button containing span faces; card action buttons already use sibling overlays. GrammarEntryDetails/GrammarExplanation already render structured content safely. | Place an answer-only disclosure outside the flip button/rotor, visually attached to the card, not a nested button, details/summary, or block-level content inside the button. Extend narrow optional slots if needed. Reuse Grammar sections; no empty section. |
| Japanese text | VocabularyStudyFace uses two-field FuriganaText; Grammar inlineFurigana and InlineFuriganaText handle embedded annotations in all fields. | Grammar face and choices use inline component, plain text for keys/accessible status, recorded readings only. CTRL shows reading, SHIFT reading + path; answer main reading behavior matches Vocabulary. |
| Fullscreen | useStudyFullscreen is generic; study.css page-heading selector is still scoped to .vocab-page. | Extend selector explicitly to Grammar (or use a common opt-in page class); preserve app-local expansion, sidebar and Escape. Do not relocate CSS imports. |
| MCQ | `engine/multipleChoice.ts`, `quizHistory.ts`, useMultipleChoice, MultipleChoiceCard. Engine returns 2–4 choices or null; Vocabulary ranking uses POS/course. | Grammar own prepared text keys and ranking, same session cache and UI. Selected folders first, then whole Grammar collection. Four distinct viable choices or safe fallback, no fabricated or ambiguous distractors. |
| Typed answer | `engine/typedAnswer.ts`, useTypedAnswer, TypedAnswerCard. Current comparator is NFKC + trim only; Vocabulary is Japanese-only. Grammar identity already ignores whitespace and tilde variants for recall, not uniqueness. | Introduce optional per-question comparator in shared submission/hook (default unchanged); use Grammar recall policy, not generic broad normalization. Confirm English typed policy in G.4E. |
| Card management | GrammarStudyProgress already projects intervals and flags, but read-only. Grammar library controller handles entry and folder commands only; StudyCardActions currently requires flag/edit/progress. | Reuse GrammarEntryDialog and progress inspection; add narrow optional action capability for unsupported flag. Implement actual metadata/reset transactions at G.5 (or explicitly approved earlier substep), not fake/no-op flags. |
| Review | shared scheduler, daily-limit functions, review queue, clock, progress, forecasts, ratings and completion UI exist. Vocabulary review lifecycle + storage are feature-specific. Grammar cards contain compact SM-2 state with top-level dueAt. | G.5: adapt Grammar card state, implement scoped eligibility/daily usage, preview/commit/undo/reset/leech/flag/suspend, preserve transactional rules. GrammarDueCount currently only checks dueAt and suspended; align with actual review eligibility when G.5 lands. |
| Performance | `memoizedCalculation.ts`, `preparedEntry.ts`, `timeBoundaryCache.ts`, cached quiz history. Grammar repository hydrates entries/cards/settings/memberships, not initialized full review history. | Reuse caches, stable snapshots and maps. Measure representative large Grammar libraries later; don't claim timings from benchmark harness tests. |

Source paths in table are relative to src/features or src/shared as implied.

## 2. Proposed data flow and invariants

```
Grammar.tsx (one loaded Grammar snapshot + shared folder selection)
  -> GrammarPractice integration
       -> Grammar adapter / study pool / preference normalization
       -> shared eligibility -> ordered card IDs and entry/card lookup maps
       -> shared session controller / quiz histories (memory only)
       -> shared StudyWindow, card/quiz/typed/components
       -> Grammar face, detail disclosure, question/answer policy
       -> explicit Edit via existing Grammar command; read-only Study Progress
       -> later approved explicit card-management commands
  -> GrammarReview (G.5)
       -> Grammar eligibility + scoped scheduling transaction adapter
       -> shared SM-2 / queue / preview controls / review completion
       -> verified repository commit and refresh; no optimistic advancement
```

Repository read remains the authority. Practice consumes existing IDs, does
not synthesize placeholder cards, initialize a scope, call the scheduler,
append review history/daily usage, or write progress on reveal/navigation/quiz
submission/retry/restart. Preferences are UI settings only. Explicit edit is a
separate user-approved content transaction; flags and suspension/reset are
separate commands, not study scoring. Review remains flashcards only,
automatically shuffled, both directions, due and within daily allowance.
No response-time or previous-due-date metrics. Keep established 80% Hard,
50% lapse, 1m/10m learning, 10m relearning, max ease 3.5, max interval 730d,
fuzz, leech flag 6 lapses, exact timestamps and existing new-card behavior.
Daily allowances must be configurable; decide feature vs combined allowance
before cross-feature Settings/Statistics rather than implicitly combining.

## 3. Grammar-specific policies to implement

- English recall: prompt annotated grammar name (reading hidden unless
  requested), answer meaning plus grammar name. Japanese recall: prompt
  meaning, answer grammar name plus meaning. Mixed is both persisted card IDs
  independently. JLPT badge optional; no POS, no generated content.
- Practice order: repository stable entry order then stable card order (not
  current Library search/sort/pagination). Multiple memberships contribute
  once. Selection already resolves tree descendants and includes the derived
  Custom Content fallback. Empty checked set yields no cards. Use actual tree
  depth rather than path string length for SHIFT location; prefer curriculum
  lesson membership, then deepest folder, then alphabetical path and stable ID.
- Answer-only details: Formation, Description, Examples if present;
  collapsed by default, reset on card/direction change or conceal; support
  keyboard focus, aria-expanded/controls, and no flip when expanding.
  For MCQ expose only after submission (if included), not before.
  For typed only after submission. Use normal document flow for long content.
- Counts: existing shared completion terms = revealed *card* IDs, cards =
  explicitly traversed/studied card IDs in current queue. Do not count arrival
  on a folder's first card. Mixed may count two recall cards for one entry;
  retain this established Vocabulary definition unless owner requests a
  separately labelled unique-grammar-point statistic.
- MCQ: normalized full answer + explicit alternatives; remove inline reading
  syntax for keys; normalize canonical Japanese recall variants (whitespace,
  tilde, NFKC); avoid duplicate correct/prompt or overlapping distractor keys.
  Not semantic NLP: near-synonyms not expressed as equivalents cannot be
  reliably identified. Do not blindly split formation notation or parentheses.
  Prefer selected distinct entries; fallback to all other Grammar entries;
  if fewer than four non-overlapping choices exist even after fallback, use
  flashcard with clearly stated reason. Never duplicate choices, pull Vocabulary
  or Kanji entries, or treat an ungradable question as incorrect. If no
  fallback after edits, do not cache a stale unavailable state forever:
  invalidate when relevant collection content changes (not every rerender).
  Preserve options and first submission on Previous/Next/Go back and folder
  reconciliation; score only current queue; explicit restart/retry begins fresh.
- Typed: reuse matchesGrammarJapaneseAnswer for the displayed grammar name;
  ignore tilde variants and whitespace, annotations, NFKC; preserve meaningful
  punctuation and qualifiers. Deprecated japaneseAnswer never used. Optional
  acceptance of recorded kana reading (not guessed) and English recall grading
  require G.4E owner decision. Recommended English policy if enabled is
  case/spacing/punctuation normalization of explicit user-entered alternatives,
  no semantic similarity or AI grading. Avoid changing Vocabulary's accepted
  answers, Japanese-only direction or IME behavior. Match per question, not
  global regex or weakening repository uniqueness.
- Cache identity: snapshot arrays and maps are immutable; stable selector
  output across renders when inputs unchanged. Cache deterministic text
  preparation only; random sampling stays live per presentation. Memoize folder
  tags separately; only compute details when visible. Scoped history remains
  lazy. Test edits, deletion, folder changes and changed settings; don't use
  updatedAt alone as an invalidation key if content can differ at same timestamp.

## 4. Implementation checkpoints and gates

### G.4B — Grammar Study Adapter and Card Pool
Add feature-local study adapters, pure tests for mapping, existing card IDs,
ordered selection, duplicate membership, empty/fallback folder, directions,
future/suspended Practice cards, and memo invalidation. Build location
projection using shared folder tags; separate preferences key with safe defaults.
No UI, card generation, storage migration, scheduling changes or library CSS
changes. Test no writes on reads/pool construction.

### G.4C — Flashcards and Practice integration
Wire only Practice tab to the existing controller, same folder view and
components. Use GrammarStudyFace and answer-only accessible disclosure;
reuse GrammarEntryDetails and form/progress modal. If needed, narrow shared
slots and optional action callbacks while retaining existing Vocabulary
defaults/markup. Generalize only the fullscreen selector and demonstrated
reusable pieces (not a mega page). Settings offer implemented formats only;
add the others at their checkpoints. Ensure completion/back/shuffle/navigation,
long text and IME/modal-safe shortcuts, full-screen sidebar visibility.
No fake flag action or scheduling writes.

### G.4D — Multiple choice
Grammar-specific key preparation, selected-first fallback ranking and stable
presentation/history, strict four distinct choices or flashcard fallback.
Tests for direction, duplicate/overlapping keys, ambiguous prompts, annotated
text, edit invalidation, empty library and retry scoring. Verify Vocabulary's
existing 2–4 choice behavior unaffected.

### G.4E — Typed answer
Decide exact accepted reading and English alternative policies before coding.
Add optional matcher to shared engine/hook only as necessary; default remains
existing Vocabulary behavior. Verify mixed/format transitions, IME, blank input,
first-response wins, Previous/Go back, retry and scoring. Vocabulary remains
Japanese-only.

### G.4F — Integration and regression acceptance
Automated checks plus owner browser checks for all formats, direction changes,
folder/tab/route synchronization, selected entries with missing optional fields,
long examples/explanations, responsive/keyboard behavior, retry and completion.
Record timing/memory at representative sizes if needed (prefer existing
benchmark harness); compare to baseline. A repository contract/spy or disposable
DB verifies no schedule/history/daily usage writes from Practice. Check
explicit edit preserves IDs and existing state. Approved flag/reset actions
not disguised as Practice scheduling. Keep Review placeholder until G.5.

### G.5 — Review following Practice
G.5A: Grammar repository integration and eligibility with revision-pinned
data/usage; due count parity and tests of independent cards.
G.5B: shared Review UI, queue and previews; exact timestamp, ratings and
live clock, automatic shuffle, both directions, no MCQ/typed.
G.5C: atomic rating + card/history/usage, undo, metadata, reset and leech
transaction safety; durable commit before advancement; identical replay on
unknown outcome, conflict/reload, lazy history and scope isolation.
G.5D: review acceptance, native disposable DB transactions, no user-data
destructive tests. G.6 final audit.

## 5. Baseline verification

Re-ran the standard checks on G.3D.10 source:

- npm test: 74/74 suites, 2475/2475 assertions, zero failures.
- npm run lint: passed.
- npm run build: passed.
- npm run check:architecture: passed; 348 shared/feature TS/TSX files,
  seven architecture tests.
- npm run benchmark:test: six tests passed (harness correctness, not a benchmark).

No product code was changed. These results establish baseline only; they do
not certify future Grammar Practice or Review features. No live IndexedDB or
visual browser tests were performed because the audited features are still
placeholders and no local browser binary was available. User's 12px CSS
changes are local and do not affect this audit.

Recommendation: accept G.4A; proceed to G.4B (adapter and pool, not card
creation or UI). Approve or amend the MCQ fallback, typed-answer policy and
management staging before their respective implementation checkpoints.
