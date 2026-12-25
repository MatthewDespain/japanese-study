import { BookOpen, Clock, Layers } from 'lucide-react'
import PageHeader from '../../shared/components/PageHeader'
import GrammarLibrary from './library/components/GrammarLibrary'
import { useGrammarLibrary } from './library/hooks/useGrammarLibrary'
import './library/styles/grammarLibrary.css'
import { useStudyClock } from '../../shared/study/hooks/useStudyClock'
import type { GrammarSnapshot } from './library/hooks/useGrammarLibrary'

function GrammarDueCount({cards}:{cards:GrammarSnapshot['cards']}) {
  const [now] = useStudyClock()
  return <h2>{cards.filter(c=>!c.suspended&&c.dueAt<=now).length}</h2>
}

export default function Grammar() {
  const controller = useGrammarLibrary()
  const {state} = controller
  return <div className="page grammar-page">
    <div className="grammar-page-heading">
      <PageHeader title="Grammar" japanese="文法"/>
      {state.kind==='ready' && <div className="stats-grid compact-stats-grid">
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><BookOpen size={20}/></div><div className="stat-card-content"><h2>{state.snapshot.entries.length}</h2><p>Grammar points</p></div></div>
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><Layers size={20}/></div><div className="stat-card-content"><h2>{state.snapshot.cards.length}</h2><p>Total flashcards</p></div></div>
        <div className="card stat-card compact-stat-card"><div className="stat-icon-container"><Clock size={20}/></div><div className="stat-card-content"><GrammarDueCount cards={state.snapshot.cards}/><p>Cards due</p></div></div>
      </div>}
    </div>
    {state.kind==='loading' && <section className="card"><p role="status">Opening Grammar library…</p></section>}
    {state.kind==='error' && <section className="card"><h2>Grammar storage unavailable</h2><p className="error-notice" role="alert">{state.message}</p><p>Activate the shared folder database before using Grammar. No fallback data was created.</p><button type="button" className="secondary-button" onClick={()=>location.reload()}>Reload</button></section>}
    {state.kind==='ready' && <><nav className="grammar-tabs" aria-label="Grammar sections"><span aria-current="page"><BookOpen size={17}/> Library</span></nav><GrammarLibrary snapshot={state.snapshot} controller={controller}/></>}
  </div>
}
