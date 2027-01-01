import { useVocabularyRepository, saveVocabularyCommand } from '../../storage/live/useVocabularyRepository'
import FolderSelectionActions from '../../../../shared/folders/components/FolderSelectionActions'
import SharedFolderDeleteDialog from '../../../../shared/folders/components/SharedFolderDeleteDialog'
import { getDescendantIds, getFolderPath } from '../../../../shared/folders/tree'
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
  const { session, error } = useVocabularyRepository()
  return (
    <div className="folder-selection-panel">
      <FolderExplorer
        showFlaggedFilter onFlaggedChange={onFilterChange}
        nodes={folders.nodes}
        onMoveFolders={(ids, target) => saveVocabularyCommand(session, () => folders.moveFolders(ids, target))}
        onDeleteFolders={()=>false}
        renderDeleteDialog={(ids,close,deleted)=><SharedFolderDeleteDialog
          key={ids.join(',')}
          names={ids.map(id=>getFolderPath(folders.nodes,id))}
          blocked={Boolean(error)}
          prepare={async()=>{
            if(session.hasSharedFolderDeletion())return {kind:'shared' as const,...await session.previewSharedFolderDeletion(ids)}
            // Pre-shared legacy databases keep the original guarded write path.
            const base=session.current()
            const {assertVocabularyOnlyFolderDeletion}=await import('../../storage/live/vocabularyAuthority')
            await assertVocabularyOnlyFolderDeletion()
            const folderIds=[...new Set(ids.flatMap(id=>getDescendantIds(folders.nodes,id)))]
            const affected=new Set(base.folders.memberships.filter(m=>folderIds.includes(m.folderId)).map(m=>m.wordId))
            return {kind:'legacy' as const,base,folderIds,affectedEntries:{vocabulary:affected.size,grammar:0,kanji:0}}
          }}
          commit={async preview=>{
            if(preview.kind==='shared')await session.commitSharedFolderDeletion(preview)
            else {
              const {assertVocabularyOnlyFolderDeletion}=await import('../../storage/live/vocabularyAuthority')
              await assertVocabularyOnlyFolderDeletion()
              const saved=await session.run(()=>{
                if(session.current()!==preview.base)throw new Error('Folders changed. Reopen the deletion dialog.')
                return folders.deleteFolders(ids)
              },result=>result)
              if(!saved)throw new Error('Folder deletion was not saved.')
            }
            onNotice({text:'Deleted '+preview.folderIds.length+' folder(s).',error:false})
            onFilterChange()
            deleted()
          }}
          onClose={close}/>}
        onFolderMessage={onNotice}
        folderDragEnabled={folderDragEnabled}
        expansionStorage={expansionStorage}
        label="Vocabulary folders"
        createFolderDescription="Create a folder to organize your vocabulary."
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
