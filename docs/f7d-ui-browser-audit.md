# F.7D — UI/UX, accessibility and browser interaction audit

Current request reopens F.7D for actual inspection following F.7C (and the documentation-only F.7E delivery). Baseline: available F.7C closeout source with F.7E documentation. No separate F.7D-only source was present. The owner subsequently verified layouts at different resolutions and accepted remaining formatting refinements for later production work. Final two interaction changes below await local smoke verification. No scheduler, repository, migration, data model, or dependency change.

## F.7D.1 — Consistency

Inspected shared LibraryLayout/LibraryTable, folder explorer/picker/dialogs, import wizard, study cards/navigation/settings/completion/rating controls and Vocabulary tab composition. Existing primary Previous/Next, warm beige cards, shared controls, part-of-speech presentation, progress indicators and reduced-motion card animations are retained. Corrected cramped tab/navigation/quiz layouts at narrow widths and light foreground colors; no redesign. Shared palette changes apply to pages beyond Vocabulary. The exact color ratios below are computed from declared opaque CSS tokens, not sampled from actual rendering.

| Foreground | White | Off-white | Beige sidebar | Light green |
| --- | ---:| ---:| ---:| ---:|
| Secondary old #787878 | 4.42 | 4.32 | 3.92 | 3.53 |
| Secondary new #666666 | 5.74 | 5.62 | 5.10 | 4.59 |
| Primary old #52796F | 4.86 | 4.75 | 4.31 | 3.88 |
| Primary new #46685F | 6.17 | 6.04 | 5.48 | 4.93 |

The new shared color tokens reach a 4.5:1 normal-text contrast target on the four named backgrounds. Not a comprehensive contrast or WCAG conformance claim; check actual text, badges, controls, focus and disabled/selected states locally.

## F.7D.2 — Keyboard/focus and input

- Global study shortcuts now gate on any open native dialog or aria-modal surface, not only the key event target. Ignore consumed, repeated or composing/IME-229 key events before any shortcut including Ctrl+Z. Existing Space, Enter, Previous/Next, digit and Ctrl/Shift hint behavior retained. Modifier hints are not scheduling actions.
- Import source always inserts a separator on unmodified Tab. At the owner's request the optional mode checkbox has been removed. Shift+Tab retains its previous native behavior. Instructions remain programmatically associated; IME-229 events are ignored. No data-format change.
- Vocabulary owns one folder selection for Library, Practice and Review for the lifetime of the mounted page. The existing Library expansion key is now the common preference. A session wrapper keeps expansion available when a tab unmounts even if a persistent save fails. Legacy per-study-tab expansion keys are left untouched and no longer used. Folder management UI remains tab-scoped. Only expansion persists across page reloads, as before; selection is shared across tabs, not persisted across reloads.
- Existing native dialog behavior, focus restoration, folder selection and context-menu keyboard handlers inspected; real browser checks needed for nested modal stack, keyboard focus order, drag-and-drop, and Japanese IME.

## F.7D.3 — Accessible study and responsive layout

- Flashcard's button accessible name points to the currently visible face rather than only a generic action; hidden face not referenced. Action instructions move to a separate description. Keep passive typed-answer card noninteractive.
- MCQ choices expose enabled digit shortcuts and text identifying the correct and selected incorrect choices in addition to colors/marks; Review rating buttons are a named group. Existing disabled-choice behavior and opacity are preserved.
- Narrow study containers: settings grid can shrink, review ratings stack in two columns, and MCQ/typed content grows naturally rather than being constrained by the fixed desktop height, including desktop split layouts under 420px. Normal desktop fixed-height presentation remains unchanged; at narrow widths quiz and flashcard heights may differ intentionally to preserve readability. Vocabulary tabs wrap below 420px.
- This is a source review, not a screen reader or browser-rendered audit. No blanket conformance claims.

## F.7D.4 — Real-browser acceptance checklist

Run a *disposable* fresh origin (first confirm it is unused), not the origin containing your real study data:

```powershell
npm run dev -- --port 5193 --strictPort
```

Open http://localhost:5193 and choose Vocab. Activate IndexedDB if requested on the disposable origin; import the following TSV (or use the existing Load example action). Do not restore over personal data for testing.

```tsv
Japanese	Furigana	English	Part of Speech
地理	[ち][り]	geography	Noun
余韻	[よ][いん]	lingering impression	Noun
今日	[きょう]	today	Noun
楽しむ	[たの]しむ	to enjoy	Verb
美しい	[うつく]しい	beautiful	Adjective
平和	[へい][わ]	peace	Noun
```

### Desktop and responsive (1440×900, 1024×768, 768×900, 390×844, 320×640; also 200% zoom)

