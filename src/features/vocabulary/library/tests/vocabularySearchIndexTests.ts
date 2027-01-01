import { getPlainReading, getRomaji, normalizeSearch } from '../../../../shared/japanese/furigana'
import { parsePartsOfSpeech } from '../../data/partsOfSpeech'
import type { PartOfSpeech } from '../../data/partsOfSpeech'
import type { VocabularyWord } from '../../types/vocab'
import { createVocabularySearchIndex, filterVocabularyWords } from '../utils/filterVocabularyWords'
import { createVocabularyFixture } from '../../benchmarks/vocabularyFixture'

export function runVocabularySearchIndexTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  // Reference intentionally reproduces the pre-F.7C.2B implementation.
  function reference(words: VocabularyWord[], search: string, parts: PartOfSpeech[], ids: Set<string>) {
    const query = normalizeSearch(search)
    return words.filter(word => {
      if (!ids.has(word.id) || (parts.length && !parsePartsOfSpeech(word.partOfSpeech).some(part => parts.includes(part)))) return false
      const reading = word.furigana.trim() || word.japanese
      return !query || normalizeSearch([word.japanese, getPlainReading(reading), getRomaji(reading), word.meaning].join(' ')).includes(query)
    })
  }
  const words = createVocabularyFixture({ size: 100, seed: 42, history: 0 }).data.words
  const ids = new Set(words.map(word => word.id))
  const index = createVocabularySearchIndex()
  const queries = ['', '  ', '地理', 'ちり', 'CHIRI', 'ｃｈｉｒｉ', 'geography', 'テレビ', 'てれび', 'terebi', '今日', 'きょう', 'kyou', 'additional meaning', 'geography 0', 'noun', 'Japanese I', 'Lesson 1', '不存在']
  for (const query of queries) {
    const expected = reference(words, query, [], ids)
    const actual = filterVocabularyWords(words, query, [], ids, index)
    check(`Exact order and matches: ${query}`, actual.length === expected.length && actual.every((word, i) => word === expected[i]))
  }
  const subset = new Set(words.filter((_, i) => i % 2 === 0).map(word => word.id))
  const expected = reference(words, 'geography', ['Noun'], subset)
  check('Combined folder and POS filters', filterVocabularyWords(words, 'geography', ['Noun'], subset, index).map(w => w.id).join() === expected.map(w => w.id).join())
  const first = words[0]
  const edited = { ...first, meaning: 'unique replacement meaning' }
  const replacement = [edited, ...words.slice(1)]
  check('Edited entry searchable immediately', filterVocabularyWords(replacement, 'unique replacement', [], ids, index)[0] === edited)
  check('Deleted entry cannot appear', filterVocabularyWords(words.slice(1), 'geography 0', [], ids, index).length === 0)
  first.meaning = 'unique in-place meaning'
  check('In-place meaning mutation invalidates', filterVocabularyWords(words, 'unique in-place', [], ids, index)[0] === first)
  first.japanese = '特殊'
  first.furigana = '[とくしゅ]'
  check('Spelling and reading edits invalidate', filterVocabularyWords(words, 'tokushu', [], ids, index)[0] === first)
  first.partOfSpeech = 'う-Verb'
  check('POS changes apply without text invalidation', filterVocabularyWords(words, 'tokushu', ['Noun'], ids, index).length === 0 && filterVocabularyWords(words, 'tokushu', ['う-Verb'], ids, index)[0] === first)
  check('Empty query bypasses preparation', filterVocabularyWords(words, '', [], ids, () => { throw new Error('Unexpected preparation') }).length === words.length)
  const added = { ...edited, id: 'new-word' }
  check('New imports are searchable', filterVocabularyWords([...words, added], 'unique replacement', [], new Set([...ids, added.id]), index)[0] === added)
  return { passed, failed }
}
