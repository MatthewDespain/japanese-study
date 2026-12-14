import FolderExplorer from '../../folders/components/FolderExplorer'
import type { FolderNode } from '../../folders/types'
import type { FolderExpansionStorage } from '../../folders/useFolderExpansion'
import type { useFolderSelection } from '../../folders/useFolderSelection'

interface Props {
  nodes: FolderNode[]
  selection: ReturnType<typeof useFolderSelection>
  expansionStorage: FolderExpansionStorage
}

export default function StudyFolderExplorer({ nodes, selection, expansionStorage }: Props) {
  return (
    <div className="study-folders">
      <FolderExplorer readOnly nodes={nodes} memberships={[]} expansionStorage={expansionStorage}
        label="Study folders" getSelectionState={selection.getSelectionState}
        onToggleSelection={selection.toggleFolder} onNavigate={selection.toggleFolder}
        onSelectSearchResult={selection.addFolderSelection}
        onCreate={() => false} onRename={() => false} onDeleteFolders={() => false} />
      <div className="study-folder-actions">
        <button type="button" className="secondary-button" onClick={selection.selectAll}>Select all</button>
        <button type="button" className="secondary-button" onClick={selection.clearSelection}>Clear</button>
      </div>
    </div>
  )
}
