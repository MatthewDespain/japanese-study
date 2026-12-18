import { parseFurigana } from '../../../../shared/japanese/furigana'
import { normalizeTypedAnswer } from '../../../../shared/study/engine/typedAnswer'
import type { VocabularyWord } from '../../types/vocab'

/** Never infer a reading from kanji: only use the entry's recorded annotation. */
export function vocabularyAcceptedAnswers(word: Pick<VocabularyWord, 'japanese' | 'furigana'>): string[] {
  const spelling = normalizeTypedAnswer(word.japanese)
  const segments = word.furigana ? parseFurigana(word.japanese, word.furigana) : null
  const reading = segments?.map(segment => segment.reading ?? segment.text).join('') ?? ''
  return [...new Set([spelling, normalizeTypedAnswer(reading)].filter(Boolean))]
}
