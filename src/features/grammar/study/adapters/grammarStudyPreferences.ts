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

/** Persist the desired format/directions; the UI will enable formats as implemented.
 * Typed-answer direction/validation policy is deliberately deferred to G.4E. */
export function normalizeGrammarPracticePreferences(raw: unknown): GrammarStudyPreferences {
  const normalized = normalizeStudyPreferences(raw, GRAMMAR_PRACTICE_DEFAULTS, GRAMMAR_RECALL_DIRECTIONS, ['default'])
  return { ...normalized, sort: 'default', shuffle: false }
}

/** Expose only the implemented G.4C format without losing saved directions.
 * G.4D/E will extend this UI policy, not the persisted preference schema. */
export function normalizeGrammarFlashcardPreferences(raw: unknown): GrammarStudyPreferences {
  return { ...normalizeGrammarPracticePreferences(raw), format: 'flashcards' }
}
