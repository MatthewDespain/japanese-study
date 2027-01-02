import { renderToStaticMarkup } from 'react-dom/server'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { createFolderSelectionStore } from '../../../../shared/folders/folderSelectionStore'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { projectModuleFolders } from '../../../../shared/folders/repository/sharedFolderDomain'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { createStudySession } from '../../../../shared/study/engine/session'
import { reconcileReviewQueue } from '../../../../shared/study/engine/reviewQueue'
import { restoreReviewCard, getReviewProgress } from '../../../../shared/study/engine/reviewProgress'
import ReviewRatingControls from '../../../../shared/study/components/ReviewRatingControls'
import ReviewCompletion from '../../../../shared/study/components/ReviewCompletion'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS, GRAMMAR_SETTINGS } from '../../storage/grammarRecords'
import type { GrammarEntryRecord } from '../../storage/grammarRecords'
import type { GrammarSnapshot } from '../../library/hooks/useGrammarLibrary'
import { getGrammarReviewPool, createGrammarReviewPoolCache } from '../adapters/grammarReviewPool'
import { canUndoGrammarRating, grammarRatingPreviewMatches } from '../adapters/grammarReviewSession'
import { previewGrammarReview, createGrammarReviewDay, applyGrammarReview } from '../review/grammarReview'
import { grammarReviewDayKey, resolveGrammarReviewAvailability } from '../hooks/useGrammarReviewAvailability'
import type { GrammarReviewAvailability } from '../hooks/useGrammarReviewAvailability'
import GrammarReview from '../components/GrammarReview'
import GrammarReviewCard from '../components/GrammarReviewCard'
import GrammarStudyProgress from '../../library/components/GrammarStudyProgress'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'

