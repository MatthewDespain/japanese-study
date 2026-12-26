import { studyEntryMenuActions } from '../../../../shared/library/studyEntryMenuActions'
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
      actions={studyEntryMenuActions({editLabel:'Edit vocabulary',count,canManage,onEdit,onProgress,onSelectAll,onClear,onDelete})}
    />
  )
}
