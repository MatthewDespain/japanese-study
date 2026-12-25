import { useVocabularyRepository, saveVocabularyCommand } from '../../storage/live/useVocabularyRepository'
import FolderSelectionActions from '../../../../shared/folders/components/FolderSelectionActions'
import FolderExplorer from '../../../../shared/folders/components/FolderExplorer'
import type { FolderEntryDrop } from '../../../../shared/folders/folderDrop'
import type { FolderNotice } from '../../../../shared/folders/useFolderNotice'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { useFolders } from '../../folders/hooks/useFolders'
import type { FolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'

type ExplorerFolders = Pick<ReturnType<typeof useFolders>,
  'nodes' | 'memberships' | 'moveFolders' | 'deleteFolders' | 'createFolder' | 'renameFolder'>

interface Props {
  folders: ExplorerFolders
  selection: ReturnType<typeof useFolderSelection>
  expansionStorage: FolderExpansionStorage
  entryDrop: FolderEntryDrop
  folderDragEnabled: boolean
  onNotice: (notice: FolderNotice | null) => void
  onFilterChange: () => void
}

export default function VocabularyFolderPane({ folders, selection, expansionStorage, entryDrop, folderDragEnabled, onNotice, onFilterChange }: Props) {
  const { session } = useVocabularyRepository()
  return (
    <div className="folder-selection-panel">
      <FolderExplorer
        nodes={folders.nodes}
        onMoveFolders={(ids, target) => saveVocabularyCommand(session, () => folders.moveFolders(ids, target))}
        onDeleteFolders={async ids => {
          const {assertVocabularyOnlyFolderDeletion}=await import('../../storage/live/vocabularyAuthority')
          await assertVocabularyOnlyFolderDeletion()
          return saveVocabularyCommand(session, () => folders.deleteFolders(ids))
        }}
        onFolderMessage={onNotice}
        folderDragEnabled={folderDragEnabled}
        expansionStorage={expansionStorage}
        label="Vocabulary folders"
        createFolderDescription="Create a folder to organize your vocabulary."
        deleteFolderDescription="Selected folders, their subfolders, and associated folder assignments will be permanently deleted. Vocabulary, flashcards, review history, and unselected folders outside these subtrees will remain. If Grammar or Kanji has been initialized, use Grammar to review shared deletion impact."
        entryDrop={entryDrop}
        memberships={folders.memberships}
        getSelectionState={selection.getSelectionState}
        onToggleSelection={id => { selection.toggleFolder(id); onFilterChange() }}
        onNavigate={id => { selection.selectOnlyFolder(id); onFilterChange() }}
        onSelectSearchResult={id => { selection.addFolderSelection(id); onFilterChange() }}
        onCreate={(name, parent) => saveVocabularyCommand(session, () => folders.createFolder(name, parent))}
        onRename={(id, name) => saveVocabularyCommand(session, () => folders.renameFolder(id, name))}
      />
      <FolderSelectionActions
        onSelectAll={() => { selection.selectAll(); onFilterChange() }}
        onClear={() => { selection.clearSelection(); onFilterChange() }}
      />
    </div>
  )
}
