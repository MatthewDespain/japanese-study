import type { Sm2Configuration } from '../../configuration'
import { DAY_MINUTES, MINUTE_MS, REVIEW_RATINGS, isSchedulingDue } from '../../types'
import type { ReviewContext, ReviewRating, SchedulingResult, SchedulingState, StudyScheduler } from '../../types'
import { clamp, reviewIntervals, roundDays } from './intervals'

export interface Sm2State extends SchedulingState {
  readonly easeFactor: number
  readonly learningStep: 0 | 1 | null
  readonly recoveryDays: number | null
}

function validateTime(now: number) {
  if (!Number.isSafeInteger(now) || now < 0) throw new RangeError('Invalid review timestamp')
}
function initialize(now: number, c: Sm2Configuration): Sm2State {
  validateTime(now)
  return { stage: 'new', dueAt: now, intervalMinutes: 0, reviewCount: 0, lapses: 0,
    isLeech: false, easeFactor: c.initialEase, learningStep: null, recoveryDays: null }
}

function transition(s: Sm2State, rating: ReviewRating, context: ReviewContext, c: Sm2Configuration): SchedulingResult<Sm2State> {
  validateTime(context.now)
  if (!REVIEW_RATINGS.includes(rating)) throw new RangeError('Invalid rating')
  if (!isSchedulingDue(s, context.now)) throw new RangeError('Card is not due')
  let stage = s.stage, learningStep = s.learningStep, recoveryDays = s.recoveryDays
  let easeFactor = s.easeFactor, lapses = s.lapses
  let intervalMinutes: number
  const graduate = (days: number) => {
    stage = 'review'; learningStep = null; recoveryDays = null
    return roundDays(days, c) * DAY_MINUTES
  }
  if (s.stage === 'new') {
    stage = 'learning'
    learningStep = rating === 'again' ? 0 : 1
    intervalMinutes = c.firstIntervals[rating]
  } else if (s.stage === 'learning') {
    if (rating === 'again') { learningStep = 0; intervalMinutes = c.learningSteps[0] }
    else if (rating === 'hard') {
      // Hard repeats the current step; the first step uses the mean delay.
      intervalMinutes = learningStep === 0 ? Math.round((c.learningSteps[0] + c.learningSteps[1]) / 2) : c.learningSteps[1]
    } else if (rating === 'good' && learningStep === 0) {
      learningStep = 1; intervalMinutes = c.learningSteps[1]
    } else { intervalMinutes = graduate(rating === 'easy' ? c.easyGraduatingDays : c.graduatingDays) }
  } else if (s.stage === 'review') {
    const previous = s.intervalMinutes / DAY_MINUTES
    if (rating === 'again') {
      stage = 'relearning'; learningStep = null
      recoveryDays = roundDays(previous * c.lapseMultiplier, c)
      intervalMinutes = c.relearningMinutes
      easeFactor -= c.againEasePenalty; lapses++
    } else {
      const overdue = Math.floor((context.now - s.dueAt) / (DAY_MINUTES * MINUTE_MS))
      intervalMinutes = reviewIntervals(previous, easeFactor, overdue, `${context.seed}:${s.reviewCount}`, c)[rating] * DAY_MINUTES
      if (rating === 'hard') easeFactor -= c.hardEasePenalty
      if (rating === 'easy') easeFactor += c.easyEaseBonus
    }
  } else if (s.stage === 'relearning') {
    if (recoveryDays === null) throw new RangeError('Missing recovery interval')
    if (rating === 'again') intervalMinutes = c.relearningMinutes
    else if (rating === 'hard') intervalMinutes = c.relearningHardMinutes
    else intervalMinutes = graduate(recoveryDays + (rating === 'easy' ? 1 : 0))
  } else { throw new RangeError('Invalid card stage') }
  easeFactor = clamp(Math.round(easeFactor * 100) / 100, c.minimumEase, c.maximumEase)
  const dueAt = context.now + intervalMinutes * MINUTE_MS
  if (!Number.isSafeInteger(dueAt) || intervalMinutes <= 0) throw new RangeError('Invalid scheduled interval')
  return { rating, reviewedAt: context.now, correct: rating !== 'again', state: {
    stage, learningStep, recoveryDays, easeFactor, lapses, intervalMinutes, dueAt,
    reviewCount: s.reviewCount + 1, isLeech: s.isLeech || lapses >= c.leechThreshold,
  } }
}

export const sm2Scheduler: StudyScheduler<Sm2State, Sm2Configuration> = {
  id: 'sm2', version: 1, initialize,
  rate: transition,
  preview: (s, context, config) => ({
    again: transition(s, 'again', context, config), hard: transition(s, 'hard', context, config),
    good: transition(s, 'good', context, config), easy: transition(s, 'easy', context, config),
  }),
}
