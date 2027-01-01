import FolderSelectionActions from '../../folders/components/FolderSelectionActions'
import FolderExplorer from '../../folders/components/FolderExplorer'
import type { FolderNode } from '../../folders/types'
import type { FolderExpansionStorage } from '../../folders/useFolderExpansion'
import type { useFolderSelection } from '../../folders/useFolderSelection'

interface Props {
  itemCounts?: ReadonlyMap<string, number>
  nodes: FolderNode[]
  selection: ReturnType<typeof useFolderSelection>
  expansionStorage: FolderExpansionStorage
}

export default function StudyFolderExplorer({ nodes, selection, expansionStorage, itemCounts }: Props) {
  return (
    <div className="study-folders">
      <FolderExplorer showFlaggedFilter itemCounts={itemCounts} readOnly nodes={nodes} memberships={[]} expansionStorage={expansionStorage}
        label="Study folders" getSelectionState={selection.getSelectionState}
        onToggleSelection={selection.toggleFolder} onNavigate={selection.toggleFolder}
        onSelectSearchResult={selection.addFolderSelection}
        onCreate={() => false} onRename={() => false} onDeleteFolders={() => false} />
      <FolderSelectionActions onSelectAll={selection.selectAll} onClear={selection.clearSelection} />
    </div>
  )
}
