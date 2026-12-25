import type { CardMetadata } from '../../study/metadata/cardMetadata'
import type { DailyStudyLimits, ReviewRating, ReviewStage } from '../../study/scheduling'
import type { DailyUsage } from '../../study/scheduling/eligibility/dailyLimits'
import type { CustomFolder } from '../../folders/types'

/** Logical partition, not an authentication credential. A remote adapter must
 * derive/verify ownership on the server for every operation. */
export interface RepositoryScope {
  readonly collectionId: string
  readonly feature: string
}

/** Opaque, non-reused token for a committed scope state. null = never initialized.
 * Do not parse, increment or serialize a snapshot to construct a revision. */
export type RepositoryRevision = string | null

export interface EntryRecord {
  readonly id: string
  /** Stable logical order within an ordered store; gaps are valid. Migrations preserve legacy array order. */
  readonly position: number
}

/** Lightweight read model. Domain adapters supply the remaining scheduler and
 * feature fields; history is not embedded in this record. */
export interface StudyCardRecord extends EntryRecord, CardMetadata {
  readonly entryId: string
  readonly dueAt: number
  readonly history?: never
}

/** Logical (decoded) event. Optional fields preserve legacy records as-is.
 * Compact encoding is an adapter concern; no extra timing metrics. */
export interface ReviewHistoryRecord {
  readonly id: string
  readonly cardId: string
  readonly timestamp: number
  /** Preserves the original per-card history array order, including ties. */
  readonly sequence: number
  readonly rating: ReviewRating
  readonly mode: 'scheduled' | 'extra'
  readonly intervalBefore: number
  readonly intervalAfter: number
  readonly stageBefore?: ReviewStage
  readonly stageAfter?: ReviewStage
  readonly schedulerId?: string
  readonly schedulerVersion?: number
}

export interface MembershipRecord extends EntryRecord {
  readonly entryId: string
  readonly folderId: string
}

export interface FolderRecord extends CustomFolder {
  readonly position: number
}

export interface DailyUsageRecord extends DailyUsage {
  /** Existing local-calendar day (YYYY-MM-DD); not a UTC conversion. */
  readonly id: string
}

export interface StudySettingsRecord {
  readonly id: 'study'
  readonly dailyLimits?: DailyStudyLimits
}

export interface RepositoryRecords<E extends EntryRecord = EntryRecord, C extends StudyCardRecord = StudyCardRecord> {
  entries: E
  cards: C
  reviewHistory: ReviewHistoryRecord
  folders: FolderRecord
  folderMemberships: MembershipRecord
  dailyUsage: DailyUsageRecord
  settings: StudySettingsRecord
}

export const REPOSITORY_STORES = [
  'entries', 'cards', 'reviewHistory', 'folders', 'folderMemberships', 'dailyUsage', 'settings'
] as const
export type RepositoryStore = typeof REPOSITORY_STORES[number]

/** Logical index queries; no backend-specific cursors, SQL, or JS predicates.
 * all/equality: ID order; dueBy: (dueAt, ID); byCard: (sequence, ID);
 * byCardOrder: (cardId, sequence, ID); timeRange: (timestamp, ID). String ordering is deterministic code-unit ordering,
 * never the display collation used by the Library. */
type All = { readonly kind: 'all' }
type ByEntry = { readonly kind: 'byEntry'; readonly entryId: string }
type ByFolder = { readonly kind: 'byFolder'; readonly folderId: string }
export interface RepositoryFilters {
  entries: All
  cards: All | ByEntry | { readonly kind: 'dueBy'; readonly at: number }
  reviewHistory: All | { readonly kind: 'byCard'; readonly cardId: string } | { readonly kind: 'byCardOrder' } |
    { readonly kind: 'timeRange'; readonly fromInclusive: number; readonly toExclusive: number }
  folders: All | { readonly kind: 'byParent'; readonly parentId: string | null }
  folderMemberships: All | ByEntry | ByFolder
  dailyUsage: All
  settings: All
}

export type RepositoryReadQuery<K extends RepositoryStore> =
  | { readonly kind: 'keys'; readonly ids: readonly string[] }
  | { readonly kind: 'page'; readonly filter: RepositoryFilters[K]; readonly limit: number; readonly cursor?: string }

