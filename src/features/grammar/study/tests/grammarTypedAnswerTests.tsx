import { renderToStaticMarkup } from 'react-dom/server'
import { grammarAcceptedAnswers, matchesGrammarJapaneseTypedAnswer } from '../adapters/grammarTypedAnswer'
import { normalizeGrammarAvailablePracticePreferences, GRAMMAR_PRACTICE_PREFERENCES_KEY, grammarPracticeDirections } from '../adapters/grammarStudyPreferences'
import { changeTypedAnswer, submitTypedAnswer, typedAnswerScore, incorrectTypedIds, typedInputAction, matchesTypedAnswer } from '../../../../shared/study/engine/typedAnswer'
import type { TypedHistory } from '../../../../shared/study/engine/typedAnswer'
import { unansweredStudyCount } from '../../../../shared/study/engine/quizHistory'
import { createStudySession } from '../../../../shared/study/engine/session'
import { startStudyRetry, restartStudyRound } from '../../../../shared/study/engine/retry'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import TypedAnswerCard from '../../../../shared/study/components/TypedAnswerCard'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import type { TypedResponse } from '../../../../shared/study/engine/typedAnswer'
import GrammarPractice from '../components/GrammarPractice'
import GrammarStudyDetails from '../components/GrammarStudyDetails'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarEntryRecord } from '../../storage/grammarRecords'
import type { GrammarSnapshot } from '../../library/hooks/useGrammarLibrary'

