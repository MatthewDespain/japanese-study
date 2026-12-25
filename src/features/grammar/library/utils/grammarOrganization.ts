import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'

export function grammarDropEffect(node:FolderNode|undefined):'copy'|'move'|null {
  if(node?.id===CUSTOM_CONTENT_FOLDER_ID)return 'move'
  return allowsExplicitMembership('grammar',node)?'copy':null
}
export function planGrammarOrganization(ids:readonly string[],current:ReadonlyMap<string,readonly string[]>,nodes:readonly FolderNode[],destinations:readonly string[],mode:'add'|'replace') {
  const byId=new Map(nodes.map(n=>[n.id,n]))
  if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!current.has(id)))throw new Error('Invalid Grammar selection.')
  if(new Set(destinations).size!==destinations.length||destinations.some(id=>!allowsExplicitMembership('grammar',byId.get(id))))throw new Error('Invalid folder destination.')
  if(mode==='add'&&!destinations.length)throw new Error('Select at least one folder.')
  return ids.map(entryId=>({entryId,folderIds:[...new Set([...(mode==='add'?current.get(entryId)!.filter(id=>id!==CUSTOM_CONTENT_FOLDER_ID):[]),...destinations])]}))
}
