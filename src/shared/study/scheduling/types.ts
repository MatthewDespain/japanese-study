export const REVIEW_RATINGS = ['again', 'hard', 'good', 'easy'] as const
export type ReviewRating = typeof REVIEW_RATINGS[number]
export type ReviewStage = 'new' | 'learning' | 'review' | 'relearning'

/** Common scheduling metadata; algorithm-specific state is separate. */
export interface SchedulingState {
  readonly dueAt: number
  readonly intervalMinutes: number
  readonly stage: ReviewStage
  readonly reviewCount: number
  readonly lapses: number
  readonly isLeech: boolean
}

/** Freeze this context for previews and submission of the same presentation.
 * The seed must be stable per card and review revision, not per render. */
export interface ReviewContext {
  readonly now: number
  readonly seed: string
}
export interface SchedulingResult<TState extends SchedulingState> {
  readonly rating: ReviewRating
  readonly reviewedAt: number
  readonly correct: boolean
  readonly state: TState
}
export type RatingPreviews<TState extends SchedulingState> = Readonly<Record<ReviewRating, SchedulingResult<TState>>>
export interface StudyScheduler<TState extends SchedulingState, TConfig> {
  readonly id: string
  readonly version: number
  initialize(now: number, config: TConfig): TState
  preview(state: TState, context: ReviewContext, config: TConfig): RatingPreviews<TState>
  rate(state: TState, rating: ReviewRating, context: ReviewContext, config: TConfig): SchedulingResult<TState>
}
export const MINUTE_MS = 60_000
export const DAY_MINUTES = 1440
export function isSchedulingDue(state: SchedulingState, now: number): boolean {
  return Number.isFinite(now) && Number.isFinite(state.dueAt) && state.dueAt <= now
}
