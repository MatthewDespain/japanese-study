import { createMemoryRepository } from '../../../../../../shared/storage/repository/tests/memoryRepository'
import { openIndexedDbRepository } from '../../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { canonicalJson } from '../../../../../../shared/storage/repository/indexeddb/requestDigest'
import type { MultiScopeStudyRepository } from '../../../../../../shared/storage/repository/contracts'
import { createSharedFolderRepository } from '../../../../../../shared/folders/repository/sharedFolderRepository'
import { initializeVocabularyAuthority } from '../../../live/vocabularyAuthority'
import { createSharedVocabularyRepository, readSharedFolderAuthority, SHARED_FOLDER_SCOPE } from '../../../live/sharedVocabularyRepository'
import { readVocabularyRecords, VOCABULARY_SCOPE, diffVocabularyRecords } from '../../../live/vocabularyRepositorySession'
import { exportRepositoryVocabularyBackup } from '../../../live/currentVocabularyBackup'
import { prepareVocabularyRestore, RESTORE_CONFIRMATION, restoreVocabularyBackup } from '../../../live/vocabularyRecovery'
import { fixtureBackup, migrationFixture } from '../../tests/migrationFixture'
import { prepareVocabularyMigration } from '../../vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../vocabularyMigration'
import { captureSharedFolderBackup, vocabularyAcademicFolders } from '../sharedFolderMigration'
import { activateSharedFolderRepository, convertSharedFolderBackupForRecovery, SHARED_FOLDER_CONFIRMATION } from '../sharedFolderActivation'
import { previewVocabularyReview } from '../../../../study/review/vocabularyReview'
import { createCard } from '../../../../flashcards/spacedRepetition'

