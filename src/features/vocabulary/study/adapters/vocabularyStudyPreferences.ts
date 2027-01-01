import type { CardDirection, VocabularyCard, VocabularyWord } from '../../types/vocab'
import { normalizeStudyPreferences } from '../../../../shared/study/engine/preferences'
import type { StudyPreferences } from '../../../../shared/study/engine/preferences'
export const directions: readonly CardDirection[] = ['english-recall', 'japanese-recall']
export const sorts = ['default', 'reading', 'meaning', 'created', 'difficulty', 'due'] as const
export type VocabularySort = typeof sorts[number]
export const defaults: StudyPreferences<CardDirection,VocabularySort> = { format:'flashcards', directions:['japanese-recall'], shuffle:false, sort:'default', alwaysShowReading:false }
export function normalizeVocabularyPreferences(raw: unknown): StudyPreferences<CardDirection,VocabularySort> {
  return { ...normalizeStudyPreferences(raw, defaults, directions, sorts), sort: 'default', shuffle: false }
}
export function sortVocabularyCards(cards: readonly VocabularyCard[], words: ReadonlyMap<string,VocabularyWord>, sort: VocabularySort): VocabularyCard[] {
  return [...cards].sort((a,b) => {
    const x = words.get(a.wordId), y = words.get(b.wordId)
    switch(sort) {
      case 'reading': return (x?.furigana.replace(/[[\]]/g,'') || x?.japanese || '').localeCompare(y?.furigana.replace(/[[\]]/g,'') || y?.japanese || '', 'ja')
      case 'meaning': return (x?.meaning ?? '').localeCompare(y?.meaning ?? '', 'en')
      case 'created': return (y?.createdAt ?? 0)-(x?.createdAt ?? 0)
      case 'difficulty': return (b.totalReviews ? b.incorrectReviews/b.totalReviews : 0)-(a.totalReviews ? a.incorrectReviews/a.totalReviews : 0)
      case 'due': return a.dueAt-b.dueAt
      default: return 0
    }
  })
}

/** Keep the stored direction preference intact while Typed Answer is active. */
export function vocabularyPracticeDirections(preferences: Pick<StudyPreferences<CardDirection,VocabularySort>, 'format' | 'directions'>, flaggedOnly = false): readonly CardDirection[] {
  return preferences.format === 'typed' ? ['japanese-recall'] : flaggedOnly ? directions : preferences.directions
}
