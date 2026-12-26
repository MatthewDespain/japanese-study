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
  return <nav className="study-page-tabs" aria-label={label}>
    {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button"
      className={`study-page-tab ${activeTab === id ? 'active' : ''}`}
      aria-pressed={activeTab === id} disabled={disabled} onClick={() => onChange(id)}>
      <Icon size={17}/><span>{label}</span>
    </button>)}
  </nav>
}
