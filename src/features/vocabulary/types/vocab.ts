
export interface VocabularyWord {
  id: string
  japanese: string
  furigana: string
  meaning: string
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
}

export interface VocabularyCard {
  id: string
  wordId: string
  direction: CardDirection

  // Spaced repetition
  dueAt: number
  interval: number
  repetitions: number
  easeFactor: number

  // Performance tracking
  totalReviews: number
  correctReviews: number
  incorrectReviews: number
  consecutiveCorrect: number

  lastReviewedAt: number | null
  lastRating: CardRating | null

  history: ReviewRecord[]
}

export interface VocabularyData {
  version: number
  words: VocabularyWord[]
  cards: VocabularyCard[]
}
