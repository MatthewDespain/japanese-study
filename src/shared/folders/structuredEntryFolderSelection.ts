import { CUSTOM_CONTENT_FOLDER_ID } from './types'
import type { FolderNode } from './types'
import { allowsExplicitMembership } from './repository/sharedFolderDomain'

/** A lesson is exclusive; custom folders are independent. */
export function selectStructuredEntryFolder(module: 'grammar'|'kanji',nodes:readonly FolderNode[],selected:readonly string[],id:string):string[] {
  const node=nodes.find(n=>n.id===id)
  if(!allowsExplicitMembership(module,node))return [...selected]
  if(node?.type==='lesson') {
    const academic=selected.filter(value=>nodes.find(n=>n.id===value)?.type==='lesson')
    const custom=selected.filter(value=>nodes.find(n=>n.id===value)?.type==='custom')
    return academic.length===1&&academic[0]===id?custom:[id,...custom]
  }
  return selected.includes(id)?selected.filter(value=>value!==id):[...selected,id]
}

export function structuredEntryDropEffect(module:'grammar'|'kanji',node:FolderNode|undefined):'copy'|'move'|null {
  if(node?.id===CUSTOM_CONTENT_FOLDER_ID)return 'move'
  return allowsExplicitMembership(module,node)?'copy':null
}
export function planStructuredEntryOrganization(module:'grammar'|'kanji',ids:readonly string[],current:ReadonlyMap<string,readonly string[]>,nodes:readonly FolderNode[],destinations:readonly string[],mode:'add'|'replace') {
  const byId=new Map(nodes.map(n=>[n.id,n]))
  if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!current.has(id)))throw new Error('Invalid '+(module==='grammar'?'Grammar':'Kanji')+' selection.')
  if(new Set(destinations).size!==destinations.length||destinations.some(id=>!allowsExplicitMembership(module,byId.get(id))))throw new Error('Invalid folder destination.')
  if(mode==='add'&&!destinations.length)throw new Error('Select at least one folder.')
  const academic=destinations.filter(id=>byId.get(id)?.type==='lesson')
  if(academic.length>1)throw new Error('Choose only one academic lesson.')
  return ids.map(entryId=>({entryId,folderIds:[...new Set([...(mode==='add'?current.get(entryId)!.filter(id=>id!==CUSTOM_CONTENT_FOLDER_ID&&(!academic.length||byId.get(id)?.type!=='lesson')):[]),...destinations])]}))
}
