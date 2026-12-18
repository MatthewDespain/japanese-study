import { Pencil, ChartNoAxesCombined, CheckSquare, X, Trash2 } from 'lucide-react'
import LibraryContextMenu from '../../../../shared/library/components/LibraryContextMenu'

interface Props {
  x: number
  y: number
  count: number
  canManage: boolean
  onEdit: () => void
  onProgress: () => void
  onSelectAll: () => void
  onClear: () => void
  onDelete: () => void
  onClose: (restoreFocus: boolean) => void
}

export default function VocabularyContextMenu({ x, y, count, canManage, onEdit, onProgress, onSelectAll, onClear, onDelete, onClose }: Props) {
  return (
    <LibraryContextMenu
      x={x}
      y={y}
      label={`Vocabulary actions for ${count} selected words`}
      heading={`${count} selected`}
      onClose={onClose}
      actions={[
        { label: 'Edit vocabulary', icon: Pencil, disabled: count !== 1 || !canManage, onSelect: onEdit },
        { label: 'Study Progress', icon: ChartNoAxesCombined, disabled: count !== 1 || !canManage, onSelect: onProgress },
        {
          label: 'Select all displayed', icon: CheckSquare, onSelect: onSelectAll, shortcut: 'Ctrl+A', divider: true,
          matchesShortcut: event => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a'
        },
        { label: 'Clear selection', icon: X, onSelect: onClear, shortcut: 'Esc' },
        {
          label: 'Delete selected', icon: Trash2, disabled: !canManage, onSelect: onDelete,
          shortcut: 'Del', danger: true, divider: true,
          matchesShortcut: event => event.key === 'Delete' && !event.repeat
        }
      ]}
    />
  )
}
