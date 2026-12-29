import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import type { MultiScopeStudyRepository, RepositoryMutation, RepositoryRecords, ReviewHistoryRecord } from '../../../../shared/storage/repository/contracts'
import { createSharedFolderRepository } from '../../../../shared/folders/repository/sharedFolderRepository'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { createKanjiRepository } from '../kanjiRepository'
import { createKanjiCard, kanjiCardId } from '../kanjiRecords'
import type { KanjiRepositoryRecords } from '../kanjiRecords'
import { kanjiReviewEventId, validateKanjiReviewHistory } from '../kanjiReviewHistory'
import { planStructuredEntryOrganization, structuredEntryDropEffect } from '../../../../shared/folders/structuredEntryFolderSelection'
import { summarizeEntryDeletion } from '../../../../shared/library/entryDeletionSummary'
import type { KanjiInput } from '../../types/kanji'
import { DEFAULT_SM2_CONFIG, getScheduler } from '../../../../shared/study/scheduling'

type Repo=MultiScopeStudyRepository<KanjiRepositoryRecords>
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const scope=(feature:string,collectionId='local-user')=>({collectionId,feature})
const q={kind:'page',filter:{kind:'all'},limit:100} as const
const now=1798000000000
const form:KanjiInput={character:'生',meaning:'Life, birth',notes:'**Usage**\n- 生[せい]',onyomi:['セイ','ショウ'],kunyomi:['い','う','なま'],jlpt:'N5'}
const another:KanjiInput={character:'山',meaning:'Mountain',onyomi:[],kunyomi:[]}
const custom={id:'shared-custom',name:'Shared custom',parentId:CUSTOM_CONTENT_FOLDER_ID,createdAt:1,updatedAt:1,position:10}
export async function seedKanjiFolderFixture(repo:Repo,collectionId='local-user') {
  // Synthetic activation marker uses the exact G.2B.4 stored shape; settings
  // scope is shared, not a Kanji settings row.
  const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:'a'.repeat(64)}
  const raw:MultiScopeStudyRepository<RepositoryRecords>=repo
  await raw.commit({scope:scope('folders',collectionId),expectedRevision:null,operationId:'seed-folders',mutations:[{store:'settings',kind:'insert',record:marker},{store:'folders',kind:'insert',record:custom}]})
}
export async function verifyKanjiRepository(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<KanjiRepositoryRecords>()) {
  let passed=0;const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failures.push(label);console.error(label)}}
  const rejects=async(fn:()=>unknown,fragment?:string)=>{try{await fn();return false}catch(e){return !fragment||String(e).includes(fragment)}}
  const repo=await makeRepo(),service=createKanjiRepository(repo)
  check('Reject before shared folder authority',await rejects(()=>service.read(),'Activate'))
  await seedKanjiFolderFixture(repo)
  const shared=createSharedFolderRepository(repo,'local-user',()=>[])
  const empty=await service.read()
  const lesson=empty.nodes.find(n=>n.type==='lesson')!.id
  const course=empty.nodes.find(n=>n.type==='course')!.id
  check('Empty library read does not initialize Kanji',empty.kanjiRevision===null&&empty.entries.length===0&&empty.cards.length===0&&empty.settings===undefined)
  check('Shared USF and custom tree available',empty.nodes.some(n=>n.id===custom.id)&&!!lesson)
  // Opaque synthetic cross-module rows (same IDs are allowed within separate scopes).
  for(const feature of ['vocabulary','grammar'])await repo.commit({scope:scope(feature),operationId:'foreign-seed',expectedRevision:null,mutations:[
    {store:'entries',kind:'insert',record:{...form,id:'g1',createdAt:1,updatedAt:1,position:5}},
    {store:'folderMemberships',kind:'insert',record:{id:membershipRecordId('g1',custom.id),entryId:'g1',folderId:custom.id,position:0}}
  ]})
  const foreignBefore=await Promise.all(['vocabulary','grammar'].map(f=>repo.read(scope(f),'entries',q)))
  check('Foreign entries never appear in Kanji',(await service.read()).entries.length===0)
  const insert=(operationId:string,id:string,input:KanjiInput,folderIds:string[])=>service.prepareCreate(operationId,empty,[{id,input,folderIds}],now)
  check('Invalid okurigana rejected',await rejects(()=>insert('invalid','g1',{...form,kunyomi:['い.きる']},[]),'kunyomi'))
  check('Invalid folder rejected',await rejects(()=>insert('invalid','g1',form,['missing']),'destination'))
  check('Course parent is not assignment destination',await rejects(()=>insert('invalid','g1',form,[course])))
  check('Distinct academic lessons rejected at persistence boundary',await rejects(()=>insert('two-lessons','g1',form,[lesson,empty.nodes.find(n=>n.type==='lesson'&&n.id!==lesson)!.id]),'one academic lesson'))
  check('Duplicate folder destination rejected',await rejects(()=>insert('invalid','g1',form,[lesson,lesson])))
  check('Mixed root fallback rejected',await rejects(()=>insert('invalid','g1',form,[CUSTOM_CONTENT_FOLDER_ID,lesson])))
  check('Duplicate character within batch rejected',await rejects(()=>service.prepareCreate('dup-batch',empty,[{id:'g1',input:form,folderIds:[]},{id:'g2',input:{...form,character:' 生 '},folderIds:[]}],now),'exists'))
  check('Repeated entry ID rejected',await rejects(()=>service.prepareCreate('dup-id',empty,[{id:'g1',input:form,folderIds:[]},{id:'g1',input:another,folderIds:[]}],now),'ID'))
  check('Failed preparation leaves empty scope',(await service.read()).kanjiRevision===null)
  const plan=await service.prepareCreate('first',empty,[{id:'g1',input:form,folderIds:[lesson,custom.id]},{id:'g2',input:another,folderIds:[CUSTOM_CONTENT_FOLDER_ID]}],now)
  check('Preparation does not write anything',(await service.read()).kanjiRevision===null)
  check('One atomic plan includes entries, cards, memberships and settings',plan.participants[0].mutations.length===9&&plan.participants[1].mutations.length===0)
  const receipt=await service.commit(plan)
  check('Initial creation commits Kanji scope only',receipt.revisions[0].revision!==null&&receipt.revisions[1].revision===empty.folderRevision)
  const first=await service.read()
  check('Ordinary read has no history in cards',first.cards.every(c=>!('history' in c)&&!('dueAt' in c.scheduling)))
  check('Operation ID reuse with different payload fails',await rejects(()=>service.commit({...plan,participants:[{...plan.participants[0],mutations:plan.participants[0].mutations.slice(1)},plan.participants[1]]}),'operation'))
  check('Two entries and four cards',first.entries.length===2&&first.cards.length===4)
  check('Entry retains structured content exactly',eq(first.entries[0],{...form,id:'g1',createdAt:now,updatedAt:now,position:0}))
  check('Entry with no readings persisted',first.entries.find(e=>e.id==='g2')?.onyomi.length===0&&first.entries.find(e=>e.id==='g2')?.kunyomi.length===0)
  check('Settings marker belongs only to Kanji',first.settings?.kanjiVersion===1&&first.settings.id==='study')
  check('Both recall directions independent',first.cards.filter(c=>c.entryId==='g1').map(c=>c.direction).join()==='english-recall,japanese-recall')
  check('New cards use accepted scheduler',first.cards.every(c=>c.dueAt===now&&c.schedulerId==='sm2'&&c.scheduling.stage==='new'&&c.scheduling.easeFactor===2.5&&!('history' in c)))
  check('Explicit academic and custom membership allowed',eq(first.effectiveFolderIds.get('g1'),[lesson,custom.id]))
  check('Custom Content fallback derived',eq(first.effectiveFolderIds.get('g2'),[CUSTOM_CONTENT_FOLDER_ID])&&first.memberships.length===2)
  check('Folder counts are Kanji-only',first.counts.get(custom.id)===1)
  check('Replayed identical creation is idempotent',(await service.commit(plan)).replayed&&(await service.read()).entries.length===2)
  check('Stale snapshot rejected before edit',await rejects(()=>service.prepareEdit('stale',empty,{id:'g1',input:form,folderIds:[]},now),'changed'))
  check('Whitespace-normalized duplicate character rejected',await rejects(()=>service.prepareCreate('duplicate',first,[{id:'g3',input:{...form,character:' 生 '},folderIds:[]}],now),'exists'))
  check('Duplicate character in edit rejected',await rejects(()=>service.prepareEdit('duplicate-edit',first,{id:'g1',input:another,folderIds:[]},now),'exists'))
  check('Unchanged edit does not produce a plan',await service.prepareEdit('noop',first,{id:'g1',input:form,folderIds:[lesson,custom.id]},now+1)===null)
  const rename=await service.prepareEdit('edit',first,{id:'g1',input:{...form,meaning:'Life, existence',notes:'Updated note'},folderIds:[custom.id]},now+5)
  await service.commit(rename!)
  const edited=await service.read()
  check('Edit preserves ID creation timestamp and order',edited.entries[0].id==='g1'&&edited.entries[0].createdAt===now&&edited.entries[0].updatedAt===now+5&&edited.entries[0].position===first.entries[0].position)
  check('Edit retains both card records',eq(edited.cards,first.cards)&&edited.entries[0].notes==='Updated note')
  check('Edit changes only requested assignments',eq(edited.effectiveFolderIds.get('g1'),[custom.id])&&eq(edited.effectiveFolderIds.get('g2'),[CUSTOM_CONTENT_FOLDER_ID]))
  check('No-op membership update returns null',await service.prepareMemberships('noop-assign',edited,[{entryId:'g1',folderIds:[custom.id]}])===null)
  const assign=await service.prepareMemberships('bulk-assign',edited,[{entryId:'g1',folderIds:[]},{entryId:'g2',folderIds:[lesson,custom.id]}])
  await service.commit(assign!)
  const assigned=await service.read()
  check('Bulk assignment atomic across entries',eq(assigned.effectiveFolderIds.get('g1'),[CUSTOM_CONTENT_FOLDER_ID])&&eq(assigned.effectiveFolderIds.get('g2'),[lesson,custom.id]))
  check('Membership change does not touch content/cards',eq(assigned.entries,edited.entries)&&eq(assigned.cards,edited.cards))
  // Prepare against same revision, commit one; the second must fail even if
  // the requested names were individually valid against that prior snapshot.
  const a=await service.prepareCreate('concurrent-a',assigned,[{id:'g3',input:{...form,character:'川'},folderIds:[]}],now+10)
  const b=await service.prepareCreate('concurrent-b',assigned,[{id:'g4',input:{...form,character:'川'},folderIds:[]}],now+10)
  await service.commit(a)
  check('Concurrent duplicate plans conflict atomically',await rejects(()=>service.commit(b),'revision')&&(await service.read()).entries.length===3)
  const preFolder=await service.read()
  const pending=await service.prepareMemberships('stale-folder',preFolder,[{entryId:'g1',folderIds:[custom.id]}])
  const folderRename=await shared.prepareRename('folder-rename',custom.id,'Renamed shared',2)
  await repo.commit(folderRename!)
  check('Shared folder revision guards membership write',await rejects(()=>service.commit(pending!),'revision'))
  const fresh=await service.read()
  check('Shared folder rename visible without content rewrite',fresh.nodes.some(n=>n.id===custom.id&&n.name==='Renamed shared'))
  // Seed a scheduled card and 501 events to exercise compact history cascade
  // without adding Review commands before the approved study stage.
  const card=fresh.cards.find(c=>c.id===kanjiCardId('g1','english-recall'))!
  let state={...card.scheduling,dueAt:card.dueAt}
  const events:ReviewHistoryRecord[]=[]
  for(let sequence=0;sequence<501;sequence++){
    const timestamp=state.dueAt
    const next=getScheduler('sm2').rate(state,'again',{now:timestamp,seed:card.id},DEFAULT_SM2_CONFIG).state
    events.push({id:kanjiReviewEventId(card.id,sequence),cardId:card.id,sequence,timestamp,rating:'again',mode:'scheduled',
      intervalBefore:state.intervalMinutes,intervalAfter:next.intervalMinutes,stageBefore:state.stage,stageAfter:next.stage,schedulerId:'sm2',schedulerVersion:1})
    state=next
  }
  const {dueAt,...scheduling}=state
  await repo.commit({scope:scope('kanji'),expectedRevision:fresh.kanjiRevision,operationId:'synthetic-history',mutations:[
    {store:'cards',kind:'replace',record:{...card,dueAt,scheduling}},
    ...events.map(record=>({store:'reviewHistory',kind:'insert',record}) as RepositoryMutation<KanjiRepositoryRecords>)
  ]})
  const studied=await service.read()
  validateKanjiReviewHistory(studied.cards,events)
  check('Coherent lifetime history validates',events.length===501)
  check('Missing history fails full validation',await rejects(()=>validateKanjiReviewHistory(studied.cards,events.slice(1)),'history'))
  check('Nonnew scheduler state reloads',studied.cards.find(c=>c.id===card.id)?.scheduling.stage==='learning')
  const flag=await service.prepareMetadata('flag',studied,card.id,'flagged',true)
  check('Flag preparation is read-only and targets exactly one card',!!flag&&flag.participants[0].mutations.length===1&&flag.participants[0].mutations[0].store==='cards'&&eq((await service.read()).cards,studied.cards))
  check('Metadata namespace rejects non-card commands',await rejects(()=>service.commit({...flag!,operationId:'kanji:metadata:forged',participants:[{...flag!.participants[0],mutations:[{store:'entries',kind:'delete',id:'g1'}]},flag!.participants[1]]}),'card-management'))
  const flagReceipt=await service.commit(flag!)
  const flagged=await service.refreshCardSnapshot(studied,flag!,flagReceipt)
  check('Scoped refresh preserves unchanged collection references',flagged.entries===studied.entries&&flagged.nodes===studied.nodes&&flagged.memberships===studied.memberships&&flagged.cards.filter(c=>c.id!==card.id).every(c=>studied.cards.includes(c)))
  check('Flag is persisted on one direction only',flagged.cards.find(c=>c.id===card.id)?.flagged===true&&flagged.cards.filter(c=>c.id!==card.id).every(c=>!c.flagged)&&eq(flagged.cards,(await service.read()).cards))
  check('Same flag is a no-op',await service.prepareMetadata('flag-noop',flagged,card.id,'flagged',true)===null)
  check('Exact metadata replay remains idempotent',(await service.commit(flag!)).replayed)
  check('Stale card preparation rejected',await rejects(()=>service.prepareMetadata('stale',studied,card.id,'suspended',true),'revision'))
  check('Stale folder revision rejected',await rejects(()=>service.prepareMetadata('stale-folder',{...flagged,folderRevision:'stale'},card.id,'flagged',false),'folders'))
  const suspend=await service.prepareMetadata('suspend',flagged,card.id,'suspended',true)
  const suspended=await service.refreshCardSnapshot(flagged,suspend!,await service.commit(suspend!))
  check('Suspension persists independently',suspended.cards.find(c=>c.id===card.id)?.suspended===true&&suspended.cards.find(c=>c.id===card.id)?.flagged===true)
  check('Old receipt cannot refresh a later snapshot',await rejects(()=>service.refreshCardSnapshot(suspended,flag!,flagReceipt)))
  check('Reset before history tail is rejected',await rejects(()=>service.prepareReset('bad-reset',suspended,card.id,events.at(-1)!.timestamp-1),'timestamp'))
  const resetTime=events.at(-1)!.timestamp+1
  const reset=await service.prepareReset('reset',suspended,card.id,resetTime)
  const managed=await service.refreshCardSnapshot(suspended,reset!,await service.commit(reset!))
  const resetCard=managed.cards.find(c=>c.id===card.id)!
  check('Reset preserves flag, suspension, lifetime history count',resetCard.flagged===true&&resetCard.suspended===true&&resetCard.historySequenceOffset===501&&resetCard.scheduling.reviewCount===0)
  check('Reset initializes new schedule at exact timestamp',resetCard.scheduling.stage==='new'&&resetCard.dueAt===resetTime&&resetCard.lastResetAt===resetTime)
  validateKanjiReviewHistory(managed.cards,events)
  check('Reset history remains valid and persisted',eq(managed.cards,(await service.read()).cards)&&(await repo.read(scope('kanji'),'reviewHistory',q)).records.length===100)
  check('Reset changes no usage or history records',reset!.participants[0].mutations.length===1&&reset!.participants[0].mutations[0].store==='cards')
  check('Drop supports academic lesson, custom root, custom folder only',structuredEntryDropEffect('kanji',managed.nodes.find(n=>n.id===lesson))==='copy'&&structuredEntryDropEffect('kanji',managed.nodes.find(n=>n.id===CUSTOM_CONTENT_FOLDER_ID))==='move'&&structuredEntryDropEffect('kanji',managed.nodes.find(n=>n.type==='course'))===null)
  const otherLesson=managed.nodes.find(n=>n.type==='lesson'&&n.id!==lesson)!.id
  const org=planStructuredEntryOrganization('kanji',['g1'],managed.effectiveFolderIds,managed.nodes,[otherLesson],'add')
  check('Academic drop replaces only academic membership',org[0].folderIds.includes(otherLesson)&&!org[0].folderIds.includes(lesson)&&managed.effectiveFolderIds.get('g1')!.filter(id=>id!==lesson&&id!==CUSTOM_CONTENT_FOLDER_ID).every(id=>org[0].folderIds.includes(id)))
  check('Root replace removes all explicit assignments',planStructuredEntryOrganization('kanji',['g1'],managed.effectiveFolderIds,managed.nodes,[],'replace')[0].folderIds.length===0)
  check('Reject two academic destinations',await rejects(()=>planStructuredEntryOrganization('kanji',['g1'],managed.effectiveFolderIds,managed.nodes,[lesson,otherLesson],'add')))
  const studiedEdit=await service.prepareEdit('studied-edit',managed,{id:'g1',input:{...form,meaning:'Edited after study'},folderIds:[lesson]},now+20)
  await service.commit(studiedEdit!)
  const editedStudy=await service.read()
  check('Studied edit preserves actual scheduling and all history',eq(editedStudy.cards,managed.cards)&&(await repo.read(scope('kanji'),'reviewHistory',q)).records.length===100)
  const deletion=await service.prepareDelete('delete',editedStudy,['g1','g3'])
  check('Deletion plans every history page and both directions',deletion.participants[0].mutations.filter(m=>m.store==='reviewHistory').length===501&&deletion.participants[0].mutations.filter(m=>m.store==='cards').length===4)
  const summary=summarizeEntryDeletion(deletion,'kanji')
  check('Deletion dialog summary counts exact planned records',summary?.entries===2&&summary.flashcards===4&&summary.reviewRecords===501&&summary.memberships===deletion.participants[0].mutations.filter(m=>m.store==='folderMemberships'&&m.kind==='delete').length)
  const poisoned={...structuredClone(deletion),operationId:'kanji:failed-delete'}
  const poisonedMutations=[...poisoned.participants[0].mutations,{store:'entries' as const,kind:'delete' as const,id:'missing'}]
  check('Failed cascade leaves all records intact',await rejects(()=>service.commit({...poisoned,participants:[{...poisoned.participants[0],mutations:poisonedMutations},poisoned.participants[1]]}))&&eq((await service.read()).entries,editedStudy.entries)&&eq((await service.read()).cards,editedStudy.cards)&&(await repo.read(scope('kanji'),'reviewHistory',q)).records.length===100)
  await service.commit(deletion)
  const remaining=await service.read()
  check('Cascade removes only selected entries',remaining.entries.map(e=>e.id).join()==='g2'&&remaining.cards.length===2)
  check('Cascade removes selected history and memberships',(await repo.read(scope('kanji'),'reviewHistory',q)).records.length===0&&remaining.memberships.every(m=>m.entryId==='g2'))
  check('Surviving positions unchanged',remaining.entries[0].position===editedStudy.entries.find(e=>e.id==='g2')!.position&&remaining.cards.every(c=>c.position===editedStudy.cards.find(x=>x.id===c.id)!.position))
  check('Foreign module records unaffected',eq(await Promise.all(['vocabulary','grammar'].map(f=>repo.read(scope(f),'entries',q))),foreignBefore))
  check('Shared folder remains after deleting entries',(await shared.readHierarchy()).folders.some(f=>f.id===custom.id))
  check('Foreign scope mutation plan rejected',await rejects(()=>service.commit({...plan,operationId:'kanji:wrong-scope',participants:[{...plan.participants[0],feature:'vocabulary'},plan.participants[1]]}),'Not a Kanji'))
  check('New collection remains isolated',await rejects(()=>createKanjiRepository(repo,'other').read(),'Activate'))
  const unknownPlan=await service.prepareCreate('unknown',remaining,[{id:'g5',input:{...form,character:'食'},folderIds:[]}],now+30)
  const interrupted:Repo={...repo,async commitAcrossScopes(request){await repo.commitAcrossScopes(request);throw new Error('Unknown outcome')}}
  check('Unknown transaction outcome is surfaced',await rejects(()=>createKanjiRepository(interrupted).commit(unknownPlan),'Unknown outcome'))
  check('Retry identical prepared plan is safe',(await service.commit(unknownPlan)).replayed&&(await service.read()).entries.filter(e=>e.id==='g5').length===1)
  const snapshotBeforeCapture=await service.read()
  const mutable={id:'g6',input:{...form,character:'地'},folderIds:[lesson]}
  const preparing=service.prepareCreate('input-capture',snapshotBeforeCapture,[mutable],now+40)
  mutable.input.character='本'
  mutable.folderIds.length=0
  const captured=await preparing
  await service.commit(captured)
  const capturedView=await service.read()
  check('Asynchronous preparation freezes caller input',capturedView.entries.find(e=>e.id==='g6')?.character==='地'&&eq(capturedView.effectiveFolderIds.get('g6'),[lesson]))
  const deletionPreview=await shared.prepareDelete('cross-module-folder',[custom.id])
  check('Shared deletion preview includes all three modules',deletionPreview.affectedEntries.kanji===1&&deletionPreview.affectedEntries.vocabulary===1&&deletionPreview.affectedEntries.grammar===1)
  await repo.commitAcrossScopes(deletionPreview.request)
  const afterSharedDelete=await service.read()
  check('Shared deletion removes memberships but leaves Kanji records',afterSharedDelete.entries.length===capturedView.entries.length&&eq(afterSharedDelete.cards,capturedView.cards)&&!afterSharedDelete.memberships.some(m=>m.folderId===custom.id))

  const badRepo=await makeRepo();await seedKanjiFolderFixture(badRepo)
  const badService=createKanjiRepository(badRepo),badEmpty=await badService.read()
  await badService.commit(await badService.prepareCreate('seed',badEmpty,[{id:'bad',input:form,folderIds:[]}],now))
  const bad=await badService.read()
  const badEntry={...bad.entries[0],unknownField:'unexpected'}
  await badRepo.commit({scope:scope('kanji'),expectedRevision:bad.kanjiRevision,operationId:'corrupt-entry',mutations:[{store:'entries',kind:'replace',record:badEntry}]})
  check('Persisted unexpected entry field fails closed',await rejects(()=>badService.read(),'noncanonical'))
  const cardRepo=await makeRepo();await seedKanjiFolderFixture(cardRepo)
  const cardService=createKanjiRepository(cardRepo),cardEmpty=await cardService.read()
  await cardService.commit(await cardService.prepareCreate('seed',cardEmpty,[{id:'bad',input:form,folderIds:[]}],now))
  const cardView=await cardService.read()
  await cardRepo.commit({scope:scope('kanji'),expectedRevision:cardView.kanjiRevision,operationId:'corrupt-card',mutations:[{store:'cards',kind:'delete',id:kanjiCardId('bad','japanese-recall')}]})
  check('Missing recall card fails closed',await rejects(()=>cardService.read(),'both recall'))
  check('Card identity is collision safe',kanjiCardId('x:y','english-recall')!==kanjiCardId('x','japanese-recall')&&createKanjiCard('x','japanese-recall',now,0).id===kanjiCardId('x','japanese-recall'))
  return {passed,failed:failures.length,failures}
}

