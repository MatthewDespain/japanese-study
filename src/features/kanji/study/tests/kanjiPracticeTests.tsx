import { renderToStaticMarkup } from 'react-dom/server'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import StudyWindow, { StudyAnswerDetailsPanel } from '../../../../shared/study/components/StudyWindow'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import KanjiPractice from '../components/KanjiPractice'
import KanjiStudyFace from '../components/KanjiStudyFace'
import KanjiStudyDetails from '../components/KanjiStudyDetails'
import KanjiStudyProgress from '../../library/components/KanjiStudyProgress'
import { createKanjiCard, KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import type { KanjiEntryRecord } from '../../storage/kanjiRecords'
import type { KanjiSnapshot } from '../../library/hooks/useKanjiLibrary'
import { createKanjiReferenceProvider } from '../../reference/kanjiReferenceProvider'

export function runKanjiPracticeTests() {
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error('FAIL: '+label)}}
  const entry:KanjiEntryRecord={id:'father',position:0,createdAt:1,updatedAt:1,character:'父',meaning:'Father',onyomi:['フ'],kunyomi:['ちち','とう'],jlpt:'N5',notes:'**Specific note**'}
  const bare:KanjiEntryRecord={id:'mountain',position:1,createdAt:2,updatedAt:2,character:'山',meaning:'Mountain',onyomi:[],kunyomi:[]}
  const noop=()=>{}
  let requests=0
  const provider=createKanjiReferenceProvider(async()=>{requests++;throw Error('Unexpected request')})
  const props={entry,direction:'english-recall' as const,showReading:false,location:''}
  const prompt=renderToStaticMarkup(<KanjiStudyFace {...props}/>)
  check('English recall asks character not meaning',prompt.includes('父')&&!prompt.includes('Father'))
  check('English recall question hides both reading groups by default',!prompt.includes('フ')&&!prompt.includes('ちち / とう')&&!prompt.includes('kanji-study-reading-group'))
  const englishHint=renderToStaticMarkup(<KanjiStudyFace {...props} showReading/>)
  check('English recall reading hint reveals both groups beside character',englishHint.includes('父')&&englishHint.includes('フ')&&englishHint.includes('ちち / とう')&&!englishHint.includes('Father'))
  check('Reading groups flank the centered character in one row',englishHint.includes('kanji-study-character-row')&&englishHint.indexOf('kanji-study-onyomi')<englishHint.indexOf('父')&&englishHint.indexOf('父')<englishHint.indexOf('kanji-study-kunyomi'))
  check('Labels precede readings and use Japanese font role',englishHint.indexOf('On&#x27;yomi')<englishHint.indexOf('>フ<')&&englishHint.indexOf('Kun&#x27;yomi')<englishHint.indexOf('ちち / とう')&&englishHint.includes('lang="ja" class="kanji-study-reading-text"'))
  check('Shared card track classes',prompt.includes('study-card-location')&&prompt.includes('study-japanese')&&prompt.includes('study-card-details'))
  check('Reuse JLPT badge',prompt.includes('class="grammar-jlpt n5"'))
  const jpPrompt=renderToStaticMarkup(<KanjiStudyFace {...props} direction="japanese-recall"/>)
  check('Japanese recall prompts meaning without character or readings',jpPrompt.includes('Father')&&!jpPrompt.includes('父')&&!jpPrompt.includes('kanji-study-reading-group')&&!jpPrompt.includes('kanji-study-meaning-row'))
  const hint=renderToStaticMarkup(<KanjiStudyFace {...props} direction="japanese-recall" showReading/>)
  check('Reading hint reveals both groups without target character',hint.includes('フ')&&hint.includes('ちち / とう')&&!hint.includes('父'))
  check('English meaning uses the same three-column reading row',hint.includes('kanji-study-character-row kanji-study-meaning-row')&&hint.indexOf('kanji-study-onyomi')<hint.indexOf('Father')&&hint.indexOf('Father')<hint.indexOf('kanji-study-kunyomi')&&hint.indexOf('kanji-study-kunyomi')<hint.indexOf('study-card-details'))
  const partialHint=renderToStaticMarkup(<KanjiStudyFace {...props} entry={{...entry,onyomi:[]}} direction="japanese-recall" showReading/>)
  check('Single reading keeps English in center track without exposing Kanji',partialHint.includes('kanji-study-meaning-row')&&partialHint.includes('kanji-study-meaning')&&!partialHint.includes('kanji-study-onyomi')&&partialHint.includes('kanji-study-kunyomi')&&!partialHint.includes('父'))
  const bareHint=renderToStaticMarkup(<KanjiStudyFace {...props} entry={bare} direction="japanese-recall" showReading/>)
  check('No recorded readings leaves full-width English prompt in flashcards',bareHint.includes('Mountain')&&!bareHint.includes('kanji-study-meaning-row')&&!bareHint.includes('kanji-study-reading-group'))
  const path=renderToStaticMarkup(<KanjiStudyFace {...props} direction="japanese-recall" showReading location="USF / Lesson"/>)
  check('SHIFT path and reading hint',path.includes('USF / Lesson')&&path.includes('ちち / とう'))
  const enAnswer=renderToStaticMarkup(<KanjiStudyFace {...props} answer/>)
  check('English answer main meaning then character and readings',enAnswer.includes('study-answer-main')&&enAnswer.includes('study-answer-japanese')&&enAnswer.indexOf('Father')<enAnswer.indexOf('kanji-study-character-row')&&enAnswer.indexOf('kanji-study-onyomi')<enAnswer.indexOf('父')&&enAnswer.indexOf('父')<enAnswer.indexOf('kanji-study-kunyomi'))
  const jpAnswer=renderToStaticMarkup(<KanjiStudyFace {...props} direction="japanese-recall" answer/>)
  check('Japanese answer shows character followed by readings and secondary meaning',jpAnswer.includes('study-japanese')&&jpAnswer.includes('study-answer-secondary')&&jpAnswer.indexOf('kanji-study-onyomi')<jpAnswer.indexOf('父')&&jpAnswer.indexOf('父')<jpAnswer.indexOf('kanji-study-kunyomi')&&jpAnswer.indexOf('ちち / とう')<jpAnswer.indexOf('Father'))
  check('Only Japanese recall answer uses smaller secondary meaning style',jpAnswer.includes('study-answer-secondary kanji-study-secondary-meaning')&&!enAnswer.includes('kanji-study-secondary-meaning')&&!jpPrompt.includes('kanji-study-secondary-meaning'))
  const blank=renderToStaticMarkup(<KanjiStudyFace {...props} entry={bare} answer/>)
  check('Missing readings are omitted and JLPT falls back to em dash',!blank.includes('kanji-study-reading-group')&&!blank.includes('grammar-jlpt')&&blank.includes('山')&&blank.includes('aria-label="No JLPT level">—</span>'))
  check('Missing JLPT also displays em dash on question faces in both directions',(['english-recall','japanese-recall'] as const).every(direction=>renderToStaticMarkup(<KanjiStudyFace {...props} entry={bare} direction={direction}/>).includes('aria-label="No JLPT level">—</span>')))
  check('Both question and answer with a level retain the JLPT badge',jpPrompt.includes('grammar-jlpt n5')&&jpAnswer.includes('grammar-jlpt n5')&&enAnswer.includes('grammar-jlpt n5'))
  const single=renderToStaticMarkup(<KanjiStudyFace {...props} entry={{...entry,onyomi:[]}} showReading/>)
  check('Missing onyomi leaves only right-hand group',single.includes('kanji-study-kunyomi')&&!single.includes('kanji-study-onyomi')&&single.includes('kanji-study-character study-japanese'))
  const onlyOn=renderToStaticMarkup(<KanjiStudyFace {...props} entry={{...entry,kunyomi:[]}} showReading/>)
  check('Missing kunyomi leaves only left-hand group',onlyOn.includes('kanji-study-onyomi')&&!onlyOn.includes('kanji-study-kunyomi')&&onlyOn.includes('kanji-study-character study-japanese'))
  check('Nothing loads reference data on either face',requests===0&&!jpAnswer.includes('Specific note'))

  const nodes=createBuiltInFolders()
  const lesson=nodes.find(n=>n.type==='lesson')!
  const projection=projectModuleFolders('kanji',nodes,[entry,bare],[{id:membershipRecordId(entry.id,lesson.id),entryId:entry.id,folderId:lesson.id,position:0}],()=>[])
  const cards=[entry,bare].flatMap((e,i)=>KANJI_RECALL_DIRECTIONS.map((direction,j)=>createKanjiCard(e.id,direction,1,i*2+j)))
  const snapshot:KanjiSnapshot={...projection,module:'kanji',revision:'r',kanjiRevision:'r',folderRevision:'f',nodes,cards,settings:undefined}
  const store=createFolderSelectionStore()
  let writes=0
  const library={pending:false,blocked:false,resetReviewProgress:async()=>{writes++},setReviewMetadata:async()=>{writes++},edit:async()=>{writes++}}
  function Fixture({blocked=false}:{blocked?:boolean}) {
    const folders=useFolderSelection(nodes,store)
    return <KanjiPractice snapshot={snapshot} library={{...library,blocked}} folders={folders} referenceProvider={provider} rowHeight={60}/>
  }
  const ui=renderToStaticMarkup(<Fixture/>)
  check('Shared study layout, title and description',ui.includes('study-window study-practice-window')&&ui.includes('class="library-layout"')&&ui.includes('Kanji Practice')&&ui.includes('Study selected kanji regardless of its review schedule.'))
  check('Shared explorer, Select All and Clear',ui.includes('id="kanji-practice-folder-pane"')&&ui.includes('class="study-folders"')&&ui.includes('>Select All</button>')&&ui.includes('>Clear</button>'))
  check('Restart precedes fullscreen',ui.indexOf('Restart')<ui.indexOf('Fullscreen')&&ui.includes('lucide-rotate-ccw')&&ui.includes('lucide-maximize'))
  check('Default Japanese recall, two entries',ui.replace(/<!--.*?-->/g,'').includes('1 of 2 cards')&&ui.includes('value="japanese-recall" selected=""'))
  check('Shared flip animation and slide entry',ui.includes('study-card-rotor')&&ui.includes('study-card-front')&&ui.includes('study-card-back')&&ui.includes('study-enter-next'))
  check('Previous Show Answer Space and Next',ui.includes('primary-button study-step-button')&&ui.includes('Previous')&&ui.includes('Show Answer')&&ui.includes('>Space</kbd>')&&ui.includes('Next'))
  check('Recall directions English Japanese Mixed', ['English','Japanese','Mixed'].every(value=>ui.includes('>'+value+'</option>')))
  check('All three Practice formats available',ui.includes('>Flashcards</option>')&&ui.includes('>Multiple choice</option>')&&ui.includes('>Typed answer</option>'))
  check('Show readings and manual Shuffle',ui.includes('Show readings')&&ui.includes('>CTRL</kbd>')&&ui.includes('study-shuffle-button'))
  check('No pre-reveal details or notes',!ui.includes('study-answer-details-toggle')&&!ui.includes('Specific note')&&!ui.includes('kanji-stroke-svg'))
  check('Edit, Progress, Flag actions',ui.includes('aria-label="Edit kanji"')&&ui.includes('aria-label="Study progress"')&&ui.includes('aria-label="Flag flashcard"'))
  check('Rendering never writes or requests reference data',writes===0&&requests===0)
  store.selectOnly(nodes,lesson.id)
  const one=renderToStaticMarkup(<Fixture/>)
  check('Single entry uses Finish',one.includes('>Finish')&&!one.includes('>Next'))
  store.clear()
  const empty=renderToStaticMarkup(<Fixture/>)
  check('Empty selection shared empty state',empty.includes('No cards available')&&empty.includes('Select folders to start practicing.')&&!empty.includes('study-card-rotor'))
  store.selectAll()
  const blocked=renderToStaticMarkup(<Fixture blocked/>)
  check('Blocked state preserves read-only session and disables management',blocked.includes('Changes are blocked until you reload')&&/aria-label="Edit kanji"[^>]*disabled/.test(blocked)&&blocked.includes('Show Answer'))

  function RevealedFixture({finished=false,revealed=true,hasReadings=true}:{finished?:boolean;revealed?:boolean;hasReadings?:boolean}) {
    const controller=useStudySession(['a'])
    return <StudyWindow controller={{...controller,finished,session:{...controller.session,revealed}}}
      content={{prompt:'Prompt',answer:'Answer',questionLabel:'Recall'}} emptyMessage="Empty"
      answerDetails={{key:'a',label:'Kanji details',content:<KanjiStudyDetails entry={hasReadings?entry:bare} rowHeight={60} provider={provider}/>}}
      completion={<StudyCompletion terms={1} cardsStudied={1} correct={0} incorrect={0} onBack={noop} onRestart={noop} format="flashcards"/>}/>
  }
  const revealed=renderToStaticMarkup(<RevealedFixture/>)
  check('Footer separate from flip button on answer face',revealed.indexOf('</button>')<revealed.indexOf('study-card-action-back')&&revealed.indexOf('study-card-answer-footer')<revealed.indexOf('study-answer-details-toggle'))
  check('Disclosure collapsed by default and reference component not mounted',revealed.includes('aria-expanded="false"')&&revealed.includes('study-answer-details-panel')&&!revealed.includes('kanji-reference-details')&&!revealed.includes('Specific note')&&requests===0)
  check('Bare entries always get disclosure',renderToStaticMarkup(<RevealedFixture hasReadings={false}/>).includes('Kanji details'))
  check('Question has no disclosure',!renderToStaticMarkup(<RevealedFixture revealed={false}/>).includes('study-answer-details-toggle'))
  const expanded=renderToStaticMarkup(<StudyAnswerDetailsPanel id="test" expanded><KanjiStudyDetails entry={entry} provider={provider} rowHeight={60}/></StudyAnswerDetailsPanel>)
  check('Expanded panel mounts original Library reference component',expanded.includes('kanji-reference-details')&&['Stroke order','Kanji information','Components','Notes','Specific note'].every(s=>expanded.includes(s)))
  check('Expanded panel scopes keyboard controls and has inherited density',expanded.includes('data-study-local-keys')&&expanded.includes('--kanji-detail-font-scale'))
  const emptyNotes=renderToStaticMarkup(<KanjiStudyDetails entry={bare} provider={provider}/>)
  check('No notes uses em dash',emptyNotes.includes('>—</p>'))
  const finished=renderToStaticMarkup(<RevealedFixture finished/>)
  check('Completion displays shared counts, back and restart only',finished.includes('Practice complete!')&&finished.includes('Terms completed')&&finished.includes('Flashcards studied')&&finished.includes('Go back')&&!finished.includes('Restart with MCQ')&&!finished.includes('study-answer-details-toggle'))
  const progress=renderToStaticMarkup(<KanjiStudyProgress entry={entry} cards={cards} onClose={noop} management={{onFlag:()=>true,onSuspend:()=>true,onReset:()=>true}}/>)
  check('Progress dialog uses both recall directions, flag and management',progress.includes('Japanese recall')&&progress.includes('English recall')&&progress.includes('Flag Japanese recall')&&progress.includes('Suspend')&&progress.includes('Reset progress'))
  return {passed,failed}
}
