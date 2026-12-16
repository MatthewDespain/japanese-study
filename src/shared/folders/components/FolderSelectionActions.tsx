interface Props {
  onSelectAll: () => void
  onClear: () => void
}

export default function FolderSelectionActions({ onSelectAll, onClear }: Props) {
  return <div className="folder-selection-actions">
    <button type="button" className="secondary-button" onClick={onSelectAll}>Select All</button>
    <button type="button" className="secondary-button" onClick={onClear}>Clear</button>
  </div>
}