export function runGrammarTypedAnswerTests() {
  let passed = 0, failed = 0
  const check = (label: string, ok: boolean) => { if (ok) passed++; else { failed++; console.error('FAIL: '+label) } }
  const a: GrammarEntryRecord = { id:'a', grammar:'〜間[あいだ]に', meaning:'During / while; in the meantime', position:0, createdAt:1, updatedAt:1, formations:[], examples:[], explanation:'Hidden explanation', jlpt:'N4' }
  const b: GrammarEntryRecord = { ...a, id:'b', grammar:'〜ても', meaning:'Even if', position:1 }
  const jp = grammarAcceptedAnswers(a)
  const second = grammarAcceptedAnswers(b)
  const japanese = (value: string, grammar=a.grammar) => matchesGrammarJapaneseTypedAnswer(value,grammarAcceptedAnswers({grammar}))
  check('Japanese spelling accepted',japanese('間に'))
  check('Recorded reading accepted',japanese('あいだに'))
  check('Full annotated spelling accepted',japanese('〜間[あいだ]に'))
  check('Whitespace, width, and tilde variants ignored',japanese('　～ 間 に ~ '))
  check('Kana script variations accepted',japanese('アイダニ'))
  check('Halfwidth kana accepted',japanese('ｱｲﾀﾞﾆ'))
  check('Whole-word irregular annotation accepted',japanese('きょう','今日[きょう]'))
  check('Individual kanji annotations preserve suffixes',japanese('よいんがある','余韻[よ][いん]がある'))
  check('Unannotated kanji remains in partially annotated readings',japanese('あいだに行く','間[あいだ]に行く')&&!japanese('あいだにいく','間[あいだ]に行く'))
  check('No inferred reading',!japanese('あいだに','〜間に'))
  check('Wrong kanji rejected even with correct supplied reading',!japanese('愛[あいだ]に'))
  check('Incorrect grammar suffix rejected',!japanese('間は'))
  check('Romaji and translation rejected',!japanese('aidani')&&!japanese('During'))
  check('Blank and tilde-only rejected',!japanese('　')&&!japanese('~〜'))
  check('Meaningful qualifiers retained',!japanese('そうだ','〜そうだ (hearsay)')&&japanese('そうだ（hearsay）','〜そうだ (hearsay)'))
  check('Literal escaped bracket preserved',japanese('漢\\[かな\\]','漢\\[かな\\]')&&!japanese('漢','漢\\[かな\\]'))
  check('Answer keys derive only from the name, not meaning or optional details',JSON.stringify(jp)===JSON.stringify(grammarAcceptedAnswers({...a,meaning:'Other',explanation:'other'} as GrammarEntryRecord))&&!jp.includes('while')&&!jp.includes('hidden explanation'))
  check('Different entry has distinct accepted spelling',second.includes('ても')&&!second.includes('間に'))
  check('Japanese typed answer does not accept any recorded English meaning',!japanese('during')&&!japanese('while'))
  check('Default shared Vocabulary matcher stays unchanged',matchesTypedAnswer('ちり',['ちり'])&&!matchesTypedAnswer('チリ',['ちり'])&&!matchesTypedAnswer('~ちり',['ちり']))

  const empty: TypedHistory = new Map()
  const draft=changeTypedAnswer(empty,'a-jp','~ 間に')
  check('Draft preserved, not counted and immutable',draft.get('a-jp')?.text==='~ 間に'&&typedAnswerScore(draft,['a-jp']).attempted===0&&empty.size===0)
  const correct=submitTypedAnswer(draft,'a-jp',jp,matchesGrammarJapaneseTypedAnswer)
  check('Shared submit uses injected Japanese policy',correct.get('a-jp')?.result==='correct')
  const wrong=submitTypedAnswer(changeTypedAnswer(correct,'b-jp','ために'),'b-jp',second,matchesGrammarJapaneseTypedAnswer)
  check('Independent Japanese card graded separately',wrong.get('b-jp')?.result==='incorrect'&&wrong.get('a-jp')?.result==='correct')
  check('First attempted response locked',changeTypedAnswer(wrong,'b-jp','ても')===wrong&&submitTypedAnswer(wrong,'b-jp',second,matchesGrammarJapaneseTypedAnswer)===wrong)
  const history=changeTypedAnswer(wrong,'c-jp','draft')
  const ids=['a-jp','b-jp','c-jp']
  const score=typedAnswerScore(history,ids)
  check('Correct/incorrect/unanswered counts with unsubmitted draft',score.correct===1&&score.incorrect===1&&score.attempted===2&&unansweredStudyCount(ids,score.attempted)===1)
  check('Folder filter scopes score without discarding history',typedAnswerScore(history,['b-jp']).incorrect===1&&history.get('a-jp')?.text==='~ 間に')
  check('Retry targets only missed Japanese card, not correct or skipped cards',incorrectTypedIds(history,ids).join()==='b-jp')
  const round={session:createStudySession(ids),finished:true,studied:new Set<string>(),completed:new Set<string>(),restartCount:0,motion:0,direction:1 as const,retryIds:null,retryRound:0}
  const retry=startStudyRetry(round,incorrectTypedIds(history,ids))
  check('Retry changes epoch and narrows queue',retry.restartCount===1&&retry.retryRound===1&&retry.session.queue.join()==='b-jp')
  const restarted=restartStudyRound(retry,ids)
  check('Full restart restores pool and clears epoch',restarted.restartCount===2&&restarted.retryRound===0&&restarted.session.queue.join()===ids.join())
  const key={key:'Enter',isComposing:false,keyCode:13,repeat:false}
  check('IME composition never submits or advances',typedInputAction({...key,isComposing:true},draft.get('a-jp')!)===null&&typedInputAction({...key,keyCode:229},correct.get('a-jp')!)===null)
  check('Enter submits then advances; space and caret stay editable',typedInputAction(key,draft.get('a-jp')!)==='submit'&&typedInputAction(key,correct.get('a-jp')!)==='next'&&typedInputAction({...key,key:' '},draft.get('a-jp')!)===null&&typedInputAction({...key,key:'ArrowRight'},draft.get('a-jp')!)===null)
  const typedMixed=normalizeGrammarAvailablePracticePreferences({format:'typed',directions:GRAMMAR_RECALL_DIRECTIONS})
  check('Typed preference preserves saved Mixed but effective direction is Japanese',typedMixed.directions.length===2&&grammarPracticeDirections(typedMixed).join()==='japanese-recall')
  const typedEnglish=normalizeGrammarAvailablePracticePreferences({format:'typed',directions:['english-recall']})
  check('Saved English is preserved but cannot enter typed pool',typedEnglish.directions.join()==='english-recall'&&grammarPracticeDirections(typedEnglish).join()==='japanese-recall')
  check('Switching back restores previous directions',grammarPracticeDirections({...typedMixed,format:'mcq'}).length===2&&grammarPracticeDirections({...typedEnglish,format:'flashcards'}).join()==='english-recall')
  check('Invalid format normalizes to flashcards',normalizeGrammarAvailablePracticePreferences({format:'bogus'}).format==='flashcards')

  const nodes=createBuiltInFolders()
  const lesson=nodes.find(n=>n.type==='lesson')!
  const rows=[a,b]
  const projection=projectModuleFolders('grammar',nodes,rows,[{id:membershipRecordId(a.id,lesson.id),entryId:a.id,folderId:lesson.id,position:0}],()=>[])
  const cards=rows.flatMap((entry,i)=>GRAMMAR_RECALL_DIRECTIONS.map((direction,j)=>createGrammarCard(entry.id,direction,1,i*2+j)))
  const snapshot:GrammarSnapshot={...projection,module:'grammar',revision:'r',grammarRevision:'r',folderRevision:'f',nodes,cards,settings:undefined}
  const store=createFolderSelectionStore()
  store.selectOnly(nodes,lesson.id)
  let edits=0
  const library={pending:false,blocked:false,resetReviewProgress:async()=>{},setReviewMetadata:async()=>{},edit:async()=>{edits++}}
  function Fixture() {
    const folders=useFolderSelection(nodes,store)
    return <GrammarPractice snapshot={snapshot} library={library} folders={folders}/>
  }
  const previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window')
  let settings: unknown={format:'typed',directions:['japanese-recall']}
  try {
    Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(key:string)=>key===GRAMMAR_PRACTICE_PREFERENCES_KEY?JSON.stringify(settings):null,setItem:()=>{}}}})
    const ui=renderToStaticMarkup(<Fixture/>)
    check('Actual Grammar Practice mounts shared typed UI',ui.includes('value="typed" selected=""')&&ui.includes('study-typed-answer')&&ui.includes('Type your answer in Japanese')&&ui.includes('lang="ja"'))
    check('Flag action is present in this Practice format',ui.includes('aria-label="Flag flashcard"'))
    check('No manual flip, Show Answer, or MCQ choices in typed mode',ui.includes('study-flashcard-passive')&&!ui.includes('Show Answer')&&!ui.includes('study-mcq-option'))
    check('No details before submission',!ui.includes('study-answer-details-toggle')&&!ui.includes('Hidden explanation'))
    check('Score positioned between navigation buttons',ui.indexOf('Previous')<ui.indexOf('study-mcq-score')&&ui.indexOf('study-mcq-score')<ui.indexOf('>Finish'))
    check('Check Answer button disabled with blank input',/study-typed-check" disabled=""/.test(ui))
    check('Folder restriction and no implicit entry mutation',ui.includes('1 of 1 cards')&&edits===0)
    settings={format:'typed',directions:['english-recall']}
    const enUI=renderToStaticMarkup(<Fixture/>)
    check('Saved English preference forces Japanese input and disables direction selector',enUI.includes('Type your answer in Japanese')&&!enUI.includes('Type your answer in English')&&enUI.includes('value="japanese-recall" selected=""')&&enUI.includes('Answer in<select disabled=""')&&enUI.includes('1 of 1 cards'))
    settings={format:'typed',directions:GRAMMAR_RECALL_DIRECTIONS}
    const mixedUI=renderToStaticMarkup(<Fixture/>)
    check('Saved Mixed yields only Japanese cards and locks direction selector',mixedUI.includes('1 of 1 cards')&&mixedUI.includes('value="japanese-recall" selected=""')&&mixedUI.includes('Answer in<select disabled=""'))
    settings={format:'flashcards',directions:GRAMMAR_RECALL_DIRECTIONS}
    const restoredUI=renderToStaticMarkup(<Fixture/>)
    check('Flashcards still allow Mixed and both independent cards',restoredUI.includes('1 of 2 cards')&&restoredUI.includes('value="mixed" selected=""')&&!restoredUI.includes('Answer in<select disabled=""'))
    store.clear()
    const noCards=renderToStaticMarkup(<Fixture/>)
    check('Cleared folder selection has no input',noCards.includes('No cards available')&&!noCards.includes('study-typed-answer'))
  } finally {
    if (previousWindow) Object.defineProperty(globalThis,'window',previousWindow)
    else Reflect.deleteProperty(globalThis,'window')
  }
  const noop=()=>{}
  function AnsweredFixture({response,finished=false}:{response:TypedResponse;finished?:boolean}) {
    const controller=useStudySession(['a'])
    return <StudyWindow controller={{...controller,finished}} content={{prompt:'During',answer:'間に',questionLabel:'Recall'}} canReveal={false} emptyMessage="Empty"
      presentationRevealed={response.result!==null} presentation={footer=><TypedAnswerCard prompt="During" answer="間に" response={response} onChange={noop} onSubmit={noop} onNext={noop} answerFooter={footer}/>}
      answerDetails={{key:'a',label:'Grammar details',content:<GrammarStudyDetails entry={a}/>}}
      completion={<StudyCompletion format="typed" terms={0} cardsStudied={1} correct={0} incorrect={1} unanswered={0} onBack={noop} onRestart={noop} onSwitch={noop} onRetry={noop}/>}/>
  }
  const pending=renderToStaticMarkup(<AnsweredFixture response={{text:'draft',result:null}}/>)
  const right=renderToStaticMarkup(<AnsweredFixture response={{text:'間に',result:'correct'}}/>)
  const wrongUi=renderToStaticMarkup(<AnsweredFixture response={{text:'mistake',result:'incorrect'}}/>)
  check('Draft not revealed and no footer',!pending.includes('study-flashcard-revealed')&&!pending.includes('study-answer-details-toggle'))
  check('Correct answer flips and marks input green',right.includes('study-flashcard-revealed')&&right.includes('study-typed-correct')&&right.includes('Correct!'))
  check('Incorrect answer flips and marks read-only input red',wrongUi.includes('study-flashcard-revealed')&&wrongUi.includes('study-typed-incorrect')&&wrongUi.toLowerCase().includes('readonly')&&wrongUi.includes('Correct answer shown on card'))
  check('Answered details use shared disclosure and hide body initially',right.includes('study-card-answer-footer')&&right.includes('aria-expanded="false"')&&!right.includes('Hidden explanation')&&wrongUi.includes('study-answer-details-toggle'))
  const finished=renderToStaticMarkup(<AnsweredFixture response={{text:'mistake',result:'incorrect'}} finished/>).replace(/<!--.*?-->/g,'')
  check('Completion offers stats, retry, restart and go back', ['Retry 1 incorrect','Restart with flashcards','Go back','Correct','Incorrect','Unanswered'].every(label=>finished.includes(label))&&!finished.includes('study-typed-answer'))
  return {passed,failed}
}
