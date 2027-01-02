import { renderToStaticMarkup } from 'react-dom/server'
import LocalProfileProvider from '../../shared/profile/context/LocalProfileProvider'
import { useActiveProfile } from '../../shared/profile/context/activeProfileContext'
import { LOCAL_PROFILE, LOCAL_COLLECTION_ID, requireLocalProfile } from '../../shared/profile/domain/localProfile'
import type { ActiveProfile } from '../../shared/profile/domain/profileTypes'
import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import { REPOSITORY_STORES } from '../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation } from '../../shared/storage/repository/contracts'
import { canonicalJson } from '../../shared/storage/repository/indexeddb/requestDigest'
import { createModuleFolderManagement } from '../../shared/folders/repository/moduleFolderManagement'
import { readSharedFolderAuthority } from '../../shared/folders/repository/sharedFolderAuthority'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { createSharedVocabularyRepository } from '../../features/vocabulary/storage/live/sharedVocabularyRepository'
import { readVocabularyRecords, VocabularyRepositorySession, vocabularyScope, VOCABULARY_SCOPE } from '../../features/vocabulary/storage/live/vocabularyRepositorySession'
import { readScopedVocabulary } from '../../features/vocabulary/storage/live/vocabularyScopedHydration'
import { openVocabularySession, assertVocabularyOnlyFolderDeletion } from '../../features/vocabulary/storage/live/vocabularyAuthority'
import { createGrammarRepository } from '../../features/grammar/storage/grammarRepository'
import type { GrammarRepositoryRecords } from '../../features/grammar/storage/grammarRecords'
import { createKanjiRepository } from '../../features/kanji/storage/kanjiRepository'
import type { KanjiRepositoryRecords } from '../../features/kanji/storage/kanjiRecords'
import { openGrammarRepository } from '../../features/grammar/storage/openGrammarRepository'
import { openLiveKanjiRepository } from './openLiveKanjiRepository'
import { captureActiveCollectionAuthority } from './collectionAuthority'

