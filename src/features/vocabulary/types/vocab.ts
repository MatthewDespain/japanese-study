import type { CardMetadata } from '../../../shared/study/metadata/cardMetadata'
import type { ReviewStage, Sm2State, DailyStudyLimits } from '../../../shared/study/scheduling'
import type { DailyUsage } from '../../../shared/study/scheduling/eligibility/dailyLimits'

export interface VocabularyWord {
  id: string
  japanese: string
  furigana: string
  meaning: string
  notes?: string
  partOfSpeech: string

  course: string
  lesson: string

  createdAt: number
  updatedAt: number
}

export type VocabularyInput = Omit<
  VocabularyWord,
  'id' | 'createdAt' | 'updatedAt'
>

export type CardDirection =
  | 'english-recall'
  | 'japanese-recall'

export type CardRating =
  | 'again'
  | 'hard'
  | 'good'
  | 'easy'

export type ReviewMode =
  | 'scheduled'
  | 'extra'

export interface ReviewRecord {
  id: string
  timestamp: number
  rating: CardRating
  mode: ReviewMode
  intervalBefore: number
  intervalAfter: number
  stageBefore?: ReviewStage
  stageAfter?: ReviewStage
  schedulerId?: string
  schedulerVersion?: number
}

/** Runtime-only read model. A deferred history is not an empty history.
 * Full backup/migration projections must use the repository's complete reader. */
export interface VocabularyHistorySummary {
  readonly count: number
  readonly fallbackUsage: Readonly<Record<string, DailyUsage>>
  readonly inferredState?: Sm2State
}

export interface VocabularyCard extends CardMetadata {
  id: string
  wordId: string
  direction: CardDirection

  // Spaced repetition
  dueAt: number
  interval: number
  repetitions: number
  easeFactor: number

  // Optional for legacy cards; materialized on first scheduled rating.
  scheduling?: {
    schedulerId: "sm2"
    schedulerVersion: 1
    stage: ReviewStage
    learningStep: Sm2State["learningStep"]
    recoveryDays: number | null
    reviewCount: number
    lapses: number
    isLeech: boolean
  }

  // Performance tracking
  totalReviews: number
  correctReviews: number
  incorrectReviews: number
  consecutiveCorrect: number

  lastReviewedAt: number | null
  lastRating: CardRating | null

  history: ReviewRecord[]
  historySummary?: VocabularyHistorySummary
}

export interface VocabularyData {
  version: number
  words: VocabularyWord[]
  cards: VocabularyCard[]
  dailyLimits?: DailyStudyLimits
  reviewDays?: Record<string, DailyUsage>
  /** Local calendar used by the runtime-only inferred usage summaries. */
  historySummaryTimeZone?: string
}
