import { RepositoryError } from '../../../storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryErrorCode, RepositoryRecords, RepositoryMutation, FolderRecord } from '../../../storage/repository/contracts'
import { createMemoryRepository } from '../../../storage/repository/tests/memoryRepository'
import { membershipRecordId } from '../../../storage/repository/validation'
import { CUSTOM_CONTENT_FOLDER_ID, USF_FOLDER_ID } from '../../types'
import { createBuiltInFolders, getFolderPath } from '../../tree'
import { createSharedFolderRepository } from '../sharedFolderRepository'
import { validateSharedFolderTree } from '../sharedFolderDomain'
import type { FolderModule } from '../sharedFolderDomain'

/** Run against either a memory adapter or the native repository in an isolated database. */
export async function verifySharedFolderRepository(repo: MultiScopeStudyRepository<RepositoryRecords>) {
  let passed=0,failed=0
  function check(label:string,condition:boolean) {if(condition)passed++;else{failed++;console.error(label)}}
  async function rejects(action:()=>Promise<unknown>,code:RepositoryErrorCode) {
    try{await action();return false}catch(e){return e instanceof RepositoryError&&e.code===code}
  }
  const collectionId='shared-folder-contract'
  const scope=(feature:string)=>({collectionId,feature})
  const lesson=createBuiltInFolders().find(n=>n.type==='lesson')!.id
  const academic=(e:{id:string})=>e.id==='academic'?[lesson]:[]
  const service=createSharedFolderRepository(repo,collectionId,academic)
  const keys=(...ids:string[])=>({kind:'keys' as const,ids})
  const read=async(module:FolderModule)=>service.readModule(module)
  const rev=async(feature:string)=>(await repo.read(scope(feature),'settings',keys())).revision
  const seed=async(feature:FolderModule,ids:string[])=>repo.commit({scope:scope(feature),operationId:'seed',expectedRevision:null,mutations:ids.flatMap((id,position):RepositoryMutation<RepositoryRecords>[]=>[
    {store:'entries',kind:'insert',record:{id,position}},
    {store:'cards',kind:'insert',record:{id:id+'-card',entryId:id,position,dueAt:100}},
    {store:'reviewHistory',kind:'insert',record:{id:id+'-event',cardId:id+'-card',timestamp:1,sequence:0,rating:'good',mode:'scheduled',intervalBefore:0,intervalAfter:1440}}
  ])})
  const empty=await service.readHierarchy()
  check('Built-ins exist without persistence', empty.revision===null && empty.nodes.some(n=>n.id===lesson) && empty.folders.length===0)
  check('Unknown module rejected', await rejects(()=>service.readModule('unknown' as FolderModule),'invalid-request'))
  await repo.commit(await service.prepareCreate('create-travel','travel',' Travel ',10))
  const h1=await service.readHierarchy()
  check('One canonical custom folder stored', h1.folders.length===1 && h1.folders[0].name==='Travel' && h1.folders[0].parentId===CUSTOM_CONTENT_FOLDER_ID)
  check('Duplicate sibling normalized',await rejects(()=>service.prepareCreate('duplicate','other','ＴＲＡＶＥＬ',11),'invalid-request'))
  check('Built-in ID immutable',await rejects(()=>service.prepareCreate('bad',lesson,'Other',11),'invalid-request'))
  check('Invalid parent rejected',await rejects(()=>service.prepareCreate('bad','x','X',11,'missing'),'invalid-request'))
  check('Blank name rejected',await rejects(()=>service.prepareCreate('bad','x',' ',11),'invalid-request'))
  check('Invalid timestamp rejected',await rejects(()=>service.prepareCreate('bad','x','Name',-1),'invalid-request'))
  await repo.commit(await service.prepareCreate('child','child','Signs',11,'travel'))
  await repo.commit(await service.prepareCreate('academic-folder','academic-folder','Travel',12,lesson))
  check('Same name under another parent allowed', (await service.readHierarchy()).folders.length===3)
  await seed('vocabulary',['same','academic','loose'])
  await seed('grammar',['same','grammar-only'])
  await seed('kanji',['same'])
  const before=await read('vocabulary')
  check('All modules share identical nodes',(await read('grammar')).nodes.map(n=>n.id).join()===before.nodes.map(n=>n.id).join()&&(await read('kanji')).nodes.map(n=>n.id).join()===before.nodes.map(n=>n.id).join())
  check('Unassigned defaults to Custom Content', before.effectiveFolderIds.get('same')?.[0]===CUSTOM_CONTENT_FOLDER_ID)
  check('Vocabulary implicit lesson retained',before.effectiveFolderIds.get('academic')?.[0]===lesson)
  const assignment=await service.prepareMemberships('assign-v','vocabulary',[{entryId:'same',folderIds:['travel','child']},{entryId:'academic',folderIds:['child']}])
  check('Folder scope is a read-only guard',assignment?.participants[0].mutations.length===0 && assignment.participants[1].mutations.length===3)
  const folderRevision=await rev('folders')
  await repo.commitAcrossScopes(assignment!)
  check('Membership write does not advance folder revision',await rev('folders')===folderRevision)
  check('Same entry in other modules unaffected',(await read('grammar')).effectiveFolderIds.get('same')?.[0]===CUSTOM_CONTENT_FOLDER_ID&&(await read('kanji')).effectiveFolderIds.get('same')?.[0]===CUSTOM_CONTENT_FOLDER_ID)
  const v=await read('vocabulary')
  check('Implicit academic plus custom assignment',v.effectiveFolderIds.get('academic')?.includes(lesson)===true&&v.effectiveFolderIds.get('academic')?.includes('child')===true)
  check('Folder counts deduplicate overlapping assignments',v.counts.get('travel')===2 && v.counts.get('child')===2)
  check('Grammar counts exclude Vocabulary', (await read('grammar')).counts.get('travel')===0)
  check('Membership no-op plan',await service.prepareMemberships('noop','vocabulary',[{entryId:'same',folderIds:['travel','child']}])===null)
  check('Unknown entry rejected',await rejects(()=>service.prepareMemberships('bad','grammar',[{entryId:'missing',folderIds:['travel']}]),'invalid-request'))
  check('Unknown folder rejected',await rejects(()=>service.prepareMemberships('bad','grammar',[{entryId:'same',folderIds:['missing']}]),'invalid-request'))
  check('Duplicate destination rejected',await rejects(()=>service.prepareMemberships('bad','grammar',[{entryId:'same',folderIds:['travel','travel']}]),'invalid-request'))
  check('Repeated update rejected',await rejects(()=>service.prepareMemberships('bad','grammar',[{entryId:'same',folderIds:[]},{entryId:'same',folderIds:[]}]),'invalid-request'))
  check('Vocabulary explicit USF membership rejected',await rejects(()=>service.prepareMemberships('bad','vocabulary',[{entryId:'same',folderIds:[lesson]}]),'invalid-request'))
  check('Root not explicit destination',await rejects(()=>service.prepareMemberships('bad','grammar',[{entryId:'same',folderIds:[USF_FOLDER_ID]}]),'invalid-request'))
  await repo.commitAcrossScopes((await service.prepareMemberships('assign-g','grammar',[{entryId:'same',folderIds:['child',lesson]},{entryId:'grammar-only',folderIds:['travel']}]))!)
  await repo.commitAcrossScopes((await service.prepareMemberships('assign-k','kanji',[{entryId:'same',folderIds:['child']}]))!)
  check('Grammar supports explicit academic and custom assignment',(await read('grammar')).effectiveFolderIds.get('same')?.includes(lesson)===true)
  check('Module-specific counts', (await read('grammar')).counts.get('travel')===2&&(await read('kanji')).counts.get('travel')===1)
  check('Built-in rename refused',await rejects(()=>service.prepareRename('bad',lesson,'New',20),'invalid-request'))
  check('No-op rename',await service.prepareRename('noop','travel','Travel',20)===null)
  const stale=await service.prepareMemberships('stale','kanji',[{entryId:'same',folderIds:['travel']}])
  const moduleRev=await rev('grammar')
  await repo.commit((await service.prepareRename('rename','travel','Journey',20))!)
  check('Rename visible from every module',(await read('vocabulary')).nodes.find(n=>n.id==='travel')?.name==='Journey'&&(await read('grammar')).nodes.find(n=>n.id==='travel')?.name==='Journey'&&(await read('kanji')).nodes.find(n=>n.id==='travel')?.name==='Journey')
  check('Rename leaves study revision untouched',await rev('grammar')===moduleRev)
  check('Old membership plan conflicts after rename',await rejects(()=>repo.commitAcrossScopes(stale!),'conflict'))
  check('Cycle move refused',await rejects(()=>service.prepareMove('bad',['travel'],'child',21),'invalid-request'))
  check('Built-in move refused',await rejects(()=>service.prepareMove('bad',[lesson],'travel',21),'invalid-request'))
  check('No-op move',await service.prepareMove('noop',['child'],'travel',21)===null)
  const move=await service.prepareMove('move',['travel','child'],'academic-folder',21)
  check('Nested selection moves only topmost folder',move?.mutations.length===1)
  await repo.commit(move!)
  check('Move reflected in shared path',getFolderPath([...(await read('kanji')).nodes],'child').endsWith('Travel / Journey / Signs'))
  check('Memberships preserved after move',(await read('vocabulary')).memberships.length===3)
  check('Built-in deletion refused',await rejects(()=>service.prepareDelete('bad',[USF_FOLDER_ID]),'invalid-request'))
  const preview=await service.prepareDelete('delete',['travel','child'])
  check('Preview counts unique affected entries by module',preview.affectedEntries.vocabulary===2&&preview.affectedEntries.grammar===2&&preview.affectedEntries.kanji===1)
  check('Preview includes subtree once',preview.folderIds.length===2&&preview.folderIds.includes('child'))
  check('Preview does not mutate',(await service.readHierarchy()).folders.length===3)
  check('Deletion targets only folders and memberships',preview.request.participants.every(p=>p.mutations.every(m=>m.store==='folders'||m.store==='folderMemberships')))
  // A session can alter membership state after preview; must re-confirm.
  await repo.commitAcrossScopes((await service.prepareMemberships('remove-k','kanji',[{entryId:'same',folderIds:[]}]))!)
  check('Stale deletion rejected after membership change',await rejects(()=>repo.commitAcrossScopes(preview.request),'conflict'))
  const current=await service.prepareDelete('delete-fresh',['travel'])
  check('Updated preview reflects new counts', current.affectedEntries.kanji===0)
  const kanjiRevision=await rev('kanji')
  await repo.commitAcrossScopes(current.request)
  check('Deleted hierarchy absent across modules',(await service.readHierarchy()).folders.map(f=>f.id).join()==='academic-folder'&&!(await read('grammar')).nodes.some(n=>n.id==='travel'))
  check('Guard-only module revision retained on deletion',await rev('kanji')===kanjiRevision)
  const vf=await read('vocabulary'),gf=await read('grammar')
  check('Vocabulary academic assignment preserved',vf.effectiveFolderIds.get('academic')?.[0]===lesson)
  check('Grammar academic membership preserved',gf.effectiveFolderIds.get('same')?.[0]===lesson)
  check('Formerly unassigned entries fallback to Custom Content',vf.effectiveFolderIds.get('same')?.[0]===CUSTOM_CONTENT_FOLDER_ID&&gf.effectiveFolderIds.get('grammar-only')?.[0]===CUSTOM_CONTENT_FOLDER_ID)
  check('Entry count unchanged',vf.entries.length===3&&gf.entries.length===2&&(await read('kanji')).entries.length===1)
  check('Cards and histories unchanged', (await repo.read(scope('vocabulary'),'cards',keys('same-card'))).records[0]?.dueAt===100&&(await repo.read(scope('grammar'),'reviewHistory',keys('same-event'))).records[0]?.intervalAfter===1440)
  check('Deletion replay safe',(await repo.commitAcrossScopes(current.request)).replayed)
  // Strict topology and persisted reference validation, not silent repair.
  const record=(id:string,parentId:string,position:number,name=id):FolderRecord=>({id,parentId,position,name,createdAt:0,updatedAt:0})
  check('Orphan folder rejected',await rejects(async()=>validateSharedFolderTree([record('x','missing',0)]),'corrupt'))
  check('Cycle rejected',await rejects(async()=>validateSharedFolderTree([record('x','y',0),record('y','x',1)]),'corrupt'))
  check('Duplicate sibling rejected',await rejects(async()=>validateSharedFolderTree([record('x',CUSTOM_CONTENT_FOLDER_ID,0,'a'),record('y',CUSTOM_CONTENT_FOLDER_ID,1,'Ａ')]),'corrupt'))
  check('Duplicate stable position rejected',await rejects(async()=>validateSharedFolderTree([record('x',CUSTOM_CONTENT_FOLDER_ID,0),record('y',CUSTOM_CONTENT_FOLDER_ID,0)]),'corrupt'))
  await repo.commit({scope:scope('grammar'),operationId:'orphan',expectedRevision:await rev('grammar'),mutations:[{store:'folderMemberships',kind:'insert',record:{id:membershipRecordId('missing',lesson),entryId:'missing',folderId:lesson,position:100}}]})
  check('Orphan membership fails closed',await rejects(()=>read('grammar'),'corrupt'))
  await repo.commit({scope:scope('vocabulary'),operationId:'old-private',expectedRevision:await rev('vocabulary'),mutations:[{store:'folders',kind:'insert',record:record('old',CUSTOM_CONTENT_FOLDER_ID,0)}]})
  check('Legacy private folders blocked',await rejects(()=>read('vocabulary'),'corrupt'))
  // Another collection and uninitialized modules remain isolated.
  const other=createSharedFolderRepository(repo,'shared-folder-other',academic)
  check('Other collection does not share custom data',(await other.readHierarchy()).folders.length===0)
  await repo.commit(await other.prepareCreate('create','x','X',1))
  const isolated=await other.prepareDelete('delete',['x'])
  check('Uninitialized module scopes included as null guards',isolated.request.participants.slice(1).every(p=>p.expectedRevision===null&&!p.mutations.length))
  await repo.commitAcrossScopes(isolated.request)
  check('Guard-only uninitialized scopes remain uninitialized',(await other.readModule('grammar')).revision===null)
  return {passed,failed}
}
export function runSharedFolderRepositoryTests() {return verifySharedFolderRepository(createMemoryRepository<RepositoryRecords>())}
