import { useMemo, useRef, useState } from 'react'
import { Maximize, Minimize, Undo2, CircleHelp } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import ShowAnswerButton from '../../../../shared/study/components/ShowAnswerButton'
import SpacedRepetitionInfoDialog from '../../../../shared/study/components/SpacedRepetitionInfoDialog'
import ReviewRatingControls from '../../../../shared/study/components/ReviewRatingControls'
import ReviewCompletion from '../../../../shared/study/components/ReviewCompletion'
import { useReviewQueue } from '../../../../shared/study/hooks/useReviewQueue'
import { useStudyKeyboard } from '../../../../shared/study/hooks/useStudyKeyboard'
import { useStudyFullscreen } from '../../../../shared/study/hooks/useStudyFullscreen'
import { useStudyClock } from '../../../../shared/study/hooks/useStudyClock'
import { recordReviewActivity, undoReviewActivity, getReviewProgress } from '../../../../shared/study/engine/reviewProgress'
import type { ReviewSessionActivity } from '../../../../shared/study/engine/reviewProgress'
import { REVIEW_RATINGS } from '../../../../shared/study/scheduling'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import { isCardFlagged } from '../../../../shared/study/metadata/cardMetadata'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import type { FolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { sharedFolderExpansion } from '../../../../shared/folders/sharedFolderViewState'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { GrammarSnapshot, useGrammarLibrary } from '../../library/hooks/useGrammarLibrary'
import type { GrammarUndoToken } from '../../storage/grammarReviewRepository'
import GrammarEntryDialog from '../../library/components/GrammarEntryDialog'
import GrammarStudyProgress from '../../library/components/GrammarStudyProgress'
import { previewGrammarReview } from '../review/grammarReview'
import type { GrammarReviewPreview } from '../review/grammarReview'
import type { GrammarReviewAvailability } from '../hooks/useGrammarReviewAvailability'
import { canUndoGrammarRating, grammarRatingPreviewMatches } from '../adapters/grammarReviewSession'
import { createGrammarStudyMemo } from '../adapters/grammarStudyMemo'
import GrammarReviewCard from './GrammarReviewCard'
import '../styles/grammarStudy.css'

type Library = Pick<ReturnType<typeof useGrammarLibrary>,'pending'|'blocked'|'rateReview'|'undoReview'|'setReviewMetadata'|'resetReviewProgress'|'edit'>

export default function GrammarReview({ snapshot, library, folders, availability, rowHeight, expansionStorage=sharedFolderExpansion }: {
  snapshot: GrammarSnapshot; library: Library; folders:ReturnType<typeof useFolderSelection>
  availability: GrammarReviewAvailability; rowHeight?: number; expansionStorage?: FolderExpansionStorage
}) {
  const fullscreen=useStudyFullscreen()
  const [now,setNow]=useStudyClock()
  const [memo]=useState(createGrammarStudyMemo)
  const [activity,setActivity]=useState<ReviewSessionActivity>({history:[],lastRating:null})
  const [token,setToken]=useState<GrammarUndoToken|null>(null)
  const [showFurigana,setShowFurigana]=useState(false)
  const [helpOpen,setHelpOpen]=useState(false)
  const [notice,setNotice]=useState<string|null>(null)
  const [editing,setEditing]=useState<{id:string;snapshot:GrammarSnapshot}|null>(null)
  const [progressId,setProgressId]=useState<string|null>(null)
  const busy=useRef(false)
  const nodes=useMemo(()=>[...snapshot.nodes],[snapshot.nodes])
  const byEntry=useMemo(()=>new Map(snapshot.entries.map(e=>[e.id,e])),[snapshot.entries])
  const currentDay=(availability.kind==='ready'||availability.kind==='refreshing')&&availability.context.day===localReviewDay(now)
  const pool=currentDay&&(availability.kind==='ready'||availability.kind==='refreshing')?availability.pool:undefined
  // Undefined temporarily pauses reconciliation during asynchronous day reads.
  const controller=useReviewQueue(availability.kind==='ready'?pool?.ids:undefined)
  const {history,lastRating}=activity
  const progress=useMemo(()=>getReviewProgress(history,controller.session.queue),[history,controller.session.queue])
  const card=controller.session.currentId===null?undefined:pool?.byId.get(controller.session.currentId)
  const entry=card&&byEntry.get(card.entryId)
  const editingEntry=editing?.snapshot.entries.find(e=>e.id===editing.id)
  const progressEntry=progressId===null?undefined:byEntry.get(progressId)
  const error=library.blocked?'Grammar storage requires reload before reviewing.':availability.kind==='error'?availability.message:null
  const locked=library.pending||!!error||!pool||availability.kind!=='ready'
  const modalOpen=helpOpen||editing!==null||progressId!==null
  let preview:GrammarReviewPreview|null=null
  let previewError:string|null=null
  if(card&&controller.session.revealed&&(availability.kind==='ready'||availability.kind==='refreshing')&&currentDay&&!error){
    try{preview=previewGrammarReview(card,availability.context,now)}
    catch(e){previewError=e instanceof Error?e.message:String(e)}
  }
  function toggle() {
    if(!busy.current&&!locked&&card&&!modalOpen)controller.toggleAnswer()
  }
  async function rate(rating:ReviewRating,at:number) {
    if(busy.current||locked||modalOpen||!preview||!card||!entry||!controller.session.revealed||availability.kind!=='ready')return
    busy.current=true
    try{
      if(!grammarRatingPreviewMatches(card,availability.context,preview,rating,at)){
        setNotice('The interval changed. Check the updated preview and rate again.');return
      }
      const receipt=await library.rateReview(snapshot,preview,rating,at)
      setActivity(old=>recordReviewActivity(old,{cardId:card.id,entryId:entry.id,rating}))
      setToken(receipt)
      controller.conceal()
      setNotice(null)
    }catch(e){setNotice(e instanceof Error?e.message:String(e))}
    finally{setNow(Date.now());busy.current=false}
  }
  async function undo(){
    if(busy.current||locked||modalOpen||!token||!canUndoGrammarRating(token,snapshot))return
    busy.current=true
    try{
      await library.undoReview(token)
      setActivity(undoReviewActivity)
      setToken(null)
      controller.restore(token.change.before.id)
      setNotice(null)
    }catch(e){setNotice(e instanceof Error?e.message:String(e))}
    finally{setNow(Date.now());busy.current=false}
  }
  async function manage(id:string,field:'flagged'|'suspended',value:boolean) {
    if(busy.current||locked)return false
    busy.current=true
    try{
      await library.setReviewMetadata(snapshot,id,field,value)
      setNotice(null)
      return true
    }finally{setNow(Date.now());busy.current=false}
  }
  const actions=card&&entry?{
    editLabel:'Edit grammar',flagged:isCardFlagged(card),disabled:locked,
    onFlag:()=>{void manage(card.id,'flagged',!isCardFlagged(card)).catch(e=>setNotice(e instanceof Error?e.message:String(e)))},
    onEdit:()=>{if(!busy.current){setNotice(null);setEditing({id:entry.id,snapshot})}},
    onProgress:()=>{if(!busy.current){setNotice(null);setProgressId(entry.id)}},
  }:undefined
  const modifiers=useStudyKeyboard({toggle:card&&!locked&&!modalOpen?toggle:undefined,
    choose:preview&&!locked&&!modalOpen?(index,at)=>{const rating=REVIEW_RATINGS[index];if(rating)void rate(rating,at)}:undefined,
    undo:!locked&&!modalOpen?undo:undefined,fullscreen:fullscreen.toggle,exitFullscreen:fullscreen.active?fullscreen.exit:undefined})
  const location=modifiers.shift&&entry?memo.locations(snapshot.nodes,snapshot.effectiveFolderIds).get(entry.id)??'':''
  const showReading=modifiers.shift||modifiers.control||showFurigana
  const canUndo=canUndoGrammarRating(token,snapshot)&&!locked
  return <section className={`grammar-review study-review${fullscreen.active?' study-expanded':''}`}>
    <div className="library-section-header"><div><h2>Grammar Review</h2><p>Review grammar due for spaced repetition. <button type="button" className="study-help-button" aria-haspopup="dialog" onClick={()=>setHelpOpen(true)}><CircleHelp size={15} aria-hidden="true"/> What is spaced repetition?</button></p></div><button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active?<Minimize size={17}/>:<Maximize size={17}/>} {fullscreen.active?'Exit fullscreen':'Fullscreen'}</button></div>
    {error&&<div className="error-notice" role="alert">{error} <button className="secondary-button" type="button" onClick={()=>window.location.reload()}>Reload</button></div>}
    <LibraryLayout folderPaneId="grammar-review-folder-pane" folderPane={<StudyFolderExplorer nodes={nodes} selection={folders} expansionStorage={expansionStorage} itemCounts={pool?.counts}/>}>
      <div className="study-fullscreen-target"><div className="study-window" aria-busy={library.pending||availability.kind==='refreshing'||(!pool&&!error)} data-review-refreshing={!error && (library.pending || availability.kind==='refreshing') ? '' : undefined}>
        <div className="study-progress-header"><h3>Review session</h3><span role="status">{history.length} reviewed · {pool?controller.session.queue.length:'—'} eligible cards</span></div>
        <progress className="study-progress" aria-label="Review encounter progress" value={progress.reviewed} max={Math.max(1,progress.total)}/>
        {card&&entry&&!error?<GrammarReviewCard key={JSON.stringify([card.id,card.scheduling.reviewCount,entry.updatedAt])} card={card} entry={entry} revealed={controller.session.revealed} showReading={showReading} location={location} rowHeight={rowHeight} locked={locked} actions={actions} onToggle={toggle}/>:
          !pool&&!error?<div className="study-empty" role="status"><strong>Loading review availability…</strong></div>:
          <ReviewCompletion forecast={pool?.forecast??{total:0,eligible:0,blocked:0,upcoming:0,shortly:0,nextAt:null,resetAt:now}} history={history} now={now} hasSelection={folders.selectedIds.length>0} error={!!error}/>}
        {preview&&!error&&<ReviewRatingControls previews={preview.ratings} onRate={rate} disabled={locked}/>}
        {(notice||previewError)&&<div className="error-notice" role="alert">{notice||previewError}</div>}
        <div className="study-review-controls"><div className="study-review-foundation">
          <div className="study-review-undo"><button type="button" className="secondary-button" disabled={!canUndo} onClick={undo}><Undo2 size={16}/> Undo review</button><span>{lastRating!==null?`Last rating: ${lastRating}`:''}</span></div>
          <div className="study-review-answer">{card&&entry&&!error&&!preview&&<ShowAnswerButton revealed={controller.session.revealed} onToggle={toggle} disabled={locked}/>}</div>
          <label className="study-setting-check study-review-furigana"><input type="checkbox" checked={showFurigana} onChange={e=>setShowFurigana(e.target.checked)}/> Show furigana <kbd className="study-keycap" title="Hold Ctrl to temporarily show furigana">CTRL</kbd></label>
        </div></div>
      </div></div>
    </LibraryLayout>
    {progressEntry&&<GrammarStudyProgress entry={progressEntry} cards={snapshot.cards} disabled={locked} management={{onFlag:(id,value)=>manage(id,'flagged',value),onSuspend:(id,value)=>manage(id,'suspended',value),onReset:async(id)=>{if(busy.current||locked)return false;busy.current=true;try{await library.resetReviewProgress(snapshot,id);setNotice(null);controller.conceal();return true}finally{setNow(Date.now());busy.current=false}}}} onClose={()=>setProgressId(null)}/>}
    {editing&&editingEntry&&<GrammarEntryDialog entry={editingEntry} entries={editing.snapshot.entries} nodes={[...editing.snapshot.nodes]} initialFolders={editing.snapshot.effectiveFolderIds.get(editingEntry.id)??[]}
      pending={library.pending} blocked={library.blocked} onClose={()=>setEditing(null)} onSave={async(input,folderIds)=>{await library.edit(editing.snapshot,{id:editingEntry.id,input,folderIds});setEditing(null);controller.conceal();setNow(Date.now())}}/>}
    {helpOpen&&<SpacedRepetitionInfoDialog onClose={()=>setHelpOpen(false)}/>}
  </section>
}
