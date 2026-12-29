import type { FolderNode } from '../../../../shared/folders/types'
import { selectStructuredEntryFolder, structuredEntryDropEffect, planStructuredEntryOrganization } from '../../../../shared/folders/structuredEntryFolderSelection'

export function selectGrammarFolder(nodes:readonly FolderNode[],selected:readonly string[],id:string):string[] {
  return selectStructuredEntryFolder('grammar',nodes,selected,id)
}
export const grammarDropEffect=(node:FolderNode|undefined)=>structuredEntryDropEffect('grammar',node)
export function planGrammarOrganization(ids:readonly string[],current:ReadonlyMap<string,readonly string[]>,nodes:readonly FolderNode[],destinations:readonly string[],mode:'add'|'replace') {
  return planStructuredEntryOrganization('grammar',ids,current,nodes,destinations,mode)
}
