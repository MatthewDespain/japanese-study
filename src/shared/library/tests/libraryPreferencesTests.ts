import { createFolderPanePreferenceStore, FOLDER_PANE_PREFERENCES_KEY } from '../../folders/folderPanePreferences'
import { createLibraryPreferenceStore, normalizeLibraryPreferences, clearedLibraryPreferences, hasLibraryPreferences } from '../libraryPreferences'

export function runLibraryPreferencesTests() {
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  const vocab = (raw:unknown)=>normalizeLibraryPreferences(raw,['createdAt','japanese','nextReview','partOfSpeech'] as const,['Noun','Verb'] as const,{field:'createdAt',direction:'desc'})
  const grammar = (raw:unknown)=>normalizeLibraryPreferences(raw,['createdAt','grammar','nextReview','jlpt'] as const,['N5','N1'] as const,{field:'createdAt',direction:'desc'})
  const raw = new Map<string,string>()
  const storage = {getItem:(key:string)=>raw.get(key)??null,setItem:(key:string,value:string)=>{raw.set(key,value)}}
  const store=createLibraryPreferenceStore()
  check('Fresh preferences use date added descending',store.read('vocab',vocab,storage).sort.field==='createdAt'&&store.read('vocab',vocab,storage).sort.direction==='desc')
  const v=vocab({query:'地理',categories:['Noun','Verb','Noun','N5'],sort:{field:'nextReview',direction:'asc'},flaggedOnly:true})
  store.write('vocab',v,storage)
  check('Vocabulary filters normalize and restore on remount',JSON.stringify(store.read('vocab',vocab,storage))===JSON.stringify(v)&&v.categories.join(',')==='Noun,Verb')
  const g=grammar({query:'when',categories:['N1'],sort:{field:'grammar',direction:'desc'},flaggedOnly:false})
  store.write('grammar',g,storage)
  check('Grammar and Vocabulary remain independent',store.read('grammar',grammar,storage).categories.join()==='N1'&&store.read('vocab',vocab,storage).query==='地理')
  const reloaded=createLibraryPreferenceStore()
  check('Fresh session reads both saved values',JSON.stringify(reloaded.read('vocab',vocab,storage))===JSON.stringify(v)&&JSON.stringify(reloaded.read('grammar',grammar,storage))===JSON.stringify(g))
  const defaultSort={field:'createdAt',direction:'desc'} as const
  const cleared=vocab(clearedLibraryPreferences(defaultSort))
  store.write('vocab',cleared,storage)
  check('Clear Filters persists and restores date added descending',store.read('vocab',vocab,storage).sort.field==='createdAt'&&store.read('vocab',vocab,storage).sort.direction==='desc'&&store.read('vocab',vocab,storage).categories.length===0)
  check('Sort alone makes clear filters available',hasLibraryPreferences(vocab({sort:{field:'createdAt',direction:'asc'}}),defaultSort)&&hasLibraryPreferences(vocab({sort:{field:'japanese',direction:'desc'}}),defaultSort)&&!hasLibraryPreferences(cleared,defaultSort))
  raw.set('invalid','{invalid json')
  check('Corrupt JSON falls back to defaults',store.read('invalid',vocab,storage).sort.field==='createdAt')
  const invalid=vocab({query:1,categories:['N5'],sort:{field:'grammar',direction:'asc'},flaggedOnly:'true'})
  check('Invalid and cross-module values discarded',invalid.query===''&&invalid.categories.length===0&&invalid.sort.field==='createdAt'&&!('flaggedOnly' in invalid))
  store.write('blocked',v,{setItem:()=>{throw new Error('quota')}})
  check('Blocked storage keeps changes in session',JSON.stringify(store.read('blocked',vocab))===JSON.stringify(v))
  const pane=createFolderPanePreferenceStore(storage)
  check('Folder pane starts at shared default width and unfiltered',pane.getWidth()===280&&!pane.getFlaggedOnly())
  let notifications=0
  const unsubscribe=pane.subscribe(()=>notifications++)
  pane.setWidth(355,false)
  check('Dragging updates shared session width without storage writes',pane.getWidth()===355&&!raw.has(FOLDER_PANE_PREFERENCES_KEY)&&notifications===1)
  pane.persist()
  pane.setFlaggedOnly(true)
  const newPane=createFolderPanePreferenceStore(storage)
  check('Reload restores both shared preferences',newPane.getWidth()===355&&newPane.getFlaggedOnly())
  pane.setWidth(100);pane.setWidth(900)
  check('Width stays in valid range',pane.getWidth()===520&&pane.getFlaggedOnly())
  pane.setWidth(280)
  const resetPane=createFolderPanePreferenceStore(storage)
  check('Restoring default folder width persists without changing Flagged only',resetPane.getWidth()===280&&resetPane.getFlaggedOnly())
  pane.setWidth(520)
  pane.setFlaggedOnly(false)
  check('Reset flagged does not reset width',!pane.getFlaggedOnly()&&pane.getWidth()===520)
  unsubscribe()
  const before=notifications;pane.setWidth(300)
  check('Unsubscribed views stop receiving updates',notifications===before)
  const blocked=createFolderPanePreferenceStore({getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')}})
  blocked.setWidth(333);blocked.setFlaggedOnly(true)
  check('Blocked browser storage retains in-memory preferences',blocked.getWidth()===333&&blocked.getFlaggedOnly())
  return {passed,failed}
}
