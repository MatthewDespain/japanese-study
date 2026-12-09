import {
  FolderPlus,
  Trash2,
  X
} from 'lucide-react'

interface VocabularySelectionToolbarProps {
  selectedCount: number
  visibleSelectedCount: number
  hiddenSelectedCount: number

  onClear: () => void
  onOrganize?: () => void
  onDelete?: () => void
}

export default function VocabularySelectionToolbar({
  selectedCount,
  visibleSelectedCount,
  hiddenSelectedCount,
  onClear,
  onOrganize,
  onDelete
}: VocabularySelectionToolbarProps) {
  // Hide the toolbar when nothing is selected.

  if (selectedCount === 0) {
    return null
  }

  return (
    <div
      className="vocab-selection-toolbar"
      role="group"
      aria-label="Selected vocabulary actions"
    >
      {/* Selection statistics */}

      <div
        className="vocab-selection-info"
        aria-live="polite"
      >
        <strong>
          {selectedCount.toLocaleString()}
          {' '}
          {selectedCount === 1
            ? 'word selected'
            : 'words selected'}
        </strong>

        {hiddenSelectedCount > 0 && (
          <small>
            {visibleSelectedCount.toLocaleString()} visible
            {' · '}
            {hiddenSelectedCount.toLocaleString()} outside current view
          </small>
        )}
      </div>

      {/* Selection actions */}

      <div className="vocab-selection-actions">

        <button
          type="button"
          className="vocab-selection-action"
          disabled={!onOrganize}
          onClick={onOrganize}
          title={
            onOrganize
              ? 'Organize selected vocabulary'
              : 'Bulk organization is not yet available'
          }
        >
          <FolderPlus size={16} />
          <span>Organize</span>
        </button>

        <button
          type="button"
          className="vocab-selection-action danger"
          disabled={!onDelete}
          onClick={onDelete}
          title={
            onDelete
              ? 'Delete selected vocabulary'
              : 'Bulk deletion is not yet available'
          }
        >
          <Trash2 size={16} />
          <span>Delete</span>
        </button>

        <span
          className="vocab-selection-divider"
          aria-hidden="true"
        />

        <button
          type="button"
          className="vocab-selection-clear"
          onClick={onClear}
          title="Clear all selected vocabulary"
        >
          <X size={15} />
          <span>Clear</span>
        </button>

      </div>
    </div>
  )
}