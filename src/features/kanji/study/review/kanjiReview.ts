import type { DailyUsageRecord } from '../../../../shared/storage/repository/contracts'
import { createStructuredSm2Review } from '../../../../shared/study/review/structuredSm2Review'
import type { Sm2ReviewDay, Sm2ReviewPreview, Sm2ReviewChange } from '../../../../shared/study/review/structuredSm2Review'
import type { KanjiCardRecord, KanjiSettingsRecord } from '../../storage/kanjiRecords'

export type KanjiReviewDay = Sm2ReviewDay
export type KanjiReviewPreview = Sm2ReviewPreview
export type KanjiReviewChange = Sm2ReviewChange<KanjiCardRecord>

const review = createStructuredSm2Review<KanjiCardRecord>('Kanji')
export const kanjiSchedulingState = review.schedulingState
export const validateKanjiDailyUsage = review.validateDailyUsage
export const createKanjiReviewDay = (now: number, usage: DailyUsageRecord | null, settings?: KanjiSettingsRecord) => review.createReviewDay(now, usage, settings)
export const kanjiReviewUsage = review.reviewUsage
export const isKanjiReviewEligible = review.isReviewEligible
export const previewKanjiReview = review.previewReview
export const applyKanjiReview = review.applyReview
export const validateKanjiReviewChange = review.validateReviewChange
export const undoKanjiReview = review.undoReview
