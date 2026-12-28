import { useEffect } from 'react'
import { studyTabShortcut } from './studyPageTabConfig'
import { LibraryBig, Layers, RotateCcw } from 'lucide-react'

const tabs = [
  { id: 'library', label: 'Library', icon: LibraryBig },
  { id: 'practice', label: 'Practice', icon: Layers },
  { id: 'review', label: 'Review', icon: RotateCcw }
] as const

import type { StudyPageTab } from './studyPageTabConfig'

export default function StudyPageTabs({ activeTab, onChange, label, disabled }: {
  activeTab: StudyPageTab
  onChange: (tab: StudyPageTab) => void
  label: string
  disabled?: boolean
}) {
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const blocked = !!disabled || !!document.querySelector('dialog[open], [aria-modal="true"], [role="menu"], .study-expanded') ||
        (event.target instanceof Element && !!event.target.closest('input,textarea,select,[contenteditable],[role="separator"]'))
      const next = studyTabShortcut(activeTab,event,blocked)
      if(next) { event.preventDefault(); event.stopPropagation(); onChange(next) }
    }
    window.addEventListener('keydown',keydown)
    return () => window.removeEventListener('keydown',keydown)
  },[activeTab,onChange,disabled])
  return <nav className="study-page-tabs" aria-label={label} aria-keyshortcuts="Control+ArrowLeft Control+ArrowRight">
    {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button"
      className={`study-page-tab ${activeTab === id ? 'active' : ''}`}
      aria-pressed={activeTab === id} disabled={disabled} onClick={() => onChange(id)}>
      <Icon size={17}/><span>{label}</span>
    </button>)}
  </nav>
}
