import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import { REPOSITORY_STORES } from '../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation } from '../../shared/storage/repository/contracts'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { createSharedVocabularyRepository } from '../../features/vocabulary/storage/live/sharedVocabularyRepository'
import { readVocabularyRecords, VocabularyRepositorySession } from '../../features/vocabulary/storage/live/vocabularyRepositorySession'
import { createGrammarRepository } from '../../features/grammar/storage/grammarRepository'
import type { GrammarRepositoryRecords } from '../../features/grammar/storage/grammarRecords'
import { createGrammarFolderManagement } from '../../features/grammar/storage/grammarFolderManagement'
import { canonicalJson } from '../../shared/storage/repository/indexeddb/requestDigest'

export async function runVocabularySharedFolderDeletionTests(){
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const raw=createMemoryRepository<RepositoryRecords>()
  const scope=(feature:string)=>({collectionId:'local-user',feature})
  const fixture=migrationFixture(), records=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
  const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:'a'.repeat(64)}
  await raw.commit({scope:scope('folders'),expectedRevision:null,operationId:'seed-hierarchy',mutations:[
    {store:'settings',kind:'insert',record:marker},
    ...records.folders.map(record=>({store:'folders',kind:'insert',record}) as const)]})
  await raw.commit({scope:scope('vocabulary'),expectedRevision:null,operationId:'seed-vocab',mutations:REPOSITORY_STORES.filter(s=>s!=='folders').flatMap(store=>records[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
  const grammar=createGrammarRepository(raw as MultiScopeStudyRepository<GrammarRepositoryRecords>)
  const base=await grammar.read()
  await grammar.commit((await grammar.prepareCreate('grammar-fixture',base,[{id:'test-grammar',input:{grammar:'〜ても',meaning:'Even if',formations:[],examples:[]},folderIds:['folder-a']}],1797900000000))!)
  const gBefore=await grammar.read()
  const typed=raw as MultiScopeStudyRepository<VocabularyRepositoryRecords>
  const adapter=createSharedVocabularyRepository(typed), vBefore=await readVocabularyRecords(adapter)
  const session=new VocabularyRepositorySession(adapter,vBefore.revision,vBefore.snapshot,vBefore.records,()=>{},true,readVocabularyRecords,typed)
  const preview=await session.previewSharedFolderDeletion(['folder-a'])
  check('Preview sees real Grammar and Vocabulary assignments',preview.affectedEntries.grammar===1&&preview.affectedEntries.vocabulary===new Set(vBefore.records.folderMemberships.filter(m=>preview.folderIds.includes(m.folderId)).map(m=>m.entryId)).size)
  check('Preview performs no writes',eq((await readVocabularyRecords(adapter)).records,vBefore.records)&&eq((await grammar.read()).memberships,gBefore.memberships))
  await session.commitSharedFolderDeletion(preview)
  const vAfter=await readVocabularyRecords(adapter),gAfter=await grammar.read()
  check('Committed hierarchy removes affected folders and refreshes Vocabulary',!vAfter.records.folders.some(f=>preview.folderIds.includes(f.id))&&eq(session.current(),vAfter.snapshot))
  check('All Vocabulary content and review history preserved',eq(vAfter.records.entries,vBefore.records.entries)&&eq(vAfter.records.cards,vBefore.records.cards)&&eq(vAfter.records.reviewHistory,vBefore.records.reviewHistory)&&eq(vAfter.records.dailyUsage,vBefore.records.dailyUsage))
  check('Grammar entries and cards preserved, only affected assignments removed',eq(gBefore.entries,gAfter.entries)&&eq(gBefore.cards,gAfter.cards)&&!gAfter.memberships.some(m=>preview.folderIds.includes(m.folderId)))
  check('Kanji scope stays uninitialized',(await raw.read(scope('kanji'),'settings',{kind:'keys',ids:[]})).revision===null)
  const stale=await session.previewSharedFolderDeletion(['folder-z'])
  const folders=createGrammarFolderManagement(raw)
  await folders.commit((await folders.rename('external-rename',gAfter.folderRevision,'folder-z','Changed elsewhere',1797900000100))!)
  let refused=false
  try{await session.commitSharedFolderDeletion(stale)}catch{refused=true}
  check('Concurrent folder change prevents stale deletion',refused&&(await grammar.read()).nodes.some(n=>n.id==='folder-z'&&n.name==='Changed elsewhere'))
  return {passed,failed}
}
