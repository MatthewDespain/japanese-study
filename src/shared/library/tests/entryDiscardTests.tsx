import { renderToStaticMarkup } from 'react-dom/server'
import EntryDiscardDialog from '../components/EntryDiscardDialog'
import { entryDraftSignature as signature } from '../useEntryDiscard'

export function runEntryDiscardTests() {
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const draft={grammar:'〜ながら',meaning:'While doing',formations:[{id:'1',rule:'Verb stem'}],examples:[{id:'2',japanese:'歩きながら',english:'While walking'}],explanation:'Notes'}
  const folders=['academic','custom']
  const before=signature(draft,folders)
  check('Unchanged draft with preselected folders remains clean',before===signature(structuredClone(draft),folders))
  check('Folder order changes are not unsaved changes',before===signature(draft,[...folders].reverse()))
  check('Folder assignment change is dirty',before!==signature(draft,['academic']))
  check('Notes change is dirty',before!==signature({...draft,explanation:'Different'},folders))
  check('Formation changes are dirty',before!==signature({...draft,formations:[{id:'1',rule:'Dictionary form'}]},folders))
  check('Example changes are dirty',before!==signature({...draft,examples:[]},folders))
  check('Empty optional fields after clearing are equivalent',signature({grammar:'',meaning:'',examples:[]},[])===signature({grammar:'',meaning:'',examples:[],explanation:''},[]))
  check('POS/reading/JLPT-only edits are detected',signature({partOfSpeech:'Noun'},[])!==signature({partOfSpeech:'Verb'},[])&&signature({onyomi:'フ'},[])!==signature({onyomi:'ホ'},[])&&signature({jlpt:'N5'},[])!==signature({jlpt:'N4'},[]))
  check('Restoring original text makes draft clean again',signature({...draft,meaning:'While doing'},folders)===before)
  const add=renderToStaticMarkup(<EntryDiscardDialog editing={false} onKeepEditing={()=>{}} onDiscard={()=>{}}/>)
  const edit=renderToStaticMarkup(<EntryDiscardDialog editing onKeepEditing={()=>{}} onDiscard={()=>{}}/>)
  check('Add warning uses shared accessible modal and safe first action',add.includes('role="alertdialog"')&&add.includes('Discard this entry?')&&add.includes('not be saved.')&&add.indexOf('Keep editing')<add.indexOf('Discard entry'))
  check('Edit warning explains existing entry remains unchanged',edit.includes('Discard these changes?')&&edit.includes('existing entry will remain unchanged')&&edit.includes('Discard changes'))
  return {passed,failed}
}
