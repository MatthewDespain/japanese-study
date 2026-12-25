# G.3C — Grammar Importer

Accepted G.3B is the baseline. The Grammar Library's Import Grammar button opens Source → Mapping → Preview → Folders. Shared delimited/Excel file parsing, source controls, mapping, preview, navigation, FolderPicker and modal are reused; no Vocabulary code or storage schema is changed.

## Source format
One source row per grammar point. Required: Grammar, Meaning, Formation. Optional: JLPT, Explanation, Examples, Japanese Answer. Without a header these are the positional columns in order; with a header recognized aliases map automatically and mapping is editable. CSV/TSV and first Excel worksheet use the shared file loader and limits. Quote any CSV/TSV cell containing a separator, quote or newline (double internal quotes). Use actual cell line breaks, not literal backslash-n.

Formation: one rule per line. Prefix a rule with Noun:, i-adjective: (or い-adjective:), na-adjective: (or な-adjective:), Verb:, Phrase:, Exceptions:, or Custom (label):. An unlabelled rule is a Custom / General rule, including unrecognized colon prefixes. Custom: alone also means Custom / General. A recognized prefix with no rule, or an empty explicit Custom label, is invalid. Blank lines are ignored. This line-oriented format intentionally doesn't distinguish a multiline single rule from several rules; edit those after importing.

Examples: one sentence per line, with optional English after the first pipe (Japanese | English). Japanese required per nonblank line. Explanation is free text including Markdown-like formatting and internal line breaks. All fields preserve bracketed readings. JLPT N1–N5 (case/width normalized), or blank. Japanese Answer can provide a recall override; it is not an extra card. Optional fields can be unassigned.

Preview uses the domain validator and normalized grammar-name identity, ignoring brackets/readings for duplicate detection. Valid first occurrence wins; an invalid row does not reserve the name. Existing entries always win. Invalid and duplicate rows are explicitly skipped, not merged or overwritten. Extra cells beyond the source header width are invalid rather than silently lost. Preview is read-only. All accepted rows share selected destination folders; no explicit selections means derived Custom Content. Entry IDs are generated only at submit, nested row IDs are scoped to each entry.

## Persistence
Pin the Grammar and shared folder snapshot at wizard open. Create via one existing prepareCreate/commit plan, generating exactly two independent SM-2 recall cards for each entry, and assignments atomically. No history, Vocabulary/Kanji changes, or extra settings authority. Existing hook serializes writes, verifies snapshot refresh, retries the identical plan for unknown-outcome, blocks after ambiguous outcome or stale revision. No optimistic writes. Cancel/escape uses a custom discard screen; after successful commit the wizard displays imported count and created card count. Reimporting the same names is not a restore or update operation.

## Acceptance
Regression runner: 72 suites, 2343 assertions (44 new Grammar importer checks), lint/build/architecture/benchmark pass in reference environment. Native isolated test: npm run storage:grammar-import:test (44 assertions). Browser executable unavailable in reference environment, so native/browser UI acceptance remains owner verification.

Manual:
1. Open Grammar Library → Import Grammar → Load example. Navigate with Next and step headings; ensure recognized fields and two valid rows. Inspect rules, examples, JLPT and explanation.
2. Select a disposable custom folder and a lesson; import. Expect two entries, four new independent cards; check expanded details and memberships. Reload.
3. Import same data again; duplicates cannot proceed. Add a new valid row and an invalid row; only valid new content saves. Confirm existing entries unchanged.
4. Try pasted TSV, CSV with quoted comma/newlines, and Excel (first worksheet). Test Tab insertion in the textarea and custom discard. Confirm no saves on discard.
5. Confirm Vocabulary entries/cards remain unchanged and Grammar folders shared.
6. Run prior native repository checks and the new isolated native Grammar import suite.

Remaining work: Grammar study integration, consolidated backup/restore and final UI consistency pass. No new schema/migration is needed.
