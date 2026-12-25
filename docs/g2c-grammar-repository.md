# G.2C — Grammar repository and persistence foundation

## Acceptance boundary

This checkpoint adds a feature-specific, headless Grammar repository. The Grammar page remains a placeholder; no Library UI, importer, Practice, Review, Markdown rendering, production activation, or personal data writes are introduced. Opening a repository is read-only. First successful entry creation initializes the Grammar scope settings. Vocabulary and Kanji never share entry/card/history scopes with Grammar.

## Record model

- The existing approved GrammarEntry fields are stored unchanged with a stable repository position. Input validation is reused from G.2A, including furigana-insensitive normalized name uniqueness. Persisted records are checked for canonical shape, unknown fields, duplicate names and invalid ordering.
- Each entry generates exactly two independent recall cards: english-recall and japanese-recall. IDs are deterministic JSON tuples of entry ID and direction within the Grammar scope, avoiding separator collisions. New cards use the existing approved default SM-2 scheduler initialization, with versioned state and top-level dueAt for the existing index (not duplicated inside scheduling).
- Grammar settings use grammarVersion:1. Existing shared settings and Vocabulary settings are not copied. Review history and daily usage remain separate stores; no review/usage writes are introduced by this checkpoint. Rating/undo and typed answer policies are deferred to the study stages; card state is checked for validity and never regenerated on entry edits.
- Explicit membership records may target a lesson or custom folder; selection roots and course nodes are not assignments. Empty assignments and a sole Custom Content root selection yield the existing derived fallback. IDs and sparse stable positions survive edits and deletion. The shared hierarchy and unique per-module counts come from the G.2B shared folder service.

## Repository contracts

The new browser entry point requires an existing v2 IndexedDB database and valid durable shared-folder authority. The authority reader has been extracted into shared code (existing Vocabulary marker and behavior unchanged), so Grammar does not import Vocabulary. There is no DB schema version change. Synthetic tests may use the trusted in-memory/native port directly.

The service returns a pinned Grammar/folder revision pair plus entries, lightweight cards, settings and folder projection. It detects malformed stored entries/cards/settings, private folder records and corrupt memberships. It does not hydrate review history during routine library reads; full history integrity audits and complete collection backup/recovery are separate later work.

Prepare commands take an operation ID and expected revision pair, snapshot caller input before awaits and recheck current state. They return serializable atomic plans or null for a no-op:
- prepareCreate: one or many entries, both cards for each entry, explicit memberships and initial settings.
- prepareEdit: normalized entry fields and membership replacement; preserve entry identity, createdAt and existing study cards/history.
- prepareMemberships: atomic replacement across one or many entries, preserving surviving membership order.
- prepareDelete: selected entry IDs, both cards, explicit memberships and paged history for those cards; no folder or daily usage deletion.

Only the Grammar participant mutates. The folders participant is a compare-and-commit guard. The service accepts trusted prepared plans; do not expose arbitrary mutation plans as a remote API. Duplicate names are checked against the committed revision and within a batch, so concurrent valid preparations cannot both commit against the same stale revision. On known conflict reload and prepare again. On unknown outcome retry the identical prepared request and operation ID, not a newly generated plan. Replays return historical receipts. History deletion is revision pinned, selective and atomic. No automatic data repair or scope fallback occurs.

The previously documented Vocabulary-only deletion and recovery guards remain. This checkpoint exercises the existing cross-module deletion service with synthetic Grammar content; the cross-module confirmation UI must be integrated before real shared folder deletion across initialized modules. Grammar content itself is not deleted by shared-folder deletion. Future Grammar Library integration must use the service rather than raw IndexedDB writes, handle conflicts, and introduce full collection backup or recovery before exposing user data where appropriate.

## Verification

- npm test: 69 suites, 2240 assertions (55 new Grammar repository assertions).
- npm run storage:grammar:test: 55 contract assertions plus 3 native reopen/replay tests = 58, using isolated temporary databases only.
- npm run lint, npm run build, npm run check:architecture, npm run benchmark:test.
- npm run storage:indexeddb:test (200 unchanged); npm run storage:migration:test (79 unchanged). Native acceptance required.
- Normal Vocabulary read/edit/folder and Practice/Review smoke checks. No fresh activation or migration is needed.
