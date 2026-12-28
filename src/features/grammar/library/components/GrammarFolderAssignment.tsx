import { selectGrammarFolder } from '../utils/grammarOrganization'
import FolderAssignmentPanel from '../../../../shared/folders/components/FolderAssignmentPanel'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import type { FolderNode } from '../../../../shared/folders/types'

export default function GrammarFolderAssignment({nodes, selectedIds, onChange}: {
  nodes: FolderNode[]; selectedIds: readonly string[]; onChange: (ids: string[]) => void
}) {
  const eligible = [...new Set(selectedIds)].filter(id=>nodes.some(node=>node.id===id && allowsExplicitMembership('grammar',node)))
  function remove(id: string) {onChange(eligible.filter(value=>value!==id))}
  const legacyMultiple=eligible.filter(id=>nodes.find(node=>node.id===id)?.type==='lesson').length>1
  return <>{legacyMultiple&&<p className="error-notice" role="alert">Choose one academic lesson before saving. Existing custom assignments will be preserved.</p>}<FolderAssignmentPanel nodes={nodes} selectedIds={eligible} moduleName="grammar"
    getSelectionKind={node=>node.type==='lesson'?'single':node.type==='custom'?'multiple':null}
    handleSelect={id=>onChange(selectGrammarFolder(nodes,eligible,id))}
    removeAssignment={remove}/></>
}
