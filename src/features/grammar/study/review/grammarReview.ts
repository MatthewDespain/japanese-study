import type { DailyUsageRecord } from '../../../../shared/storage/repository/contracts'
import { createStructuredSm2Review } from '../../../../shared/study/review/structuredSm2Review'
import type { Sm2ReviewDay, Sm2ReviewPreview, Sm2ReviewChange } from '../../../../shared/study/review/structuredSm2Review'
import type { GrammarCardRecord, GrammarSettingsRecord } from '../../storage/grammarRecords'

export type GrammarReviewDay = Sm2ReviewDay
export type GrammarReviewPreview = Sm2ReviewPreview
export type GrammarReviewChange = Sm2ReviewChange<GrammarCardRecord>

const review = createStructuredSm2Review<GrammarCardRecord>('Grammar')
export const grammarSchedulingState = review.schedulingState
export const validateGrammarDailyUsage = review.validateDailyUsage
export const createGrammarReviewDay = (now: number, usage: DailyUsageRecord | null, settings?: GrammarSettingsRecord) => review.createReviewDay(now, usage, settings)
export const grammarReviewUsage = review.reviewUsage
export const isGrammarReviewEligible = review.isReviewEligible
export const previewGrammarReview = review.previewReview
export const applyGrammarReview = review.applyReview
export const validateGrammarReviewChange = review.validateReviewChange
export const undoGrammarReview = review.undoReview
