export type StudyMode = 'practice' | 'review'
export type StudyFormat = 'flashcards' | 'mcq' | 'typed'
export type StudyRating = 'again' | 'hard' | 'good' | 'easy'
export const STUDY_RATINGS = ['again', 'hard', 'good', 'easy'] as const
export interface StudyAdapter<Entry, Card, Direction extends string> {
  getEntryId: (entry: Entry) => string
  getCardId: (card: Card) => string
  getCardEntryId: (card: Card) => string
  getDirection: (card: Card) => Direction
  getDueAt: (card: Card) => number
  isSuspended?: (card: Card) => boolean
}
export interface StudySettings<Direction extends string> {
  format: StudyFormat
  directions: readonly Direction[]
  shuffle: boolean
}
export interface StudySession {
  readonly queue: readonly string[]
  readonly currentId: string | null
  readonly revealed: boolean
}
