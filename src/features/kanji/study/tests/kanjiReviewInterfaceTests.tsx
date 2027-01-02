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
import { createKanjiCard, KANJI_RECALL_DIRECTIONS, KANJI_SETTINGS } from '../../storage/kanjiRecords'
import type { KanjiEntryRecord } from '../../storage/kanjiRecords'
import type { KanjiSnapshot } from '../../library/hooks/useKanjiLibrary'
import { getKanjiReviewPool, createKanjiReviewPoolCache } from '../adapters/kanjiReviewPool'
import { canUndoKanjiRating, kanjiRatingPreviewMatches } from '../adapters/kanjiReviewSession'
import { previewKanjiReview, createKanjiReviewDay, applyKanjiReview } from '../review/kanjiReview'
import { kanjiReviewDayKey, resolveKanjiReviewAvailability } from '../hooks/useKanjiReviewAvailability'
import type { KanjiReviewAvailability } from '../hooks/useKanjiReviewAvailability'
import KanjiReview from '../components/KanjiReview'
import KanjiReviewCard from '../components/KanjiReviewCard'
import KanjiStudyProgress from '../../library/components/KanjiStudyProgress'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'

export function runKanjiReviewInterfaceTests() {
  let passed=0,failed=0
  function check(name:string,ok:boolean){if(ok)passed++;else{failed++;console.error('FAIL: '+name)}}
  // Midday ensures a daily-limit completion is not a waiting state near midnight.
  const now=new Date().setHours(12,0,0,0)
  const entry:KanjiEntryRecord={id:'one',position:0,createdAt:now,updatedAt:now,character:'山',meaning:'Mountain',onyomi:['サン'],kunyomi:['やま'],notes:'Specific note',jlpt:'N4'}
  const second:KanjiEntryRecord={...entry,id:'two',position:1,character:'木',meaning:'Tree',onyomi:[],kunyomi:[],notes:undefined,jlpt:undefined}
  const nodes=createBuiltInFolders(),lesson=nodes.find(n=>n.type==='lesson')!
  const projection=projectModuleFolders('kanji',nodes,[entry,second],[{id:membershipRecordId(entry.id,lesson.id),entryId:entry.id,folderId:lesson.id,position:0}],()=>[])
  const cards=[entry,second].flatMap((e,i)=>KANJI_RECALL_DIRECTIONS.map((direction,j)=>createKanjiCard(e.id,direction,now,i*2+j)))
  const snapshot:KanjiSnapshot={...projection,module:'kanji',revision:'r',kanjiRevision:'r',folderRevision:'f',nodes,cards,settings:KANJI_SETTINGS}
  const context=createKanjiReviewDay(now,null),store=createFolderSelectionStore()
  const noop=()=>{}
  let writes=0
  const library={pending:false,blocked:false,rateReview:async()=>{writes++;throw new Error('Not implemented in static rendering')},undoReview:async()=>{writes++},resetReviewProgress:async()=>{},setReviewMetadata:async()=>{writes++},edit:async()=>{writes++}}
  function Fixture({loading=false,error=false,pending=false,limited=false,future=false}:{loading?:boolean;error?:boolean;pending?:boolean;limited?:boolean;future?:boolean}){
    const folders=useFolderSelection(nodes,store)
    const source=future?{...snapshot,cards:cards.map(c=>({...c,dueAt:now+60_000}))}:snapshot
    const day=limited?createKanjiReviewDay(now,{id:localReviewDay(now),newCards:1,reviewCards:0},{...KANJI_SETTINGS,dailyLimits:{newCards:1,reviewCards:1}}):context
    const availability:KanjiReviewAvailability=loading?{kind:'loading',now}:error?{kind:'error',now,message:'Test storage error'}:{kind:'ready',now,context:day,pool:getKanjiReviewPool(source,folders.selectedIds,day,now)}
    return <KanjiReview snapshot={source} folders={folders} availability={availability} library={{...library,pending}} rowHeight={70}/>
  }
  const html=renderToStaticMarkup(<Fixture/>)
  const plain=html.replace(/<!--.*?-->/g,'')
  check('Shared review layout and session',html.includes('kanji-review study-review')&&html.includes('library-layout')&&html.includes('study-window')&&html.includes('Review session'))
  check('Help and fullscreen match shared style',html.includes('What is spaced repetition?')&&html.includes('lucide-circle-help')&&html.includes('study-expand-button')&&html.includes('lucide-maximize'))
  check('Folder explorer shared selection and actions',html.includes('kanji-review-folder-pane')&&html.includes('study-folders')&&html.includes('>Select All</button>')&&html.includes('>Clear</button>'))
  check('Both directions in initial queue',plain.includes('0 reviewed · 4 eligible cards'))
  check('Initial progress bar empty',html.includes('aria-label="Review encounter progress"')&&html.includes('value="0"')&&html.includes('max="4"'))
  check('Flashcard starts concealed',html.includes('study-flashcard"')&&!html.includes('study-flashcard-revealed')&&html.includes('aria-pressed="false"'))
  check('Show Answer and Space hint',html.includes('Show Answer')&&html.includes('>Space</kbd>'))
  check('Ratings not shown before reveal',!html.includes('study-review-ratings'))
  check('Readings checkbox Control hint',html.includes('Show readings')&&html.includes('>CTRL</kbd>'))
  check('No Practice format, shuffle, navigation, settings',!html.includes('study-settings-grid')&&!html.includes('study-shuffle-button')&&!html.includes('study-step-button')&&!html.includes('Multiple choice')&&!html.includes('Typed answer'))
  check('Undo disabled before confirmed review',/disabled=""[^>]*><svg[^]*?Undo review/.test(html))
  check('Edit, Flag and Study Progress actions available',html.includes('aria-label="Edit kanji"')&&html.includes('aria-label="Flag flashcard"')&&html.includes('aria-label="Study progress"'))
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
  const front=renderToStaticMarkup(<KanjiReviewCard card={cards[0]} entry={entry} revealed={false} showReading={false} location="" locked={false} onToggle={noop}/>)
  const back=renderToStaticMarkup(<KanjiReviewCard card={cards[0]} entry={entry} revealed showReading location="USF / Japanese I" rowHeight={40} locked={false} onToggle={noop}/>)
  check('Kanji details absent on prompt',!front.includes('Kanji details')&&!front.includes('Specific note'))
  check('Revealed details collapsed by default',back.includes('Kanji details')&&back.includes('aria-expanded="false"')&&!back.includes('Specific note'))
  check('Revealed uses shared vertical flip class and hints',back.includes('study-flashcard-revealed')&&back.includes('USF / Japanese I')&&back.includes('サン')&&back.includes('やま'))
  check('Disclosure is a separate sibling control',back.indexOf('study-answer-details-toggle')>back.indexOf('</button>')&&back.includes('aria-controls='))
  check('Disclosure remains available when no optional details',renderToStaticMarkup(<KanjiReviewCard card={cards[0]} entry={second} revealed showReading={false} location="" locked={false} onToggle={noop}/>).includes('Kanji details'))
  const frontHtml=(markup:string)=>markup.split('study-card-back')[0]
  const jpFront=renderToStaticMarkup(<KanjiReviewCard card={cards[1]} entry={entry} revealed={false} showReading={false} location="" locked={false} onToggle={noop}/>)
  const jpHint=renderToStaticMarkup(<KanjiReviewCard card={cards[1]} entry={entry} revealed={false} showReading location="USF / Japanese I" locked={false} onToggle={noop}/>)
  check('English recall prompt hides readings and meaning until reveal',frontHtml(front).includes('山')&&!frontHtml(front).includes('サン')&&!frontHtml(front).includes('Mountain'))
  check('Japanese recall prompt hides target and readings',frontHtml(jpFront).includes('Mountain')&&!frontHtml(jpFront).includes('山')&&!frontHtml(jpFront).includes('やま'))
  check('Japanese recall hint reveals readings and location without target',frontHtml(jpHint).includes('サン')&&frontHtml(jpHint).includes('やま')&&frontHtml(jpHint).includes('USF / Japanese I')&&!frontHtml(jpHint).includes('山')&&frontHtml(jpHint).includes('kanji-study-meaning-row')&&frontHtml(jpHint).indexOf('kanji-study-onyomi')<frontHtml(jpHint).indexOf('Mountain')&&frontHtml(jpHint).indexOf('Mountain')<frontHtml(jpHint).indexOf('kanji-study-kunyomi'))
  check('Both answers show readings without modifiers',front.includes('サン')&&front.includes('やま')&&jpFront.includes('サン')&&jpFront.includes('やま'))
  check('Missing JLPT shows em-dash',renderToStaticMarkup(<KanjiReviewCard card={cards[2]} entry={second} revealed showReading={false} location="" locked={false} onToggle={noop}/>).includes('aria-label="No JLPT level">—'))
  check('Reference details not mounted before explicit expansion',!front.includes('kanji-reference-details')&&!back.includes('kanji-reference-details')&&!jpFront.includes('kanji-reference-details'))
  const preview=previewKanjiReview(cards[0],context,now)
  const ratingHtml=renderToStaticMarkup(<ReviewRatingControls previews={preview.ratings} onRate={noop}/>)
  check('All four rating names and approved first intervals',['Again','Hard','Good','Easy','1m','10m','1d','3d'].every(s=>ratingHtml.includes('>'+s+'<')))
  check('Rating controls disabled during pending', (renderToStaticMarkup(<ReviewRatingControls previews={preview.ratings} onRate={noop} disabled/>).match(/disabled=""/g)||[]).length===4)
  check('Keyboard rating numbering', [1,2,3,4].every(i=>ratingHtml.includes('aria-keyshortcuts="'+i+'"')))
  const management=renderToStaticMarkup(<KanjiStudyProgress entry={entry} cards={[cards[0],{...cards[1],suspended:true}]} management={{onFlag:()=>true,onSuspend:()=>true,onReset:()=>true}} onClose={noop}/>)
  check('Study progress can flag/suspend and resume both directions',management.includes('Flag English recall')&&management.includes('Flag Japanese recall')&&management.includes('Suspend')&&management.includes('Resume'))
  check('Study progress offers reset per recall direction',(management.match(/Reset progress/g)||[]).length===2)
  const locked=renderToStaticMarkup(<KanjiStudyProgress entry={entry} cards={cards} management={{onFlag:()=>true,onSuspend:()=>true,onReset:()=>true}} disabled onClose={noop}/>)
  check('Study progress disables metadata while writing',(locked.match(/disabled=""/g)||[]).length===6)
  const cache=createKanjiReviewPoolCache(),selection=[lesson.id],futureSource={...snapshot,cards:[cards[0],{...cards[1],dueAt:now+50},...cards.slice(2)]}
  const p0=cache(futureSource,selection,context,now)
  check('Memo returns same projection until deadline',cache(futureSource,selection,context,now+49)===p0)
  const p1=cache(futureSource,selection,context,now+50)
  check('Exact due deadline recalculates',p1!==p0&&p1.ids.length===2&&p1.eligibleCount===4)
  check('Clock rollback recomputes instead of retaining future availability',cache(futureSource,selection,context,now).ids.length===1)
  check('Folder change invalidates cache but not global due count',cache(snapshot,[],context,now).eligibleCount===4&&cache(snapshot,[],context,now).ids.length===0)
  const exhausted=createKanjiReviewDay(now,{id:context.day,newCards:1,reviewCards:0},{...KANJI_SETTINGS,dailyLimits:{newCards:1,reviewCards:1}})
  check('Day context change invalidates cached eligibility',cache(snapshot,selection,exhausted,now).eligibleCount===0)
  check('Read key guards revision, day and focus generation',new Set([kanjiReviewDayKey('r','f','d',0),kanjiReviewDayKey('r2','f','d',0),kanjiReviewDayKey('r','f2','d',0),kanjiReviewDayKey('r','f','d2',0),kanjiReviewDayKey('r','f','d',1)]).size===5)
  const verifiedKey=kanjiReviewDayKey(snapshot.kanjiRevision,snapshot.folderRevision,context.day,0)
  const verifiedRead={key:verifiedKey,context,snapshot}
  const flaggedSnapshot={...snapshot,kanjiRevision:'flagged-revision',cards:snapshot.cards.map((card,index)=>index===0?{...card,flagged:true}:card)}
  const flaggedKey=kanjiReviewDayKey(flaggedSnapshot.kanjiRevision,flaggedSnapshot.folderRevision,context.day,0)
  const refreshing=resolveKanjiReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,verifiedRead,false,cache)
  check('Same-day revision refresh retains previous verified presentation',refreshing.kind==='refreshing'&&refreshing.pool.cards.some(card=>card.id===cards[0].id&&!card.flagged)&&refreshing.pool.eligibleCount===4)
  const confirmed=resolveKanjiReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,{key:flaggedKey,context,snapshot:flaggedSnapshot},false,cache)
  check('New verified snapshot exposes committed flag',confirmed.kind==='ready'&&confirmed.pool.cards.some(card=>card.id===cards[0].id&&card.flagged))
  check('No stale presentation on folder revision change or next day',resolveKanjiReviewAvailability({...snapshot,folderRevision:'different'},selection,now,'different',verifiedRead,false,cache).kind==='loading'&&resolveKanjiReviewAvailability(snapshot,selection,now+86400000,'tomorrow',verifiedRead,false,cache).kind==='loading')
  check('Blocked storage and failed revision reads remain fail-closed',resolveKanjiReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,verifiedRead,true,cache).kind==='error'&&resolveKanjiReviewAvailability(flaggedSnapshot,selection,now,flaggedKey,{key:flaggedKey,message:'failed'},false,cache).kind==='error')
  check('Valid preview submission can proceed',kanjiRatingPreviewMatches(cards[0],context,preview,'good',now))
  check('Old day/corrupt identity cannot proceed',!kanjiRatingPreviewMatches(cards[0],context,{...preview,day:'past'},'good',now)&&!kanjiRatingPreviewMatches(cards[1],context,preview,'good',now))
  check('Stale displayed interval cannot proceed',!kanjiRatingPreviewMatches(cards[0],context,{...preview,ratings:{...preview.ratings,good:{...preview.ratings.good,state:{...preview.ratings.good.state,intervalMinutes:42}}}},'good',now))
  const change=applyKanjiReview(cards[0],context,preview,'good',now,'event')
  const token={kanjiRevision:'r',folderRevision:'f',change}
  check('Undo permitted only for confirmed revision',canUndoKanjiRating(token,snapshot)&&!canUndoKanjiRating(null,snapshot)&&!canUndoKanjiRating(token,{...snapshot,kanjiRevision:'other'})&&!canUndoKanjiRating(token,{...snapshot,folderRevision:'other'}))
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
