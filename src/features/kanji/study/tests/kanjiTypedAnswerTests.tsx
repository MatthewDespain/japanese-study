import { renderToStaticMarkup } from 'react-dom/server'
import { kanjiAcceptedAnswers, matchesKanjiTypedAnswer } from '../adapters/kanjiTypedAnswer'
import { normalizeKanjiAvailablePracticePreferences, KANJI_PRACTICE_PREFERENCES_KEY, kanjiPracticeDirections } from '../adapters/kanjiStudyPreferences'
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
import KanjiPractice from '../components/KanjiPractice'
import KanjiStudyDetails from '../components/KanjiStudyDetails'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { createKanjiCard, KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import type { KanjiEntryRecord } from '../../storage/kanjiRecords'
import type { KanjiSnapshot } from '../../library/hooks/useKanjiLibrary'

export function runKanjiTypedAnswerTests() {
  let passed = 0, failed = 0
  const check = (label: string, ok: boolean) => { if (ok) passed++; else { failed++; console.error('FAIL: '+label) } }
  const a: KanjiEntryRecord = { id:'a', character:'山', meaning:'Mountain', position:0, createdAt:1, updatedAt:1, onyomi:['サン'], kunyomi:['やま'], notes:'Hidden note', jlpt:'N5' }
  const b: KanjiEntryRecord = { ...a, id:'b', character:'木', meaning:'Tree', position:1, onyomi:['モク'], kunyomi:['き'] }
  const jp = kanjiAcceptedAnswers(a)
  const second = kanjiAcceptedAnswers(b)
  const japanese = (value: string, character=a.character) => matchesKanjiTypedAnswer(value,kanjiAcceptedAnswers({character}))
  check('Exact kanji accepted',japanese('山'))
  check('Surrounding whitespace ignored',japanese('　山 \t'))
  check('Onyomi rejected',!japanese('サン'))
  check('Kunyomi rejected',!japanese('やま'))
  check('Romaji and English rejected',!japanese('yama')&&!japanese('Mountain'))
  check('Different ideograph rejected',!japanese('川'))
  check('Multiple kanji and suffixes rejected',!japanese('山山')&&!japanese('山です'))
  check('Internal whitespace not removed',!japanese('山 山'))
  check('Punctuation and furigana annotation rejected',!japanese('山。')&&!japanese('山[やま]'))
  check('Empty and whitespace rejected',!japanese('')&&!japanese('　'))
  check('Compatibility ideographs preserved even when NFC/NFKC folds them',japanese('神','神')&&!japanese('神','神')&&!japanese('神','神'))
  check('Supplementary ideographs accepted exactly',japanese('𠮷','𠮷')&&!japanese('吉','𠮷'))
  check('Variation selector not silently stripped',!japanese('山\uFE0F'))
  check('Invalid targets have no accepted answers',kanjiAcceptedAnswers({character:'やま'}).length===0&&kanjiAcceptedAnswers({character:'山木'}).length===0)
  check('Answer keys derive solely from the character',JSON.stringify(jp)===JSON.stringify(kanjiAcceptedAnswers({...a,meaning:'Other',onyomi:['モク'],notes:'Other'} as KanjiEntryRecord))&&jp.join()==='山')
  check('Other entry has distinct key',second.join()==='木'&&!second.includes('山'))
  check('Default shared matcher still behaves as before',matchesTypedAnswer('神',['神']))
  const empty: TypedHistory = new Map()
  const draft=changeTypedAnswer(empty,'a-jp','山')
  check('Draft preserved, not counted and immutable',draft.get('a-jp')?.text==='山'&&typedAnswerScore(draft,['a-jp']).attempted===0&&empty.size===0)
  const correct=submitTypedAnswer(draft,'a-jp',jp,matchesKanjiTypedAnswer)
  check('Shared submit uses injected Japanese policy',correct.get('a-jp')?.result==='correct')
  const wrong=submitTypedAnswer(changeTypedAnswer(correct,'b-jp','き'),'b-jp',second,matchesKanjiTypedAnswer)
  check('Independent Japanese card graded separately',wrong.get('b-jp')?.result==='incorrect'&&wrong.get('a-jp')?.result==='correct')
  check('First attempted response locked',changeTypedAnswer(wrong,'b-jp','木')===wrong&&submitTypedAnswer(wrong,'b-jp',second,matchesKanjiTypedAnswer)===wrong)
  const history=changeTypedAnswer(wrong,'c-jp','draft')
  const ids=['a-jp','b-jp','c-jp']
  const score=typedAnswerScore(history,ids)
  check('Correct/incorrect/unanswered counts with unsubmitted draft',score.correct===1&&score.incorrect===1&&score.attempted===2&&unansweredStudyCount(ids,score.attempted)===1)
  check('Folder filter scopes score without discarding history',typedAnswerScore(history,['b-jp']).incorrect===1&&history.get('a-jp')?.text==='山')
  check('Retry targets only missed Japanese card, not correct or skipped cards',incorrectTypedIds(history,ids).join()==='b-jp')
  const round={session:createStudySession(ids),finished:true,studied:new Set<string>(),completed:new Set<string>(),restartCount:0,motion:0,direction:1 as const,retryIds:null,retryRound:0}
  const retry=startStudyRetry(round,incorrectTypedIds(history,ids))
  check('Retry changes epoch and narrows queue',retry.restartCount===1&&retry.retryRound===1&&retry.session.queue.join()==='b-jp')
  const restarted=restartStudyRound(retry,ids)
  check('Full restart restores pool and clears epoch',restarted.restartCount===2&&restarted.retryRound===0&&restarted.session.queue.join()===ids.join())
  const key={key:'Enter',isComposing:false,keyCode:13,repeat:false}
  check('IME composition never submits or advances',typedInputAction({...key,isComposing:true},draft.get('a-jp')!)===null&&typedInputAction({...key,keyCode:229},correct.get('a-jp')!)===null)
  check('Enter submits then advances; space and caret stay editable',typedInputAction(key,draft.get('a-jp')!)==='submit'&&typedInputAction(key,correct.get('a-jp')!)==='next'&&typedInputAction({...key,key:' '},draft.get('a-jp')!)===null&&typedInputAction({...key,key:'ArrowRight'},draft.get('a-jp')!)===null)
  const typedMixed=normalizeKanjiAvailablePracticePreferences({format:'typed',directions:KANJI_RECALL_DIRECTIONS})
  check('Typed preference preserves saved Mixed but effective direction is Japanese',typedMixed.directions.length===2&&kanjiPracticeDirections(typedMixed).join()==='japanese-recall')
  const typedEnglish=normalizeKanjiAvailablePracticePreferences({format:'typed',directions:['english-recall']})
  check('Saved English is preserved but cannot enter typed pool',typedEnglish.directions.join()==='english-recall'&&kanjiPracticeDirections(typedEnglish).join()==='japanese-recall')
  check('Switching back restores previous directions',kanjiPracticeDirections({...typedMixed,format:'mcq'}).length===2&&kanjiPracticeDirections({...typedEnglish,format:'flashcards'}).join()==='english-recall')
  check('Invalid format normalizes to flashcards',normalizeKanjiAvailablePracticePreferences({format:'bogus'}).format==='flashcards')

  const nodes=createBuiltInFolders()
  const lesson=nodes.find(n=>n.type==='lesson')!
  const rows=[a,b]
  const projection=projectModuleFolders('kanji',nodes,rows,[{id:membershipRecordId(a.id,lesson.id),entryId:a.id,folderId:lesson.id,position:0}],()=>[])
  const cards=rows.flatMap((entry,i)=>KANJI_RECALL_DIRECTIONS.map((direction,j)=>createKanjiCard(entry.id,direction,1,i*2+j)))
  const snapshot:KanjiSnapshot={...projection,module:'kanji',revision:'r',kanjiRevision:'r',folderRevision:'f',nodes,cards,settings:undefined}
  const store=createFolderSelectionStore()
  store.selectOnly(nodes,lesson.id)
  let edits=0
  const library={pending:false,blocked:false,resetReviewProgress:async()=>{},setReviewMetadata:async()=>{},edit:async()=>{edits++}}
  function Fixture() {
    const folders=useFolderSelection(nodes,store)
    return <KanjiPractice snapshot={snapshot} library={library} folders={folders}/>
  }
  const previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window')
  let settings: unknown={format:'typed',directions:['japanese-recall']}
  try {
    Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(key:string)=>key===KANJI_PRACTICE_PREFERENCES_KEY?JSON.stringify(settings):null,setItem:()=>{}}}})
    const ui=renderToStaticMarkup(<Fixture/>)
    check('Actual Kanji Practice mounts shared typed UI',ui.includes('value="typed" selected=""')&&ui.includes('study-typed-answer')&&ui.includes('Type your answer in Japanese')&&ui.includes('lang="ja"'))
    check('Flag action is present in this Practice format',ui.includes('aria-label="Flag flashcard"'))
    check('No manual flip, Show Answer, or MCQ choices in typed mode',ui.includes('study-flashcard-passive')&&!ui.includes('Show Answer')&&!ui.includes('study-mcq-option'))
    check('No details before submission',!ui.includes('study-answer-details-toggle')&&!ui.includes('Hidden note'))
    check('Score positioned between navigation buttons',ui.indexOf('Previous')<ui.indexOf('study-mcq-score')&&ui.indexOf('study-mcq-score')<ui.indexOf('>Finish'))
    check('Check Answer button disabled with blank input',/study-typed-check" disabled=""/.test(ui))
    check('Folder restriction and no implicit entry mutation',ui.includes('1 of 1 cards')&&edits===0)
    settings={format:'typed',directions:['english-recall']}
    const enUI=renderToStaticMarkup(<Fixture/>)
    check('Saved English preference forces Japanese input and disables direction selector',enUI.includes('Type your answer in Japanese')&&!enUI.includes('Type your answer in English')&&enUI.includes('value="japanese-recall" selected=""')&&enUI.includes('Answer in<select disabled=""')&&enUI.includes('1 of 1 cards'))
    settings={format:'typed',directions:KANJI_RECALL_DIRECTIONS}
    const mixedUI=renderToStaticMarkup(<Fixture/>)
    check('Saved Mixed yields only Japanese cards and locks direction selector',mixedUI.includes('1 of 1 cards')&&mixedUI.includes('value="japanese-recall" selected=""')&&mixedUI.includes('Answer in<select disabled=""'))
    settings={format:'flashcards',directions:KANJI_RECALL_DIRECTIONS}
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
    return <StudyWindow controller={{...controller,finished}} content={{prompt:'Mountain',answer:'山',questionLabel:'Recall'}} canReveal={false} emptyMessage="Empty"
      presentationRevealed={response.result!==null} presentation={footer=><TypedAnswerCard prompt="Mountain" answer="山" response={response} onChange={noop} onSubmit={noop} onNext={noop} answerFooter={footer}/>}
      answerDetails={{key:'a',label:'Kanji details',content:<KanjiStudyDetails entry={a}/>}}
      completion={<StudyCompletion format="typed" terms={0} cardsStudied={1} correct={0} incorrect={1} unanswered={0} onBack={noop} onRestart={noop} onSwitch={noop} onRetry={noop}/>}/>
  }
  const pending=renderToStaticMarkup(<AnsweredFixture response={{text:'draft',result:null}}/>)
  const right=renderToStaticMarkup(<AnsweredFixture response={{text:'山',result:'correct'}}/>)
  const wrongUi=renderToStaticMarkup(<AnsweredFixture response={{text:'mistake',result:'incorrect'}}/>)
  check('Draft not revealed and no footer',!pending.includes('study-flashcard-revealed')&&!pending.includes('study-answer-details-toggle'))
  check('Correct answer flips and marks input green',right.includes('study-flashcard-revealed')&&right.includes('study-typed-correct')&&right.includes('Correct!'))
  check('Incorrect answer flips and marks read-only input red',wrongUi.includes('study-flashcard-revealed')&&wrongUi.includes('study-typed-incorrect')&&wrongUi.toLowerCase().includes('readonly')&&wrongUi.includes('Correct answer shown on card'))
  check('Answered details use shared disclosure and hide body initially',right.includes('study-card-answer-footer')&&right.includes('aria-expanded="false"')&&!right.includes('Hidden note')&&wrongUi.includes('study-answer-details-toggle'))
  const finished=renderToStaticMarkup(<AnsweredFixture response={{text:'mistake',result:'incorrect'}} finished/>).replace(/<!--.*?-->/g,'')
  check('Completion offers stats, retry, restart and go back', ['Retry 1 incorrect','Restart with flashcards','Go back','Correct','Incorrect','Unanswered'].every(label=>finished.includes(label))&&!finished.includes('study-typed-answer'))
  return {passed,failed}
}
