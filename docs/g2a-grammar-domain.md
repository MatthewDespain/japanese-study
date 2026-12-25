# G.2A — Grammar domain types and validation

Baseline: owner archive G1D(1), Git commit 21cfc0d519b25cfe090eb191b0547758e5b74bb7. This stage implements pure domain contracts and inline text rendering only. No database changes, new dependencies, live page changes, or scheduling changes.

## Model and behavior

- Required: grammar name, meaning, and at least one nonblank formation rule.
- Formation categories: noun, i-adjective, na-adjective, verb, phrase, exceptions, custom. Custom requires a name. Additional rule text (including exceptions and conjugations) belongs in the multiline rule itself.
- Optional: JLPT level (N5–N1 or undefined), explanation stored as raw Markdown text, Japanese recall override, examples. The normalized model uses an empty ordered array when examples are omitted. Each supplied example requires Japanese text; the English translation is optional.
- Formation and example IDs are supplied by the caller and retained; duplicate IDs within each collection are rejected. Record validation checks the entry ID and nonnegative integer timestamps, with updatedAt >= createdAt.
- No Notes, Related Grammar, Usage Notes, Additional Information or dedicated furigana fields are projected into the normalized model. Unrecognized fields are not copied; the future persistence adapter must separately enforce record schema and revision preconditions rather than silently rewriting unexpected stored data.
- Name identity strips valid inline furigana, applies NFKC, trims outer whitespace and compares case-insensitively. Meaningful punctuation, qualifiers, internal whitespace and kana distinctions are preserved except for Unicode compatibility equivalents. No semantic deduplication. The same ID is excluded during edits. Duplicate checks are pure; a future repository must perform them against the revision-pinned current collection immediately before the atomic write.
- Required and optional values are runtime-validated; absent or blank optional text is omitted. Markdown and multiline formation source preserve whitespace. Added blank rows fail instead of being silently removed.
- getGrammarJapaneseAnswer returns the supplied nonblank override or the original grammar name; it does not implement typed-answer matching, which belongs to G.5.

## Inline furigana

The shared parser produces the existing FuriganaSegment shape. Examples:

| Input | Plain result |
|---|---|
| 余[よ]韻[いん] | 余韻 |
| 余韻[よ][いん] | 余韻 |
| 今日[きょう] | 今日 |
| 雨[あめ]が降[ふ]りそうです。 | 雨が降りそうです。 |
| 図書館[と][しょ] | 図書館[と][しょ] (ambiguous count remains literal) |

Single reading after a contiguous kanji run covers the run; sequential readings must match the number of kanji. Brackets not recognized as valid readings are retained as literal text, including missing or empty annotations and ambiguous reading counts. Use backslash-escaped brackets to force literal text. The plain and reading projections never infer readings for unannotated kanji. The optional renderer emits safe React text/ruby, with the annotation omitted when hidden. The existing Vocabulary two-field parser/renderer are unchanged.

Markdown integration is deferred: parse the text nodes of a safe Markdown renderer, not entire Markdown documents as rich content. Inline furigana alone does not render Markdown formatting. A non-kana bracket or an inline link suffix is preserved; full Markdown link/reference handling belongs to the later Markdown editor/renderer.

## Verification

The new suites add 30 inline furigana and 60 Grammar domain assertions to the previous 62 suites / 1922 assertions. Run:

- npm test (64 suites, 2012 assertions)
- npm run lint
- npm run build
- npm run check:architecture (142 shared TS/TSX files)
- npm run benchmark:test (6 tests)

No browser IndexedDB workflows or personal data operations are required for this stage. Grammar remains a placeholder until its repository and Library are integrated. G.2B.1 is the next stage: extend repository contracts for multi-scope atomic operations without activating the shared folder migration.
