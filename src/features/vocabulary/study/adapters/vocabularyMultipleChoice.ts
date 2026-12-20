import { createMultipleChoice } from '../../../../shared/study/engine/multipleChoice'
import type { StudyChoice } from '../../../../shared/study/engine/multipleChoice'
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
function choice(word: VocabularyWord, direction: CardDirection): StudyChoice {
  const english = direction === 'english-recall'
  return { id: word.id, label: english ? word.meaning : word.japanese, keys: english ? variants(word.meaning) : [...new Set([kana(word.japanese),kana(word.furigana)].filter(Boolean))] }
}
export function buildVocabularyQuestion(word: VocabularyWord, direction: CardDirection, words: readonly VocabularyWord[], selected: ReadonlySet<string>, random: () => number) {
  const parts = new Set(parsePartsOfSpeech(word.partOfSpeech))
  const promptKeys = direction === 'english-recall' ? choice(word,'japanese-recall').keys : variants(word.meaning)
  const candidates = words.filter(w => w.id !== word.id && !(direction === 'english-recall' ? choice(w,'japanese-recall').keys : variants(w.meaning)).some(k => promptKeys.includes(k)))
    .map(w => ({ ...choice(w,direction), priority: (parsePartsOfSpeech(w.partOfSpeech).some(p => parts.has(p)) ? 0 : 4) + (selected.has(w.id) ? 0 : 2) + (word.course && w.course === word.course ? 0 : 1) }))
  return createMultipleChoice(choice(word,direction), candidates, random)
}
