# G.4B — Grammar Study Adapter & Card Pool

Baseline: G.3D.10 + G.4A audit. This checkpoint adds an isolated, read-only
Grammar Practice foundation. The existing Grammar Practice/Review placeholders
remain unchanged. No CSS, Vocabulary code, repository schema, scheduler,
dependencies, entry data, or user-configured spacing is changed.

## Modules

- `study/adapters/grammarStudyAdapter.ts`: implements shared
  StudyAdapter<GrammarEntryRecord, GrammarCardRecord, GrammarRecallDirection>.
  Uses the already persisted ID, entry ID, direction, dueAt and suspension.
- `grammarStudyPool.ts`: consumes a structural subset of the verified
  repository snapshot (entries, cards, nodes, effectiveFolderIds), not a
  feature-specific hook or database dependency. Resolves selected entries,
  calls shared getEligibleCards in Practice mode, orders by persisted entry
  position and then persisted card position. No card regeneration or mutation.
  Output: cards, orderedIds, selected-card byId, all-entry entriesById,
  all-card cardEntries, selectedEntryIds. The all-card mapping lets the
  shared session remap a previously active recall direction to the same entry.
- `grammarStudyPreferences.ts`: Grammar-only key
  `japanese-study-grammar-practice-settings-v1`, shared normalizer, default
  Japanese recall, flashcards, default stable order, no automatic shuffle,
  reading hidden. Invalid values fall back; mixed directions deduplicate in
  canonical direction order. UI format availability is G.4C–E. Typed answer
  direction/validation policy is not finalized here. Normalization itself
  never reads/writes any storage.
- `grammarStudyLocation.ts`: reuses shared Library folder tags; prefers
  academic lesson assignment, then actual folder-tree depth, then alphabetical
  path (case-insensitive, exact tie-breaker, stable ID). Paths use slash
  separators. Uses the derived Custom Content root for unassigned entries.
  Validates parent traversal defensively before building tags. Returns a map
  of entry ID to preferred location; visibility is for UI to control in G.4C.
- `grammarStudyMemo.ts`: per-controller cache factory using shared
  memoizeStudyCalculation. Separate selected membership calculation, entry
  and card-entry maps, pool calculation and folder locations. Uses immutable
  snapshot array/map identities and canonical direction values. Reuses cache
  across presentation-only changes when inputs retain identity. Does not
  cache React nodes, history, or schedule mutations. The G.4C caller should
  create one memo instance per mounted Practice controller and pass its
  stable snapshot/selection arrays—not reconstruct arrays on every render.

## Integration contract

`const pool = memo.practice(snapshot, folders.selectedIds, preferences.directions)`

Use `pool.orderedIds` with useStudySession, and use
`pool.cardEntries.get(id) ?? id` to resolve both active and inactive recall
variants. Use `pool.byId` plus `pool.entriesById` for display and all-entry
distractor data. `memo.locations(snapshot.nodes,snapshot.effectiveFolderIds)`
provides SHIFT location strings. The selected IDs are already resolved by
the shared folder selection store, including applicable descendants. Do not
expand them again; partial deselection must be honored.

The verified repository read remains authoritative. All calculations are
in-memory and treat inputs/results as immutable. Multiple memberships cannot
duplicate a flashcard. Future or suspended cards remain eligible in Practice
as in Vocabulary; only direction and selected entry membership are relevant.
Review eligibility with daily limits, the review clock and durable rating
commands is G.5, not part of this pool.

G.4C should only expose actually implemented formats, and use the existing
shared session, fullscreen and study UI components. The normalized preference
contract permits MCQ/typed values for later stages, not a claim that those
formats already work. G.4E will finalize typed directions and matching.

## Verification

58 new assertions in `grammarStudyPoolTests.ts` exercise actual in-memory
Grammar repository records, no initialization on empty read, existing card
identity, both directions, folder membership/fallback, partial deselection,
stable order, future/suspended Practice behavior, shared basic due filter,
orphan and duplicate cards, cache behavior and invalidation, active card
remapping, folder path precedence, separate preferences and corrupt values,
and unchanged repository revisions, cards, settings, review history and daily
usage after pool calculation.

Standard checks pass: 75/75 suites, 2533/2533 assertions, lint, build,
architecture (354 shared/feature TS/TSX files; seven architecture tests), and
six benchmark harness tests. No performance timings or native IndexedDB
browser verification claimed; no Practice UI yet. The next checkpoint is
G.4C — Grammar Practice Flashcards.
