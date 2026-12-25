import { useRef,useState } from 'react'
import type { DragEvent } from 'react'
import type { FolderEntryDrop } from '../../../../shared/folders/folderDrop'
import type { LibraryRowSelection } from '../../../../shared/library/useRowSelection'
import { grammarDropEffect } from '../utils/grammarOrganization'

export function useGrammarDrag(selection:LibraryRowSelection,enabled:boolean,onDrop:(ids:readonly string[],target:string)=>void){
  const ids=useRef<readonly string[]>([])
  const [count,setCount]=useState(0)
  const [targetId,setTargetId]=useState<string|null>(null)
  const mimeType='application/x-japanese-study-grammar'
  function finish(){ids.current=[];setCount(0);setTargetId(null)}
  function start(e:DragEvent<HTMLTableRowElement>,id:string){
    if(!enabled||(e.target instanceof Element&&e.target.closest('button,input,a,select,textarea'))){e.preventDefault();return}
    ids.current=selection.isSelected(id)?[...selection.selectedIds]:[id]
    if(!selection.isSelected(id))selection.selectRow(id)
    setCount(ids.current.length)
    e.dataTransfer.effectAllowed='copyMove';e.dataTransfer.setData(mimeType,'grammar')
    const preview=document.createElement('div')
    preview.className='drag-preview';preview.textContent=ids.current.length+' grammar point(s)'
    document.body.append(preview);e.dataTransfer.setDragImage(preview,12,12);window.setTimeout(()=>preview.remove(),0)
  }
  const entryDrop:FolderEntryDrop={active:enabled&&count>0,mimeType,targetId,getDropEffect:grammarDropEffect,onTargetChange:setTargetId,onDrop:target=>{
    const selected=[...ids.current];finish();if(enabled&&selected.length)onDrop(selected,target)
  }}
  return {entryDrop,getRowDragProps:(entry:{id:string})=>({draggable:enabled,onDragStart:(e:DragEvent<HTMLTableRowElement>)=>start(e,entry.id),onDragEnd:finish})}
}
