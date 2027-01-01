import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import type { AsyncStudyRepository, RepositoryCommit } from '../../../../../shared/storage/repository/contracts'
import { membershipRecordId } from '../../../../../shared/storage/repository/validation'
import { createVocabularyFixture } from '../../../benchmarks/vocabularyFixture'
import { createCard } from '../../../flashcards/spacedRepetition'
import { alignVocabularyPositions } from '../../migration/vocabularyRecordOrder'
import { projectVocabularyRecords } from '../../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { stagePlan } from '../../migration/stageVocabularyMigration'
import { VocabularyRecordCache } from '../vocabularyRecordCache'
import { planLibraryMutations } from '../vocabularyLibraryCommands'
import { diffVocabularyRecords, readVocabularyRecords, VocabularyRepositorySession, VOCABULARY_SCOPE } from '../vocabularyRepositorySession'
import type { VocabularySnapshot } from '../vocabularyRepositorySession'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
export async function runVocabularyLibraryCommandTests(makeRepo: () => Promise<Repo> = async () => createMemoryRepository<VocabularyRepositoryRecords>()) {
  let passed=0,failed=0
  const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;failures.push(name);console.error('FAIL: '+name)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const ordered=(rows:ReturnType<typeof planLibraryMutations>)=>[...rows].sort((a,b)=>canonicalJson(a).localeCompare(canonicalJson(b)))
  const project=(snapshot:VocabularySnapshot)=>projectVocabularyRecords(snapshot.vocabulary,snapshot.folders)
  const fixture=createVocabularyFixture({size:20,history:5,seed:42,historyDistribution:'exact'})
  const base:VocabularySnapshot={vocabulary:fixture.data,folders:fixture.folderData}
  const records=project(base), cache=new VocabularyRecordCache(records)
  const word=base.vocabulary.words[0],card=base.vocabulary.cards[0],folder=base.folders.folders[0]
  const withWords=(words:typeof base.vocabulary.words):VocabularySnapshot=>({...base,vocabulary:{...base.vocabulary,words}})
  const edit=withWords([{...word,meaning:'Edited'},...base.vocabulary.words.slice(1)])
  const addWords=Array.from({length:3},(_,i)=>({...word,id:'target-new-'+i,japanese:word.japanese+i,...(i===0?{notes:'**Usage**\n- 地[ち]理[り]'}:{})}))
  const append:VocabularySnapshot={
    vocabulary:{...base.vocabulary,words:[...base.vocabulary.words,...addWords],cards:[...base.vocabulary.cards,...addWords.flatMap(w=>[createCard(w.id,'english-recall'),createCard(w.id,'japanese-recall')])]},
    folders:{...base.folders,memberships:[...base.folders.memberships,...addWords.map(w=>({wordId:w.id,folderId:folder.id}))]}
  }
  const removed:VocabularySnapshot={vocabulary:{...base.vocabulary,words:base.vocabulary.words.slice(1),cards:base.vocabulary.cards.filter(c=>c.wordId!==word.id)},folders:{...base.folders,memberships:base.folders.memberships.filter(m=>m.wordId!==word.id)}}
  const organize:VocabularySnapshot={...edit,folders:{...base.folders,memberships:[...base.folders.memberships.filter(m=>m.wordId!==word.id),{wordId:word.id,folderId:base.folders.folders[3].id}]}}
  const rename:VocabularySnapshot={...base,folders:{...base.folders,folders:[{...folder,name:'New name'},...base.folders.folders.slice(1)]}}
  const moveFolder:VocabularySnapshot={...base,folders:{...base.folders,folders:[...base.folders.folders.slice(1),{...folder,parentId:base.folders.folders[1].id}]}}
  const removeFolder:VocabularySnapshot={...base,folders:{...base.folders,folders:base.folders.folders.filter(f=>f.id!==folder.id).map(f=>f.parentId===folder.id?{...f,parentId:'root:custom'}:f),memberships:base.folders.memberships.filter(m=>m.folderId!==folder.id)}}
  const plan=(next:VocabularySnapshot)=>planLibraryMutations(cache,base,next)
  for(const [name,next] of Object.entries({edit,append,removed,organize,rename,moveFolder,removeFolder})){
    check('Exact stable full-diff parity: '+name,eq(ordered(plan(next)),ordered(diffVocabularyRecords(records,alignVocabularyPositions(records,project(next))))))
  }
  check('No-op emits no mutations',plan(base).length===0)
  check('Identical entry clone emits no mutations',plan(withWords(base.vocabulary.words.map(w=>({...w})))).length===0)
  check('Edit writes one entry',plan(edit).length===1&&plan(edit)[0].store==='entries')
  check('Append writes exactly 3 words, 6 cards, 3 memberships',plan(append).length===12)
  check('Deletion removes only selected history',plan(removed).filter(m=>m.store==='reviewHistory').length===10&&plan(removed).filter(m=>m.store==='reviewHistory').every(m=>m.kind==='delete'&&base.vocabulary.cards.filter(c=>c.wordId===word.id).some(c=>c.history.some(e=>e.id===m.id))))
  check('Folder rename writes only one folder',plan(rename).length===1&&plan(rename)[0].store==='folders')
  check('Membership keys remain canonical',plan(organize).some(m=>m.store==='folderMemberships'&&m.kind==='insert'&&m.record.id===membershipRecordId(word.id,base.folders.folders[3].id)))
  // Detect accidental traversal (including array length, iteration or JSON)
  // of surviving history. Build the cache first, then guard history arrays.
  const forbidden=new Proxy(card.history,{get(){throw new Error('Unrelated history was traversed')}})
  const guardedCards=base.vocabulary.cards.map(c=>c.wordId===word.id?c:{...c,history:forbidden})
  const guarded={...base,vocabulary:{...base.vocabulary,cards:guardedCards}}
  const guardedEdit={...edit,vocabulary:{...edit.vocabulary,cards:guardedCards}}
  const guardedRemoved={...removed,vocabulary:{...removed.vocabulary,cards:guardedCards.filter(c=>c.wordId!==word.id)}}
  const guardedAppend={...append,vocabulary:{...append.vocabulary,cards:[...guardedCards,...append.vocabulary.cards.slice(guardedCards.length)]}}
  check('Edit avoids all unrelated history access',eq(ordered(planLibraryMutations(cache,guarded,guardedEdit)),ordered(plan(edit))))
  check('Delete avoids surviving history even during position shifts',eq(ordered(planLibraryMutations(cache,guarded,guardedRemoved)),ordered(plan(removed))))
  check('Append avoids unrelated history',eq(ordered(planLibraryMutations(cache,guarded,guardedAppend)),ordered(plan(append))))
  check('Folder-only change avoids unrelated history',eq(ordered(planLibraryMutations(cache,guarded,{...guarded,folders:rename.folders})),ordered(plan(rename))))
  const rejects=(next:VocabularySnapshot)=>{try{plan(next);return false}catch{return true}}
  check('Reject duplicate entry IDs',rejects(withWords([...base.vocabulary.words,word])))
  check('Reject missing recall cards',rejects({...base,vocabulary:{...base.vocabulary,cards:base.vocabulary.cards.slice(1)}}))
  check('Reject orphan memberships',rejects({...base,folders:{...base.folders,memberships:[...base.folders.memberships,{wordId:'missing',folderId:folder.id}]}}))
  check('Reject cyclic folders',rejects({...base,folders:{...base.folders,folders:[{...folder,parentId:folder.id},...base.folders.folders.slice(1)]}}))
  check('Reject invalid study settings change',rejects({...base,vocabulary:{...base.vocabulary,dailyLimits:{newCards:5,reviewCards:null}}}))
  check('Reject daily counter replacement',rejects({...base,vocabulary:{...base.vocabulary,reviewDays:{}}}))
  check('Reject existing card metadata change',rejects({...base,vocabulary:{...base.vocabulary,cards:[{...card,flagged:!card.flagged},...base.vocabulary.cards.slice(1)]}}))
  check('Reject introduced history',rejects({...append,vocabulary:{...append.vocabulary,cards:append.vocabulary.cards.map(c=>c.wordId===addWords[0].id?{...c,history:[card.history[0]]}:c)}}))
  check('Reject card replacement for existing entry',rejects({...base,vocabulary:{...base.vocabulary,cards:[{...card,id:'replacement',history:[]},...base.vocabulary.cards.slice(1)]}}))
  check('Reject invalid academic assignment',rejects(withWords([{...word,course:'invalid',lesson:'invalid'},...base.vocabulary.words.slice(1)])))
  check('Planner never changes cache',cache.get('entries',word.id)?.meaning===word.meaning&&!cache.has('entries',addWords[0].id)&&cache.has('reviewHistory',card.history[0].id))
  // Execute compound commands against either memory or native storage.
  const repo=await makeRepo()
  const {revision}=await stagePlan(repo,{sourceDigest:'a'.repeat(64),records,normalizations:[],counts:Object.fromEntries(Object.entries(records).map(([s,r])=>[s,r.length])) as Record<keyof VocabularyRepositoryRecords,number>},VOCABULARY_SCOPE)
  const commits:RepositoryCommit<VocabularyRepositoryRecords>[]=[]
  const observed:Repo={read:repo.read,async commit(request){commits.push(request);return repo.commit(request)}}
  const session=new VocabularyRepositorySession(observed,revision,base,records)
  const save=(next:VocabularySnapshot)=>session.run(()=>session.setVocabulary(next.vocabulary)&&session.setFolders(next.folders),Boolean)
  await save(append)
  check('Compound batch committed in one transaction',commits.length===1&&commits[0].mutations.length===12)
  check('Published and durable batch equal',eq((await readVocabularyRecords(repo)).snapshot,session.current())&&eq(session.current(),append))
  const next={...append,vocabulary:{...append.vocabulary,words:append.vocabulary.words.map(w=>w.id===word.id?{...w,meaning:'Changed after append'}:w)}}
  await save(next)
  check('Cache stays synchronized across commands',commits.length===2&&commits[1].mutations.length===1&&eq((await readVocabularyRecords(repo)).snapshot,next))
  const prior=session.current()
  await session.run(()=>session.setVocabulary({...next.vocabulary,words:[]})&&false,Boolean)
  check('Failed domain command discards draft',commits.length===2&&session.current()===prior)
  const loaded=await readVocabularyRecords(repo)
  const rejected=new VocabularyRepositorySession(observed,loaded.revision,loaded.snapshot,loaded.records)
  let rejectedBad=false
  try{await rejected.run(()=>rejected.setVocabulary({...loaded.snapshot.vocabulary,reviewDays:{}}),Boolean)}catch{rejectedBad=true}
  check('Invalid planner fails closed without write',rejectedBad&&commits.length===2&&!!rejected.getView().error&&rejected.current()===loaded.snapshot)
  return {passed,failed,failures}
}
