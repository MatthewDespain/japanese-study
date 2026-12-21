import { RepositoryError } from '../contracts'
import type { RepositoryRecords, RepositoryScope, RepositoryStore } from '../contracts'
import { membershipRecordId } from '../validation'
import { decodeReviewHistory, encodeReviewHistory } from './reviewCodec'

export interface StoredRecord {
  c: string
  f: string
  i: string
  d: object
  p?: string
}

export const scopeKey = (scope: RepositoryScope): string[] => [scope.collectionId, scope.feature]
export const recordKey = (scope: RepositoryScope, id: string): string[] => [...scopeKey(scope), id]

const id = (value: unknown) => typeof value === 'string' && !!value.trim()
const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

function validateRecord(store: RepositoryStore, record: RepositoryRecords[RepositoryStore], code: 'invalid-request' | 'corrupt') {
  const r = record as unknown as Record<string, unknown>
  const invalid = () => { throw new RepositoryError(code, 'Invalid record in ' + store) }
  if (!id(r.id)) invalid()
  if (['entries','cards','folders','folderMemberships'].includes(store) && !integer(r.position)) invalid()
  if (store === 'cards' && (!id(r.entryId) || !integer(r.dueAt) || 'history' in r)) invalid()
  if (store === 'folders' && (r.parentId !== null && !id(r.parentId))) invalid()
  if (store === 'folderMemberships' && (!id(r.folderId) || !id(r.entryId) || r.id !== membershipRecordId(r.entryId as string, r.folderId as string))) invalid()
  if (store === 'dailyUsage' && (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.id)) || !integer(r.newCards) || !integer(r.reviewCards))) invalid()
  if (store === 'settings') {
    if (r.id !== 'study') invalid()
    if (r.dailyLimits !== undefined) {
      const limits = r.dailyLimits as Record<string, unknown>
      if (!limits || typeof limits !== 'object' || ![limits.newCards, limits.reviewCards].every(v => v === null || integer(v))) invalid()
    }
  }
}

export function encodeRecord<K extends RepositoryStore>(scope: RepositoryScope, store: K, record: RepositoryRecords[K]): StoredRecord {
  validateRecord(store, record, 'invalid-request')
  const { id, ...data } = record
  return {
    c: scope.collectionId, f: scope.feature, i: id,
    d: store === 'reviewHistory' ? encodeReviewHistory(record as RepositoryRecords['reviewHistory']) : data,
    ...(store === 'folders' ? { p: JSON.stringify((record as RepositoryRecords['folders']).parentId) } : {})
  }
}

export function decodeRecord<R extends RepositoryRecords, K extends RepositoryStore>(scope: RepositoryScope, store: K, value: unknown): R[K] {
  if (!value || typeof value !== 'object') throw new RepositoryError('corrupt', 'Malformed record')
  const r = value as StoredRecord
  if (r.c !== scope.collectionId || r.f !== scope.feature || !id(r.i) || !r.d || typeof r.d !== 'object' || Array.isArray(r.d) || 'id' in r.d) throw new RepositoryError('corrupt', 'Invalid record envelope')
  const decoded = (store === 'reviewHistory' ? decodeReviewHistory(r.i, r.d) : { ...r.d, id: r.i }) as R[K]
  validateRecord(store, decoded, 'corrupt')
  if (store === 'folders' && r.p !== JSON.stringify((decoded as RepositoryRecords['folders']).parentId)) throw new RepositoryError('corrupt', 'Invalid parent index key')
  return decoded
}
