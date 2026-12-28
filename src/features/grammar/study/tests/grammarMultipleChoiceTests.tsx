import { renderToStaticMarkup } from 'react-dom/server'
import { createStudyRandom, createFourChoiceQuestion, createMultipleChoice } from '../../../../shared/study/engine/multipleChoice'
import type { StudyChoice, RankedStudyChoice } from '../../../../shared/study/engine/multipleChoice'
import { rememberQuestion, answerRememberedQuestion, quizHistoryScore, incorrectQuizIds, unansweredStudyCount } from '../../../../shared/study/engine/quizHistory'
import type { QuizHistory } from '../../../../shared/study/engine/quizHistory'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import MultipleChoiceCard from '../../../../shared/study/components/MultipleChoiceCard'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import GrammarPractice from '../components/GrammarPractice'
import GrammarStudyDetails from '../components/GrammarStudyDetails'
import { buildGrammarQuestion, createGrammarQuestionBuilder, grammarMeaningKeys, grammarJapaneseChoiceKeys, grammarQuestionContentKey } from '../adapters/grammarMultipleChoice'
import { normalizeGrammarAvailablePracticePreferences, GRAMMAR_PRACTICE_PREFERENCES_KEY } from '../adapters/grammarStudyPreferences'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarEntryRecord } from '../../storage/grammarRecords'
import type { GrammarSnapshot } from '../../library/hooks/useGrammarLibrary'