type Repo=MultiScopeStudyRepository<VocabularyRepositoryRecords>
type Factory=()=>Promise<Repo>
const equality=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const page={kind:'page',filter:{kind:'all'},limit:50} as const
const now=1797900000000
export async function verifySharedFolderActivation(makeRepo:Factory=async()=>createMemoryRepository<VocabularyRepositoryRecords>()) {
  let passed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else {failures.push(label);console.error(label)}}
  const rejects=async(fn:()=>unknown)=>{try{await fn();return false}catch{return true}}
  async function setup(empty=false) {
    const fixture=migrationFixture()
    const folders=empty?{...fixture.folders,folders:[],memberships:[]}:fixture.folders
    const {values}=await fixtureBackup(fixture.vocabulary,folders)
    const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)}}
    const repo=await makeRepo()
    const old=(await initializeVocabularyAuthority(repo,storage,true,'full'))!
    return {repo,storage,values,old}
  }
  const {repo,storage,values,old}=await setup()
  const authorityBytes=[...values]
  const initial=await captureSharedFolderBackup(repo,100)
  check('No activation without confirmation',await rejects(()=>activateSharedFolderRepository(repo,initial,'')))
  check('No authority before explicit activation',await readSharedFolderAuthority(repo)===null)
  await old.run(()=>old.setVocabulary({...old.current().vocabulary,words:old.current().vocabulary.words.map(w=>({...w,meaning:'Edited before activation'}))}),Boolean)
  check('Stale source backup rejected',await rejects(()=>activateSharedFolderRepository(repo,initial,SHARED_FOLDER_CONFIRMATION)))
  const backup=await captureSharedFolderBackup(repo,200)
  const before=await readVocabularyRecords(repo)
  const result=await activateSharedFolderRepository(repo,backup,SHARED_FOLDER_CONFIRMATION)
  check('Activation report verifies exact record parity',result.activated&&result.recordParity&&result.foldersMoved===2)
  check('Authority stored in the same transaction',(await readSharedFolderAuthority(repo))?.marker.sourceDigest===backup.sha256)
  check('Private folders removed',(await repo.read(VOCABULARY_SCOPE,'folders',page)).records.length===0)
  check('Shared folder IDs and positions unchanged',equality((await repo.read(SHARED_FOLDER_SCOPE,'folders',page)).records,backup.records.folders))
  const adapter=createSharedVocabularyRepository(repo)
  const after=await readVocabularyRecords(adapter)
  check('Projected record parity',diffVocabularyRecords(before.records,after.records).length===0)
  check('Exact legacy view parity',equality(after.snapshot,before.snapshot))
  check('Authority and frozen legacy bytes unchanged',equality([...values],authorityBytes))
  check('Identical activation retry does not rewrite',(await activateSharedFolderRepository(repo,backup,SHARED_FOLDER_CONFIRMATION)).replayed)
  check('Other backup cannot overwrite active hierarchy',await rejects(()=>activateSharedFolderRepository(repo,initial,SHARED_FOLDER_CONFIRMATION)))
  check('Old session cannot save after activation',await rejects(()=>old.run(()=>old.setFolders({...old.current().folders,memberships:[]}),Boolean)))
  const session=(await initializeVocabularyAuthority(adapter,storage,false,'scoped',true))!
  check('Shared session preserves lazy history',session.current().vocabulary.cards.every(c=>!!c.historySummary&&c.history.length===0))
  const service=createSharedFolderRepository(repo,'local-user',vocabularyAcademicFolders)
  const newFolder={id:'new-shared',name:'New Folder',parentId:'root:custom',createdAt:400,updatedAt:400}
  await session.run(()=>session.setFolders({...session.current().folders,folders:[...session.current().folders.folders,newFolder]}),Boolean)
  check('Folder creation writes only shared scope',(await service.readHierarchy()).folders.some(f=>f.id===newFolder.id)&&(await repo.read(VOCABULARY_SCOPE,'folders',page)).records.length===0)
  const stale=(await initializeVocabularyAuthority(adapter,storage,false,'scoped',true))!
  await session.run(()=>session.setFolders({...session.current().folders,folders:session.current().folders.folders.map(f=>f.id===newFolder.id?{...f,name:'Renamed',parentId:'folder-z',updatedAt:500}:f)}),Boolean)
  check('Rename and move persist stable ID',(await service.readHierarchy()).folders.some(f=>f.id===newFolder.id&&f.name==='Renamed'&&f.parentId==='folder-z'))
  check('Folder revision invalidates stale session',await rejects(()=>stale.updateCardMetadata('card-z',{type:'flag',value:false})))
  const returning=(await initializeVocabularyAuthority(adapter,storage,false,'scoped',true))!
  const priorView=returning.current()
  await returning.refreshOnReturn()
  check('Unchanged revision reuses Vocabulary snapshot',returning.current()===priorView)
  const folderRevision=(await service.readHierarchy()).revision
  const external=await service.prepareCreate('other-module-folder','other-module','Other module',700)
  await repo.commit(external)
  await returning.refreshOnReturn()
  check('Returning to Vocabulary refreshes shared hierarchy',returning.current().folders.folders.some(f=>f.id==='other-module')&&equality(returning.current().vocabulary,priorView.vocabulary))
  await repo.commit({scope:SHARED_FOLDER_SCOPE,expectedRevision:(await service.readHierarchy()).revision,operationId:'remove-other-module-folder',mutations:[{store:'folders',kind:'delete',id:'other-module'}]})
  check('External hierarchy revisions advanced',folderRevision!==(await service.readHierarchy()).revision)
  await session.refreshOnReturn()
  await stale.refreshOnReturn()
  check('Refresh never clears an existing recovery lock',await rejects(()=>stale.updateCardMetadata('card-z',{type:'flag',value:false})))

  const newWord={...session.current().vocabulary.words[0],id:'new-word',japanese:'地理',furigana:'[ち][り]',meaning:'Geography'}
  const cards=[createCard(newWord.id,'english-recall'),createCard(newWord.id,'japanese-recall')]
  await session.run(()=>{
    const draft=session.current()
    session.setFolders({...draft.folders,memberships:[...draft.folders.memberships,{wordId:newWord.id,folderId:newFolder.id}]})
    return session.setVocabulary({...draft.vocabulary,words:[...draft.vocabulary.words,newWord],cards:[...draft.vocabulary.cards,...cards]})
  },Boolean)
  const added=await readVocabularyRecords(adapter)
  check('Atomic entry membership and cards',added.records.entries.length===2&&added.records.cards.length===4&&added.records.folderMemberships.length===3)
  check('Shared projection sees new membership',(await service.readModule('vocabulary')).effectiveFolderIds.get(newWord.id)?.includes(newFolder.id)===true)
  await session.updateCardMetadata('card-a',{type:'suspend',value:false})
  const undo=await session.review(previewVocabularyReview(session.current().vocabulary,'card-a',now),'good',now,'shared-review-event')
  check('Review transaction writes independent history',(await readVocabularyRecords(adapter)).records.reviewHistory.some(e=>e.id==='shared-review-event'))
  check('Lazy history read works after shared commit',(await session.readCardHistoryPage('card-a')).records.some(e=>e.id==='shared-review-event'))
  await session.undoReview(undo)
  check('Undo review preserves other history',(await readVocabularyRecords(adapter)).records.reviewHistory.length===before.records.reviewHistory.length)
  await session.run(()=>session.setFolders({...session.current().folders,folders:session.current().folders.folders.filter(f=>f.id!==newFolder.id),memberships:session.current().folders.memberships.filter(m=>m.folderId!==newFolder.id)}),Boolean)
  check('Folder delete preserves study entries and cards',(await readVocabularyRecords(adapter)).records.entries.length===2&&(await readVocabularyRecords(adapter)).records.cards.length===4)
  check('Folder delete removes only affected membership',!(await service.readModule('vocabulary')).memberships.some(m=>m.folderId===newFolder.id))
  const portable=await exportRepositoryVocabularyBackup(adapter)
  check('Current export includes shared hierarchy',(await prepareVocabularyMigration(portable.backup)).counts.folders===2)
  const recovery=await convertSharedFolderBackupForRecovery(backup)
  check('Converted backup contains original study data',equality((await prepareVocabularyMigration(recovery)).records, (await prepareVocabularyMigration((await fixtureBackup(before.snapshot.vocabulary,before.snapshot.folders)).backup)).records))
  await session.run(()=>session.setFolders({...session.current().folders,folders:session.current().folders.folders.map(f=>f.id==='folder-z'?{...f,name:'Changed before restore',updatedAt:600}:f)}),Boolean)
  const recoveryAdapter=createSharedVocabularyRepository(repo,true)
  const preview=await prepareVocabularyRestore(recoveryAdapter,storage,recovery)
  await restoreVocabularyBackup(recoveryAdapter,storage,recovery,preview,preview.safetyBackup,RESTORE_CONFIRMATION)
  check('F7 restore can restore shared hierarchy while other modules absent',equality((await readVocabularyRecords(adapter)).snapshot,before.snapshot))
  const fresh=(await initializeVocabularyAuthority(adapter,storage,false,'scoped',true))!
  check('Reopen uses shared folders',fresh.current().folders.folders.length===2)
  await repo.commit({scope:{collectionId:'local-user',feature:'grammar'},operationId:'synthetic-grammar',expectedRevision:null,mutations:[{store:'settings',kind:'insert',record:{id:'study',reviewDaysPresent:false}}]})
  const oldGraph=await readVocabularyRecords(adapter)
  check('Vocabulary-only deletion blocked after Grammar initialized',await rejects(()=>fresh.run(()=>fresh.setFolders({...fresh.current().folders,folders:fresh.current().folders.folders.filter(f=>f.id!=='folder-a'),memberships:fresh.current().folders.memberships.filter(m=>m.folderId!=='folder-a')}),Boolean)))
  check('Blocked deletion leaves all records intact',diffVocabularyRecords(oldGraph.records,(await readVocabularyRecords(adapter)).records).length===0)
  const newer=(await initializeVocabularyAuthority(adapter,storage,false,'scoped',true))!
  await newer.run(()=>newer.setVocabulary({...newer.current().vocabulary,words:newer.current().vocabulary.words.map(w=>({...w,meaning:'Newer study content'}))}),Boolean)
  check('Activation retry after later writes cannot overwrite',await rejects(()=>activateSharedFolderRepository(repo,backup,SHARED_FOLDER_CONFIRMATION))&&(await readVocabularyRecords(adapter)).snapshot.vocabulary.words[0].meaning==='Newer study content')
  const blockedPreview=await prepareVocabularyRestore(recoveryAdapter,storage,recovery)
  check('Cross-module restore guard prevents overwrite',await rejects(()=>restoreVocabularyBackup(recoveryAdapter,storage,recovery,blockedPreview,blockedPreview.safetyBackup,RESTORE_CONFIRMATION)))
  const revision=(await readVocabularyRecords(adapter)).revision
  const folderPlan={scope:VOCABULARY_SCOPE,expectedRevision:revision,operationId:'test-adapter-replay',mutations:[{store:'folders' as const,kind:'insert' as const,record:{id:'replay-folder',name:'Replay folder',parentId:'root:custom',position:999,createdAt:1,updatedAt:1}}]}
  const firstReceipt=await adapter.commit(folderPlan), secondReceipt=await adapter.commit(folderPlan)
  check('Adapter replay retains original composite receipt',secondReceipt.replayed&&firstReceipt.revision===secondReceipt.revision)
  check('Composite revision guards stale folder reads',await rejects(()=>adapter.read(VOCABULARY_SCOPE,'folders',page,revision)))

  const empty=await setup(true)
  const emptyBackup=await captureSharedFolderBackup(empty.repo,100)
  const emptyResult=await activateSharedFolderRepository(empty.repo,emptyBackup,SHARED_FOLDER_CONFIRMATION)
  check('Folderless migration still persists authority',emptyResult.foldersMoved===0&&!!await readSharedFolderAuthority(empty.repo))
  check('Folderless migrated view valid',(await readVocabularyRecords(createSharedVocabularyRepository(empty.repo))).records.folders.length===0)
  const failure=await setup()
  const failureBackup=await captureSharedFolderBackup(failure.repo,100)
  const interrupted:Repo={...failure.repo,async commitAcrossScopes(plan){await failure.repo.commitAcrossScopes(plan);throw new Error('Unknown outcome')}}
  check('Unknown outcome not blindly retried',await rejects(()=>activateSharedFolderRepository(interrupted,failureBackup,SHARED_FOLDER_CONFIRMATION)))
  check('Retry recognizes durable authority and exact data',(await activateSharedFolderRepository(failure.repo,failureBackup,SHARED_FOLDER_CONFIRMATION)).replayed)
  const conflict=await setup()
  const conflictBackup=await captureSharedFolderBackup(conflict.repo,100)
  const racing:Repo={...conflict.repo,async commitAcrossScopes(plan){
    await conflict.repo.commit({scope:{collectionId:'local-user',feature:'kanji'},expectedRevision:null,operationId:'race',mutations:[{store:'settings',kind:'insert',record:{id:'study',reviewDaysPresent:false}}]})
    return conflict.repo.commitAcrossScopes(plan)
  }}
  check('Concurrent target initialization aborts activation',await rejects(()=>activateSharedFolderRepository(racing,conflictBackup,SHARED_FOLDER_CONFIRMATION)))
  check('Failed activation retains private folders and no marker',(await conflict.repo.read(VOCABULARY_SCOPE,'folders',page)).records.length===2&&await readSharedFolderAuthority(conflict.repo)===null)
  return {passed,failed:failures.length,failures}
}
export function runSharedFolderActivationTests() {return verifySharedFolderActivation()}