export async function runProfileIsolationTests(){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rejects=async(fn:()=>unknown,fragment?:string)=>{try{await fn();return false}catch(e){return !fragment||String(e).includes(fragment)}}
  const account:ActiveProfile={userId:'user-a',collectionId:'collection-a',mode:'authenticated'}
  const foreignLocal:ActiveProfile={userId:'other',collectionId:'other',mode:'local'}
  function Probe(){const p=useActiveProfile();return <span>{p.userId}/{p.collectionId}/{p.mode}</span>}
  check('Provider exposes original local identity',renderToStaticMarkup(<LocalProfileProvider><Probe/></LocalProfileProvider>).includes('local-user/local-user/local'))
  check('Local singleton stable and immutable',Object.isFrozen(LOCAL_PROFILE)&&requireLocalProfile({...LOCAL_PROFILE})===LOCAL_PROFILE)
  check('Missing provider fails closed',await rejects(()=>renderToStaticMarkup(<Probe/>),'provider'))
  check('Hosted profile refused by legacy guard',await rejects(()=>requireLocalProfile(account),'local profile'))
  check('Foreign local identity refused',await rejects(()=>requireLocalProfile(foreignLocal),'local profile'))
  check('Identity mode alone is not enough to access legacy collection',await rejects(()=>requireLocalProfile({...LOCAL_PROFILE,mode:'authenticated'}),'local profile'))
  check('Legacy vocabulary scope unchanged',eq(VOCABULARY_SCOPE,{collectionId:'local-user',feature:'vocabulary'})&&Object.isFrozen(VOCABULARY_SCOPE))
  check('Live Vocabulary rejects hosted profile before browser access',await rejects(()=>openVocabularySession(false,account),'local profile'))
  check('Vocabulary deletion preflight rejects foreign profile',await rejects(()=>assertVocabularyOnlyFolderDeletion(account),'local profile'))
  check('Live Grammar rejects hosted profile before browser access',await rejects(()=>openGrammarRepository(account),'local profile'))
  check('Live Kanji rejects hosted profile before browser access',await rejects(()=>openLiveKanjiRepository(account),'local profile'))
  check('Legacy collection authority refuses hosted profile before reading storage',await rejects(()=>captureActiveCollectionAuthority({getItem:()=>{throw new Error('storage read')}},account),'local profile'))

  const raw=createMemoryRepository<RepositoryRecords>()
  const a=account.collectionId,b='collection-b'
  const vocabRaw=raw as MultiScopeStudyRepository<VocabularyRepositoryRecords>
  const grammarRaw=raw as MultiScopeStudyRepository<GrammarRepositoryRecords>
  const kanjiRaw=raw as MultiScopeStudyRepository<KanjiRepositoryRecords>
  for(const collectionId of [a,b]){
    const fixture=migrationFixture()
    fixture.vocabulary.words[0].meaning=collectionId===a?'Collection A meaning':'Collection B meaning'
    const records=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
    const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:'a'.repeat(64)}
    await raw.commit({scope:{collectionId,feature:'folders'},expectedRevision:null,operationId:'seed-folders',
      mutations:[{store:'settings',kind:'insert',record:marker},...records.folders.map(record=>({store:'folders',kind:'insert',record}) as const)]})
    await raw.commit({scope:{collectionId,feature:'vocabulary'},expectedRevision:null,operationId:'seed-vocab',
      mutations:REPOSITORY_STORES.filter(s=>s!=='folders').flatMap(store=>records[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
  }
  const av=createSharedVocabularyRepository(vocabRaw,false,a),bv=createSharedVocabularyRepository(vocabRaw,false,b)
  const as=vocabularyScope(a),bs=vocabularyScope(b)
  const av0=await readVocabularyRecords(av,as),bv0=await readVocabularyRecords(bv,bs)
  check('Identical Vocabulary entry IDs resolve to correct collection',av0.records.entries[0].id===bv0.records.entries[0].id&&av0.snapshot.vocabulary.words[0].meaning==='Collection A meaning'&&bv0.snapshot.vocabulary.words[0].meaning==='Collection B meaning')
  check('Adapter refuses another collection read',await rejects(()=>av.read(bs,'entries',{kind:'page',filter:{kind:'all'},limit:1}),'Vocabulary-only'))
  check('Adapter refuses another collection write',await rejects(()=>av.commit({scope:bs,expectedRevision:bv0.revision,operationId:'foreign',mutations:[]}),'Vocabulary-only'))
  const scoped=await readScopedVocabulary(av,as)
  check('Scoped history hydration uses bound collection',scoped.snapshot.vocabulary.words[0].meaning==='Collection A meaning'&&scoped.metrics.historyRows===av0.records.reviewHistory.length)
  const session=new VocabularyRepositorySession(av,scoped.revision,scoped.snapshot,scoped.records,()=>{},true,readScopedVocabulary,vocabRaw,a)
  check('History query is scoped to matching card IDs',(await session.readCardHistoryPage('card-z')).records.length===2)
  check('Scoped daily limits commit succeeds',await session.setDailyLimits({newCards:3,reviewCards:5}))
  const av1=await readVocabularyRecords(av,as),bv1=await readVocabularyRecords(bv,bs)
  check('Only selected collection limits updated',av1.snapshot.vocabulary.dailyLimits?.newCards===3&&bv1.snapshot.vocabulary.dailyLimits?.newCards===10)
  check('Other collection revision and records untouched',bv1.revision===bv0.revision&&eq(bv1.records,bv0.records))
  const grammarA=createGrammarRepository(grammarRaw,a),grammarB=createGrammarRepository(grammarRaw,b)
  const kanjiA=createKanjiRepository(kanjiRaw,a),kanjiB=createKanjiRepository(kanjiRaw,b)
  const now=1797900000000
  const gplanA=await grammarA.prepareCreate('same-operation',await grammarA.read(),[{id:'same',input:{grammar:'〜ても',meaning:'Even if',formations:[],examples:[]},folderIds:['folder-a']}],now)
  const gplanB=await grammarB.prepareCreate('same-operation',await grammarB.read(),[{id:'same',input:{grammar:'〜ても',meaning:'Even though',formations:[],examples:[]},folderIds:['folder-a']}],now)
  check('Grammar rejects foreign transaction',await rejects(()=>grammarA.commit(gplanB)))
  await grammarA.commit(gplanA);await grammarB.commit(gplanB)
  check('Grammar entry and operation IDs are independent',(await grammarA.read()).entries[0].meaning==='Even if'&&(await grammarB.read()).entries[0].meaning==='Even though')
  const kplanA=await kanjiA.prepareCreate('same-operation',await kanjiA.read(),[{id:'same',input:{character:'父',meaning:'Father',onyomi:['フ'],kunyomi:['ちち']},folderIds:['folder-a']}],now)
  const kplanB=await kanjiB.prepareCreate('same-operation',await kanjiB.read(),[{id:'same',input:{character:'父',meaning:'Dad',onyomi:['フ'],kunyomi:['ちち']},folderIds:['folder-a']}],now)
  check('Kanji rejects foreign transaction',await rejects(()=>kanjiB.commit(kplanA)))
  await kanjiA.commit(kplanA);await kanjiB.commit(kplanB)
  check('Kanji entry and operation IDs are independent',(await kanjiA.read()).entries[0].meaning==='Father'&&(await kanjiB.read()).entries[0].meaning==='Dad')
  check('Each collection owns its own recall cards',(await grammarA.read()).cards.length===2&&(await grammarB.read()).cards.length===2&&(await kanjiA.read()).cards.length===2&&(await kanjiB.read()).cards.length===2)
  const fA=createModuleFolderManagement(raw,'grammar',a),fB=createModuleFolderManagement(raw,'grammar',b)
  const ar=(await grammarA.read()).folderRevision,br=(await grammarB.read()).folderRevision
  const plan=await fA.rename('rename',ar,'folder-a','Renamed A',now)
  check('Foreign folder command refused',!!plan&&await rejects(()=>fB.commit(plan)))
  await fA.commit(plan!)
  check('Shared folder rename visible across modules in same collection',(await grammarA.read()).nodes.some(n=>n.id==='folder-a'&&n.name==='Renamed A')&&(await kanjiA.read()).nodes.some(n=>n.id==='folder-a'&&n.name==='Renamed A'))
  check('Same folder ID in another collection unchanged',(await grammarB.read()).nodes.some(n=>n.id==='folder-a'&&n.name==='Nested')&&(await grammarB.read()).folderRevision===br)
  await session.refreshOnReturn()
  check('Vocabulary session refresh retains its own scope',session.current().folders.folders.some(f=>f.id==='folder-a'&&f.name==='Renamed A'))
  const foreignPreview=await fB.previewDelete('delete-b',br,['folder-a'])
  check('Scoped Vocabulary refuses foreign deletion preview',await rejects(()=>session.commitSharedFolderDeletion(foreignPreview as never)))
  const preview=await session.previewSharedFolderDeletion(['folder-a'])
  check('Scoped cross-module deletion references own collection',preview.request.collectionId===a&&preview.affectedEntries.grammar===1&&preview.affectedEntries.kanji===1)
  await session.commitSharedFolderDeletion(preview)
  check('Deletion remains confined to target profile',(await grammarA.read()).nodes.every(n=>n.id!=='folder-a')&&(await kanjiA.read()).entries.length===1&&(await grammarB.read()).nodes.some(n=>n.id==='folder-a'))
  check('Other Vocabulary records remain intact after shared delete',eq((await readVocabularyRecords(bv,bs)).records,bv0.records))
  check('Local collection never initialized by independent scope operations',await readSharedFolderAuthority(raw,LOCAL_COLLECTION_ID)===null)
  return {passed,failed}
}
