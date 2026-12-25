import { REPOSITORY_STORES, RepositoryError, MULTI_SCOPE_RECEIPT_FEATURE } from './contracts'
import type { MultiScopeRepositoryCommit, RepositoryCommit, RepositoryReadQuery, RepositoryRecords, RepositoryScope, RepositoryStore } from './contracts'

export const MAX_REPOSITORY_PAGE_SIZE = 1000

function invalid(message: string): never {
  throw new RepositoryError('invalid-request', message)
}

function requireId(value: string, label: string): void {
  if (typeof value !== 'string' || !value.trim()) invalid('Invalid ' + label)
}

function requireTimestamp(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) invalid('Invalid timestamp bound')
}

export function validateRepositoryScope(scope: RepositoryScope): void {
  requireId(scope.collectionId, 'collection ID')
  requireId(scope.feature, 'feature')
  if (scope.feature === MULTI_SCOPE_RECEIPT_FEATURE) invalid('Reserved repository feature')
}

/** JSON tuple encoding avoids delimiter collisions and preserves entry/folder IDs. */
export function membershipRecordId(entryId: string, folderId: string): string {
  requireId(entryId, 'entry ID')
  requireId(folderId, 'folder ID')
  return JSON.stringify([entryId, folderId])
}

export function validateRepositoryRead<K extends RepositoryStore>(
  scope: RepositoryScope, store: K, query: RepositoryReadQuery<K>, expectedRevision?: string | null
): void {
  validateRepositoryScope(scope)
  if (!REPOSITORY_STORES.includes(store)) invalid('Unknown store')
  if (expectedRevision !== undefined && expectedRevision !== null) requireId(expectedRevision, 'revision')
  if (query.kind === 'keys') {
    query.ids.forEach(id => requireId(id, 'record ID'))
    if (new Set(query.ids).size !== query.ids.length) invalid('Duplicate record ID')
    return
  }
  if (query.kind !== 'page') invalid('Unknown read query')
  if (!Number.isSafeInteger(query.limit) || query.limit < 1 || query.limit > MAX_REPOSITORY_PAGE_SIZE) invalid('Invalid page limit')
  if (query.cursor !== undefined) {
    requireId(query.cursor, 'cursor')
    if (expectedRevision === undefined) invalid('Continuation requires the previous revision')
  }
  const filter = query.filter
  switch (filter.kind) {
    case 'all': return
    case 'byEntry':
      if (store !== 'cards' && store !== 'folderMemberships') invalid('Unsupported entry index')
      requireId(filter.entryId, 'entry ID')
      return
    case 'byFolder':
      if (store !== 'folderMemberships') invalid('Unsupported folder index')
      requireId(filter.folderId, 'folder ID')
      return
    case 'byCardOrder':
      if (store !== 'reviewHistory') invalid('Unsupported history order index')
      return
    case 'byCard':
      if (store !== 'reviewHistory') invalid('Unsupported card index')
      requireId(filter.cardId, 'card ID')
      return
    case 'byParent':
      if (store !== 'folders') invalid('Unsupported parent index')
      if (filter.parentId !== null) requireId(filter.parentId, 'parent ID')
      return
    case 'dueBy':
      if (store !== 'cards') invalid('Unsupported due index')
      requireTimestamp(filter.at)
      return
    case 'timeRange':
      if (store !== 'reviewHistory') invalid('Unsupported time index')
      requireTimestamp(filter.fromInclusive)
      requireTimestamp(filter.toExclusive)
      if (filter.fromInclusive >= filter.toExclusive) invalid('Invalid time range')
      return
    default: invalid('Unknown filter')
  }
}

/** Shape/precondition-independent checks. Domain and referential validation
 * still belong to the feature command builder and backend transaction. */
export function validateRepositoryCommit<R extends RepositoryRecords>(request: RepositoryCommit<R>): void {
  validateRepositoryScope(request.scope)
  requireId(request.operationId, 'operation ID')
  if (request.expectedRevision !== null) requireId(request.expectedRevision, 'revision')
  if (!request.mutations.length) invalid('Empty commit')
  const targets = new Set<string>()
  for (const mutation of request.mutations) {
    if (!REPOSITORY_STORES.includes(mutation.store)) invalid('Unknown store')
    if (mutation.kind !== 'delete' && mutation.kind !== 'insert' && mutation.kind !== 'replace') invalid('Unknown mutation')
    const id = mutation.kind === 'delete' ? mutation.id : mutation.record.id
    requireId(id, 'record ID')
    const target = JSON.stringify([mutation.store, id])
    if (targets.has(target)) invalid('Multiple mutations for one record')
    targets.add(target)
    if (mutation.kind !== 'delete' && (mutation.store === 'entries' || mutation.store === 'cards' ||
        mutation.store === 'folders' || mutation.store === 'folderMemberships') &&
        (!Number.isSafeInteger(mutation.record.position) || mutation.record.position < 0)) invalid('Invalid record position')
    if (mutation.kind !== 'delete' && mutation.store === 'reviewHistory') {
      requireTimestamp(mutation.record.timestamp)
      if (!Number.isSafeInteger(mutation.record.sequence) || mutation.record.sequence < 0) invalid('Invalid history sequence')
    }
    if (mutation.kind !== 'delete' && mutation.store === 'cards' && 'history' in mutation.record) invalid('Embedded card history is not supported')
    if (mutation.kind !== 'delete' && mutation.store === 'folderMemberships' &&
        id !== membershipRecordId(mutation.record.entryId, mutation.record.folderId)) invalid('Invalid membership ID')
  }
}

/** Only declared participants can be written. At least one must mutate; all
 * others are checked for dependencies without advancing their revisions. */
export function validateMultiScopeCommit<R extends RepositoryRecords>(request: MultiScopeRepositoryCommit<R>): void {
  const object = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value)
  if (!object(request)) invalid('Invalid multi-scope commit')
  requireId(request.collectionId, 'collection ID')
  requireId(request.operationId, 'operation ID')
  if (!Array.isArray(request.participants) || request.participants.length < 2) invalid('At least two participants required')
  const features = new Set<string>()
  let writes = false
  for (const participant of request.participants) {
    if (!object(participant) || Object.keys(participant).some(key => !['feature','expectedRevision','mutations'].includes(key))) invalid('Invalid participant')
    const scope = { collectionId: request.collectionId, feature: participant.feature }
    validateRepositoryScope(scope)
    if (features.has(participant.feature)) invalid('Duplicate participant')
    features.add(participant.feature)
    if (participant.expectedRevision !== null) requireId(participant.expectedRevision, 'revision')
    if (!Array.isArray(participant.mutations)) invalid('Invalid mutations')
    if (!participant.mutations.length) continue
    writes = true
    for (const mutation of participant.mutations) {
      if (!object(mutation) || (mutation.kind !== 'delete' && !object(mutation.record))) invalid('Invalid mutation')
    }
    validateRepositoryCommit({ scope, operationId: request.operationId, expectedRevision: participant.expectedRevision, mutations: participant.mutations })
  }
  if (!writes) invalid('Multi-scope commit must mutate at least one participant')
}
