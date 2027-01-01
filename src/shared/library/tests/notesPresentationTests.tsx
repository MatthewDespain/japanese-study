import { renderToStaticMarkup } from 'react-dom/server'
import NotesPanel from '../notes/NotesPanel'
import NotesEditor from '../notes/NotesEditor'
import { getNotesShortcut, formatGrammarDescription } from '../notes/notesFormatting'

export function runNotesPresentationTests(){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const value='**Bold**\n*Italic*\n- 地[ち]理[り]\n\n1. Item\n<script>unsafe</script>'
  const markup=renderToStaticMarkup(<NotesPanel notes={value}/>)
  check('Common Notes title and accessible text renderer',markup.includes('<h3>Notes</h3>')&&markup.includes('entry-notes-text'))
  check('Common markup safely renders inline emphasis and ruby',markup.includes('<strong>')&&markup.includes('<em>')&&markup.includes('<rt>ち</rt>'))
  check('Lists and plain HTML text remain safe',markup.includes('<ul>')&&markup.includes('<ol>')&&markup.includes('&lt;script&gt;')&&!markup.includes('<script>'))
  check('Blank notes have an explicit empty state',renderToStaticMarkup(<NotesPanel notes=" "/>).includes('>—</p>'))
  const editor=renderToStaticMarkup(<NotesEditor value={value} onChange={()=>{}}/>)
  check('Shared editor includes four toolbar actions and preserves markup', ['Bold','Italic','Bullet list','Numbered list'].every(x=>editor.includes('aria-label="'+x+'"'))&&editor.includes('**Bold**')&&editor.includes('aria-label="Notes formatting"')&&editor.includes('rows="2"')&&editor.match(/<svg/g)?.length===4)
  const shortcut = (key: string, modifiers = {}) => getNotesShortcut({key,ctrlKey:true,altKey:false,shiftKey:false,metaKey:false,...modifiers})
  check('Ctrl+B bolds, Ctrl+I italicizes',shortcut('b')==='bold'&&shortcut('I')==='italic')
  check('Notes ignore unrelated or modified shortcuts',shortcut('b',{ctrlKey:false})===null&&shortcut('i',{shiftKey:true})===null&&shortcut('b',{altKey:true})===null&&shortcut('b',{metaKey:true})===null&&shortcut('a')===null)
  check('Shortcuts apply the same selection formatting as toolbar',formatGrammarDescription('Text',0,4,shortcut('b')!).value==='**Text**'&&formatGrammarDescription('Text',0,4,shortcut('i')!).value==='*Text*')
  check('Shortcut keys accessible on toolbar',editor.includes('aria-keyshortcuts="Control+B"')&&editor.includes('aria-keyshortcuts="Control+I"'))
  return {passed,failed}
}
