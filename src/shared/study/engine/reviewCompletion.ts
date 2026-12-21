import type { DailyStudyLimits } from '../scheduling/configuration'
import { canUseDailyLimit, dailyBucket, validateDailyLimits } from '../scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../scheduling/eligibility/dailyLimits'
import type { ReviewStage } from '../scheduling/types'
import type { ReviewEncounter } from './reviewProgress'

export const WAIT_WINDOW_MS = 10 * 60_000
export interface ForecastCard { id: string; dueAt: number; stage: ReviewStage }
export function summarizeReview(history: readonly ReviewEncounter[]) {
  const ratings = { again: 0, hard: 0, good: 0, easy: 0 }
  for (const encounter of history) ratings[encounter.rating]++
  return { encounters: history.length, terms: new Set(history.map(item => item.entryId ?? item.cardId)).size, cards: new Set(history.map(item => item.cardId)).size, ratings }
}

export function forecastReviews(cards: readonly ForecastCard[], now: number, usage: DailyUsage, limits: DailyStudyLimits) {
  return forecastReviewSnapshot(cards, now, usage, limits).value
}

/** Forecast values are constant until a due, waiting-window, or calendar boundary. */
export function forecastReviewSnapshot(cards: readonly ForecastCard[], now: number, usage: DailyUsage, limits: DailyStudyLimits) {
  validateDailyLimits(limits)
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  const resetAt = midnight.getTime()
  let boundary = resetAt
  let blocked = 0, upcoming = 0, shortly = 0, eligible = 0
  let nextAt: number | null = null
  const seen = new Set<string>()
  for (const card of cards) {
    if (seen.has(card.id) || !Number.isFinite(card.dueAt)) continue
    seen.add(card.id)
    if (card.dueAt > now) boundary = Math.min(boundary, card.dueAt)
    const allowed = canUseDailyLimit(card.stage, usage, limits)
    if (card.dueAt <= now) { if (allowed) eligible++; else blocked++ }
    else upcoming++
    const bucket = dailyBucket(card.stage)
    if (bucket && limits[bucket] === 0) continue
    const at = Math.max(card.dueAt, allowed ? now : resetAt)
    if (at <= now) continue
    if (at - now <= WAIT_WINDOW_MS) shortly++
    else boundary = Math.min(boundary, at - WAIT_WINDOW_MS)
    boundary = Math.min(boundary, at)
    if (nextAt === null || at < nextAt) nextAt = at
  }
  return { value: { total: seen.size, eligible, blocked, upcoming, shortly, nextAt, resetAt }, nextAt: boundary }
}
export type ReviewForecast = ReturnType<typeof forecastReviews>
export function reviewEmptyState(forecast: ReviewForecast, encounters: number, hasSelection: boolean, error: boolean) {
  if (error) return 'error'
  if (!hasSelection) return 'selection'
  if (!forecast.total) return 'empty'
  if (forecast.shortly) return 'waiting'
  if (forecast.blocked) return 'limited'
  return encounters ? 'complete' : 'caught-up'
}
// Round the display only; the scheduler retains the exact due timestamp.
export function formatNextReviewTime(timestamp: number, locale?: string): string {
  const rounded = Math.ceil(timestamp / 60_000) * 60_000
  return new Date(rounded).toLocaleString(locale, {
    year: '2-digit', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit'
  })
}
export function formatReviewCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
