import { effectiveStudySettings } from '../../../../shared/study/engine/eligibility'
import { normalizeStudyPreferences, readStudyPreferences, writeStudyPreferences } from '../../../../shared/study/engine/preferences'
import { shuffleUnseenCards } from '../../../../shared/study/engine/queue'
import { seededStudyOrder } from '../../../../shared/study/engine/ordering'
import { reconcileStudySession, createStudySession, shuffleActiveStudySession, canShuffleActiveStudySession, shufflePracticeRound } from '../../../../shared/study/engine/session'
import { normalizeVocabularyPreferences, sortVocabularyCards, vocabularyPracticeDirections } from '../adapters/vocabularyStudyPreferences'
import type { VocabularyCard, VocabularyWord } from '../../types/vocab'
export function runStudyPreferencesTests() {
  let passed=0, failed=0
  function check(label:string, condition:boolean) { if(condition) passed++; else {failed++; console.error(label)} }
  const defaults = {format:'flashcards',directions:['a'],shuffle:false,sort:'default',alwaysShowReading:false} as const
  const normalize = (raw:unknown) => normalizeStudyPreferences<string,string>(raw,defaults,['a','b'],['default','name'])
  check('Defaults', normalize(null).directions.join()==='a')
  check('Invalid settings fall back', normalize({sort:'bad',shuffle:'true',directions:['bad']}).sort==='default' && !normalize({shuffle:'true'}).shuffle)
  check('Directions deduplicated and validated', normalize({directions:['b','b','a','bad']}).directions.join()==='a,b')
  check('Valid settings preserved', normalize({format:'mcq',sort:'name',shuffle:true,alwaysShowReading:true}).format==='mcq' && normalize({sort:'name'}).sort==='name')
  const data = new Map<string,string>(); const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
  check('Save settings',writeStudyPreferences(storage,'practice',normalize({shuffle:true})))
  check('Read settings',readStudyPreferences(storage,'practice',normalize).shuffle)
  check('Separate keys',!readStudyPreferences(storage,'review',normalize).shuffle)
  storage.setItem('broken','{'); check('Malformed JSON',readStudyPreferences(storage,'broken',normalize).sort==='default')
  check('Write failure',!writeStudyPreferences({setItem:()=>{throw Error('quota')}},'x',defaults))
  check('Read failure',readStudyPreferences({getItem:()=>{throw Error('blocked')}},'x',normalize).sort==='default')
  const ids=['a','b','c','d','e']; const shuffled=seededStudyOrder(ids,42)
  check('Seed stable',shuffled.join()===seededStudyOrder([...ids].reverse(),42).join())
  check('Permutation', [...shuffled].sort().join()===ids.join())
  check('Duplicate suppression',seededStudyOrder([...ids,'a'],42).length===5)
  check('Source unchanged',ids.join()==='a,b,c,d,e')
  check('Stable reconciliation',reconcileStudySession(createStudySession(shuffled),[...shuffled,'f'],true).queue.join()===[...shuffled,'f'].join())
  check('Practice MCQ preference preserved',normalizeVocabularyPreferences({format:'mcq'}).format==='mcq')
  check('Mixed directions',normalizeVocabularyPreferences({directions:['english-recall','japanese-recall']}).directions.length===2)
  const words = new Map<string,VocabularyWord>([['a',{id:'a',japanese:'島',furigana:'[しま]',meaning:'Island',createdAt:1} as VocabularyWord],['b',{id:'b',japanese:'地理',furigana:'[ちり]',meaning:'Geography',createdAt:2} as VocabularyWord]])
  const cards=[{id:'a',wordId:'a',dueAt:1,totalReviews:2,incorrectReviews:1},{id:'b',wordId:'b',dueAt:0,totalReviews:2,incorrectReviews:2}] as VocabularyCard[]
  check('Reading sort',sortVocabularyCards(cards,words,'reading')[0].id==='a')
  check('Meaning sort',sortVocabularyCards(cards,words,'meaning')[0].id==='b')
  check('Date added sort',sortVocabularyCards(cards,words,'created')[0].id==='b')
  check('Difficulty sort',sortVocabularyCards(cards,words,'difficulty')[0].id==='b')
  check('Due date sort',sortVocabularyCards(cards,words,'due')[0].id==='b')
  check('Default sort and source unchanged',sortVocabularyCards(cards,words,'default')[0].id==='a' && cards[0].id==='a')
  const seen = new Set(['a','c']); const source = ['a','b','c','d','e']
  const next = shuffleUnseenCards(source,seen,()=>0)
  check('Visited slots retained',next[0]==='a' && next[2]==='c')
  check('Unseen cards shuffled',next.join()==='a,d,c,e,b')
  check('Shuffle preserves every card', [...next].sort().join()===source.join())
  check('Shuffle does not mutate source',source.join()==='a,b,c,d,e')
  check('All seen unchanged',shuffleUnseenCards(source,new Set(source),()=>0).join()===source.join())
  check('Empty shuffle',shuffleUnseenCards([],seen,()=>0).length===0)
  check('Legacy shuffle and sort ignored',!normalizeVocabularyPreferences({shuffle:true,sort:'due'}).shuffle && normalizeVocabularyPreferences({sort:'due'}).sort==='default')
  const active = {queue:source,currentId:'c',revealed:true}
  const shuffledActive = shuffleActiveStudySession(active, seen, () => 0)
  check('Active shuffle replaces current card at same index', shuffledActive.currentId !== 'c' && shuffledActive.queue[2] === shuffledActive.currentId)
  check('Active shuffle preserves earlier visited slots', shuffledActive.queue[0] === 'a')
  check('Active shuffle clears reveal and preserves cards', !shuffledActive.revealed && [...shuffledActive.queue].sort().join() === source.join())
  check('Active shuffle guarantees change even with identity permutation', shuffleActiveStudySession(active, seen, () => .999).currentId !== 'c')
  check('Active shuffle with no unseen cards is unchanged', shuffleActiveStudySession(active,new Set(source),()=>0) === active)
  check('Active shuffle with one unseen card swaps it', shuffleActiveStudySession(active,new Set(['a','b','c','d']),()=>0).currentId === 'e')
  // Exercise the exact state transition used by both Practice screens.
  const round = {session:createStudySession(['a','b','c']), studied:new Set<string>(), completed:new Set<string>(), finished:false, shuffled:false, motion:0, direction:1 as -1|1, shuffleCount:0}
  let repeated=round
  let allChanged=true
  for(let i=0;i<25;i++) {
    const next=shufflePracticeRound(repeated,()=>0.999)
    allChanged &&= next.session.currentId!==repeated.session.currentId && canShuffleActiveStudySession(next.session,next.studied)
    repeated=next
  }
  check('Shuffling far beyond n-1 never consumes the remaining cards',allChanged&&repeated.shuffleCount===25&&repeated.studied.size===0)
  check('Repeated shuffle retains all cards, position and completion state',repeated.session.queue.slice().sort().join()==='a,b,c'&&repeated.session.queue[0]===repeated.session.currentId&&repeated.completed===round.completed)
  const progressed={...round,session:{...round.session,currentId:'b'},studied:new Set(['a'])}
  let partial=progressed
  let fixed=true
  for(let i=0;i<12;i++) {
    const next=shufflePracticeRound(partial,()=>0)
    fixed &&= next.session.queue[0]==='a'&&next.session.currentId!==partial.session.currentId&&next.studied===progressed.studied
    partial=next
  }
  check('Repeated shuffle protects previously studied slots with two remaining cards',fixed&&partial.shuffleCount===12)
  check('No shuffle when there is only one eligible slot',!canShuffleActiveStudySession(progressed.session,new Set(['a','c']))&&shufflePracticeRound({...progressed,studied:new Set(['a','c'])}).shuffleCount===0)
  check('Empty and single-card pools cannot be shuffled',!canShuffleActiveStudySession(createStudySession([]),new Set())&&!canShuffleActiveStudySession(createStudySession(['a']),new Set()))
  check('Finished round cannot be shuffled',shufflePracticeRound({...round,finished:true}).shuffleCount===0)
  check('Japanese default', normalizeVocabularyPreferences(null).directions.join() === 'japanese-recall')
  check('Existing explicit English preference preserved', normalizeVocabularyPreferences({directions:['english-recall']}).directions.join() === 'english-recall')
  const prefs = normalizeVocabularyPreferences({ format: 'typed', directions: ['english-recall'] })
  check('Typed preference persisted', prefs.format === 'typed')
  check('Typed direction locked', vocabularyPracticeDirections(prefs).join() === 'japanese-recall')
  check('Previous direction retained', vocabularyPracticeDirections({ ...prefs, format: 'mcq' }).join() === 'english-recall')
  check('Review remains flashcards', effectiveStudySettings('review', prefs).format === 'flashcards')
  return {passed,failed}
}
