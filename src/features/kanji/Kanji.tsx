import { useMemo } from 'react'
import { BookOpen, Clock, Layers } from 'lucide-react'
import StudyPageHeader from '../../shared/navigation/StudyPageHeader'
import StudyPageTabs from '../../shared/navigation/StudyPageTabs'
import { STUDY_PAGE_TABS } from '../../shared/navigation/studyPageTabConfig'
import { usePersistentTab } from '../../shared/navigation/usePersistentTab'
import { usePersistentLibraryRowHeight } from '../../shared/library/useLibraryViewport'
import { sharedFolderSelection } from '../../shared/folders/sharedFolderViewState'
import { useFolderSelection } from '../../shared/folders/useFolderSelection'
import type { KanjiStorageConnection } from './storage/openKanjiRepository'
import { useKanjiLibrary } from './library/hooks/useKanjiLibrary'
import KanjiLibrary from './library/components/KanjiLibrary'
import KanjiPractice from './study/components/KanjiPractice'
import KanjiReview from './study/components/KanjiReview'
import { useKanjiReviewAvailability } from './study/hooks/useKanjiReviewAvailability'
import './library/styles/kanjiLibrary.css'

export default function Kanji({openStorage}:{openStorage:()=>Promise<KanjiStorageConnection>}) {
  const controller=useKanjiLibrary(openStorage)
  const {state}=controller
  const hierarchy=state.kind==='ready'?state.snapshot.nodes:undefined
  const nodes=useMemo(()=>hierarchy?[...hierarchy]:[],[hierarchy])
  const folders=useFolderSelection(nodes,sharedFolderSelection)
  const availability=useKanjiReviewAvailability(state.kind==='ready'?state.snapshot:undefined,folders.selectedIds,controller.readReviewDay,controller.blocked,controller.pending)
  const [rowHeight,setRowHeight]=usePersistentLibraryRowHeight('kanji')
  const [activeTab,setActiveTab]=usePersistentTab('japanese-study-kanji-active-tab-v1',STUDY_PAGE_TABS,'library')
  return <div className="page study-page kanji-page study-controls" data-storage-saving={controller.pending&&!controller.blocked?'':undefined}>
    <span className="study-saving-status" role="status">{controller.pending?'Saving kanji…':''}</span>
    <StudyPageHeader title="Kanji" japanese="漢字"
      tabs={state.kind==='ready'&&<StudyPageTabs activeTab={activeTab} onChange={setActiveTab} label="Kanji sections" disabled={controller.pending}/>}
      statistics={state.kind==='ready'&&<div className="stats-grid compact-stats-grid">
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><BookOpen size={20}/></div><div className="stat-card-content"><h2>{state.snapshot.entries.length}</h2><p>Kanji</p></div></div>
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><Layers size={20}/></div><div className="stat-card-content"><h2>{state.snapshot.cards.length}</h2><p>Total flashcards</p></div></div>
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><Clock size={20}/></div><div className="stat-card-content"><h2 title={availability.kind==='error'?availability.message:undefined} aria-label={(availability.kind==='ready'||availability.kind==='refreshing')?availability.pool.eligibleCount+' cards due for review':'Due for review count unavailable'}>{(availability.kind==='ready'||availability.kind==='refreshing')?availability.pool.eligibleCount:'—'}</h2><p>Due for review</p></div></div>
      </div>}/>
    {state.kind==='loading'&&<section className="card"><p role="status">Opening Kanji library…</p></section>}
    {state.kind==='error'&&<section className="card"><h2>Kanji storage unavailable</h2><p role="alert" className="error-notice">{state.message}</p><button type="button" className="secondary-button" onClick={()=>location.reload()}>Reload</button></section>}
    {state.kind==='ready'&&(activeTab==='library'?<KanjiLibrary snapshot={state.snapshot} controller={controller} folders={folders} rowHeight={rowHeight} onRowHeightChange={setRowHeight}/>:activeTab==='practice'?<KanjiPractice snapshot={state.snapshot} library={controller} folders={folders} rowHeight={rowHeight}/>:
      <KanjiReview snapshot={state.snapshot} library={controller} folders={folders} availability={availability} rowHeight={rowHeight}/>)}
  </div>
}