/** Each read returns records and revision from the same consistent read.
 * Separate reads form one logical snapshot only when all revisions match.
 * A cursor is opaque and bound to scope, store, filter and revision. */
export interface RepositoryReadResult<T> {
  readonly records: readonly T[]
  readonly revision: RepositoryRevision
  readonly nextCursor: string | null
}

export type RepositoryMutation<R extends RepositoryRecords> = {
  [K in RepositoryStore]:
    | { readonly store: K; readonly kind: 'insert' | 'replace'; readonly record: Readonly<R[K]> }
    | { readonly store: K; readonly kind: 'delete'; readonly id: string }
}[RepositoryStore]

/** Serializable, feature-validated unit of work. No arbitrary callbacks in a
 * transaction: the future hosted implementation can execute a domain command
 * server-side. Insert requires absence, replace/delete require existence. */
export interface RepositoryCommit<R extends RepositoryRecords> {
  readonly scope: RepositoryScope
  readonly expectedRevision: RepositoryRevision
  readonly operationId: string
  readonly mutations: readonly RepositoryMutation<R>[]
}

export interface RepositoryReceipt {
  readonly operationId: string
  /** Revision of this commit, not necessarily the current scope revision. */
  readonly revision: string
  readonly replayed: boolean
}

export type RepositoryErrorCode =
  | 'conflict' | 'invalid-request' | 'not-found' | 'already-exists'
  | 'operation-id-reused' | 'unavailable' | 'quota' | 'corrupt' | 'unknown-outcome'

export class RepositoryError extends Error {
  readonly code: RepositoryErrorCode
  constructor(code: RepositoryErrorCode, message: string) {
    super(message)
    this.name = 'RepositoryError'
    this.code = code
  }
}

/** Trusted persistence port, not a public remote API.
 * read: fixed key order (missing omitted) or bounded index page. With an
 * expected revision, fail instead of returning a different snapshot.
 * commit: compare revision, validate preconditions, apply every mutation and
 * record receipt in one transaction. Resolve only after transaction completes.
 * Replay same scoped operation ID + identical request returns original receipt
 * even if expectedRevision is now stale; different request fails. Check replay
 * before revision. On unknown outcome retry identical request, not a new ID.
 * A remote API must validate the domain command/ownership, never trust an
 * arbitrary client mutation plan. */
export interface AsyncStudyRepository<R extends RepositoryRecords> {
  read<K extends RepositoryStore>(
    scope: RepositoryScope, store: K, query: RepositoryReadQuery<K>,
    expectedRevision?: RepositoryRevision
  ): Promise<RepositoryReadResult<R[K]>>
  commit(request: RepositoryCommit<R>): Promise<RepositoryReceipt>
}

/** Collection-wide receipt partition; never a readable/writable feature scope.
 * Single-scope operation IDs and multi-scope IDs have separate namespaces. */
export const MULTI_SCOPE_RECEIPT_FEATURE = '@repository:multi-scope'

/** A participant with no mutations is a revision guard only. It is checked
 * in the same transaction but its revision (possibly null) is not changed. */
export interface RepositoryCommitParticipant<R extends RepositoryRecords> {
  readonly feature: string
  readonly expectedRevision: RepositoryRevision
  readonly mutations: readonly RepositoryMutation<R>[]
}

/** All participants belong to ONE collection. The caller validates domain
 * references against revision-pinned reads before submitting this plan.
 * Participant and mutation array order are part of the replay identity. */
export interface MultiScopeRepositoryCommit<R extends RepositoryRecords> {
  readonly collectionId: string
  readonly operationId: string
  readonly participants: readonly RepositoryCommitParticipant<R>[]
}

export interface MultiScopeRepositoryReceipt {
  readonly operationId: string
  readonly revisions: readonly { readonly feature: string; readonly revision: RepositoryRevision }[]
  readonly replayed: boolean
}

/** Optional extended port; existing single-scope adapters remain compatible.
 * Atomically check every participant, apply all writes, advance mutated
 * revisions only, persist a collection-wide receipt, then publish success.
 * Identical replay returns the original revision vector before checking
 * current revisions. Never treat its result as a fresh current snapshot. */
export interface MultiScopeStudyRepository<R extends RepositoryRecords> extends AsyncStudyRepository<R> {
  commitAcrossScopes(request: MultiScopeRepositoryCommit<R>): Promise<MultiScopeRepositoryReceipt>
}
