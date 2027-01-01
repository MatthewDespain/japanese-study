import { createMultipleChoice, createStudyRandom, studyChoiceResult, submitStudyChoice } from '../../../../shared/study/engine/multipleChoice'
import { effectiveStudySettings } from '../../../../shared/study/engine/eligibility'
import { buildVocabularyQuestion } from '../adapters/vocabularyMultipleChoice'
import { normalizeVocabularyPreferences } from '../adapters/vocabularyStudyPreferences'
import type { VocabularyWord } from '../../types/vocab'

export function runVocabularyMultipleChoiceTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const correct = { id: 'a', label: 'Geography', keys: ['geography'] }
  const candidate = (id: string, keys: string[], priority = 0) => ({ id, label: keys.join('; '), keys, priority })
  const candidates = [candidate('b',['island']),candidate('c',['continent']),candidate('d',['climate']),candidate('e',['city'],1),candidate('f',['geography','earth']),candidate('a',['other'])]
  const q = createMultipleChoice(correct,candidates,createStudyRandom('a'))!
  check('Four distinct options',q.choices.length === 4 && new Set(q.choices.map(c => c.id)).size === 4)
  check('Correct option included exactly once',q.choices.filter(c => c.id === q.correctId).length === 1)
  check('Reject overlapping answer',!q.choices.some(c => c.id === 'f'))
  check('Prefer higher ranked distractors',!q.choices.some(c => c.id === 'e'))
  check('Stable seeded order',JSON.stringify(q) === JSON.stringify(createMultipleChoice(correct,candidates,createStudyRandom('a'))))
  check('Correct option position varies across seeds',new Set(Array.from({length:30},(_,i)=>createMultipleChoice(correct,candidates,createStudyRandom(String(i)))!.choices.findIndex(c=>c.id==='a'))).size > 1)
  check('No mutation',candidates.map(c=>c.id).join() === 'b,c,d,e,f,a')
  check('Two options allowed',createMultipleChoice(correct,[candidate('b',['island'])],()=>0)!.choices.length===2)
  check('No valid distractor falls back',createMultipleChoice(correct,[candidate('b',['geography'])],()=>0)===null)
  check('Empty correct answer falls back',createMultipleChoice({...correct,label:''},candidates,()=>0)===null)
  check('Distractors cannot overlap each other',createMultipleChoice(correct,[candidate('b',['island']),candidate('c',['island','isle'])],()=>0)!.choices.length===2)
  check('No result before submission',studyChoiceResult(q,null)===null)
  check('Invalid selection ignored',submitStudyChoice(q,null,'missing')===null)
  check('Correct selection evaluated',studyChoiceResult(q,submitStudyChoice(q,null,'a'))==='correct')
  check('Wrong selection evaluated',studyChoiceResult(q,submitStudyChoice(q,null,'b'))==='incorrect')
  check('Repeated submission ignored',submitStudyChoice(q,'b','a')==='b')
  const word = (id:string,japanese:string,furigana:string,meaning:string,partOfSpeech='Noun',course='Japanese III'): VocabularyWord => ({id,japanese,furigana,meaning,partOfSpeech,course,lesson:'12',createdAt:0,updatedAt:0})
  const a=word('a','地理','[ちり]','Geography; geography studies')
  const b=word('b','島','[しま]','Island')
  const c=word('c','大陸','[たいりく]','Continent')
  const d=word('d','気候','[きこう]','Climate')
  const e=word('e','地誌','[ちし]','geography; regional studies')
  const f=word('f','チリ','チリ','Chile')
  const g=word('g','楽しむ','[たの]しむ','To enjoy','う-Verb')
  const words=[a,b,c,d,e,f,g], selected=new Set(['a','b','c','d','e','f','g'])
  const en=buildVocabularyQuestion(a,'english-recall',words,selected,()=>0)!
  check('English recall uses meanings',en.choices.find(c=>c.id==='a')?.label===a.meaning)
  check('English overlapping meanings excluded',!en.choices.some(c=>c.id==='e'))
  check('Same reading prompt excluded',!en.choices.some(c=>c.id==='f'))
  check('Prefer same part of speech',!en.choices.some(c=>c.id==='g'))
  const ja=buildVocabularyQuestion(a,'japanese-recall',words,selected,()=>0)!
  check('Japanese recall uses Japanese spelling',ja.choices.find(c=>c.id==='a')?.label===a.japanese)
  check('Ambiguous meaning prompt excluded',!ja.choices.some(c=>c.id==='e'))
  check('Same reading answer excluded',!ja.choices.some(c=>c.id==='f'))
  check('Outside folder fallback allowed',buildVocabularyQuestion(a,'english-recall',[a,b],new Set(['a']),()=>0)?.choices.length===2)
  check('One word fallback',buildVocabularyQuestion(a,'english-recall',[a],selected,()=>0)===null)
  check('Practice preference permits MCQ',normalizeVocabularyPreferences({format:'mcq'}).format==='mcq')
  const review=effectiveStudySettings('review',normalizeVocabularyPreferences({format:'mcq'}))
  check('Review remains shuffled flashcards',review.format==='flashcards' && review.shuffle)
  // Meanings may contain newline-separated alternatives (e.g. imported Excel cells).
  const multiline = { ...a, meaning: 'Geography\r\nEarth studies' }
  const overlapping = { ...e, meaning: 'Earth studies' }
  const multilineWords = [multiline, overlapping, b]
  check('Newline-separated English answer variants exclude overlapping distractors', !buildVocabularyQuestion(multiline, 'english-recall', multilineWords, selected, () => 0)?.choices.some(c => c.id === overlapping.id))
  check('Newline-separated English prompts exclude ambiguous Japanese answers', !buildVocabularyQuestion(multiline, 'japanese-recall', multilineWords, selected, () => 0)?.choices.some(c => c.id === overlapping.id))
  check('Multiline variants still permit a distinct choice', buildVocabularyQuestion(multiline, 'english-recall', multilineWords, selected, () => 0)?.choices.some(c => c.id === b.id) === true)
  const fullwidth = { ...a, meaning: 'Geography；Earth studies' }
  check('Fullwidth separators remain supported', !buildVocabularyQuestion(fullwidth, 'english-recall', [fullwidth, overlapping, b], selected, () => 0)?.choices.some(c => c.id === overlapping.id))
  return { passed, failed }
}
