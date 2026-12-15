import type { DailyStudyLimits } from '../configuration'
import type { ReviewStage } from '../types'

export interface DailyUsage { newCards: number; reviewCards: number }
export type DailyBucket = keyof DailyUsage
export function localReviewDay(now: number): string {
  const d = new Date(now)
  if (!Number.isSafeInteger(now) || !Number.isFinite(d.getTime())) throw new RangeError('Invalid review time')
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export function dailyBucket(stage: ReviewStage): DailyBucket | null {
  return stage === 'new' ? 'newCards' : stage === 'review' ? 'reviewCards' : null
}
export function validateDailyLimits(limits: DailyStudyLimits): void {
  for (const value of [limits.newCards, limits.reviewCards]) {
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) throw new RangeError('Invalid daily study limit')
  }
}
export function canUseDailyLimit(stage: ReviewStage, usage: DailyUsage, limits: DailyStudyLimits): boolean {
  validateDailyLimits(limits)
  const bucket = dailyBucket(stage)
  return bucket === null || limits[bucket] === null || usage[bucket] < limits[bucket]
}