- Library, Practice, Review headers, navigation, folders, controls and dialogs remain reachable. No page-wide horizontal overflow; the library table may scroll horizontally inside its own pane. At small widths tabs wrap; rating/quiz controls and settings remain visible. Check desktop folder pane at maximum width and normal/fullscreen study.
- Long Japanese terms with grouped/per-kanji readings, long English meanings, file paths and MCQ choices remain readable; no clipped content or unclickable control. Narrow quizzes may grow in height. Test reduced-motion emulation; respect existing reduced-motion rule.
- Inspect text contrast and keyboard focus on sidebar, tabs, filters, menu, dialog close/confirm, quiz/rating controls and study card.

### Library and importer
- Add/edit with duplicate error, cancel and reload; no unexpected writes. Tab through input fields/buttons and use Escape; focus returns to the trigger or a meaningful remaining target. Verify custom folder/management/deletion dialogs and native context menu replacement.
- Keyboard-only folder selection/clear/select-all/expand, folder pane resize and keyboard table selection (arrows, Shift, Ctrl+A, Escape, context menu/Shift+F10). Right-click actions, multi-selection, search/sort/pagination and POS label toggles. Drag test entries into first/last valid folder, including Custom Content confirmation and cancel; verify both scroll and assignment behavior.
- Paste TSV; Tab inserts a literal separator and updates text; Shift+Tab moves focus out. No mode checkbox. Verify selection replacement, IME and no loss of input. Complete import wizard and verify duplicate/invalid handling. Escape with edited data opens discard warning; repeated Escape never silently discards or disables later Import. Keep editing and explicit discard work. Real CSV/Excel may be additionally tested.

### Shared folder state
- Expand one nested branch, collapse another and check only a subset of folders in Library. Switch to Practice and Review, verify exact open and checked branches and appropriate study pools. Change checkboxes and expansion in Review, switch back through Practice and Library. Verify Clear, Select All, partially checked ancestors, empty selections and deletion of a selected folder; no stale IDs are used. Folder assignment dialogs and study-session semantics remain independent.

### Practice
- Folder changes dynamically reconcile queue. Empty selection and no-distractor fallback remain understandable. Default Japanese, change direction without restarting, shuffle unvisited/current, previous/next, finish/back and restart. Confirm flashcard answer face exposes actual visible term/meaning, not generic name only (DevTools accessibility tree or NVDA); hidden answer must not be part of pre-reveal name.
- Space reveal/hide, Enter/Right advance, Left previous; Ctrl reading only; Shift reading plus path. Verify focus on card/navigation buttons, checkbox, selects, links, and dialog. With dialog open press Space/Enter/arrow/digits/Ctrl+Z: no study action behind it. Check key release/window blur.
- MCQ correct/incorrect, choice numbers/keyboard shortcuts, selection retention on Previous and Go back, counts and unanswered, retry incorrect. Verify text in accessibility tree for correct/incorrect markers. Typed input accepts Japanese/kanji readings per existing policy; compose via real Japanese IME, Enter commits IME without submitting, following Enter submits and next Enter advances. Blank skips; prior history preserved. Practice makes no scheduled review writes. Explicit flag/edit are still persistent actions.
- Fullscreen remains in-app and sidebar visible; Escape returns without leaving tab. Confirm animation and reduced motion; tab assignment persists across reload.

### Review
- Due-only automatic shuffle with both directions; no MCQ. Ratings available after reveal; inspect Again/Hard/Good/Easy forecasts, progress, waiting and completion. Rate once using keyboard and click on separate trials; no duplicate write on repeated key. Ctrl+Z undo restores prior schedule; blocked while editing dialog or IME active. Flag/suspend/reset/progress behavior and read-only help dialog remain intact.
- Reload, confirm data integrity and exact due/card/history counts with `await runVocabularyDiagnostics()`. Verify backend indexeddb/healthy true. Practice must not change recorded history counts; scheduled rating and undo should change counts only as expected. Close tab/disposable server after checks. Preserve personal origin untouched.

## Automated verification and limitations

62/62 suites, 1,922/1,922 assertions (five additional shared expansion tests; importer markup assertion now verifies unconditional insertion and no checkbox; earlier face naming, modal/IME and MCQ checks retained). Lint, build, architecture guard (139 shared files), benchmark infrastructure tests (6/6) passed. The Vite server was started, but Playwright could not launch installed Chromium: launcher points to missing executable /usr/lib/chromium/chromium. No live screenshots, computed geometry, keyboard event dispatch, native browser UI checks, screen reader or formal WCAG assessment were performed here. The owner verified responsive layouts locally; final interaction smoke checks above remain required. No independent screen-reader or formal WCAG conformance claim. No new performance benchmark required for this UI-only patch.
