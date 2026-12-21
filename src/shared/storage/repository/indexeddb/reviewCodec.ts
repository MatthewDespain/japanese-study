import { RepositoryError } from '../contracts'
import type { ReviewHistoryRecord } from '../contracts'

export const REVIEW_CODEC_VERSION = 1
const RATINGS = ['again', 'hard', 'good', 'easy'] as const
const STAGES = ['new', 'learning', 'review', 'relearning'] as const

/** Scope and event identity are stored once in the compound primary key fields.
 * The timestamp, card ID and sequence also serve as index key paths. */
export interface CompactReview {
  z: 1
  k: string
  q: number
  t: number
  r: number
  b: number
  a: number
  m?: 1 // absent = scheduled
  u?: number
  w?: number
  s?: 1 | string // 1 = sm2; other algorithm identifiers remain literal
  v?: number
}

const logicalKeys = new Set(['id','cardId','sequence','timestamp','rating','mode','intervalBefore','intervalAfter','stageBefore','stageAfter','schedulerId','schedulerVersion'])
const compactKeys = new Set(['z','k','q','t','r','b','a','m','u','w','s','v'])
const validId = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const interval = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

function validate(event: ReviewHistoryRecord, code: 'invalid-request' | 'corrupt') {
  if (!validId(event.id) || !validId(event.cardId) || !integer(event.sequence) || !integer(event.timestamp) ||
      !RATINGS.includes(event.rating) || !['scheduled','extra'].includes(event.mode) ||
      !interval(event.intervalBefore) || !interval(event.intervalAfter) ||
      (event.stageBefore !== undefined && !STAGES.includes(event.stageBefore)) ||
      (event.stageAfter !== undefined && !STAGES.includes(event.stageAfter)) ||
      (event.schedulerId !== undefined && typeof event.schedulerId !== 'string') ||
      (event.schedulerVersion !== undefined && !integer(event.schedulerVersion)) ||
      Object.keys(event).some(key => !logicalKeys.has(key))) {
    throw new RepositoryError(code, 'Invalid review history record')
  }
}

export function encodeReviewHistory(event: ReviewHistoryRecord): CompactReview {
  validate(event, 'invalid-request')
  return {
    z: REVIEW_CODEC_VERSION, k: event.cardId, q: event.sequence, t: event.timestamp,
    r: RATINGS.indexOf(event.rating), b: event.intervalBefore, a: event.intervalAfter,
    ...(event.mode === 'extra' ? { m: 1 as const } : {}),
    ...(event.stageBefore !== undefined ? { u: STAGES.indexOf(event.stageBefore) } : {}),
    ...(event.stageAfter !== undefined ? { w: STAGES.indexOf(event.stageAfter) } : {}),
    ...(event.schedulerId !== undefined ? { s: event.schedulerId === 'sm2' ? 1 as const : event.schedulerId } : {}),
    ...(event.schedulerVersion !== undefined ? { v: event.schedulerVersion } : {})
  }
}

export function decodeReviewHistory(id: string, compact: unknown): ReviewHistoryRecord {
  if (!compact || typeof compact !== 'object' || Array.isArray(compact)) throw new RepositoryError('corrupt', 'Invalid compact review')
  const c = compact as CompactReview
  const validCode = (v: unknown, length: number): v is number => integer(v) && v < length
  if (c.z !== REVIEW_CODEC_VERSION || Object.keys(c).some(key => !compactKeys.has(key)) ||
      !validCode(c.r, RATINGS.length) || (c.m !== undefined && c.m !== 1) ||
      (c.u !== undefined && !validCode(c.u, STAGES.length)) || (c.w !== undefined && !validCode(c.w, STAGES.length)) ||
      (c.s !== undefined && c.s !== 1 && typeof c.s !== 'string')) throw new RepositoryError('corrupt', 'Unknown review codec or code')
  const event: ReviewHistoryRecord = {
    id, cardId: c.k, sequence: c.q, timestamp: c.t, rating: RATINGS[c.r],
    mode: c.m === 1 ? 'extra' : 'scheduled', intervalBefore: c.b, intervalAfter: c.a,
    ...(c.u !== undefined ? { stageBefore: STAGES[c.u] } : {}),
    ...(c.w !== undefined ? { stageAfter: STAGES[c.w] } : {}),
    ...(c.s !== undefined ? { schedulerId: c.s === 1 ? 'sm2' : c.s } : {}),
    ...(c.v !== undefined ? { schedulerVersion: c.v } : {})
  }
  validate(event, 'corrupt')
  return event
}
