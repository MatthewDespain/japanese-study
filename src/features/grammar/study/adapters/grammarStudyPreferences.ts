import { normalizeStudyPreferences } from '../../../../shared/study/engine/preferences'
import type { StudyPreferences } from '../../../../shared/study/engine/preferences'
import { GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarRecallDirection } from '../../storage/grammarRecords'

export const GRAMMAR_PRACTICE_PREFERENCES_KEY = 'japanese-study-grammar-practice-settings-v1'
export type GrammarStudyPreferences = StudyPreferences<GrammarRecallDirection, 'default'>

export const GRAMMAR_PRACTICE_DEFAULTS: GrammarStudyPreferences = {
  format: 'flashcards',
  directions: ['japanese-recall'],
  sort: 'default',
  shuffle: false,
  alwaysShowReading: false,
}

/** Keep the saved recall direction intact while Typed Answer is active. */
export function normalizeGrammarPracticePreferences(raw: unknown): GrammarStudyPreferences {
  const normalized = normalizeStudyPreferences(raw, GRAMMAR_PRACTICE_DEFAULTS, GRAMMAR_RECALL_DIRECTIONS, ['default'])
  return { ...normalized, sort: 'default', shuffle: false }
}

/** All three formats are available. Keep the existing public adapter entry point. */
export function normalizeGrammarAvailablePracticePreferences(raw: unknown): GrammarStudyPreferences {
  return normalizeGrammarPracticePreferences(raw)
}

/** Match Vocabulary: Typed Answer uses Japanese recall only, without changing
 * the user's saved Flashcards/MCQ direction preference. */
export function grammarPracticeDirections(preferences: Pick<GrammarStudyPreferences, 'format' | 'directions'>, flaggedOnly = false): readonly GrammarRecallDirection[] {
  return preferences.format === 'typed' ? ['japanese-recall'] : flaggedOnly ? GRAMMAR_RECALL_DIRECTIONS : preferences.directions
}
