import { useId, useRef } from 'react'
import { Bold, Italic, List, ListOrdered } from 'lucide-react'
import { formatGrammarDescription, getNotesShortcut } from './notesFormatting'
import type { DescriptionFormat } from './notesFormatting'
import { useAutoSizeTextarea } from './useAutoSizeTextarea'
import './notes.css'

export default function NotesEditor({value,onChange,className=''}:{value:string;onChange:(value:string)=>void;className?:string}){
  const ref=useRef<HTMLTextAreaElement>(null)
  const label=useId()
  useAutoSizeTextarea(ref,value,0)
  function format(style:DescriptionFormat){
    const el=ref.current
    if(!el)return
    const result=formatGrammarDescription(el.value,el.selectionStart,el.selectionEnd,style)
    onChange(result.value)
    requestAnimationFrame(()=>{el.focus();el.setSelectionRange(result.start,result.end)})
  }
  return <section className={'entry-notes-editor '+className}>
    <div className="entry-notes-heading"><h3 id={label}>Notes</h3>
      <div className="entry-notes-toolbar" role="group" aria-label="Notes formatting">
        <button type="button" className="secondary-button" aria-label="Bold" aria-keyshortcuts="Control+B" title="Bold (Ctrl+B)" onClick={()=>format('bold')}><Bold size={13}/></button>
        <button type="button" className="secondary-button" aria-label="Italic" aria-keyshortcuts="Control+I" title="Italic (Ctrl+I)" onClick={()=>format('italic')}><Italic size={13}/></button>
        <button type="button" className="secondary-button" aria-label="Bullet list" onClick={()=>format('bullet')}><List size={13}/></button>
        <button type="button" className="secondary-button" aria-label="Numbered list" onClick={()=>format('numbered')}><ListOrdered size={13}/></button>
      </div>
    </div>
    <div className="form-field"><textarea ref={ref} aria-labelledby={label} className="entry-notes-input" rows={2} value={value} onChange={e=>onChange(e.target.value)} onKeyDown={e=>{
      const shortcut=getNotesShortcut(e)
      if(!shortcut||e.nativeEvent.isComposing)return
      e.preventDefault()
      e.stopPropagation()
      if(!e.repeat)format(shortcut)
    }}/></div>
  </section>
}
