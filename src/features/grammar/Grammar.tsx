import { useMemo, useState } from 'react'
import { DEFAULT_LIBRARY_ROW_HEIGHT } from '../../shared/library/rowDensity'
import { sharedFolderSelection } from '../../shared/folders/sharedFolderViewState'
import { useFolderSelection } from '../../shared/folders/useFolderSelection'
import { BookOpen, Clock, Layers } from 'lucide-react'
import StudyPageTabs from '../../shared/navigation/StudyPageTabs'
import { STUDY_PAGE_TABS } from '../../shared/navigation/studyPageTabConfig'
import { usePersistentTab } from '../../shared/navigation/usePersistentTab'
import PageHeader from '../../shared/components/PageHeader'
import GrammarLibrary from './library/components/GrammarLibrary'
import GrammarPractice from './study/components/GrammarPractice'
import { useGrammarLibrary } from './library/hooks/useGrammarLibrary'
import './library/styles/grammarLibrary.css'
import GrammarReview from './study/components/GrammarReview'
import { useGrammarReviewAvailability } from './study/hooks/useGrammarReviewAvailability'

export default function Grammar() {
  const [rowHeight, setRowHeight] = useState(DEFAULT_LIBRARY_ROW_HEIGHT)
  const controller = useGrammarLibrary()
  const {state} = controller
  const nodes = useMemo(()=>state.kind==='ready'?[...state.snapshot.nodes]:[],[state])
  const folders = useFolderSelection(nodes, sharedFolderSelection)
  const availability=useGrammarReviewAvailability(state.kind==='ready'?state.snapshot:undefined,folders.selectedIds,controller.readReviewDay,controller.blocked,controller.pending)
  const [activeTab, setActiveTab] = usePersistentTab('japanese-study-grammar-active-tab-v1', STUDY_PAGE_TABS, 'library')
  return <div className="page grammar-page study-controls">
    <div className="study-page-heading">
      <div className="study-page-title"><PageHeader title="Grammar" japanese="文法"/></div>
      {state.kind==='ready' && <div className="stats-grid compact-stats-grid">
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><BookOpen size={20}/></div><div className="stat-card-content"><h2>{state.snapshot.entries.length}</h2><p>Grammar points</p></div></div>
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><Layers size={20}/></div><div className="stat-card-content"><h2>{state.snapshot.cards.length}</h2><p>Total flashcards</p></div></div>
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><Clock size={20}/></div><div className="stat-card-content"><h2 title={availability.kind==='error'?availability.message:undefined} aria-label={availability.kind==='ready'?availability.pool.eligibleCount+' cards due for review':'Due for review count unavailable'}>{availability.kind==='ready'?availability.pool.eligibleCount:'—'}</h2><p>Due for review</p></div></div>
      </div>}
    </div>
    {state.kind==='loading' && <section className="card"><p role="status">Opening Grammar library…</p></section>}
    {state.kind==='error' && <section className="card"><h2>Grammar storage unavailable</h2><p className="error-notice" role="alert">{state.message}</p><p>Activate the shared folder database before using Grammar. No fallback data was created.</p><button type="button" className="secondary-button" onClick={()=>location.reload()}>Reload</button></section>}
    {state.kind==='ready' && <><StudyPageTabs activeTab={activeTab} onChange={setActiveTab} label="Grammar sections" disabled={controller.pending}/>
      {activeTab==='library' ? <GrammarLibrary snapshot={state.snapshot} controller={controller} folders={folders} rowHeight={rowHeight} onRowHeightChange={setRowHeight}/> : activeTab==='practice' ? <GrammarPractice snapshot={state.snapshot} library={controller} folders={folders} rowHeight={rowHeight}/> :
        <GrammarReview snapshot={state.snapshot} library={controller} folders={folders} availability={availability} rowHeight={rowHeight}/>}</>}
  </div>
}
