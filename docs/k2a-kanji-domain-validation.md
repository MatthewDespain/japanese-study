# K.2A — Kanji Domain Types & Validation

Baseline: JapaneseStudyWebsite-PreK1D (G.7 source). Pure domain checkpoint; no Kanji UI, repository activation, IndexedDB schema change, card creation, schedule change, or reference dataset download.

## Contracts

- `src/features/kanji/types/kanji.ts`: `KanjiInput` (character, meaning, onyomi, kunyomi, optional jlpt), `KanjiEntry` (adds stable id, createdAt, updatedAt). Empty reading arrays represent unspecified readings.
- `src/features/kanji/domain/kanjiIdentity.ts`: exact character identity, duplicate detection with an excluded current entry ID, and exact Japanese recall matching.
- `src/features/kanji/domain/kanjiReadings.ts`: kana-only script/width normalization, text splitting, no inference of readings.
- `src/features/kanji/domain/kanjiValidation.ts`: typed success/error results with field paths and issue codes; separate input and canonical stored entry boundaries.
- `src/shared/data/jlptLevels.ts`: single shared source of N5–N1 constants and validation, re-exported through the existing Grammar path to preserve compatibility.

## Input validation and normalization

The character is a single Unicode unified ideograph or assigned CJK compatibility ideograph, including supplementary-plane characters. Surrounding whitespace is trimmed; NFC/NFKC normalization is intentionally **not** applied to its identity. For example, 神 and 神 may be separate entries. Reject multiple characters, kana, Latin, punctuation, radical symbols, furigana annotations, iteration symbols (々), ideographic zero (〇), and variation-selector sequences at this checkpoint. Exact Japanese recall ignores surrounding whitespace only.

English meaning is one required nonblank string. Surrounding whitespace is trimmed; internal whitespace, punctuation, multiple meanings and formatting remain as supplied. No splitting or semantic deduplication of meaning.

Reading inputs may be strings (comma, Japanese comma, fullwidth comma or newline separated), or arrays of individual strings. Blank text and absent fields default to empty arrays. Explicit blank/nonstring array items are invalid. Each reading is normalized to standard kana of its designated script, including halfwidth and decomposed voiced kana. Prolonged sound marks are preserved, and iteration marks are converted without transliteration. Duplicate readings after normalization are removed in first-seen order. No romaji conversion, no automatic dictionary lookup, no okurigana stripping or guessed readings.

| Input | Field | Normalized |
| --- | --- | --- |
| せい、ｼｮｳ, セイ | onyomi | ["セイ","ショウ"] |
| ナマ, う, イ, なま | kunyomi | ["なま","う","い"] |
| た.べる | kunyomi | rejected |
| た(べる) | kunyomi | rejected |
| 生[せい] | character | rejected |
| 𠮷 | character | accepted |

Plain kana alone cannot establish whether a user intended an unmarked okurigana suffix. The domain rejects explicit okurigana notation without silently removing characters; it does not attempt linguistic validation of an unmarked reading. Source-controlled dictionary verification is deferred to the reference phase. JLPT is optional (N5–N1); blank input is omitted.

## Canonical entry validation

For stored domain values, stable nonblank whitespace-free-at-boundaries IDs and nonnegative safe-integer timestamps are required; updatedAt must be at least createdAt. Both reading arrays must be present and already normalized and unique. A canonical entry must not require trimming, script conversion, deduplication, or other correction; malformed fields return issues rather than being silently rewritten. The domain does not generate IDs or read current time. It projects only approved content fields.

Duplicate checks compare characters, never English meanings, and can exclude the current entry's ID during edits. K.2B repository commands must repeat uniqueness checks for the revision-pinned current collection before atomic writes. Record-specific field validation (including unknown keys, position, cards, and memberships) belongs to K.2B; the domain validator deliberately projects domain fields from arbitrary input.

## Scope and verification

- 114 new assertions in the existing regression harness; expected total: 89 suites / 3,117 assertions.
- No new dependencies. No changes to existing Vocabulary or Grammar behavior; only Grammar's JLPT compatibility facade is replaced.
- Run npm test, npm run lint, npm run build, npm run check:architecture, npm run benchmark:test, npm run bundle:audit.
- No browser IndexedDB workflow is required for this domain-only checkpoint. Kanji remains visually unchanged until Library implementation.

Next: **K.2B.1 — Kanji Record Models & Repository Contracts**. Establish entry/card records, two stable recall directions, and revision-guarded operations without activating live Kanji writes before collection backup V2 and recovery support.
