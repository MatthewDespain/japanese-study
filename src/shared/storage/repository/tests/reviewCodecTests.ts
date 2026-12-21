import { RepositoryError } from '../contracts'
import type { ReviewHistoryRecord } from '../contracts'
import { decodeReviewHistory, encodeReviewHistory } from '../indexeddb/reviewCodec'
import { canonicalJson } from '../indexeddb/requestDigest'
import { decodeRecord, encodeRecord, recordKey } from '../indexeddb/records'
import type { RepositoryRecords } from '../contracts'

export function runReviewCodecTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  function rejects(action: () => unknown, code: string) {
    try { action(); return false } catch (error) { return error instanceof RepositoryError && error.code === code }
  }
  const event: ReviewHistoryRecord = {
    id: 'review-123', cardId: 'card-123', timestamp: 1797854400123, sequence: 4, rating: 'good',
    mode: 'scheduled', intervalBefore: 1440, intervalAfter: 4320, stageBefore: 'review', stageAfter: 'relearning',
    schedulerId: 'sm2', schedulerVersion: 1
  }
  const encoded = encodeReviewHistory(event)
  check('Version and numeric codes are explicit', encoded.z === 1 && encoded.r === 2 && encoded.u === 2 && encoded.w === 3 && encoded.s === 1)
  check('Scheduled mode omitted and no duplicate ID', !('m' in encoded) && !('id' in encoded))
  check('Lossless full round trip', canonicalJson(decodeReviewHistory(event.id, encoded)) === canonicalJson(event))
  check('Compact payload has fewer JSON bytes even with event ID added', JSON.stringify({ i: event.id, ...encoded }).length < JSON.stringify(event).length)
  const legacy: ReviewHistoryRecord = { id: 'legacy', cardId: 'legacy-card', timestamp: 1, sequence: 0, rating: 'again', mode: 'extra', intervalBefore: 0, intervalAfter: 1.5 }
  const legacyEncoded = encodeReviewHistory(legacy)
  check('Legacy extra mode and optional fields preserved', legacyEncoded.m === 1 && !('u' in legacyEncoded) && !('s' in legacyEncoded) && !('v' in legacyEncoded))
  check('Legacy fractional interval round trips', canonicalJson(decodeReviewHistory(legacy.id, legacyEncoded)) === canonicalJson(legacy))
  const mixed = { ...event, schedulerId: 'future-algorithm', schedulerVersion: 7, stageBefore: undefined }
  check('Unknown textual scheduler ID preserved', decodeReviewHistory(mixed.id, encodeReviewHistory(mixed)).schedulerId === 'future-algorithm')
  check('Explicit missing optional field remains absent', !('stageBefore' in decodeReviewHistory(mixed.id, encodeReviewHistory(mixed))))
  for (const [i, rating] of (['again','hard','good','easy'] as const).entries()) {
    check('Rating code ' + rating, encodeReviewHistory({ ...event, rating }).r === i && decodeReviewHistory(event.id, { ...encoded, r: i }).rating === rating)
  }
  for (const [i, stage] of (['new','learning','review','relearning'] as const).entries()) {
    check('Stage code ' + stage, encodeReviewHistory({ ...event, stageBefore: stage, stageAfter: stage }).u === i && decodeReviewHistory(event.id, { ...encoded, u: i, w: i }).stageAfter === stage)
  }
  check('Invalid version fails closed', rejects(() => decodeReviewHistory(event.id, { ...encoded, z: 2 }), 'corrupt'))
  check('Invalid rating fails closed', rejects(() => decodeReviewHistory(event.id, { ...encoded, r: -1 }), 'corrupt'))
  check('Invalid stage fails closed', rejects(() => decodeReviewHistory(event.id, { ...encoded, u: 4 }), 'corrupt'))
  check('Invalid scheduler code fails closed', rejects(() => decodeReviewHistory(event.id, { ...encoded, s: 2 }), 'corrupt'))
  check('Invalid mode fails closed', rejects(() => decodeReviewHistory(event.id, { ...encoded, m: 0 }), 'corrupt'))
  check('Invalid timestamp fails closed', rejects(() => decodeReviewHistory(event.id, { ...encoded, t: 0.5 }), 'corrupt'))
  check('Invalid interval fails closed', rejects(() => encodeReviewHistory({ ...event, intervalAfter: Infinity }), 'invalid-request'))
  const extra = { ...event, responseTime: 123, previousDueDate: 111 }
  check('Unapproved metrics are not accepted by codec', rejects(() => encodeReviewHistory(extra), 'invalid-request'))
  check('Unexpected compact fields cannot be silently discarded', rejects(() => decodeReviewHistory(event.id, { ...encoded, x: 123 }), 'corrupt'))
  check('Canonical object ordering is stable', canonicalJson({ b: 1, a: [2, 3] }) === canonicalJson({ a: [2, 3], b: 1 }))
  check('Array order remains significant', canonicalJson([1,2]) !== canonicalJson([2,1]))
  check('Undefined optional fields normalized to absent', canonicalJson({ a: undefined, b: 1 }) === canonicalJson({ b: 1 }))
  check('NaN rejected rather than silently converted', rejects(() => canonicalJson({ a: NaN }), 'invalid-request'))
  check('Date rejected rather than silently converted', rejects(() => canonicalJson({ a: new Date(0) }), 'invalid-request'))
  check('Sparse arrays rejected', rejects(() => canonicalJson(Array(1)), 'invalid-request'))
  const cycle: { ref?: object } = {}; cycle.ref = cycle
  check('Cycles rejected', rejects(() => canonicalJson(cycle), 'invalid-request'))
  const scope = { collectionId: 'test|one', feature: 'vocabulary' }
  const stored = encodeRecord(scope, 'reviewHistory', event)
  check('Full envelope retains event ID and scope once', stored.c === scope.collectionId && stored.f === scope.feature && stored.i === event.id && !('id' in stored.d))
  check('Envelope review round trips exactly', canonicalJson(decodeRecord<RepositoryRecords, 'reviewHistory'>(scope, 'reviewHistory', stored)) === canonicalJson(event))
  check('Wrong scope rejected', rejects(() => decodeRecord({ ...scope, feature: 'kanji' }, 'reviewHistory', stored), 'corrupt'))
  check('Duplicate embedded key rejected', rejects(() => decodeRecord(scope, 'reviewHistory', { ...stored, d: { ...stored.d, id: event.id } }), 'corrupt'))
  const folder = { id: 'folder', name: 'Legacy', parentId: null, createdAt: 1, updatedAt: 1, position: 2 }
  const storedFolder = encodeRecord(scope, 'folders', folder)
  check('Null parent maps to a valid key distinct from a textual parent', storedFolder.p === 'null' && encodeRecord(scope, 'folders', { ...folder, parentId: 'null' }).p !== storedFolder.p)
  check('Folder order and null parent preserved', canonicalJson(decodeRecord(scope, 'folders', storedFolder)) === canonicalJson(folder))
  check('Inconsistent parent index key rejected', rejects(() => decodeRecord(scope, 'folders', { ...storedFolder, p: 'wrong' }), 'corrupt'))
  const card = { id: 'card', entryId: 'entry', dueAt: 123, position: 1, direction: 'english', interval: 1440 }
  const storedCard = encodeRecord(scope, 'cards', card)
  check('Card feature properties and exact due timestamp retained', canonicalJson(decodeRecord(scope, 'cards', storedCard)) === canonicalJson(card))
  check('Invalid due timestamp rejected before write', rejects(() => encodeRecord(scope, 'cards', { ...card, dueAt: NaN }), 'invalid-request'))
  check('Scoped primary key is collision free', canonicalJson(recordKey(scope,'a|b')) !== canonicalJson(recordKey({ ...scope, collectionId: 'test' }, 'one|a|b')))
  return { passed, failed }
}