/** Native contract + explicit version-only fence on another disposable database. */
export async function runNativeSharedFolderActivationTests() {
  const names:string[]=[]
  const opened:{close():void}[]=[]
  async function makeRepo(){
    const name='japanese-study-g2b4-native-test-'+crypto.randomUUID();names.push(name)
    const repo=await openIndexedDbRepository<VocabularyRepositoryRecords>({name});opened.push(repo);return repo
  }
  try {
    const contract=await verifySharedFolderActivation(makeRepo)
    const prior=await makeRepo()
    const name=names[names.length-1]
    const fixture=migrationFixture();const {values}=await fixtureBackup(fixture.vocabulary,fixture.folders)
    const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}}
    await initializeVocabularyAuthority(prior,storage,true,'full')
    const backup=await captureSharedFolderBackup(prior,100)
    const fenced=await openIndexedDbRepository<VocabularyRepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true});opened.push(fenced)
    let oldClosed=false
    try{await prior.read(VOCABULARY_SCOPE,'entries',page)}catch{oldClosed=true}
    const oldOpenBlocked=await new Promise<boolean>(resolve=>{
      const request=indexedDB.open(name,1)
      request.onsuccess=()=>{request.result.close();resolve(false)}
      request.onerror=()=>resolve(request.error?.name==='VersionError')
    })
    const preserved=(await captureSharedFolderBackup(fenced,100)).sha256===backup.sha256
    await activateSharedFolderRepository(fenced,backup,SHARED_FOLDER_CONFIRMATION)
    fenced.close()
    const reopened=await openIndexedDbRepository<VocabularyRepositoryRecords>({name,existingOnly:true});opened.push(reopened)
    const view=await readVocabularyRecords(createSharedVocabularyRepository(reopened))
    const extra=[
      ['Fence upgrades version without data changes',fenced.databaseVersion===2&&preserved],
      ['Version fence closes existing v1 client',oldClosed],
      ['Version fence rejects reopened v1 client',oldOpenBlocked],
      ['New client reopens v2 shared projection',reopened.databaseVersion===2&&diffVocabularyRecords(backup.records,view.records).length===0]
    ] as const
    return {passed:contract.passed+extra.filter(([,ok])=>ok).length,failed:contract.failed+extra.filter(([,ok])=>!ok).length,failures:[...contract.failures,...extra.filter(([,ok])=>!ok).map(([label])=>label)]}
  } finally {
    for(const repo of opened)repo.close()
    for(const name of names)await new Promise<void>((resolve,reject)=>{
      const req=indexedDB.deleteDatabase(name)
      req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Native activation test cleanup blocked'))
    })
  }
}
