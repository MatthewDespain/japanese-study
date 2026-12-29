import { RepositoryError } from './contracts'
import type { EntryRecord, MultiScopeRepositoryCommit, MultiScopeRepositoryReceipt, MultiScopeStudyRepository, RepositoryRecords, RepositoryRevision } from './contracts'
import { canonicalJson } from './indexeddb/requestDigest'
import { readSharedFolderAuthority } from '../../folders/repository/sharedFolderAuthority'
import { setCardFlag, setCardSuspension } from '../../study/metadata/cardMetadata'
import { DEFAULT_SM2_CONFIG, getScheduler } from '../../study/scheduling'
import { sm2HistoryCount } from './sm2Records'
import type { Sm2CardRecord } from './sm2Records'
import { sm2ReviewEventId, validateSm2HistoryTail } from './sm2ReviewHistory'

type Revision={revision:RepositoryRevision;folderRevision:string}
const equal=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const invalid=(message:string):never=>{throw new RepositoryError('invalid-request',message)}
const corrupt=(message:string):never=>{throw new RepositoryError('corrupt',message)}

/** Revision-pinned single-card management, independent of the rating queue.
 * History is read only at its tail; resetting never deletes history or usage. */
export function createSm2CardManagement<R extends RepositoryRecords<EntryRecord,Sm2CardRecord>>(
  repo:MultiScopeStudyRepository<R>,feature:'grammar'|'kanji',collectionId:string,
  validateEntry:(entry:R['entries'])=>void,validateCards:(entries:readonly R['entries'][],cards:readonly R['cards'][])=>void
) {
  const scope={collectionId,feature}
  const label=feature==='kanji'?'Kanji':'Grammar'
  const prefix=feature+':metadata:'
  async function target(expected:Revision,id:string) {
    const authority=await readSharedFolderAuthority(repo,collectionId)
    if(!authority||authority.revision!==expected.folderRevision)throw new RepositoryError('conflict','Shared folders changed. Reload '+label+'.')
    const card=(await repo.read(scope,'cards',{kind:'keys',ids:[id]},expected.revision)).records[0]
    if(!card)throw new RepositoryError('not-found',label+' card was not found.')
    const entry=(await repo.read(scope,'entries',{kind:'keys',ids:[card.entryId]},expected.revision)).records[0]
    if(!entry)return corrupt(label+' card has no entry.')
    validateEntry(entry)
    const pair=await repo.read(scope,'cards',{kind:'page',filter:{kind:'byEntry',entryId:entry.id},limit:3},expected.revision)
    if(pair.nextCursor!==null||!pair.records.some(c=>equal(c,card)))return corrupt('Invalid '+label+' card pair.')
    validateCards([entry],pair.records)
    const count=sm2HistoryCount(card)
    const historyKey=(n:number)=>repo.read(scope,'reviewHistory',{kind:'keys',ids:[sm2ReviewEventId(id,n)]},expected.revision)
    const tail=count?(await historyKey(count-1)).records[0]:undefined
    validateSm2HistoryTail(card,tail,label)
    if((await historyKey(count)).records.length)return corrupt('Review sequence already exists.')
    if(!count&&(await repo.read(scope,'reviewHistory',{kind:'page',filter:{kind:'byCard',cardId:id},limit:1},expected.revision)).records.length)return corrupt('New card has review history.')
    return {card,tail}
  }
  function plan(operationId:string,expected:Revision,record:R['cards']):MultiScopeRepositoryCommit<R> {
    if(!operationId.trim()||operationId!==operationId.trim()||expected.revision===null)invalid('Invalid card operation.')
    return {collectionId,operationId:prefix+operationId,participants:[
      {feature,expectedRevision:expected.revision,mutations:[{store:'cards',kind:'replace',record}]},
      {feature:'folders',expectedRevision:expected.folderRevision,mutations:[]}
    ]}
  }
  async function prepareMetadata(operationId:string,expected:Revision,cardId:string,field:'flagged'|'suspended',value:boolean) {
    const {card}=await target(expected,cardId)
    if((field!=='flagged'&&field!=='suspended')||typeof value!=='boolean')return invalid('Invalid card metadata command.')
    const replacement=field==='flagged'?setCardFlag(card,value):setCardSuspension(card,value)
    return replacement===card?null:plan(operationId,expected,replacement)
  }
  async function prepareReset(operationId:string,expected:Revision,cardId:string,now:number) {
    const {card,tail}=await target(expected,cardId)
    if(!Number.isSafeInteger(now)||now<0||!Number.isFinite(new Date(now).getTime())||now<(card.lastResetAt??0)||now<(tail?.timestamp??0))return invalid('Invalid reset timestamp.')
    const {dueAt,...scheduling}=getScheduler('sm2').initialize(now,DEFAULT_SM2_CONFIG)
    const replacement={...card,dueAt,scheduling,lastResetAt:now,historySequenceOffset:sm2HistoryCount(card)}
    return equal(replacement,card)?null:plan(operationId,expected,replacement)
  }
  async function refreshSnapshot<S extends Revision&{cards:readonly R['cards'][]}>(base:S,request:MultiScopeRepositoryCommit<R>,receipt:MultiScopeRepositoryReceipt) {
    const [module,folder]=request.participants
    const revision=receipt.revisions.find(r=>r.feature===feature)?.revision
    const folderRevision=receipt.revisions.find(r=>r.feature==='folders')?.revision
    const mutation=module?.mutations[0]
    if(request.collectionId!==collectionId||!request.operationId.startsWith(prefix)||request.participants.length!==2||
      module?.feature!==feature||module.expectedRevision!==base.revision||module.mutations.length!==1||
      folder?.feature!=='folders'||folder.expectedRevision!==base.folderRevision||folder.mutations.length||
      receipt.operationId!==request.operationId||receipt.revisions.length!==2||!revision||revision===base.revision||
      folderRevision!==base.folderRevision||!mutation||mutation.store!=='cards'||mutation.kind!=='replace')
      throw new RepositoryError('conflict','Card receipt cannot update this library snapshot.')
    const index=base.cards.findIndex(c=>c.id===mutation.record.id),old=base.cards[index]
    if(!old||old.entryId!==mutation.record.entryId||old.direction!==mutation.record.direction||old.position!==mutation.record.position)
      return corrupt('Card command changed identity or order.')
    const verified=(await repo.read(scope,'cards',{kind:'keys',ids:[old.id]},revision)).records[0]
    if(!verified||!equal(verified,mutation.record))return corrupt('Committed card does not match plan.')
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},folderRevision)
    await repo.read(scope,'settings',{kind:'keys',ids:[]},revision)
    const cards=base.cards.slice();cards[index]=verified
    return {...base,cards,revision,folderRevision}
  }
  return {prepareMetadata,prepareReset,refreshSnapshot}
}
