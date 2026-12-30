import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import FolderExplorer from '../../shared/folders/components/FolderExplorer'
import { createBuiltInFolders } from '../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID, USF_FOLDER_ID } from '../../shared/folders/types'
import { structuredEntryDropEffect } from '../../shared/folders/structuredEntryFolderSelection'
import { vocabularyDropRequest, VOCABULARY_DRAG_TYPE } from '../../features/vocabulary/folders/utils/vocabularyDrop'
import { grammarDropEffect } from '../../features/grammar/library/utils/grammarOrganization'
import { useLibraryEntryDrag } from '../../shared/library/useLibraryEntryDrag'
import LibraryTable from '../../shared/library/components/LibraryTable'
import { useRowSelection } from '../../shared/library/useRowSelection'

const nodes=createBuiltInFolders()
const lesson=nodes.find(n=>n.type==='lesson')!
const course=nodes.find(n=>n.id===lesson.parentId)!
const noop=()=>{}
const save=()=>true
const modules=['vocabulary','grammar','kanji'] as const
type Module=typeof modules[number]
function mime(module:Module){return module==='vocabulary'?VOCABULARY_DRAG_TYPE:'application/x-japanese-study-'+module}
const wait=(ms:number)=>new Promise<void>(resolve=>window.setTimeout(resolve,ms))

/** Browser-only integration test: real shared React components, DOM delivery,
 * synthetic drag events, no production repository or localStorage access. */
export async function runFolderDropBrowserTests(host:HTMLElement) {
  let passed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else failures.push(label)}
  const roots:string[]=[USF_FOLDER_ID,CUSTOM_CONTENT_FOLDER_ID]
  for(const module of modules){
    for(const hover of [false,true]){
      const name=module+(hover?' hover-opened':' already open')
      const calls:{ids:readonly string[];target:string}[]=[]
      let activations=0
      const root=createRoot(host)
      function Harness(){
        const [expansion]=useState(()=>({load:()=>hover?roots:[...roots,course.id],save:noop}))
        const selection=useRowSelection({allIds:['one','two'],visibleIds:['one','two']})
        const drag=useLibraryEntryDrag({
          enabled:true,selection,mimeType:mime(module),payload:module,previewLabel:()=>module,
          getDropEffect:n=>module==='vocabulary'?(vocabularyDropRequest(n)?'copy':null):module==='grammar'?grammarDropEffect(n):structuredEntryDropEffect('kanji',n),
          onDrop:(ids,target)=>calls.push({ids,target})
        })
        return <div style={{display:'grid',gridTemplateColumns:'320px 1fr',gap:'20px'}}>
          <FolderExplorer nodes={nodes} memberships={[]} expansionStorage={expansion} entryDrop={drag.entryDrop}
            getSelectionState={()=> 'unchecked'} onToggleSelection={noop} onNavigate={noop} onSelectSearchResult={noop}
            onCreate={save} onRename={save} onDeleteFolders={save}/>
          <LibraryTable entries={[{id:'one'},{id:'two'}]} columns={[{id:'word',label:'Entry',render:e=>e.id}]} sort={{field:'word',direction:'asc'}} onSort={noop}
            label="Test entries" selection={selection} getEntryId={e=>e.id} getRowLabel={e=>e.id} getRowDragProps={drag.getRowDragProps}
            onEntryActivate={()=>{activations++;return false}}/>
        </div>
      }
      try {
        flushSync(()=>root.render(<Harness/>))
        const source=host.querySelector<HTMLTableRowElement>('[data-entry-id="one"]')!
        const dataTransfer=new DataTransfer()
        function row(id:string){return Array.from(host.querySelectorAll<HTMLElement>('[data-folder-id]')).find(el=>el.dataset.folderId===id)?.closest<HTMLElement>('.explorer-row')}
        function send(el:HTMLElement,type:string,transfer=dataTransfer,x?:number,y?:number){
          const rect=el.getBoundingClientRect()
          const event=new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:x??rect.left+rect.width/2,clientY:y??rect.top+rect.height/2})
          flushSync(()=>el.dispatchEvent(event))
          return event.defaultPrevented
        }
        check(name+' unselected entry is not draggable',!source.draggable)
        check(name+' unselected drag is refused without a module payload',send(source,'dragstart')&&!dataTransfer.types.includes(mime(module)))
        const range=document.createRange()
        range.selectNodeContents(source.cells[0])
        const textSelection=window.getSelection()!
        textSelection.removeAllRanges()
        textSelection.addRange(range)
        flushSync(()=>source.cells[0].click())
        check(name+' highlighted text does not activate or select row',!source.draggable&&activations===0&&textSelection.toString()==='one')
        textSelection.removeAllRanges()
        // Synthetic PointerEvents have no active native pointer to capture.
        // Exercise the real React sweep handlers and check actual focus styles.
        const second=host.querySelector<HTMLTableRowElement>('[data-entry-id="two"]')!
        source.scrollIntoView({block:'nearest'})
        source.setPointerCapture=noop
        function sweepEvent(type:string,target:HTMLTableRowElement){
          const rect=target.getBoundingClientRect()
          flushSync(()=>source.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:1,pointerType:'mouse',button:0,ctrlKey:true,clientX:rect.left+10,clientY:rect.top+rect.height/2})))
        }
        sweepEvent('pointerdown',source)
        sweepEvent('pointermove',second)
        sweepEvent('pointerup',second)
        const table=source.closest('table')!
        check(name+' Ctrl-sweep selects both entries',source.draggable&&second.draggable)
        check(name+' Ctrl-sweep has no first-row or table outline',document.activeElement===table&&getComputedStyle(source).outlineStyle==='none'&&getComputedStyle(table).outlineStyle==='none')
        flushSync(()=>table.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})))
        check(name+' Escape clears sweep selection and releases focus',!source.draggable&&!second.draggable&&document.activeElement!==table)
        flushSync(()=>source.cells[0].click())
        check(name+' explicitly selecting entry enables drag',source.draggable&&source.classList.contains('library-row-selected'))
        send(source,'dragstart')
        check(name+' marks drag payload',dataTransfer.types.includes(mime(module)))
        if(hover){
          const target=row(course.id)!
          target.scrollIntoView({block:'nearest'})
          send(target,'dragover')
          // Hover expansion uses RAF and elementFromPoint in the real DOM.
          for(let i=0;i<40&&!row(lesson.id);i++)await wait(50)
        }
        const destination=row(lesson.id)
        check(name+' exposes academic lesson',Boolean(destination))
        if(!destination)continue
        destination.scrollIntoView({block:'nearest'})
        const foreign=new DataTransfer()
        foreign.setData('text/plain','unrelated')
        check(name+' rejects unrelated drag',!send(destination,'dragover',foreign))
        check(name+' accepts lesson dragenter and dragover',send(destination,'dragenter')&&send(destination,'dragover'))
        // Emulate the final coordinate-less dragleave observed in native DnD.
        send(destination,'dragleave',dataTransfer,0,0)
        check(name+' retains destination before drop',Boolean(row(lesson.id)))
        send(destination,'drop')
        await wait(30)
        check(name+' dispatches exactly one assignment',calls.length===1&&calls[0].ids.join()==='one'&&calls[0].target===lesson.id)
        if(hover)check(name+' resets temporary expansion after drop',!row(lesson.id))
      }catch(error){failures.push(name+': '+String(error))}
      finally{root.unmount()}
    }
  }
  return {passed,failed:failures.length,failures}
}
