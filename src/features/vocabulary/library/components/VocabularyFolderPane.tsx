import FolderSelectionActions from '../../../../shared/folders/components/FolderSelectionActions'
import FolderExplorer from '../../../../shared/folders/components/FolderExplorer'
import type { FolderEntryDrop } from '../../../../shared/folders/folderDrop'
import type { FolderNotice } from '../../../../shared/folders/useFolderNotice'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { useFolders } from '../../folders/hooks/useFolders'
import { vocabularyExpansionStorage } from '../../folders/storage/folderExpansionStorage'

type ExplorerFolders = Pick<ReturnType<typeof useFolders>,
  'nodes' | 'memberships' | 'moveFolders' | 'deleteFolders' | 'createFolder' | 'renameFolder'>

interface Props {
  folders: ExplorerFolders
  selection: ReturnType<typeof useFolderSelection>
  entryDrop: FolderEntryDrop
  folderDragEnabled: boolean
  onNotice: (notice: FolderNotice | null) => void
  onFilterChange: () => void
}

export default function VocabularyFolderPane({ folders, selection, entryDrop, folderDragEnabled, onNotice, onFilterChange }: Props) {
  return (
    <div className="folder-selection-panel">
      <FolderExplorer
        nodes={folders.nodes}
        onMoveFolders={folders.moveFolders}
        onDeleteFolders={folders.deleteFolders}
        onFolderMessage={onNotice}
        folderDragEnabled={folderDragEnabled}
        expansionStorage={vocabularyExpansionStorage}
        label="Vocabulary folders"
        createFolderDescription="Create a folder to organize your vocabulary."
        deleteFolderDescription="Selected folders, their subfolders, and associated folder assignments will be permanently deleted. Vocabulary, flashcards, review history, and unselected folders outside these subtrees will remain."
        entryDrop={entryDrop}
        memberships={folders.memberships}
        getSelectionState={selection.getSelectionState}
        onToggleSelection={id => { selection.toggleFolder(id); onFilterChange() }}
        onNavigate={id => { selection.selectOnlyFolder(id); onFilterChange() }}
        onSelectSearchResult={id => { selection.addFolderSelection(id); onFilterChange() }}
        onCreate={folders.createFolder}
        onRename={folders.renameFolder}
      />
      <FolderSelectionActions
        onSelectAll={() => { selection.selectAll(); onFilterChange() }}
        onClear={() => { selection.clearSelection(); onFilterChange() }}
      />
    </div>
  )
}
