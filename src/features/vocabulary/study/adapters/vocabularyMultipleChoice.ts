import { createMultipleChoice } from '../../../../shared/study/engine/multipleChoice'
import { createPreparedEntry } from '../../../../shared/study/engine/preparedEntry'
import type { RankedStudyChoice, StudyChoice } from '../../../../shared/study/engine/multipleChoice'
import { parsePartsOfSpeech } from '../../data/partsOfSpeech'
import type { CardDirection, VocabularyWord } from '../../types/vocab'

function canonical(value: string) {
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
}
function kana(value: string) {
  return canonical(value).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/[[\]]/g, '')
}
function variants(value: string) {
  const normalized = canonical(value)
  // Split before canonical() collapses whitespace, so newline-delimited
  // alternatives are not merged into a single answer key.
  return [...new Set([normalized, ...value.normalize('NFKC').split(/[;,/\r\n]+/).map(canonical)].filter(Boolean))]
}
/** Only deterministic text/POS preparation is cached; ranking and randomness remain live. */
export function createVocabularyQuestionBuilder() {
  const prepare = createPreparedEntry(
    (word: VocabularyWord) => [word.japanese, word.furigana, word.meaning, word.partOfSpeech],
    ([japanese, furigana, meaning, partOfSpeech]) => ({
      japaneseKeys: [...new Set([kana(japanese), kana(furigana)].filter(Boolean))],
      englishKeys: variants(meaning),
      parts: parsePartsOfSpeech(partOfSpeech),
    })
  )
  return (word: VocabularyWord, direction: CardDirection, words: readonly VocabularyWord[], selected: ReadonlySet<string>, random: () => number) => {
    const english = direction === 'english-recall'
    const prepared = prepare(word)
    const parts = new Set(prepared.parts)
    const promptKeys = english ? prepared.japaneseKeys : prepared.englishKeys
    const correct: StudyChoice = { id: word.id, label: english ? word.meaning : word.japanese, keys: english ? prepared.englishKeys : prepared.japaneseKeys }
    const candidates: RankedStudyChoice[] = []
    for (const candidate of words) {
      if (candidate.id === word.id) continue
      const info = prepare(candidate)
      if ((english ? info.japaneseKeys : info.englishKeys).some(key => promptKeys.includes(key))) continue
      candidates.push({
        id: candidate.id,
        label: english ? candidate.meaning : candidate.japanese,
        keys: english ? info.englishKeys : info.japaneseKeys,
        priority: (info.parts.some(part => parts.has(part)) ? 0 : 4) + (selected.has(candidate.id) ? 0 : 2) + (word.course && candidate.course === word.course ? 0 : 1),
      })
    }
    const question = createMultipleChoice(correct, candidates, random)
    // Do not expose cached key arrays to consumers of generated questions.
    return question && { ...question, choices: question.choices.map(choice => ({ ...choice, keys: [...choice.keys] })) }
  }
}

export const buildVocabularyQuestion = createVocabularyQuestionBuilder()
