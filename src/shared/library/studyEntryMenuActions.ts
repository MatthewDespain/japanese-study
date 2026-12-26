import { Pencil, ChartNoAxesCombined, CheckSquare, X, Trash2 } from 'lucide-react'
import type { LibraryMenuAction } from './components/LibraryContextMenu'

export interface StudyEntryMenuOptions {
  editLabel: string
  count: number
  canManage: boolean
  onEdit: () => void
  onProgress: () => void
  onSelectAll: () => void
  onClear: () => void
  onDelete: () => void
}

/** Identical entry actions and keyboard shortcuts for study libraries. */
export function studyEntryMenuActions({ editLabel, count, canManage, onEdit, onProgress, onSelectAll, onClear, onDelete }: StudyEntryMenuOptions): LibraryMenuAction[] {
  return [
    { label: editLabel, icon: Pencil, disabled: count !== 1 || !canManage, onSelect: onEdit },
    { label: 'Study progress', icon: ChartNoAxesCombined, disabled: count !== 1 || !canManage, onSelect: onProgress },
    { label: 'Select all displayed', icon: CheckSquare, onSelect: onSelectAll, shortcut: 'Ctrl+A', divider: true,
      matchesShortcut: event => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' },
    { label: 'Clear selection', icon: X, onSelect: onClear, shortcut: 'Esc' },
    { label: 'Delete selected', icon: Trash2, disabled: !canManage, onSelect: onDelete, shortcut: 'Del', danger: true, divider: true,
      matchesShortcut: event => event.key === 'Delete' && !event.repeat }
  ]
}
