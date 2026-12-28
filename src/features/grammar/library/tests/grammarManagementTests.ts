import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import { createGrammarFolderManagement } from '../../storage/grammarFolderManagement'
import { createGrammarRepository } from '../../storage/grammarRepository'
import { seedGrammarFolderFixture } from '../../storage/tests/grammarRepositoryTests'
import type { GrammarRepositoryRecords } from '../../storage/grammarRecords'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { planGrammarOrganization,grammarDropEffect,selectGrammarFolder } from '../utils/grammarOrganization'
import { CUSTOM_CONTENT_FOLDER_ID as root } from '../../../../shared/folders/types'
import type { MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'

export async function runGrammarManagementTests(makeRepo:()=>Promise<MultiScopeStudyRepository<GrammarRepositoryRecords>>=async()=>createMemoryRepository<GrammarRepositoryRecords>()){
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rejects=async(f:()=>unknown)=>{try{await f();return false}catch{return true}}
  const repo=await makeRepo()
  const folders=createGrammarFolderManagement(repo),grammar=createGrammarRepository(repo)
  await seedGrammarFolderFixture(repo)
  const first=await grammar.read()
  const lesson=first.nodes.find(n=>n.type==='lesson')!.id
  const original='shared-custom'
  const create=await folders.create('create',first.folderRevision,'child','Child',original,100)!
  check('Create does not initialize Grammar', (await grammar.read()).grammarRevision===null)
  await folders.commit(create!)
  const second=await grammar.read()
  check('Creates shared folder without Grammar initialization',second.nodes.some(n=>n.id==='child'&&n.parentId===original)&&second.grammarRevision===null)
  check('Exact create replay', (await folders.commit(create!)).replayed)
  check('Stale hierarchy rejected',await rejects(()=>folders.rename('stale',first.folderRevision,'child','Wrong',101)))
  check('Case normalized sibling duplicates rejected',await rejects(()=>folders.create('duplicate',second.folderRevision,'new','child',original,101)))
  const renamed=await folders.rename('rename',second.folderRevision,'child','Renamed',101)
  await folders.commit(renamed!)
  const third=await grammar.read()
  check('Rename persists stable id',third.nodes.some(n=>n.id==='child'&&n.name==='Renamed'))
  check('Parent cannot move inside descendant',await rejects(()=>folders.move('invalid',third.folderRevision,[original],'child',102)))
  const moving=await folders.move('move',third.folderRevision,['child'],root,102)
  await folders.commit(moving!)
  const fourth=await grammar.read()
  check('Move persists hierarchy',fourth.nodes.some(n=>n.id==='child'&&n.parentId===root))
  const input={grammar:'〜ながら',meaning:'While',formations:[{id:'f',category:'verb' as const,rule:'Stem'}],examples:[]}
  await grammar.commit(await grammar.prepareCreate('entry',fourth,[{id:'g',input,folderIds:[original,lesson]}],103))
  const data=await grammar.read()
  check('Drop supports lesson/custom/root only',grammarDropEffect(data.nodes.find(n=>n.id===lesson))==='copy'&&grammarDropEffect(data.nodes.find(n=>n.id===root))==='move'&&grammarDropEffect(data.nodes.find(n=>n.type==='course'))===null)
  const add=planGrammarOrganization(['g'],data.effectiveFolderIds,data.nodes,['child'],'add')
  check('Add preserves memberships',eq(add[0].folderIds,[original,lesson,'child']))
  const otherLesson=data.nodes.find(n=>n.type==='lesson'&&n.id!==lesson)!.id
  check('Picker replaces selected lesson while preserving custom folders',eq(selectGrammarFolder(data.nodes,[lesson,original,'child'],otherLesson),[otherLesson,original,'child']))
  check('Picker toggles selected lesson off and leaves custom folders',eq(selectGrammarFolder(data.nodes,[lesson,original],lesson),[original]))
  check('Dragging to another lesson replaces only academic membership',eq(planGrammarOrganization(['g'],data.effectiveFolderIds,data.nodes,[otherLesson],'add')[0].folderIds,[original,otherLesson]))
  check('Bulk assignment cannot select two academic lessons',await rejects(()=>planGrammarOrganization(['g'],data.effectiveFolderIds,data.nodes,[lesson,otherLesson],'add')))
  check('Replace clears memberships',eq(planGrammarOrganization(['g'],data.effectiveFolderIds,data.nodes,[],'replace')[0].folderIds,[]))
  check('Duplicate selection rejected',await rejects(()=>planGrammarOrganization(['g','g'],data.effectiveFolderIds,data.nodes,['child'],'add')))
  check('Root cannot be stored as membership',await rejects(()=>planGrammarOrganization(['g'],data.effectiveFolderIds,data.nodes,[root],'add')))
  check('Empty add rejected',await rejects(()=>planGrammarOrganization(['g'],data.effectiveFolderIds,data.nodes,[],'add')))
  await grammar.commit((await grammar.prepareMemberships('organize',data,add))!)
  const organized=await grammar.read()
  check('Organization changes memberships not entries/cards',eq(organized.entries,data.entries)&&eq(organized.cards,data.cards)&&organized.memberships.length===3)
  const scope=(feature:string)=>({collectionId:'local-user',feature})
  for(const feature of ['vocabulary','kanji'])await repo.commit({scope:scope(feature),operationId:'seed',expectedRevision:null,mutations:[
    {store:'entries',kind:'insert',record:{...input,id:'g',position:0,createdAt:1,updatedAt:1}},
    {store:'folderMemberships',kind:'insert',record:{id:membershipRecordId('g','child'),entryId:'g',folderId:'child',position:0}}
  ]})
  const preview=await folders.previewDelete('delete',organized.folderRevision,['child'])
  check('Preview counts all three modules',eq(preview.affectedEntries,{vocabulary:1,grammar:1,kanji:1}))
  check('Preview is read-only',(await grammar.read()).memberships.length===3)
  const foreign=await repo.read(scope('kanji'),'entries',{kind:'keys',ids:['g']})
  await repo.commit({scope:scope('kanji'),expectedRevision:foreign.revision,operationId:'race',mutations:[{store:'entries',kind:'replace',record:{...foreign.records[0],meaning:'Changed'}}]})
  check('Stale preview cannot commit',await rejects(()=>folders.commit(preview.request)))
  check('Rejected preview changes no folders or Grammar memberships',(await grammar.read()).memberships.length===3)
  const fresh=await folders.previewDelete('delete-fresh',organized.folderRevision,['child'])
  await folders.commit(fresh.request)
  const after=await grammar.read()
  check('Deletion keeps entries and cards',eq(after.entries,organized.entries)&&eq(after.cards,organized.cards))
  check('Deletion only removes affected memberships',after.memberships.length===2&&!after.nodes.some(n=>n.id==='child'))
  check('Vocabulary and Kanji entries survive',(await repo.read(scope('vocabulary'),'entries',{kind:'keys',ids:['g']})).records.length===1&&(await repo.read(scope('kanji'),'entries',{kind:'keys',ids:['g']})).records[0].meaning==='Changed')
  check('Foreign memberships removed atomically',(await repo.read(scope('vocabulary'),'folderMemberships',{kind:'keys',ids:[membershipRecordId('g','child')]})).records.length===0&&(await repo.read(scope('kanji'),'folderMemberships',{kind:'keys',ids:[membershipRecordId('g','child')]})).records.length===0)
  check('Replay exact deletion receipt',(await folders.commit(fresh.request)).replayed)
  return {passed,failed}
}
