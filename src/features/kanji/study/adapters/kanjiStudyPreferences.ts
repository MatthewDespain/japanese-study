import { normalizeStudyPreferences } from '../../../../shared/study/engine/preferences'
import type { StudyPreferences } from '../../../../shared/study/engine/preferences'
import { KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import type { KanjiRecallDirection } from '../../storage/kanjiRecords'

export const KANJI_PRACTICE_PREFERENCES_KEY = 'japanese-study-kanji-practice-settings-v1'
export type KanjiStudyPreferences = StudyPreferences<KanjiRecallDirection, 'default'>

export const KANJI_PRACTICE_DEFAULTS: KanjiStudyPreferences = {
  format: 'flashcards',
  directions: ['japanese-recall'],
  sort: 'default',
  shuffle: false,
  alwaysShowReading: false,
}

/** Keep the saved recall direction intact while Typed Answer is active. */
export function normalizeKanjiPracticePreferences(raw: unknown): KanjiStudyPreferences {
  const normalized = normalizeStudyPreferences(raw, KANJI_PRACTICE_DEFAULTS, KANJI_RECALL_DIRECTIONS, ['default'])
  return { ...normalized, sort: 'default', shuffle: false }
}

/** All three Practice formats are available. */
export function normalizeKanjiAvailablePracticePreferences(raw: unknown): KanjiStudyPreferences {
  return normalizeKanjiPracticePreferences(raw)
}

/** Match Vocabulary: Typed Answer uses Japanese recall only, without changing
 * the user's saved Flashcards/MCQ direction preference. */
export function kanjiPracticeDirections(preferences: Pick<KanjiStudyPreferences, 'format' | 'directions'>, flaggedOnly = false): readonly KanjiRecallDirection[] {
  return preferences.format === 'typed' ? ['japanese-recall'] : flaggedOnly ? KANJI_RECALL_DIRECTIONS : preferences.directions
}
