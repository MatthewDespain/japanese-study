import type { StudySession } from '../types/study'
import type { ReviewRating } from '../scheduling/types'

export interface ReviewEncounter { cardId: string; entryId?: string; rating: ReviewRating }
export function recordReviewEncounter(history: readonly ReviewEncounter[], encounter: ReviewEncounter): ReviewEncounter[] {
  return [...history, encounter]
}
export function undoReviewEncounter(history: readonly ReviewEncounter[]): ReviewEncounter[] {
  return history.slice(0, -1)
}
export function restoreReviewCard(session: StudySession, id: string): StudySession {
  return { queue: [id, ...session.queue.filter(item => item !== id)], currentId: id, revealed: true }
}
export function formatReviewInterval(minutes: number): string {
  if (minutes >= 1440) return `${Number((minutes / 1440).toFixed(2))}d`
  if (minutes >= 60) return `${Number((minutes / 60).toFixed(2))}h`
  return `${minutes}m`
}

/** Encounter-based progress: returning due cards extend the current workload. */
export function getReviewProgress(history: readonly ReviewEncounter[], queue: readonly string[]) {
  return { reviewed: history.length, total: history.length + new Set(queue).size }
}
