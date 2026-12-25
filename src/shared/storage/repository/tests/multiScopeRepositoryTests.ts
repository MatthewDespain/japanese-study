import { MULTI_SCOPE_RECEIPT_FEATURE, RepositoryError } from '../contracts'
import type { MultiScopeRepositoryCommit, MultiScopeStudyRepository, RepositoryErrorCode, RepositoryMutation, RepositoryRevision } from '../contracts'
import { membershipRecordId } from '../validation'
import { createMemoryRepository } from './memoryRepository'
import type { TestRecords } from './repositoryContractTests'

/** Same contract exercises the memory adapter and a disposable native database. */
export async function verifyMultiScopeRepositoryContract(repo: MultiScopeStudyRepository<TestRecords>, second = repo) {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  async function rejects(action: () => Promise<unknown>, code: RepositoryErrorCode) {
    try { await action(); return false } catch (error) { return error instanceof RepositoryError && error.code === code }
  }
  const collectionId = 'multiscope-contract'
  const scope = (feature: string, collection = collectionId) => ({ collectionId: collection, feature })
  const keys = (...ids: string[]) => ({ kind:'keys' as const, ids })
  const entry = { id:'same-id', position:0, label:'original' }
  const folder = { id:'travel', position:0, name:'Travel', parentId:'root:custom', createdAt:1, updatedAt:1 }
  const membership = { id:membershipRecordId(entry.id, folder.id), entryId:entry.id, folderId:folder.id, position:0 }
  const part = (feature: string, expectedRevision: RepositoryRevision, ...mutations: RepositoryMutation<TestRecords>[]) => ({feature,expectedRevision,mutations})
  const make = (operationId: string, ...participants: MultiScopeRepositoryCommit<TestRecords>['participants']) => ({collectionId,operationId,participants})
  const insertEntry = {store:'entries',kind:'insert',record:entry} as const
  const insertFolder = {store:'folders',kind:'insert',record:folder} as const
  const insertMembership = {store:'folderMemberships',kind:'insert',record:membership} as const
  const seed = make('seed',
    part('folders',null,insertFolder),
    part('vocabulary',null,insertEntry,insertMembership),
    part('grammar',null,insertEntry,insertMembership),
    part('kanji',null))
  const receipt = await repo.commitAcrossScopes(seed)
  const rev = (feature: string) => receipt.revisions.find(p=>p.feature===feature)!.revision
  check('Multi-scope create returns all revisions', receipt.operationId === 'seed' && !receipt.replayed && receipt.revisions.length===4)
  check('Mutated scopes receive revisions', !!rev('folders') && !!rev('vocabulary') && !!rev('grammar'))
  check('Uninitialized guard remains null', rev('kanji')===null && (await repo.read(scope('kanji'),'entries',keys(entry.id))).revision===null)
  check('Folder written only to shared scope', (await repo.read(scope('folders'),'folders',keys(folder.id),rev('folders'))).records[0]?.name==='Travel' && !(await repo.read(scope('vocabulary'),'folders',keys(folder.id))).records.length)
  check('Same entry ID independently stored in two modules', (await repo.read(scope('grammar'),'entries',keys(entry.id),rev('grammar'))).records.length===1 && (await repo.read(scope('vocabulary'),'entries',keys(entry.id),rev('vocabulary'))).records.length===1)
  check('Both memberships intact', (await repo.read(scope('grammar'),'folderMemberships',keys(membership.id))).records.length===1 && (await repo.read(scope('vocabulary'),'folderMemberships',keys(membership.id))).records.length===1)
  check('Collection isolation', (await repo.read(scope('folders','different'),'folders',keys(folder.id))).revision===null)
  const replay=await second.commitAcrossScopes(seed)
  check('Identical replay returns original vector', replay.replayed && JSON.stringify(replay.revisions)===JSON.stringify(receipt.revisions))
  check('Canonical property order accepted', (await repo.commitAcrossScopes({participants:seed.participants,operationId:seed.operationId,collectionId})).replayed)
  check('Changed participant order rejected', await rejects(()=>repo.commitAcrossScopes({...seed,participants:[...seed.participants].reverse()}),'operation-id-reused'))
  check('Changed operation contents rejected', await rejects(()=>repo.commitAcrossScopes({...seed,participants:seed.participants.slice(0,3)}),'operation-id-reused'))
  const sameOther=await repo.commitAcrossScopes({...seed,collectionId:'different'})
  check('Same operation ID isolated by collection', !sameOther.replayed)
  const single=await repo.commit({scope:scope('vocabulary'),expectedRevision:rev('vocabulary'),operationId:'seed',mutations:[{store:'entries',kind:'replace',record:{...entry,label:'single'}}]})
  check('Single-scope receipt namespace independent', !single.replayed)
  check('Multi replay precedes current revision check', (await repo.commitAcrossScopes(seed)).replayed)
  const edit=make('edit',part('folders',rev('folders')),part('grammar',rev('grammar'),{store:'entries',kind:'replace',record:{...entry,label:'grammar'}}))
  const edited=await repo.commitAcrossScopes(edit)
  const grammarRev=edited.revisions[1].revision
  check('Guard revision unchanged', edited.revisions[0].revision===rev('folders') && (await repo.read(scope('folders'),'folders',keys(folder.id))).revision===rev('folders'))
  check('Only changed participant revision advances', grammarRev!==rev('grammar') && (await repo.read(scope('vocabulary'),'entries',keys(entry.id))).revision===single.revision)
  check('Guard-dependent write committed', (await repo.read(scope('grammar'),'entries',keys(entry.id),grammarRev)).records[0]?.label==='grammar')
  const rename=await repo.commit({scope:scope('folders'),expectedRevision:rev('folders'),operationId:'rename',mutations:[{store:'folders',kind:'replace',record:{...folder,name:'Renamed'}}]})
  check('Stale read-only guard fails', await rejects(()=>repo.commitAcrossScopes({...edit,operationId:'stale-guard',participants:[part('folders',rev('folders')),part('grammar',grammarRev,{store:'entries',kind:'replace',record:{...entry,label:'bad'}})]}),'conflict'))
  check('Stale writer fails', await rejects(()=>repo.commitAcrossScopes({...edit,operationId:'stale-writer',participants:[part('folders',rename.revision),part('grammar',rev('grammar'),{store:'entries',kind:'replace',record:entry})]}),'conflict'))
  check('Conflicts do not change data', (await repo.read(scope('grammar'),'entries',keys(entry.id),grammarRev)).records[0]?.label==='grammar')
  const rollback=make('rollback',part('folders',rename.revision,{store:'folders',kind:'delete',id:folder.id}),part('grammar',grammarRev,{store:'folderMemberships',kind:'delete',id:membership.id}),part('vocabulary',single.revision,{store:'entries',kind:'delete',id:'missing'}))
  check('Late missing target rolls back earlier scopes', await rejects(()=>repo.commitAcrossScopes(rollback),'not-found'))
  check('Folder remains after rollback', (await repo.read(scope('folders'),'folders',keys(folder.id),rename.revision)).records.length===1)
  check('Membership and revision remain after rollback', (await repo.read(scope('grammar'),'folderMemberships',keys(membership.id),grammarRev)).records.length===1)
  check('Late duplicate insert rolls back earlier scope', await rejects(()=>repo.commitAcrossScopes(make('duplicate-insert',part('folders',rename.revision,{store:'folders',kind:'delete',id:folder.id}),part('grammar',grammarRev,insertEntry))),'already-exists'))
  check('Folder unchanged after duplicate insert', (await repo.read(scope('folders'),'folders',keys(folder.id),rename.revision)).records[0]?.name==='Renamed')
  const deletion=make('rollback',part('folders',rename.revision,{store:'folders',kind:'delete',id:folder.id}),part('grammar',grammarRev,{store:'folderMemberships',kind:'delete',id:membership.id}),part('vocabulary',single.revision,{store:'folderMemberships',kind:'delete',id:membership.id}))
  const deleted=await repo.commitAcrossScopes(deletion)
  check('Failed request records no receipt; repaired plan can use ID', !deleted.replayed)
  check('Atomic folder and membership deletion', !(await repo.read(scope('folders'),'folders',keys(folder.id))).records.length && !(await repo.read(scope('grammar'),'folderMemberships',keys(membership.id))).records.length && !(await repo.read(scope('vocabulary'),'folderMemberships',keys(membership.id))).records.length)
  check('Entry records preserved by membership-only plan', (await repo.read(scope('grammar'),'entries',keys(entry.id))).records.length===1 && (await repo.read(scope('vocabulary'),'entries',keys(entry.id))).records.length===1)
  check('Other collection unchanged after deletion', (await repo.read(scope('folders','different'),'folders',keys(folder.id))).records.length===1)
  check('Single scope replay still works', (await repo.commit({scope:scope('vocabulary'),expectedRevision:rev('vocabulary'),operationId:'seed',mutations:[{store:'entries',kind:'replace',record:{...entry,label:'single'}}]})).replayed)
  check('Duplicate participants rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',part('folders',null,insertFolder),part('folders',null))),'invalid-request'))
  check('One participant rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',part('folders',null,insertFolder))),'invalid-request'))
  check('All guard-only rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',part('folders',null),part('grammar',null))),'invalid-request'))
  check('Blank operation ID rejected', await rejects(()=>repo.commitAcrossScopes({...seed,operationId:' '}),'invalid-request'))
  check('Reserved feature rejected in multi', await rejects(()=>repo.commitAcrossScopes(make('bad',part(MULTI_SCOPE_RECEIPT_FEATURE,null),part('grammar',null,insertEntry))),'invalid-request'))
  check('Reserved receipt feature cannot be read', await rejects(()=>repo.read(scope(MULTI_SCOPE_RECEIPT_FEATURE),'entries',keys(entry.id)),'invalid-request'))
  check('Reserved receipt feature cannot be written', await rejects(()=>repo.commit({scope:scope(MULTI_SCOPE_RECEIPT_FEATURE),operationId:'bad',expectedRevision:null,mutations:[insertEntry]}),'invalid-request'))
  check('Cross-collection participant override rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',{...part('folders',null,insertFolder),collectionId:'different'} as ReturnType<typeof part>,part('grammar',null))),'invalid-request'))
  check('Missing expected revision rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',{feature:'folders',mutations:[insertFolder]} as ReturnType<typeof part>,part('grammar',null))),'invalid-request'))
  check('Duplicate mutations in one scope rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',part('folders',null,insertFolder,insertFolder),part('grammar',null))),'invalid-request'))
  check('Nonfinite record rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',part('folders',null,{...insertFolder,record:{...folder,position:NaN}}),part('grammar',null))),'invalid-request'))
  check('Malformed membership key rejected', await rejects(()=>repo.commitAcrossScopes(make('bad',part('folders',null),part('grammar',null,{...insertMembership,record:{...membership,id:'wrong'}}))),'invalid-request'))
  const raceEntry={...entry,label:'captured'}
  const racePlan=make('snapshot',part('snapshot-entry',null,{store:'entries',kind:'insert',record:raceEntry}),part('snapshot-guard',null))
  const pending=repo.commitAcrossScopes(racePlan)
  raceEntry.label='changed'
  await pending
  check('Caller mutation after submission cannot change request', (await repo.read(scope('snapshot-entry'),'entries',keys(entry.id))).records[0]?.label==='captured')
  const race=make('race',part('race-target',null,insertEntry),part('race-guard',null))
  const outcomes=await Promise.allSettled([repo.commitAcrossScopes(race),second.commit({scope:scope('race-target'),expectedRevision:null,operationId:'race-single',mutations:[insertEntry]})])
  check('Concurrent single and multi commits have one winner', outcomes.filter(r=>r.status==='fulfilled').length===1)
  check('Losing writer reports conflict', outcomes.some(r=>r.status==='rejected' && r.reason instanceof RepositoryError && r.reason.code==='conflict'))
  const concurrent=make('identical',part('identical-target',null,insertEntry),part('identical-guard',null))
  const both=await Promise.all([repo.commitAcrossScopes(concurrent),second.commitAcrossScopes(concurrent)])
  check('Concurrent identical multi requests replay once', both.filter(r=>r.replayed).length===1 && JSON.stringify(both[0].revisions)===JSON.stringify(both[1].revisions))
  return {passed,failed}
}

export function runMultiScopeRepositoryTests() {
  return verifyMultiScopeRepositoryContract(createMemoryRepository<TestRecords>())
}
