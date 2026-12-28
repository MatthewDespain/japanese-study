import { captureActiveCollectionAuthority } from './collectionAuthority'
import { exportVocabularyLegacyBackup, VOCABULARY_BACKUP_KEYS } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { VOCABULARY_AUTHORITY_KEY } from '../../features/vocabulary/storage/live/authorityKey'
import { connectKanjiRepository } from '../../features/kanji/storage/openKanjiRepository'
import type { KanjiRepositoryRecords } from '../../features/kanji/storage/kanjiRecords'
import { seedKanjiFolderFixture } from '../../features/kanji/storage/tests/kanjiRepositoryTests'
import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import { openIndexedDbRepository } from '../../shared/storage/repository/indexeddb/indexedDbRepository'
import { createSharedFolderRepository } from '../../shared/folders/repository/sharedFolderRepository'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../shared/folders/types'
import { membershipRecordId } from '../../shared/storage/repository/validation'
import { canonicalJson } from '../../shared/storage/repository/indexeddb/requestDigest'
import type { MultiScopeStudyRepository } from '../../shared/storage/repository/contracts'

type Repo=MultiScopeStudyRepository<KanjiRepositoryRecords>&{databaseVersion:number;close():void}
const scope=(feature:string)=>({collectionId:'local-user',feature})
const all={kind:'page',filter:{kind:'all'},limit:100} as const
const now=1798000000000
const input={character:'山',meaning:'Mountain',onyomi:['サン'],kunyomi:['やま']}
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
async function verify(makeRepo:()=>Promise<Repo>) {
  let passed=0;const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else failures.push(name)}
  const rejects=async(fn:()=>unknown)=>{try{await fn();return false}catch{return true}}
  const values=new Map<string,string>()
  const storage={getItem:(key:string)=>values.get(key)??null}
  const setMarker=(marker:unknown)=>values.set(VOCABULARY_AUTHORITY_KEY,JSON.stringify(marker))
  check('Missing collection authority refused',await rejects(()=>captureActiveCollectionAuthority(storage)))
  const legacy=await exportVocabularyLegacyBackup(storage,now)
  const marker={version:1,state:'active',createdAt:now,digest:legacy.sha256}
  setMarker({...marker,state:'pending'})
  check('Pending collection authority refused',await rejects(()=>captureActiveCollectionAuthority(storage)))
  setMarker({...marker,state:'restoring',restoreDigest:'a'.repeat(64)})
  check('Restoring collection authority refused',await rejects(()=>captureActiveCollectionAuthority(storage)))
  setMarker({...marker,digest:'a'.repeat(64)})
  check('Retained checksum mismatch refused',await rejects(()=>captureActiveCollectionAuthority(storage)))
  setMarker(marker)
  const assert=await captureActiveCollectionAuthority(storage)
  let locks=0
  const authority={assert,exclusive:async<T>(fn:()=>Promise<T>)=>{locks++;return fn()}}
  const unfenced=await makeRepo()
  let closed=0
  const port=(repo:Repo,version=repo.databaseVersion):Repo=>({
    databaseVersion:version,read:(...a)=>repo.read(...a),commit:r=>repo.commit(r),commitAcrossScopes:r=>repo.commitAcrossScopes(r),close:()=>{closed++}
  })
  check('Unfenced database refused and connection released',await rejects(()=>connectKanjiRepository(port(unfenced,1),authority))&&closed===1)
  check('Missing shared folder authority refused and connection released',await rejects(()=>connectKanjiRepository(port(unfenced),authority))&&closed===2)
  await seedKanjiFolderFixture(unfenced)
  const live=await connectKanjiRepository(port(unfenced),authority)
  const {service,folderManagement,snapshot}=live
  check('Opening is read-only and leaves Kanji uninitialized',snapshot.kanjiRevision===null&&locks===0&&(await unfenced.read(scope('kanji'),'settings',all)).revision===null)
  const create=await folderManagement.create('new',snapshot.folderRevision,'nested','Nested',CUSTOM_CONTENT_FOLDER_ID,now)
  await folderManagement.commit(create!)
  const state=await service.read()
  check('Shared folder creation does not initialize Kanji',state.kanjiRevision===null&&state.nodes.some(n=>n.id==='nested')&&locks===1)
  check('Stale folder revision refused',await rejects(()=>folderManagement.rename('stale',snapshot.folderRevision,'nested','Stale',now)))
  const renamed=await folderManagement.rename('rename',state.folderRevision,'nested','Renamed',now+1)
  await folderManagement.commit(renamed!)
  const afterRename=await service.read()
  check('Shared folder rename visible to other modules',afterRename.nodes.some(n=>n.id==='nested'&&n.name==='Renamed')&&(await createSharedFolderRepository(unfenced,'local-user',()=>[]).readHierarchy()).nodes.some(n=>n.name==='Renamed'))
  const moved=await folderManagement.move('move',afterRename.folderRevision,['nested'],'shared-custom',now+2)
  await folderManagement.commit(moved!)
  const ready=await service.read()
  check('Shared folder move visible',ready.nodes.find(n=>n.id==='nested')?.parentId==='shared-custom')
  const lessons=ready.nodes.filter(n=>n.type==='lesson').slice(0,2).map(n=>n.id)
  const insert=await service.prepareCreate('first',ready,[{id:'one',input,folderIds:[lessons[0],'nested','shared-custom']}],now+3)
  const beforeGuard=await service.read()
  values.set(VOCABULARY_BACKUP_KEYS[0],'changed')
  check('Retained legacy changes block reads and writes',await rejects(()=>service.read())&&await rejects(()=>service.commit(insert))&&(await unfenced.read(scope('kanji'),'settings',all)).revision===null)
  values.delete(VOCABULARY_BACKUP_KEYS[0])
  setMarker({...marker,state:'pending'})
  check('Authority change blocks prepared hierarchy write',await rejects(()=>folderManagement.commit(moved!)))
  setMarker(marker)
  await service.commit(insert)
  const inserted=await service.read()
  check('First content commit creates two independent cards and settings',beforeGuard.kanjiRevision===null&&inserted.entries.length===1&&inserted.cards.length===2&&inserted.settings?.kanjiVersion===1)
  check('Single academic and multiple custom assignments retained',eq(inserted.effectiveFolderIds.get('one'),[lessons[0],'nested','shared-custom']))
  const shared=createSharedFolderRepository(unfenced,'local-user',()=>[])
  check('Generic folder membership path rejects two lessons',await rejects(()=>shared.prepareMemberships('two','kanji',[{entryId:'one',folderIds:lessons}])))
  for(const feature of ['grammar','vocabulary'])await unfenced.commit({scope:scope(feature),operationId:'foreign',expectedRevision:null,mutations:[
    {store:'entries',kind:'insert',record:{...input,id:'one',createdAt:1,updatedAt:1,position:0}},
    {store:'folderMemberships',kind:'insert',record:{id:membershipRecordId('one','nested'),entryId:'one',folderId:'nested',position:0}}
  ]})
  const beforeForeign=await Promise.all(['grammar','vocabulary'].map(f=>unfenced.read(scope(f),'entries',all)))
  const preview=await folderManagement.previewDelete('delete',inserted.folderRevision,['shared-custom'])
  check('Deletion impact counts each module once including descendants',eq(preview.affectedEntries,{kanji:1,grammar:1,vocabulary:1})&&preview.folderIds.length===2)
  const prepared=await service.prepareEdit('stale-edit',inserted,{id:'one',input:{...input,meaning:'Peak'},folderIds:['nested']},now+4)
  await folderManagement.commit(preview.request)
  const deleted=await service.read()
  check('Shared delete preserves Kanji entry, cards and academic assignment',eq(deleted.entries,inserted.entries)&&eq(deleted.cards,inserted.cards)&&eq(deleted.effectiveFolderIds.get('one'),[lessons[0]]))
  const afterForeign=await Promise.all(['grammar','vocabulary'].map(f=>unfenced.read(scope(f),'entries',all)))
  check('Shared delete removes foreign memberships, never foreign entries',beforeForeign.every((v,i)=>eq(v.records,afterForeign[i].records))&&(await Promise.all(['grammar','vocabulary'].map(async f=>(await unfenced.read(scope(f),'folderMemberships',all)).records.length))).every(n=>n===0))
  check('Pre-deletion Kanji plan conflicts',await rejects(()=>service.commit(prepared!)))
  live.close()
  check('Closed connection releases once and rejects further reads',closed===3&&await rejects(()=>service.read()))
  live.close()
  check('Close is idempotent',closed===3)
  return {passed,failed:failures.length,failures}
}
export const runKanjiActivationTests=()=>verify(async()=>({...createMemoryRepository<KanjiRepositoryRecords>(),databaseVersion:2,close:()=>{}}))

export async function runNativeKanjiActivationTests(){
  const names:string[]=[]
  const opened:Repo[]=[]
  try{
    return await verify(async()=>{
      const name='japanese-study-k2b3-activation-'+crypto.randomUUID()
      names.push(name)
      const initial=await openIndexedDbRepository<KanjiRepositoryRecords>({name})
      initial.close()
      const repo=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true})
      opened.push(repo)
      return repo
    })
  }finally{
    for(const repo of opened)repo.close()
    for(const name of names)await new Promise<void>((resolve,reject)=>{
      const request=indexedDB.deleteDatabase(name)
      request.onsuccess=()=>resolve();request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('Kanji activation test cleanup blocked.'))
    })
  }
}
