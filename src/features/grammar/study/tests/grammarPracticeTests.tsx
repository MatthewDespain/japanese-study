import { renderToStaticMarkup } from 'react-dom/server'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import StudyWindow, { StudyAnswerDetailsToggle, StudyAnswerDetailsPanel } from '../../../../shared/study/components/StudyWindow'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import StudyCard from '../../../../shared/study/components/StudyCard'
import GrammarPractice from '../components/GrammarPractice'
import { normalizeGrammarAvailablePracticePreferences } from '../adapters/grammarStudyPreferences'
import GrammarStudyFace from '../components/GrammarStudyFace'
import GrammarStudyDetails from '../components/GrammarStudyDetails'
import GrammarStudyProgress from '../../library/components/GrammarStudyProgress'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarEntryRecord } from '../../storage/grammarRecords'
import type { GrammarSnapshot } from '../../library/hooks/useGrammarLibrary'

export function runGrammarPracticeTests() {
  let passed=0, failed=0
  const check=(label:string, ok:boolean)=>{if(ok)passed++;else{failed++;console.error('FAIL: '+label)}}
  const entry: GrammarEntryRecord={
    id:'g', position:0, createdAt:1, updatedAt:1, grammar:'間[あいだ]に', meaning:'During',
    jlpt:'N4', formations:[{id:'rule', category:'verb',rule:'Plain form'}],
    examples:[{id:'ex',japanese:'今日[きょう]',english:'Example translation'}], explanation:'**Specific description**',
  }
  const bare: GrammarEntryRecord={...entry,id:'other',position:1,grammar:'〜ながら',meaning:'While doing',jlpt:undefined,formations:[],examples:[],explanation:undefined}
  const noop=()=>{}
  const props={entry,direction:'english-recall' as const,showReading:false,location:''}
  const prompt=renderToStaticMarkup(<GrammarStudyFace {...props}/>)
  check('English recall asks Japanese grammar (not meaning)',prompt.includes('間に')&&!prompt.includes('During'))
  check('Prompt suppresses annotations unless requested',!prompt.includes('<ruby')&&!prompt.includes('[あいだ]')&&!prompt.includes('あいだ'))
  check('Shared card track and JP class names',prompt.includes('class="study-card-location"')&&prompt.includes('class="study-japanese"')&&prompt.includes('class="study-card-details"'))
  check('JLPT badge uses existing Library color class',prompt.includes('class="grammar-jlpt n4"'))
  const hinted=renderToStaticMarkup(<GrammarStudyFace {...props} showReading location="USF / Lesson"/>)
  check('Hint reveals ruby and slash path',hinted.includes('<rt>あいだ</rt>')&&hinted.includes('USF / Lesson'))
  const english=renderToStaticMarkup(<GrammarStudyFace {...props} answer/>)
  check('English answer uses shared main and Japanese secondary classes',english.includes('study-answer-main grammar-study-meaning')&&english.includes('study-answer-japanese')&&english.indexOf('During')<english.indexOf('<rt>あいだ</rt>'))
  const jpPrompt=renderToStaticMarkup(<GrammarStudyFace {...props} direction="japanese-recall"/>)
  check('Japanese recall asks meaning only',jpPrompt.includes('During')&&!jpPrompt.includes('間'))
  const jpAnswer=renderToStaticMarkup(<GrammarStudyFace {...props} direction="japanese-recall" answer/>)
  check('Japanese answer shows ruby and secondary meaning',jpAnswer.includes('study-japanese')&&jpAnswer.includes('<rt>あいだ</rt>')&&jpAnswer.includes('study-answer-secondary')&&jpAnswer.includes('During'))
  const annotatedMeaning=renderToStaticMarkup(<GrammarStudyFace {...props} entry={{...entry,meaning:'今日[きょう] today'}} direction="japanese-recall" showReading/>)
  check('Inline furigana supported in meaning too',annotatedMeaning.includes('<rt>きょう</rt>'))
  check('Optional JLPT is omitted',!renderToStaticMarkup(<GrammarStudyFace {...props} entry={bare}/>).includes('grammar-jlpt'))
  const closed=renderToStaticMarkup(<><StudyAnswerDetailsToggle label="Grammar details" panelId="details" expanded={false} onToggle={noop}/><StudyAnswerDetailsPanel id="details" expanded={false}><GrammarStudyDetails entry={entry}/></StudyAnswerDetailsPanel></>)
  check('Details default collapsed and expensive content not rendered',closed.includes('Grammar details')&&closed.includes('aria-expanded="false"')&&closed.includes('hidden=""')&&!closed.includes('Specific description'))
  const open=renderToStaticMarkup(<><StudyAnswerDetailsToggle label="Grammar details" panelId="details" expanded onToggle={noop}/><StudyAnswerDetailsPanel id="details" expanded><GrammarStudyDetails entry={entry}/></StudyAnswerDetailsPanel></>)
  check('Expanded details reuse all three Library sections',open.includes('aria-expanded="true"')&&['Formation','Notes','Examples','Plain form','Specific description','Example translation'].every(v=>open.includes(v)))
  check('Expanded examples retain annotated ruby and no marker class',open.includes('<rt>きょう</rt>')&&open.includes('class="grammar-examples" role="list"'))
  check('Disclosure button references panel',open.includes('aria-controls="details"')&&open.includes('id="details"'))
  check('Disclosure arrow sits after its text and changes direction',closed.indexOf('Grammar details')<closed.indexOf('lucide-chevron-down')&&open.includes('lucide-chevron-up'))
  check('Partial details omit empty sections',!renderToStaticMarkup(<GrammarStudyDetails entry={{...bare,explanation:'Only description'}}/>).includes('<h3>Formation</h3>'))

  const nodes=createBuiltInFolders()
  const lesson=nodes.find(n=>n.type==='lesson')!
  const projection=projectModuleFolders('grammar',nodes,[entry,bare],[{id:membershipRecordId(entry.id,lesson.id),entryId:entry.id,folderId:lesson.id,position:0}],()=>[])
  const cards=[entry,bare].flatMap((e,i)=>GRAMMAR_RECALL_DIRECTIONS.map((direction,j)=>createGrammarCard(e.id,direction,1,i*2+j)))
  const snapshot:GrammarSnapshot={...projection,module:'grammar',revision:'r',grammarRevision:'r',folderRevision:'f',nodes,cards,settings:undefined}
  const store=createFolderSelectionStore()
  let edits=0
  const library={pending:false,blocked:false,resetReviewProgress:async()=>{},setReviewMetadata:async()=>{},edit:async()=>{edits++}}
  function Fixture({blocked=false}:{blocked?:boolean}) {
    const folders=useFolderSelection(nodes,store)
    return <GrammarPractice snapshot={snapshot} library={{...library,blocked}} folders={folders}/>
  }
  const ui=renderToStaticMarkup(<Fixture/>)
  check('Practice mounts same shared study window and layout',ui.includes('study-window study-practice-window')&&ui.includes('class="library-layout"')&&ui.includes('--library-folder-width:280px'))
  check('Grammar heading and actions match vocabulary structure',ui.includes('class="library-section-header"')&&ui.includes('Grammar Practice')&&ui.includes('Study selected grammar regardless of its review schedule.')&&ui.includes('study-header-actions'))
  check('Folder pane uses shared read-only study explorer',ui.includes('id="grammar-practice-folder-pane"')&&ui.includes('class="study-folders"')&&ui.includes('>Select All</button>')&&ui.includes('>Clear</button>'))
  check('Header Restart precedes Fullscreen and uses icons',ui.indexOf('Restart')<ui.indexOf('Fullscreen')&&ui.includes('lucide-rotate-ccw')&&ui.includes('lucide-maximize'))
  check('Progress default chooses one card per entry',ui.includes('1 of 2 cards')||ui.replace(/<!--.*?-->/g,'').includes('1 of 2 cards'))
  check('Shared flashcard and animation classes',ui.includes('study-card-rotor')&&ui.includes('study-card-front')&&ui.includes('study-card-back')&&ui.includes('study-enter-next'))
  check('Shared navigation controls with space hint',ui.includes('primary-button study-step-button')&&ui.includes('Previous')&&ui.includes('Show Answer')&&ui.includes('>Space</kbd>')&&ui.includes('Next'))
  check('Shared settings and answer direction options',ui.includes('study-settings-grid')&&ui.includes('Answer in')&&['English','Japanese','Mixed'].every(value=>ui.includes('>'+value+'</option>'))&&ui.includes('value="japanese-recall" selected=""'))
  check('Only implemented formats exposed',ui.includes('>Flashcards</option>')&&ui.includes('>Multiple choice</option>')&&ui.includes('>Typed answer</option>'))
  check('Shared furigana and Shuffle controls',ui.includes('Show furigana')&&ui.includes('>CTRL</kbd>')&&ui.includes('study-shuffle-button'))
  check('No pre-reveal expandable details or explanation leak',!ui.includes('study-answer-details-toggle')&&!ui.includes('Specific description'))
  check('Edit, Progress and Flag available',ui.includes('aria-label="Edit grammar"')&&ui.includes('aria-label="Study progress"')&&ui.includes('aria-label="Flag flashcard"'))
  check('No implicit storage edit on render',edits===0)
  store.selectOnly(nodes,lesson.id)
  const single=renderToStaticMarkup(<Fixture/>)
  check('Single selected folder uses Finish and not Next',single.includes('>Finish')&&!single.includes('>Next'))
  store.clear()
  const empty=renderToStaticMarkup(<Fixture/>)
  check('Cleared selection uses shared empty state',empty.includes('No cards available')&&empty.includes('Select folders to start practicing.')&&!empty.includes('study-card-rotor'))
  store.selectAll()
  const blocked=renderToStaticMarkup(<Fixture blocked/>)
  check('Storage block shows reload warning and disables editing',blocked.includes('Changes are blocked until you reload')&&/aria-label="Edit grammar"[^>]*disabled/.test(blocked))
  const safe=normalizeGrammarAvailablePracticePreferences({format:'typed',directions:GRAMMAR_RECALL_DIRECTIONS})
  check('Persisted typed format retains saved directions for other formats',safe.format==='typed'&&safe.directions.length===2)

  function RevealedFixture({finished=false,hasDetails=true,revealed=true}:{finished?:boolean;hasDetails?:boolean;revealed?:boolean}) {
    const controller=useStudySession(['a'])
    return <StudyWindow controller={{...controller,finished,session:{...controller.session,revealed}}}
      content={{prompt:'Prompt',answer:'Answer',questionLabel:'Recall'}} emptyMessage="Empty"
      answerDetails={{key:"a",label:"Grammar details",content:<GrammarStudyDetails entry={hasDetails?entry:bare}/>}}
      completion={<StudyCompletion terms={1} cardsStudied={1} correct={0} incorrect={0} onBack={noop} onRestart={noop} format="flashcards"/>}/>
  }
  const revealed=renderToStaticMarkup(<RevealedFixture/>)
  check('Footer is a sibling control inside rotating answer overlay',revealed.indexOf('</button>')<revealed.indexOf('study-card-action-back')&&revealed.indexOf('study-card-action-back')<revealed.indexOf('study-card-answer-footer')&&revealed.indexOf('study-card-answer-footer')<revealed.indexOf('study-answer-details-toggle'))
  check('Panel is separate, collapsed and before navigation',revealed.indexOf('study-answer-details-toggle')<revealed.indexOf('study-answer-details-panel')&&revealed.indexOf('study-answer-details-panel')<revealed.indexOf('class="study-navigation"')&&!revealed.includes('Specific description'))
  check('Bare entry retains answer disclosure and empty Notes',renderToStaticMarkup(<RevealedFixture hasDetails={false}/>).includes('study-answer-details-toggle')&&renderToStaticMarkup(<GrammarStudyDetails entry={bare}/>).includes('>—</p>'))
  check('No footer or panel on question face',!renderToStaticMarkup(<RevealedFixture revealed={false}/>).includes('study-answer-details-toggle'))
  check('Disclosure has no secondary-button background class',revealed.includes('class="study-answer-details-toggle"'))
  const finished=renderToStaticMarkup(<RevealedFixture finished/>)
  check('Completion uses shared stats and Go back',finished.includes('Practice complete!')&&finished.includes('Terms completed')&&finished.includes('Flashcards studied')&&finished.includes('Go back'))
  check('Completion not offering missing MCQ or stale details',!finished.includes('Restart with MCQ')&&!finished.includes('study-answer-details-toggle'))
  const actions=renderToStaticMarkup(<StudyCard prompt="Question" answer="Answer" questionLabel="Recall" revealed={false} onToggle={noop} actions={{flagged:true,onEdit:noop,onProgress:noop}}/>)
  check('Optional flag omitted on both action faces',!actions.includes('Remove flashcard flag')&&!actions.includes('Flag flashcard')&&actions.includes('Edit entry'))
  const progress=renderToStaticMarkup(<GrammarStudyProgress entry={entry} cards={cards} onClose={noop}/>)
  check('Study progress displays both independent cards without mutations',progress.includes('Japanese recall')&&progress.includes('English recall')&&!progress.includes('Reset progress')&&!progress.includes('Suspend'))
  return {passed,failed}
}