export function runGrammarMultipleChoiceTests() {
  let passed = 0, failed = 0
  const check = (label: string, ok: boolean) => { if (ok) passed++; else { failed++; console.error('FAIL: '+label) } }
  const make = (id: string, grammar: string, meaning: string, position = 0): GrammarEntryRecord =>
    ({ id, grammar, meaning, position, createdAt: 1, updatedAt: 1, formations: [], examples: [] })
  const a = { ...make('a','間[あいだ]に','During / while',0), explanation:'Hidden explanation', jlpt:'N4' as const }
  const b = make('b','〜ために','In order to',1)
  const c = make('c','〜ても','Even if',2)
  const d = make('d','〜より','Than',3)
  const e = make('e','〜はず','Should be',4)
  const f = make('f','〜そうだ (hearsay)','I heard that',5)
  const rows = [a,b,c,d,e,f]
  const chosen = (ids: string[]) => new Set(ids)
  const random = () => .999
  const build = (direction: 'english-recall' | 'japanese-recall', entries=rows, selected=chosen(['a','b','c','d'])) =>
    buildGrammarQuestion(a,direction,entries,selected,random)
  const eng = build('english-recall')!
  const jp = build('japanese-recall')!
  check('English recall yields exactly four English meaning choices',eng?.choices.length===4&&eng.correctId===a.id&&eng.choices.find(x=>x.id===a.id)?.label===a.meaning)
  check('Japanese recall yields exactly four Japanese names, with annotation stripped in label',jp?.choices.length===4&&jp.choices.find(x=>x.id===a.id)?.label==='間に')
  check('Selected entries are preferred over other folders',eng.choices.map(x=>x.id).sort().join()==='a,b,c,d')
  const outside=build('japanese-recall',rows,chosen(['a','e']))
  check('Outside folders supplement but do not replace a viable selected distractor',outside?.choices.length===4&&outside.choices.some(x=>x.id==='e'))
  check('One selected entry can borrow all three distractors across Grammar library',build('english-recall',rows,chosen(['a']))?.choices.length===4)
  check('Exactly four distinct IDs and no choice key collisions',new Set(jp.choices.map(x=>x.id)).size===4&&new Set(jp.choices.flatMap(x=>x.keys)).size===jp.choices.flatMap(x=>x.keys).length)
  check('Insufficient eligible distinct options returns safe fallback',build('japanese-recall',[a,b,c])===null)
  check('Empty or only-current collection returns fallback',build('english-recall',[])===null&&build('english-recall',[a])===null)
  check('Alternatives normalize width, case, whitespace and multiline separators',grammarMeaningKeys('ＤＵＲＩＮＧ /  While\nAs').includes('during')&&grammarMeaningKeys('ＤＵＲＩＮＧ /  While\nAs').includes('while')&&grammarMeaningKeys('ＤＵＲＩＮＧ /  While\nAs').includes('as'))
  check('No splitting qualifiers or parenthetical grammar notation',grammarMeaningKeys('As (if, when); During').includes('as (if, when)')&&!grammarMeaningKeys('As (if, when); During').includes('when)'))
  check('Annotation keys remove ruby, preserve full name and supplied reading',grammarJapaneseChoiceKeys('〜間[あいだ] に').includes('間に')&&grammarJapaneseChoiceKeys('〜間[あいだ] に').includes('あいだに'))
  check('No guessed reading for unannotated kanji; preserve qualifiers',grammarJapaneseChoiceKeys('〜間に').join()==='間に'&&grammarJapaneseChoiceKeys('〜そうだ (hearsay)')[0]!==grammarJapaneseChoiceKeys('〜そうだ (appearance)')[0])
  check('Literal escaped brackets are not parsed twice as furigana',grammarJapaneseChoiceKeys('漢\\[かな\\]').join()==='漢[かな]')
  check('Kana and tilde variants conservatively collide',grammarJapaneseChoiceKeys('〜カナ').join()===grammarJapaneseChoiceKeys('  ~かな ').join())
  const ambiguous = [make('same-meaning','〜とき','While; When'),make('same-name','~間に','At the time'),make('same-reading','〜あいだに','Inside'), ...rows]
  for (const direction of GRAMMAR_RECALL_DIRECTIONS) {
    const q = build(direction,ambiguous,chosen(['a','same-meaning','same-name','same-reading','b','c','d']))
    check('Exclude overlapping prompt and answer keys in '+direction,q?.choices.length===4&&q.choices.every(x=>!x.id.startsWith('same-')))
  }
  // Exact search must find a valid alternative after rejecting a conflicting greedy candidate.
  const correct: StudyChoice = { id:'correct',label:'correct',keys:['correct'] }
  const opt = (id: string, keys: string[], priority=0): RankedStudyChoice => ({ id,label:id,keys,priority })
  const greedyTrap = [opt('wide',['x','y']),opt('x',['x']),opt('y',['y']),opt('z',['z']),opt('outside',['outside'],1)]
  const strict = createFourChoiceQuestion(correct,greedyTrap,random)!
  check('Exact strict search finds three compatible preferred distractors instead of using outside pool',strict.choices.map(x=>x.id).sort().join()==='correct,x,y,z')
  const twoPreferred = createFourChoiceQuestion(correct, [opt('wide',['x','y']),opt('x',['x']),opt('y',['y']),opt('fallback',['z'],1),opt('other',['w'],1)], random)!
  check('Fallback budget maximizes preferred compatible choices',twoPreferred.choices.filter(x=>['wide','x','y'].includes(x.id)).length===2)
  const large = Array.from({length:10000},(_,i)=>opt('outside-'+i,['key-'+i],1))
  const largeQuestion = createFourChoiceQuestion(correct,large,createStudyRandom('large'))
  check('Large all-outside pool provides four unique choices without impossible budget traversal',largeQuestion?.choices.length===4&&new Set(largeQuestion.choices.map(x=>x.id)).size===4)
  check('Strict search returns null for impossible overlap',createFourChoiceQuestion(correct,[opt('one',['x']),opt('two',['x']),opt('three',['x'])],random)===null)
  check('Existing Vocabulary engine continues to offer two choices',createMultipleChoice(correct,[opt('x',['x'])],random)?.choices.length===2)
  const sourceBefore=JSON.stringify(rows)
  const seededA=buildGrammarQuestion(a,'japanese-recall',rows,chosen(['a','b','c','d','e','f']),createStudyRandom('fixed'))
  const seededB=buildGrammarQuestion(a,'japanese-recall',rows,chosen(['a','b','c','d','e','f']),createStudyRandom('fixed'))
  check('Seeded options reproducible and source records unchanged',JSON.stringify(seededA)===JSON.stringify(seededB)&&sourceBefore===JSON.stringify(rows))
  const builder=createGrammarQuestionBuilder()
  const mutable=make('mutable','〜だけ','Only')
  const initial=builder(mutable,'english-recall',[mutable,b,c,d],chosen(['mutable']),random)
  mutable.meaning='Changed'
  const updated=builder(mutable,'english-recall',[mutable,b,c,d],chosen(['mutable']),random)
  check('Prepared cache invalidates when relevant fields change',initial?.choices.find(x=>x.id==='mutable')?.label==='Only'&&updated?.choices.find(x=>x.id==='mutable')?.label==='Changed')
  check('Content key independent of array order and optional information',grammarQuestionContentKey(rows)===grammarQuestionContentKey([...rows].reverse().map(x=>({...x,explanation:'Edited',updatedAt:9}))))
  check('Content key invalidates on additions, removals, and name or meaning edits',grammarQuestionContentKey(rows)!==grammarQuestionContentKey(rows.slice(1))&&grammarQuestionContentKey(rows)!==grammarQuestionContentKey([...rows,mutable])&&grammarQuestionContentKey(rows)!==grammarQuestionContentKey([{...a,grammar:'new'},...rows.slice(1)])&&grammarQuestionContentKey(rows)!==grammarQuestionContentKey([{...a,meaning:'new'},...rows.slice(1)]))
  check('MCQ and typed available in persisted settings',normalizeGrammarAvailablePracticePreferences({format:'mcq',directions:GRAMMAR_RECALL_DIRECTIONS}).format==='mcq'&&normalizeGrammarAvailablePracticePreferences({format:'typed'}).format==='typed')
  let history: QuizHistory = rememberQuestion(new Map(),'a-jp:mcq',()=>jp)
  history=answerRememberedQuestion(history,'a-jp:mcq','b')
  const remembered=rememberQuestion(history,'a-jp:mcq',()=>null)
  check('Options and first submission preserved across navigation',remembered===history&&remembered.get('a-jp:mcq')?.selected==='b'&&answerRememberedQuestion(remembered,'a-jp:mcq','a')===remembered)
  history=answerRememberedQuestion(rememberQuestion(history,'a-en:mcq',()=>eng),'a-en:mcq','a')
  check('Mixed direction scores count independently',quizHistoryScore(history).attempted===2&&quizHistoryScore(history).correct===1)
  check('Score scopes to selected card IDs and fallback is unanswered',quizHistoryScore(history,['a-en:mcq','missing:mcq']).correct===1&&unansweredStudyCount(['a-en','missing'],1)===1)
  check('Retry targets incorrect recall card only',incorrectQuizIds(history,['a-jp','a-en','missing'],id=>id+':mcq').join()==='a-jp')
  check('Restart creates fresh first response',rememberQuestion(new Map(),'a-jp:mcq',()=>jp).get('a-jp:mcq')?.selected===null)

  const nodes=createBuiltInFolders()
  const lesson=nodes.find(n=>n.type==='lesson')!
  const projection=projectModuleFolders('grammar',nodes,rows,[{id:membershipRecordId(a.id,lesson.id),entryId:a.id,folderId:lesson.id,position:0}],()=>[])
  const cards=rows.flatMap((entry,i)=>GRAMMAR_RECALL_DIRECTIONS.map((direction,j)=>createGrammarCard(entry.id,direction,1,i*2+j)))
  const snapshot:GrammarSnapshot={...projection,module:'grammar',revision:'r',grammarRevision:'r',folderRevision:'f',nodes,cards,settings:undefined}
  const store=createFolderSelectionStore()
  store.selectOnly(nodes,lesson.id)
  let edits=0
  const library={pending:false,blocked:false,resetReviewProgress:async()=>{},setReviewMetadata:async()=>{},edit:async()=>{edits++}}
  function Fixture({small=false}:{small?:boolean}) {
    const folders=useFolderSelection(nodes,store)
    return <GrammarPractice snapshot={small ? {...snapshot,entries:[a,b],cards:cards.filter(x=>x.entryId==='a'||x.entryId==='b')} : snapshot} library={library} folders={folders}/>
  }
  const previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window')
  let settings: unknown = {format:'mcq',directions:['japanese-recall']}
  try {
    Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(key:string)=>key===GRAMMAR_PRACTICE_PREFERENCES_KEY?JSON.stringify(settings):null,setItem:()=>{}}}})
    const ui=renderToStaticMarkup(<Fixture/>)
    check('Actual Grammar Practice loads saved MCQ and renders four shared choices',ui.includes('value="mcq" selected=""')&&ui.includes('class="study-mcq"')&&(ui.match(/class="study-mcq-option"/g)||[]).length===4)
    check('Flag action is present in this Practice format',ui.includes('aria-label="Flag flashcard"'))
    check('MCQ has no Show Answer or pre-answer Grammar details',!ui.includes('Show Answer')&&!ui.includes('study-answer-details-toggle')&&!ui.includes('Hidden explanation'))
    check('Selected folder queue does not expand when external distractors used',ui.includes('1 of 1 cards')&&ui.includes('>Finish'))
    check('Score between navigation buttons and choices support 1–4',ui.indexOf('Previous')<ui.indexOf('study-mcq-score')&&ui.indexOf('study-mcq-score')<ui.indexOf('>Finish')&&[1,2,3,4].every(n=>ui.includes('aria-keyshortcuts="'+n+'"')))
    check('No schedule or entry write on MCQ render',edits===0)
    check('Japanese choices hide furigana by default',!ui.includes('<rt>あいだ</rt>'))
    settings={format:'mcq',directions:['japanese-recall'],alwaysShowReading:true}
    check('Japanese choices respect furigana checkbox',renderToStaticMarkup(<Fixture/>).includes('<rt>あいだ</rt>'))
    settings={format:'mcq',directions:['english-recall']}
    const enUI=renderToStaticMarkup(<Fixture/>)
    check('English choices render in English recall',enUI.includes('lang="en"')&&enUI.includes('During / while'))
    settings={format:'mcq',directions:['japanese-recall','english-recall']}
    check('Mixed preserves two independent cards for one selected entry',renderToStaticMarkup(<Fixture/>).includes('1 of 2 cards'))
    settings={format:'mcq',directions:['japanese-recall']}
    const fallback=renderToStaticMarkup(<Fixture small/>)
    check('Actual insufficient-choice fallback is a flippable card with Show Answer',fallback.includes('Not enough distinct answer choices')&&fallback.includes('study-card-rotor')&&fallback.includes('Show Answer')&&!fallback.includes('class="study-mcq-option"'))
  } finally {
    if (previousWindow) Object.defineProperty(globalThis,'window',previousWindow)
    else Reflect.deleteProperty(globalThis,'window')
  }
  const noop=()=>{}
  function AnsweredFixture({answer=null,finished=false}:{answer?:string|null;finished?:boolean}) {
    const controller=useStudySession(['a'])
    return <StudyWindow controller={{...controller,finished}} content={{prompt:'During',answer:'間に',questionLabel:'Recall'}}
      canReveal={false} emptyMessage="Empty" presentationRevealed={answer!==null}
      presentation={footer=><MultipleChoiceCard question={jp} prompt="During" selected={answer} onSelect={noop} answerFooter={footer}/>}
      answerDetails={{key:'a',label:'Grammar details',content:<GrammarStudyDetails entry={a}/>}}
      completion={<StudyCompletion format="mcq" terms={0} cardsStudied={1} correct={0} incorrect={1} unanswered={0} onBack={noop} onRestart={noop} onSwitch={noop} onRetry={noop}/>}/>
  }
  const unanswered=renderToStaticMarkup(<AnsweredFixture/>)
  const answered=renderToStaticMarkup(<AnsweredFixture answer="b"/>)
  check('Submitted MCQ exposes collapsed details in prompt footer without flipping',!unanswered.includes('study-answer-details-toggle')&&answered.includes('study-card-answer-footer')&&answered.includes('aria-expanded="false"')&&!answered.includes('Hidden explanation'))
  check('Incorrect and correct choices both remain visible with shared styles',answered.includes('study-mcq-correct')&&answered.includes('study-mcq-incorrect')&&answered.includes('Correct answer'))
  check('All choices locked after first submission', (answered.match(/disabled=""/g)||[]).length>=4&&!answered.includes('aria-keyshortcuts'))
  const finished=renderToStaticMarkup(<AnsweredFixture answer="b" finished/>)
  check('Completion offers retry, flashcards, scores and go back', ['Retry 1 incorrect','Restart with flashcards','Go back','Correct','Incorrect','Unanswered'].every(text=>finished.replace(/<!--.*?-->/g,'').includes(text))&&!finished.includes('study-answer-details-toggle'))
  return {passed,failed}
}
