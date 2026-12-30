# K.4C.2 — Kanji side readings and missing JLPT fallback

Supersedes the reading layout in K.4C and K.4C.1. Both question faces hide recorded readings by default; CTRL or SHIFT reveal them (SHIFT also displays location). Existing Show readings checkbox remains the persistent override. Both answer faces display readings automatically.

The shared feature-local KanjiStudyFace now uses a balanced three-column row whenever a character is visible, with on'yomi left, character center, kun'yomi right. The equal side tracks keep the character horizontally centered even when one or both readings are absent. Labels remain above individual reading strings; multiple readings wrap and use slash separators. English-only Japanese-recall question hints retain the existing two-column reading-only layout below the meaning; the target character is not revealed. No reading-specific study modes introduced.

The owner's 300px maximum width and 20px horizontal gap remain in kanjiStudy.css, as does the Japanese-recall secondary meaning font-size clamp(20px, 2.5vw, 28px). Entries without JLPT now show a muted em dash on both faces in both directions. Existing JLPT colors and other modules are unchanged.

Verification: 106/106 regression suites, 3762 passing assertions; 43 Kanji Practice rendering checks. lint, build, architecture, benchmark:test and bundle:audit passed. Browser test now expects 35 checks; test compiled but native browser/visual result not verified in this environment. Run npm run kanji:practice-ui:test locally and check actual card spacing. No data/schema/scheduler/reference changes.
