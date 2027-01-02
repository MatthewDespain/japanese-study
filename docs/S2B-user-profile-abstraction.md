# S.2B — User Profile Abstraction

## Identity and ownership

S.2A defined the validated ActiveProfile and ProfileDocument domain models. S.2B
introduces a shared React profile provider and makes collection ownership explicit
at repository boundaries. The existing local user and collection identifiers
both remain `local-user`. No new ID is generated at startup. The provider lives
above the application router and returns a frozen, stable local profile; consuming
the hook outside the provider fails explicitly.

- `src/shared/profile/domain/localProfile.ts`: canonical legacy identity and strict
  guard for the local-only storage paths.
- `src/shared/profile/context/`: active-profile context, hook, and local provider.
- `src/shared/profile/repository/profileRepository.ts`: asynchronous profile
  read/commit contract, with user-scoped revision and operation ID; persistence
  implementation is deferred. An ID is not an authentication credential.

## Collection-aware storage

The Vocabulary, Grammar and Kanji live routes resolve the active profile through
the shared provider. Their storage services use the collection ID for entry,
card, review history and shared-folder scopes, including targeted transactions.
Vocabulary's shared-repository adapter, scoped hydration and session now accept
an explicit collection ID. Foreign-scope reads, commits and folder deletion plans
are rejected by the appropriate scoped service. The folder tree is shared across
modules within a collection, not across distinct collections.

The existing browser activation, legacy migration/recovery and active collection
authority paths are deliberately restricted to the original local identity.
They must not silently fall back to the local user's data for future hosted
profiles. Existing repository defaults remain compatible with previous callers.
The existing V2 collection backup remains local-only. There is no schema upgrade,
new database, data rewrite, or settings migration in this checkpoint.

The shared USF academic material will eventually be an application-owned
resource; personal collections, scheduling state and notes remain user-owned.
S.2B does not change current folder/content ownership or publish curriculum.

## Acceptance

- npm test: 115/115 suites, 4320/4320 assertions (34 new profile checks).
- npm run lint, npm run build, npm run check:architecture,
  npm run benchmark:test, npm run bundle:audit: passed.
- New isolation tests use an in-memory repository with two distinct collection
  IDs and intentionally overlapping record and operation IDs. They verify module
  isolation, folder sharing within a collection, foreign command rejection,
  scoped history/hydration and legacy profile guards.

Browser IndexedDB and manual interactions should still be verified on the
installed project. The simulated scopes are not actual hosted accounts.

## Subsequent work

Implement profile/settings persistence next. Existing browser UI preferences and
legacy activation state remain local-only until explicitly migrated. The future
authenticated adapter must establish authorized identity server-side, scope
queries, manage session/cache disposal on identity transitions and never expose
another user's data. Actual sign-in, account switching, hosted storage and
shared curriculum provisioning are not part of this checkpoint.
