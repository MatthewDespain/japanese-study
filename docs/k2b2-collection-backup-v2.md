# K.2B.2 — Collection Backup V2 & Recovery

Baseline: K.2B.1. Collection export now writes format version 2. The database schema, shared-folder fence, compact history encoding, scheduler, and live module activation are unchanged. The Kanji page and library are not connected to live storage.

## Format and compatibility

The envelope remains {format:"japanese-study-collection",version,createdAt,scopes,sha256}. Scope names remain folders, vocabulary, grammar, kanji; each includes the same seven logical stores. V1 was already defined with an empty Kanji scope. V2 permits fully validated Kanji records. New files use version 2 even when Kanji is empty.

SHA-256 covers the canonical payload including its original version. Verify v1 without rewriting its version or recomputing a replacement checksum. V1 accepts only empty Kanji records. Do not reinterpret legacy Vocabulary/Grammar data or alter their existing validation. V2 verification adds valid creation date range and Kanji-specific validation.

| Action | V1 source | V2 source |
| --- | --- | --- |
| Verify file | Yes, original checksum | Yes |
| Rehearse in disposable database | Yes, compare original envelope | Yes |
| Restore to never-initialized Kanji scope | Yes | Yes (under activation policy) |
| Restore to initialized Kanji scope (even empty) | Refuse | Full replacement after safety backup and explicit confirmation |
| Export current collection | Always V2 | Always V2 |

An explicit V2 replacement may remove all Kanji records; if the destination Kanji scope was initialized, retain an empty Kanji settings marker because the repository cannot return a revision to null. Never do this implicitly for V1. Source folder records are restored but destination shared-folder authority/provenance is retained. Other collections and browser preferences are out of scope.

## Integrity and recovery

Validate Kanji entries, exact character uniqueness, two recall cards, scheduler state, history sequence/reset/tail, settings/version/limits, canonical positions and IDs, usage counts/dates, shared folder memberships (one academic lesson), and reference integrity. No private folders or reference assets are embedded. Logical backup history remains portable and IndexedDB retains its existing compact encoding.

The preview captures and validates a V2 safety backup of all current scopes, with a pinned revision vector. Re-select exactly that safety file and type RESTORE COLLECTION. Execute independently verifies both files, checks current revisions and safety records, then prepares a diff involving all four partitions. One multi-scope transaction guards all participants including empty ones. Known failure rolls back; unknown outcome replays the same request once; verify exact logical target after writing. Do not blindly retry after uncertain outcomes or post-restore failure.

Rehearsal is shared with tests via rehearseCollectionInEmptyRepository. All partitions must be uninitialized. The browser wrapper creates a random disposable DB, upgrades it to the existing shared-folder fence, inserts only verified records, re-reads, compares the original version and checksum, then awaits deletion. V1 rehearsals compare V1 envelopes, not new V2 export envelopes.

## Temporary live restore guard

K.2B.2 supports full Kanji restore in the injected repository engine and disposable rehearsal. The live backup utility can export/verify/rehearse V2 files, and can restore V1/V2 files with no Kanji into the current uninitialized Kanji scope. A temporary guard prevents live restoration involving Kanji at preview and execution (even initialized empty Kanji). K.2B.3 must remove that activation guard only after live storage authority and shared folder integration are verified. No new live Kanji writes are enabled here.

## Verification

- npm test: 91 suites / 3269 assertions; collection suite now 92 assertions (56 added).
- npm run lint; npm run build; npm run check:architecture; npm run benchmark:test; npm run bundle:audit.
- npm run storage:collection:test: expected 92 passed, 0 failed, cleanup deleted. Native browser test factory uses randomly named disposable databases at the shared-folder fence. It awaits cleanup before success.
- Manual: start npm run dev on the existing origin. Settings > Collection Backup & Recovery > Prepare backup > Download collection backup. Verify the downloaded V2 file, then rehearse in isolated database. If a prior V1 file exists, verify and rehearse it too. No live restore is required to accept this checkpoint; never overwrite the user's current collection solely to test recovery. Keep backups outside Git.
- Browser native verification is to be run on the owner's local environment; automated memory repository tests are separate.

Next K.2B.3 — Shared Folder Integration & Storage Activation.
