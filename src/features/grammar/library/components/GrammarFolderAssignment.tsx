import FolderAssignmentPanel from '../../../../shared/folders/components/FolderAssignmentPanel'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import type { FolderNode } from '../../../../shared/folders/types'

export default function GrammarFolderAssignment({nodes, selectedIds, onChange}: {
  nodes: FolderNode[]; selectedIds: readonly string[]; onChange: (ids: string[]) => void
}) {
  const eligible = [...new Set(selectedIds)].filter(id=>nodes.some(node=>node.id===id && allowsExplicitMembership('grammar',node)))
  function remove(id: string) {onChange(eligible.filter(value=>value!==id))}
  return <FolderAssignmentPanel nodes={nodes} selectedIds={eligible} moduleName="grammar"
    getSelectionKind={node=>allowsExplicitMembership('grammar',node)?'multiple':null}
    handleSelect={id=>eligible.includes(id)?remove(id):onChange([...eligible,id])}
    removeAssignment={remove}/>
}
