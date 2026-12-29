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
  check('Grammar and Vocabulary remain independent',store.read('vocab',vocab,storage).flaggedOnly&&store.read('grammar',grammar,storage).categories.join()==='N1'&&store.read('vocab',vocab,storage).query==='地理')
  const reloaded=createLibraryPreferenceStore()
  check('Fresh session reads both saved values',JSON.stringify(reloaded.read('vocab',vocab,storage))===JSON.stringify(v)&&JSON.stringify(reloaded.read('grammar',grammar,storage))===JSON.stringify(g))
  const defaultSort={field:'createdAt',direction:'desc'} as const
  const cleared=vocab(clearedLibraryPreferences(defaultSort))
  store.write('vocab',cleared,storage)
  check('Clear Filters persists and restores date added descending',store.read('vocab',vocab,storage).sort.field==='createdAt'&&store.read('vocab',vocab,storage).sort.direction==='desc'&&!store.read('vocab',vocab,storage).flaggedOnly&&store.read('vocab',vocab,storage).categories.length===0)
  check('Sort alone makes clear filters available',hasLibraryPreferences(vocab({sort:{field:'createdAt',direction:'asc'}}),defaultSort)&&hasLibraryPreferences(vocab({sort:{field:'japanese',direction:'desc'}}),defaultSort)&&!hasLibraryPreferences(cleared,defaultSort))
  raw.set('invalid','{invalid json')
  check('Corrupt JSON falls back to defaults',store.read('invalid',vocab,storage).sort.field==='createdAt')
  const invalid=vocab({query:1,categories:['N5'],sort:{field:'grammar',direction:'asc'},flaggedOnly:'true'})
  check('Invalid and cross-module values discarded',invalid.query===''&&invalid.categories.length===0&&invalid.sort.field==='createdAt'&&!invalid.flaggedOnly)
  store.write('blocked',v,{setItem:()=>{throw new Error('quota')}})
  check('Blocked storage keeps changes in session',JSON.stringify(store.read('blocked',vocab))===JSON.stringify(v))
  return {passed,failed}
}
