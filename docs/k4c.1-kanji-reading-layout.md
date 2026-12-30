# K.4C.1 — Kanji flashcard reading and typography refinements

Supersedes the reading visibility and dimensions described in K.4C. Both question faces now hide on'yomi and kun'yomi by default. CTRL reveals them temporarily; SHIFT reveals readings and the preferred folder path. The existing Show readings preference still provides persistent visibility when checked. Both answer faces reveal recorded readings automatically. No change to card eligibility, scheduling, history, other modules, reference loading or practice controls.

Preserve the owner's manually adjusted CSS: .kanji-study-card-details max width 300px and .kanji-study-readings gap 8px 20px. Add a dedicated secondary meaning class for Japanese recall answers only: `.study-answer-secondary.kanji-study-secondary-meaning { font-size: clamp(20px, 2.5vw, 28px); }` in src/features/kanji/study/styles/kanjiStudy.css. Adjust those three font values to customize min, responsive, and max size. English recall answer main typography remains shared and unchanged.

Update static and browser checks for hidden and revealed reading states. Expected 40 Kanji Practice rendering assertions, 33 browser interaction checks. Native browser test requires local verification. 
