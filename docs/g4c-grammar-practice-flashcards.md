# G.4C — Grammar Practice Flashcards

G.4B's read-only adapter and study pools are now connected to the existing
Grammar Practice route. Review stays a placeholder. No database changes,
new dependencies, Vocabulary-specific source changes, or Grammar Library
stylesheet changes.

## Visual parity and shared UI

- GrammarPractice.tsx follows VocabularyPractice.tsx's structure: shared
  LibraryLayout (280px default resizable folder pane), StudyFolderExplorer,
  study header actions, StudyWindow, StudySettingsPanel, StudyCompletion,
  and the same useStudySession/Keyboard/Fullscreen/Preferences hooks.
- The existing library-section-header and vocab-section-header selectors
  share the same CSS rules. GrammarStudyFace uses VocabularyStudyFace's
  three tracks, font sizes, location placement and secondary answer classes.
  The only domain differences are inline furigana and existing JLPT badge
  colors in place of Vocabulary POS chips. A feature-local CSS file keeps
  English text in the inherited main font, matching Vocabulary.
- The shared study.css supplies card height (440px normal, responsive),
  background, borders, answer offset, animations, navigation, settings,
  keyboard badges, and completion presentation. Its fullscreen page selector
  now covers Grammar as well as Vocabulary. Sidebar remains visible.
- GrammarStudyDetails is a compact, answer-only disclosure rendered through
  StudyWindow's optional cardSupplement slot outside the flip button and
  fixed-height card entry. Its panel reuses GrammarEntryDetails and safe
  GrammarExplanation. It starts collapsed and resets on conceal, card
  change or direction change, including restart/completion navigation. Empty
  optional sections (or the entire disclosure) are omitted. Long explanations
  flow in the page below the card rather than enlarging its fixed height.
  Use native button focus/activation; not nested inside another button.
- Shared StudyCardActions and StudyCompletion accept optional onFlag and
  onSwitch respectively. Vocabulary still supplies both and is unchanged.
  Grammar exposes Edit and read-only Study Progress, not Flag/suspend/reset
  or restart-with-MCQ until the corresponding transactions/formats exist.

## Practice behavior

- Existing stored English/Japanese recall cards, mixed = both cards.
  No card generation or schedule changes.
- Uses Grammar's same checked-folder controller and shared expansion state;
  cleared folders show the same empty state as Vocabulary. Dynamic pool,
  deduplicated membership, stable stored order, current-entry remapping.
- Defaults to Japanese recall, manual shuffle, furigana off. Settings use
  Grammar's existing localStorage key. Only Flashcards is available.
  Unimplemented stored format values are clamped to Flashcards while
  preserving saved directions; G.4D/E will extend the UI policy.
- CTRL reveals furigana, SHIFT reveals furigana and preferred folder path.
  As in Vocabulary, the revealed answer includes annotations. Space flips,
  arrows navigate, Enter advances, S shuffles, F expands, Escape exits
  fullscreen; reuse existing modal and form keyboard guards.
- Shared session counts: cards studied = explicitly traversed/studied cards;
  terms completed = distinct revealed card IDs in current pool, not unique
  Grammar entry IDs. Finish, Restart and Go back supported.
- Edit uses the existing GrammarEntryDialog, pinned snapshot revision and
  library.edit command. On successful save the dialog closes and revealed
  answer is concealed. Card IDs and schedule preserved. No optimistic
  storage changes. Reload-required failures show existing recovery message.
  Ordinary Practice navigation, reveal, shuffle, preferences and completion
  never call scheduling or review history commands.

## Checks and owner acceptance

39 new assertions verify card direction, furigana, shared classes and
controls, detail disclosure content and layout slots, empty selection,
single-card Finish, disabled edit on storage block, read-only progress,
completion, and unavailable-format/flag guards. Existing shared/Vocabulary
and Grammar tests remain intact.

76/76 suites; 2572/2572 assertions; lint, build, architecture (358 TS/TSX
files; seven architecture rule tests), benchmark harness (6 tests), and Vite
dev CSS transforms pass. Static React render checks are not a live browser
or visual comparison; local Chromium executable was missing.

Owner browser verification:
1. Open Vocabulary Practice and Grammar Practice at the same window width.
   Compare headers, folder pane, progress, cards, colors, font sizes, nav,
   settings, fullscreen, and animation. Use one grammar with long text.
2. Select/deselect folders on both pages and switch Library/Practice/Review.
   Check empty state, current card, mixed direction counts, default ordering.
3. Reveal/hide with click and Space. Verify CTRL and SHIFT, annotated answers.
   Open details; verify Formation/Description/Examples, no pre-reveal content,
   collapse on next/previous or hide. Test keyboard focus and long content.
4. Previous, Next, Shuffle, Restart, Finish, Go back; verify counts.
5. Edit existing entry via card; cancel and save, verify data and both cards.
   Inspect Study Progress before and after ordinary Practice; no SRS changes.
6. Fullscreen remains inside application; Escape exits. Reload on Practice
   should retain tab and preferences. No MCQ/typed or rating controls yet.

Next: G.4D — Grammar Multiple-Choice Questions.
