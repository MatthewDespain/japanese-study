import { createVocabularyQuestionBuilder } from '../adapters/vocabularyMultipleChoice'
import { createPreparedEntry } from '../../../../shared/study/engine/preparedEntry'
import { createStudyRandom } from '../../../../shared/study/engine/multipleChoice'
import { createVocabularyFixture } from '../../benchmarks/vocabularyFixture'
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
export function uncachedVocabularyQuestion(word: VocabularyWord, direction: CardDirection, words: readonly VocabularyWord[], selected: ReadonlySet<string>, random: () => number) {
  const parts = new Set(parsePartsOfSpeech(word.partOfSpeech))
  const promptKeys = direction === 'english-recall' ? choice(word,'japanese-recall').keys : variants(word.meaning)
  const candidates = words.filter(w => w.id !== word.id && !(direction === 'english-recall' ? choice(w,'japanese-recall').keys : variants(w.meaning)).some(k => promptKeys.includes(k)))
    .map(w => ({ ...choice(w,direction), priority: (parsePartsOfSpeech(w.partOfSpeech).some(p => parts.has(p)) ? 0 : 4) + (selected.has(w.id) ? 0 : 2) + (word.course && w.course === word.course ? 0 : 1) }))
  return createMultipleChoice(choice(word,direction), candidates, random)
}

// Reference implementation intentionally retains the pre-F.7C.3B algorithm.
export function runVocabularyMcqCacheTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error('FAIL: ' + label) }
  }
  let calls = 0
  const prepare = createPreparedEntry((entry: { text: string; metadata: number }) => [entry.text], ([text]) => { calls++; return { text } })
  const item = { text: '', metadata: 0 }
  const first = prepare(item)
  check('Empty values are cached', prepare(item) === first && calls === 1)
  item.metadata++
  check('Unrelated metadata does not invalidate', prepare(item) === first && calls === 1)
  item.text = 'new'
  check('Changed field invalidates even in place', prepare(item).text === 'new' && calls === 2)
  check('Replacement uses independent record', prepare({ ...item }) !== prepare(item) && calls === 3)
  let failures = 0
  const risky = createPreparedEntry((entry: { text: string }) => [entry.text], () => { if (++failures === 1) throw Error('test'); return 0 })
  try { risky(item) } catch { /* expected */ }
  check('Failed preparation not cached', risky(item) === 0 && risky(item) === 0 && failures === 2)
  const build = createVocabularyQuestionBuilder()
  const word = (id: string, japanese: string, furigana: string, meaning: string, partOfSpeech = 'Noun', course = 'Japanese III'): VocabularyWord => ({ id, japanese, furigana, meaning, partOfSpeech, course, lesson: '12', createdAt: 0, updatedAt: 0 })
  const a = word('a', '地理', '[ち][り]', 'Geography；Earth studies\nterrain')
  const b = word('b', '島', '[しま]', 'Island')
  const c = word('c', '大陸', '[たいりく]', 'Continent', 'Noun, Other')
  const d = word('d', '気候', '[きこう]', 'Climate', 'Noun', 'Japanese II')
  const e = word('e', '地誌', '[ちし]', 'Earth studies')
  const f = word('f', 'チリ', 'チリ', 'Chile')
  const g = word('g', '楽しむ', '[たの]しむ', 'To enjoy', 'う-Verb')
  const h = word('h', '空', '', '  ', '')
  const words = [a,b,c,d,e,f,g,h]
  const selected = new Set(['a','b','c','d'])
  function equivalent(target: VocabularyWord, entries: readonly VocabularyWord[], scope: ReadonlySet<string>, seed: string) {
    return (['english-recall','japanese-recall'] as const).every(direction => {
      const oldRandom = createStudyRandom(seed), newRandom = createStudyRandom(seed)
      const old = uncachedVocabularyQuestion(target,direction,entries,scope,oldRandom)
      const next = build(target,direction,entries,scope,newRandom)
      return JSON.stringify(old) === JSON.stringify(next) && oldRandom() === newRandom()
    })
  }
  check('Cold exact choices and RNG state', equivalent(a,words,selected,'cold'))
  check('Warm exact choices and RNG state', equivalent(a,words,selected,'cold'))
  check('Both directions, all targets, 20 seeds', words.every(target => Array.from({length:20},(_,i)=>equivalent(target,words,selected,String(i))).every(Boolean)))
  check('Empty scope fallback', equivalent(a,words,new Set(),'empty'))
  check('Selected scope changed', equivalent(a,words,new Set(['g','f']),'different'))
  check('One candidate fallback', equivalent(a,[a,b],selected,'one'))
  check('No candidate fallback', equivalent(a,[a],selected,'none'))
  check('Duplicate IDs preserve behavior', equivalent(a,[...words,{...b}],selected,'dup'))
  check('Changed collection ordering', equivalent(a,[...words].reverse(),selected,'reverse'))
  b.meaning = 'Earth studies'
  check('In-place meaning edit invalidates', equivalent(a,words,selected,'meaning'))
  b.japanese = '地理'
  check('In-place spelling edit invalidates', equivalent(a,words,selected,'spelling'))
  c.furigana = 'チリ'
  check('In-place reading edit invalidates', equivalent(a,words,selected,'reading'))
  d.partOfSpeech = 'う-Verb'
  check('In-place POS edit invalidates', equivalent(a,words,selected,'pos'))
  d.course = 'Japanese III'
  check('Course preference remains live', equivalent(a,words,selected,'course'))
  const edited = words.map(w => w === b ? {...b,meaning:'River',japanese:'川',furigana:'[かわ]'} : w)
  check('Replacement entry', equivalent(a,edited,selected,'replacement'))
  check('Import and deletion', equivalent(a,[...edited.filter(w=>w!==c),word('i','海','[うみ]','Ocean')],selected,'import'))
  const before = JSON.stringify(edited)
  const q = build(a,'english-recall',edited,selected,createStudyRandom('mutation'))
  if (q) (q.choices[0].keys as string[]).push('bad external mutation')
  check('Returned keys cannot corrupt cache', equivalent(a,edited,selected,'mutation'))
  check('Source entries unchanged by generation', JSON.stringify(edited) === before)
  for (const seed of [42,43,44]) {
    const fixture = createVocabularyFixture({size:100,seed,history:0})
    const entries = fixture.data.words
    const scope = new Set(entries.filter((_,i)=>i%3===0).map(w=>w.id))
    check('Synthetic equivalence seed '+seed, entries.slice(0,12).every((target,i)=>equivalent(target,entries,scope,String(i))))
  }
  return { passed, failed }
}