export function runKanjiRepositoryTests(){return verifyKanjiRepository()}

export async function runNativeKanjiRepositoryTests() {
  const names:string[]=[]
  const opened:{close():void}[]=[]
  async function makeRepo(){
    const name='japanese-study-k2b1-native-'+crypto.randomUUID()
    names.push(name)
    const repo=await openIndexedDbRepository<KanjiRepositoryRecords>({name})
    opened.push(repo);return repo
  }
  try {
    const contract=await verifyKanjiRepository(makeRepo)
    const repo=await makeRepo(),name=names[names.length-1]
    await seedKanjiFolderFixture(repo)
    const fenced=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true,fenceSharedFolders:true});opened.push(fenced)
    const service=createKanjiRepository(fenced)
    const empty=await service.read()
    const plan=await service.prepareCreate('persist',empty,[{id:'persist',input:form,folderIds:[custom.id]}],now)
    const receipt=await service.commit(plan)
    fenced.close()
    const reopened=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true});opened.push(reopened)
    const restored=createKanjiRepository(reopened)
    const loaded=await restored.read()
    const checks=[
      ['Reopened fenced database version',reopened.databaseVersion===2],
      ['Entry and cards persist across reopen',loaded.entries.length===1&&loaded.cards.length===2&&loaded.memberships.length===1],
      ['Durable exact replay across reopen',(await restored.commit(plan)).replayed&&eq((await restored.commit(plan)).revisions,receipt.revisions)]
    ] as const
    return {passed:contract.passed+checks.filter(([,ok])=>ok).length,failed:contract.failed+checks.filter(([,ok])=>!ok).length,failures:[...contract.failures,...checks.filter(([,ok])=>!ok).map(([label])=>label)]}
  }finally{
    for(const repo of opened)repo.close()
    for(const name of names)await new Promise<void>((resolve,reject)=>{
      const req=indexedDB.deleteDatabase(name)
      req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Native Kanji test cleanup blocked'))
    })
  }
}