export function runGrammarReviewInterfaceTests() {
  let passed=0,failed=0
  function check(name:string,ok:boolean){if(ok)passed++;else{failed++;console.error('FAIL: '+name)}}
  // Midday ensures a daily-limit completion is not a waiting state near midnight.
  const now=new Date().setHours(12,0,0,0)
  const entry:GrammarEntryRecord={id:'one',position:0,createdAt:now,updatedAt:now,grammar:'間[あいだ]に',meaning:'During',
    formations:[{id:'f',category:'verb',rule:'Plain form'}],explanation:'**Specific description**',examples:[{id:'e',japanese:'今日[きょう]',english:'Today'}],jlpt:'N4'}
  const second={...entry,id:'two',position:1,grammar:'〜ながら',meaning:'While'}
  const nodes=createBuiltInFolders(),lesson=nodes.find(n=>n.type==='lesson')!
  const projection=projectModuleFolders('grammar',nodes,[entry,second],[{id:membershipRecordId(entry.id,lesson.id),entryId:entry.id,folderId:lesson.id,position:0}],()=>[])
  const cards=[entry,second].flatMap((e,i)=>GRAMMAR_RECALL_DIRECTIONS.map((direction,j)=>createGrammarCard(e.id,direction,now,i*2+j)))
  const snapshot:GrammarSnapshot={...projection,module:'grammar',revision:'r',grammarRevision:'r',folderRevision:'f',nodes,cards,settings:GRAMMAR_SETTINGS}
  const context=createGrammarReviewDay(now,null),store=createFolderSelectionStore()
  const noop=()=>{}
  let writes=0
  const library={pending:false,blocked:false,rateReview:async()=>{writes++;throw new Error('Not implemented in static rendering')},undoReview:async()=>{writes++},resetReviewProgress:async()=>{},setReviewMetadata:async()=>{writes++},edit:async()=>{writes++}}
  function Fixture({loading=false,error=false,pending=false,limited=false,future=false}:{loading?:boolean;error?:boolean;pending?:boolean;limited?:boolean;future?:boolean}){
    const folders=useFolderSelection(nodes,store)
    const source=future?{...snapshot,cards:cards.map(c=>({...c,dueAt:now+60_000}))}:snapshot
    const day=limited?createGrammarReviewDay(now,{id:localReviewDay(now),newCards:1,reviewCards:0},{...GRAMMAR_SETTINGS,dailyLimits:{newCards:1,reviewCards:1}}):context
    const availability:GrammarReviewAvailability=loading?{kind:'loading',now}:error?{kind:'error',now,message:'Test storage error'}:{kind:'ready',now,context:day,pool:getGrammarReviewPool(source,folders.selectedIds,day,now)}
    return <GrammarReview snapshot={source} folders={folders} availability={availability} library={{...library,pending}} rowHeight={70}/>
  }
  const html=renderToStaticMarkup(<Fixture/>)
  const plain=html.replace(/<!--.*?-->/g,'')
  check('Shared review layout and session',html.includes('grammar-review study-review')&&html.includes('library-layout')&&html.includes('study-window')&&html.includes('Review session'))
  check('Help and fullscreen match shared style',html.includes('What is spaced repetition?')&&html.includes('lucide-circle-help')&&html.includes('study-expand-button')&&html.includes('lucide-maximize'))
  check('Folder explorer shared selection and actions',html.includes('grammar-review-folder-pane')&&html.includes('study-folders')&&html.includes('>Select All</button>')&&html.includes('>Clear</button>'))
  check('Both directions in initial queue',plain.includes('0 reviewed · 4 eligible cards'))
  check('Initial progress bar empty',html.includes('aria-label="Review encounter progress"')&&html.includes('value="0"')&&html.includes('max="4"'))
  check('Flashcard starts concealed',html.includes('study-flashcard"')&&!html.includes('study-flashcard-revealed')&&html.includes('aria-pressed="false"'))
  check('Show Answer and Space hint',html.includes('Show Answer')&&html.includes('>Space</kbd>'))
  check('Ratings not shown before reveal',!html.includes('study-review-ratings'))
  check('Furigana checkbox Control hint',html.includes('Show furigana')&&html.includes('>CTRL</kbd>'))
  check('No Practice format, shuffle, navigation, settings',!html.includes('study-settings-grid')&&!html.includes('study-shuffle-button')&&!html.includes('study-step-button')&&!html.includes('Multiple choice')&&!html.includes('Typed answer'))
  check('Undo disabled before confirmed review',/disabled=""[^>]*><svg[^]*?Undo review/.test(html))
  check('Edit, Flag and Study Progress actions available',html.includes('aria-label="Edit grammar"')&&html.includes('aria-label="Flag flashcard"')&&html.includes('aria-label="Study progress"'))
  check('No history or metadata writes on rendering',writes===0)
  const pending=renderToStaticMarkup(<Fixture pending/>)
  check('Pending locks flip and answer',/study-flashcard"[^>]*disabled/.test(pending)&&/study-show-answer"[^>]*disabled/.test(pending))
  const loading=renderToStaticMarkup(<Fixture loading/>)
  check('Loading does not show false completion or card',loading.includes('Loading review availability')&&!loading.includes('study-flashcard-shell')&&!loading.includes('Review complete!'))
  const error=renderToStaticMarkup(<Fixture error/>)
  check('Error blocks review and offers reload',error.includes('Test storage error')&&error.includes('>Reload</button>')&&error.includes('Unable to load review cards')&&!error.includes('study-flashcard-shell'))
  const future=renderToStaticMarkup(<Fixture future/>)
  check('Future cards show waiting/countdown and automatic resumption',future.includes('Waiting for next review')&&future.includes('role="timer"')&&future.includes('Review resumes automatically'))
  const limited=renderToStaticMarkup(<Fixture limited/>)
  check('Daily limit completion is distinct',limited.includes('Daily review limit reached')&&limited.includes('blocked by today'))
  store.selectOnly(nodes,lesson.id)
  const lessonHtml=renderToStaticMarkup(<Fixture/>).replace(/<!--.*?-->/g,'')
  check('Folder selection filters both recall directions',lessonHtml.includes('0 reviewed · 2 eligible cards'))
  store.clear()
  const noSelection=renderToStaticMarkup(<Fixture/>)
  check('Clear selection displays shared selection state',noSelection.includes('Select folders to review')&&!noSelection.includes('study-flashcard-shell'))
  const front=renderToStaticMarkup(<GrammarReviewCard card={cards[0]} entry={entry} revealed={false} showReading={false} location="" locked={false} onToggle={noop}/>)
  const back=renderToStaticMarkup(<GrammarReviewCard card={cards[0]} entry={entry} revealed showReading location="USF / Japanese I" rowHeight={40} locked={false} onToggle={noop}/>)
  check('Grammar details absent on prompt',!front.includes('Grammar details')&&!front.includes('Specific description'))
  check('Revealed details collapsed by default',back.includes('Grammar details')&&back.includes('aria-expanded="false"')&&!back.includes('Specific description'))
  check('Revealed uses shared vertical flip class and hints',back.includes('study-flashcard-revealed')&&back.includes('USF / Japanese I')&&back.includes('<rt>あいだ</rt>'))
  check('Disclosure is a separate sibling control',back.indexOf('study-answer-details-toggle')>back.indexOf('</button>')&&back.includes('aria-controls='))
  check('Disclosure remains available when no optional details',renderToStaticMarkup(<GrammarReviewCard card={cards[0]} entry={{...entry,formations:[],examples:[],explanation:undefined}} revealed showReading={false} location="" locked={false} onToggle={noop}/>).includes('Grammar details'))
  const preview=previewGrammarReview(cards[0],context,now)
  const ratingHtml=renderToStaticMarkup(<ReviewRatingControls previews={preview.ratings} onRate={noop}/>)
  check('All four rating names and approved first intervals',['Again','Hard','Good','Easy','1m','10m','1d','3d'].every(s=>ratingHtml.includes('>'+s+'<')))
  check('Rating controls disabled during pending', (renderToStaticMarkup(<ReviewRatingControls previews={preview.ratings} onRate={noop} disabled/>).match(/disabled=""/g)||[]).length===4)
  check('Keyboard rating numbering', [1,2,3,4].every(i=>ratingHtml.includes('aria-keyshortcuts="'+i+'"')))
  const management=renderToStaticMarkup(<GrammarStudyProgress entry={entry} cards={[cards[0],{...cards[1],suspended:true}]} management={{onFlag:()=>true,onSuspend:()=>true,onReset:()=>true}} onClose={noop}/>)
  check('Study progress can flag/suspend and resume both directions',management.includes('Flag English recall')&&management.includes('Flag Japanese recall')&&management.includes('Suspend')&&management.includes('Resume'))
  check('Study progress offers reset per recall direction',(management.match(/Reset progress/g)||[]).length===2)
  const locked=renderToStaticMarkup(<GrammarStudyProgress entry={entry} cards={cards} management={{onFlag:()=>true,onSuspend:()=>true,onReset:()=>true}} disabled onClose={noop}/>)
  check('Study progress disables metadata while writing',(locked.match(/disabled=""/g)||[]).length===6)
  const cache=createGrammarReviewPoolCache(),selection=[lesson.id],futureSource={...snapshot,cards:[cards[0],{...cards[1],dueAt:now+50},...cards.slice(2)]}
  const p0=cache(futureSource,selection,context,now)
  check('Memo returns same projection until deadline',cache(futureSource,selection,context,now+49)===p0)
  const p1=cache(futureSource,selection,context,now+50)
  check('Exact due deadline recalculates',p1!==p0&&p1.ids.length===2&&p1.eligibleCount===4)
  check('Clock rollback recomputes instead of retaining future availability',cache(futureSource,selection,context,now).ids.length===1)
  check('Folder change invalidates cache but not global due count',cache(snapshot,[],context,now).eligibleCount===4&&cache(snapshot,[],context,now).ids.length===0)
  const exhausted=createGrammarReviewDay(now,{id:context.day,newCards:1,reviewCards:0},{...GRAMMAR_SETTINGS,dailyLimits:{newCards:1,reviewCards:1}})
  check('Day context change invalidates cached eligibility',cache(snapshot,selection,exhausted,now).eligibleCount===0)
  check('Read key guards revision, day and focus generation',new Set([grammarReviewDayKey('r','f','d',0),grammarReviewDayKey('r2','f','d',0),grammarReviewDayKey('r','f2','d',0),grammarReviewDayKey('r','f','d2',0),grammarReviewDayKey('r','f','d',1)]).size===5)
  const verifiedKey=grammarReviewDayKey(snapshot.grammarRevision,snapshot.folderRevision,context.day,0)
  const verifiedRead={key:verifiedKey,context,snapshot}
  const flaggedSnapshot={...snapshot,grammarRevision:'flagged-revision',cards:snapshot.cards.map((card,index)=>index===0?{...card,flagged:true}:card)}
  const flaggedKey=grammarReviewDayKey(flaggedSnapshot.grammarRevision,flaggedSnapshot.folderRevision,context.day,0)
  const refreshing=resolveGrammarReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,verifiedRead,false,cache)
  check('Same-day revision refresh retains previous verified presentation',refreshing.kind==='refreshing'&&refreshing.pool.cards.some(card=>card.id===cards[0].id&&!card.flagged)&&refreshing.pool.eligibleCount===4)
  const confirmed=resolveGrammarReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,{key:flaggedKey,context,snapshot:flaggedSnapshot},false,cache)
  check('New verified snapshot exposes committed flag',confirmed.kind==='ready'&&confirmed.pool.cards.some(card=>card.id===cards[0].id&&card.flagged))
  check('No stale presentation on folder revision change or next day',resolveGrammarReviewAvailability({...snapshot,folderRevision:'different'},selection,now,'different',verifiedRead,false,cache).kind==='loading'&&resolveGrammarReviewAvailability(snapshot,selection,now+86400000,'tomorrow',verifiedRead,false,cache).kind==='loading')
  check('Blocked storage and failed revision reads remain fail-closed',resolveGrammarReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,verifiedRead,true,cache).kind==='error'&&resolveGrammarReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,{key:flaggedKey,message:'failed'},false,cache).kind==='error')
  check('Valid preview submission can proceed',grammarRatingPreviewMatches(cards[0],context,preview,'good',now))
  check('Old day/corrupt identity cannot proceed',!grammarRatingPreviewMatches(cards[0],context,{...preview,day:'past'},'good',now)&&!grammarRatingPreviewMatches(cards[1],context,preview,'good',now))
  check('Stale displayed interval cannot proceed',!grammarRatingPreviewMatches(cards[0],context,{...preview,ratings:{...preview.ratings,good:{...preview.ratings.good,state:{...preview.ratings.good.state,intervalMinutes:42}}}},'good',now))
  const change=applyGrammarReview(cards[0],context,preview,'good',now,'event')
  const token={grammarRevision:'r',folderRevision:'f',change}
  check('Undo permitted only for confirmed revision',canUndoGrammarRating(token,snapshot)&&!canUndoGrammarRating(null,snapshot)&&!canUndoGrammarRating(token,{...snapshot,grammarRevision:'other'})&&!canUndoGrammarRating(token,{...snapshot,folderRevision:'other'}))
  const ids=cards.map(c=>c.id)
  const queue=reconcileReviewQueue(createStudySession([]),ids,()=>0)
  check('Initial review queue shuffled and unique',queue.queue.length===4&&new Set(queue.queue).size===4&&queue.queue.join()!==ids.join())
  const current=queue.currentId!
  const next=reconcileReviewQueue({...queue,revealed:true},ids.filter(id=>id!==current),()=>0)
  check('Confirmed rating removes due encounter and conceals next',next.currentId!==current&&!next.revealed&&next.queue.length===3)
  const restored=restoreReviewCard(next,current)
  check('Committed undo restores original revealed card',restored.currentId===current&&restored.revealed&&restored.queue.length===4)
  check('Newly eligible card added once',reconcileReviewQueue(next,[...ids,current],()=>0).queue.length===4)
  const progress=getReviewProgress([{cardId:current,entryId:entry.id,rating:'good'}],next.queue)
  check('Progress tracks committed encounters',progress.reviewed===1&&progress.total===4)
  const finished=renderToStaticMarkup(<ReviewCompletion forecast={{total:2,eligible:0,blocked:0,upcoming:2,shortly:0,nextAt:now+86400000,resetAt:now+43200000}} history={[{cardId:cards[0].id,entryId:entry.id,rating:'good'},{cardId:cards[1].id,entryId:entry.id,rating:'easy'}]} now={now} hasSelection error={false}/>)
  check('Completion reuses vocabulary statistics and schedule',finished.includes('Review complete!')&&finished.includes('Terms reviewed')&&finished.includes('Flashcards reviewed')&&finished.includes('Reviews completed')&&finished.includes('Next estimated eligible review'))
  return {passed,failed}
}
