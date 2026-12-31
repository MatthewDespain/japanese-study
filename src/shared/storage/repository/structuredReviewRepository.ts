import { RepositoryError } from './contracts'
import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit, RepositoryMutation, RepositoryStore, MultiScopeRepositoryReceipt, DailyUsageRecord, RepositoryRecords, EntryRecord, RepositoryRevision, ReviewHistoryRecord } from './contracts'
import { canonicalJson } from './indexeddb/requestDigest'
import { validateMultiScopeCommit } from './validation'
import { readSharedFolderAuthority } from '../../folders/repository/sharedFolderAuthority'
import { DEFAULT_SM2_CONFIG, getScheduler } from '../../study/scheduling'
import { setCardFlag, setCardSuspension } from '../../study/metadata/cardMetadata'
import type { ReviewRating } from '../../study/scheduling'
import { createStructuredSm2Review } from '../../study/review/structuredSm2Review'
import type { Sm2ReviewChange, Sm2ReviewPreview, Sm2ReviewDay } from '../../study/review/structuredSm2Review'
import { sm2HistoryCount } from './sm2Records'
import type { Sm2CardRecord } from './sm2Records'
import { sm2ReviewEventId, validateSm2HistoryTail } from './sm2ReviewHistory'

type Records=RepositoryRecords<EntryRecord,Sm2CardRecord>
type Request<R extends Records>=MultiScopeRepositoryCommit<R>
type Mutation<R extends Records>=RepositoryMutation<R>
type Revision<K extends string>=Record<K,RepositoryRevision>&{folderRevision:string}
type Snapshot<R extends Records,K extends string>=Revision<K>&{revision:RepositoryRevision;cards:readonly R['cards'][]}
const equal = (a:unknown,b:unknown) => canonicalJson(a) === canonicalJson(b)
const invalid = (message:string):never => { throw new RepositoryError('invalid-request',message) }
const corrupt = (message:string):never => { throw new RepositoryError('corrupt',message) }

export interface StructuredRatingPlan<R extends Records> { readonly request: Request<R>; readonly change: Sm2ReviewChange<R['cards']> }
export type StructuredUndoToken<R extends Records,K extends string> = Revision<K> & { readonly change: Sm2ReviewChange<R['cards']> }
export interface StructuredRatingReceipt<R extends Records,K extends string> { readonly receipt: MultiScopeRepositoryReceipt; readonly undo: StructuredUndoToken<R,K> }

function usageMutation<R extends Records>(before:DailyUsageRecord|null,after:DailyUsageRecord|null):Mutation<R>[] {
  if(equal(before,after))return []
  return after ? [{store:'dailyUsage',kind:before?'replace':'insert',record:after as R['dailyUsage']}] :
    [{store:'dailyUsage',kind:'delete',id:before!.id}]
}
function ratingMutations<R extends Records>(change:Sm2ReviewChange<R['cards']>):Mutation<R>[] {
  return [{store:'cards',kind:'replace',record:change.after},{store:'reviewHistory',kind:'insert',record:change.event as R['reviewHistory']},
    ...usageMutation<R>(change.usageBefore,change.usageAfter)]
}

/** Trusted, scoped command service. Prepare once; retry the exact plan only.
 * No subscriptions, no UI state, no implicit writes during reads. */
export function createStructuredReviewRepository<R extends Records,K extends string,S extends Snapshot<R,K>>(
  repo:MultiScopeStudyRepository<R>,collectionId:string,feature:'grammar'|'kanji',label:string,revisionKey:K,
  library:{read:()=>Promise<S>;readReviewDay:(expected:Revision<K>,now:number)=>Promise<Sm2ReviewDay>},
  validateEntry:(entry:R['entries'])=>void,validateCards:(entries:readonly R['entries'][],cards:readonly R['cards'][])=>void
) {
  const scope={collectionId,feature}
  const {readReviewDay}=library
  const review=createStructuredSm2Review<R['cards']>(label)
  const prefix=feature+'-review:'
  const validateTail=(card:R['cards'],event:ReviewHistoryRecord|undefined)=>validateSm2HistoryTail(card,event,label)
  const revisions=(revision:RepositoryRevision,folderRevision:string)=>({[revisionKey]:revision,folderRevision}) as Revision<K>
  async function readKey<T extends RepositoryStore>(store:T,id:string,expected:Revision<K>) {
    const result=await repo.read(scope,store,{kind:'keys',ids:[id]},expected[revisionKey])
    return result.records[0]
  }
  async function authority(expected:Revision<K>) {
    const current=await readSharedFolderAuthority(repo,collectionId)
    if(!current||current.revision!==expected.folderRevision)throw new RepositoryError('conflict',`Shared folders changed. Reload ${label}.`)
  }
  async function target(expected:Revision<K>,id:string) {
    await authority(expected)
    const card=await readKey('cards',id,expected)
    if(!card)throw new RepositoryError('not-found',`${label} card was not found.`)
    const entry=await readKey('entries',card.entryId,expected)
    if(!entry)return corrupt(`${label} card has no entry.`)
    validateEntry(entry)
    const siblings=await repo.read(scope,'cards',{kind:'page',filter:{kind:'byEntry',entryId:entry.id},limit:3},expected[revisionKey])
    if(siblings.nextCursor!==null||!siblings.records.some(c=>equal(c,card)))return corrupt(`Invalid ${label} card pair.`)
    validateCards([entry],siblings.records)
    const count=sm2HistoryCount(card)
    const tail=count?await readKey('reviewHistory',sm2ReviewEventId(id,count-1),expected):undefined
    validateTail(card,tail)
    if(await readKey('reviewHistory',sm2ReviewEventId(id,count),expected))corrupt(`${label} history sequence already exists.`)
    if(!count) {
      const history=await repo.read(scope,'reviewHistory',{kind:'page',filter:{kind:'byCard',cardId:id},limit:1},expected[revisionKey])
      if(history.records.length)corrupt(`New ${label} card has review history.`)
    }
    return {card,tail}
  }
  function plan(kind:string,operationId:string,expected:Revision<K>,mutations:Mutation<R>[]):Request<R> {
    if(!operationId.trim()||operationId!==operationId.trim()||expected[revisionKey]===null)invalid(`Invalid ${label} review operation.`)
    return {collectionId,operationId:prefix+kind+':'+operationId,participants:[
      {feature,expectedRevision:expected[revisionKey],mutations},
      {feature:'folders',expectedRevision:expected.folderRevision,mutations:[]},
    ]}
  }
  function validate(request:Request<R>,kind:string) {
    validateMultiScopeCommit(request)
    const [g,f]=request.participants
    if(request.collectionId!==collectionId||!request.operationId.startsWith(prefix+kind+':')||
      request.participants.length!==2||g.feature!==feature||g.expectedRevision===null||
      f.feature!=='folders'||f.expectedRevision===null||f.mutations.length)invalid(`Invalid ${label} review transaction.`)
    return g.mutations
  }
  async function prepareRating(operationId:string,expected:Revision<K>,preview:Sm2ReviewPreview,rating:ReviewRating,now:number):Promise<StructuredRatingPlan<R>> {
    const {card}=await target(expected,preview.cardId)
    const day=await readReviewDay(expected,now)
    const change=review.applyReview(card,day,preview,rating,now,sm2ReviewEventId(card.id,sm2HistoryCount(card)))
    validateTail(change.after,change.event)
    return {request:plan('rate',operationId,expected,ratingMutations<R>(change)),change}
  }
  async function commitRating(prepared:StructuredRatingPlan<R>):Promise<StructuredRatingReceipt<R,K>> {
    const {request,change}=prepared
    const mutations=validate(request,'rate')
    if(!equal(mutations,ratingMutations<R>(change))||change.before.id!==change.after.id||
      change.after.scheduling.reviewCount!==change.before.scheduling.reviewCount+1)invalid('Invalid rating plan.')
    review.validateReviewChange(change)
    validateTail(change.after,change.event)
    const receipt=await repo.commitAcrossScopes(request)
    const moduleRevision=receipt.revisions.find(r=>r.feature===feature)?.revision
    const folderRevision=receipt.revisions.find(r=>r.feature==='folders')?.revision
    if(!moduleRevision||!folderRevision)throw new RepositoryError('unknown-outcome','Invalid review receipt.')
    return {receipt,undo:{...revisions(moduleRevision,folderRevision),change:structuredClone(change)}}
  }
  async function prepareUndo(operationId:string,token:StructuredUndoToken<R,K>) {
    const {change}=token
    review.validateReviewChange(change)
    const {card,tail}=await target(token,change.after.id)
    if(!tail)return invalid('No committed review to undo.')
    const usage=await readKey('dailyUsage',change.day,token)??null
    if(usage)review.validateDailyUsage(usage,change.day)
    const previousCount=sm2HistoryCount(change.before)
    const previous=previousCount?await readKey('reviewHistory',sm2ReviewEventId(card.id,previousCount-1),token):undefined
    validateTail(change.before,previous)
    const inverse=review.undoReview(card,usage,tail,change)
    return plan('undo',operationId,token,[{store:'cards',kind:'replace',record:inverse.card},
      {store:'reviewHistory',kind:'delete',id:inverse.deleteEventId},...usageMutation<R>(usage,inverse.usage)])
  }
  async function commitUndo(request:Request<R>) {
    const m=validate(request,'undo')
    const [card,event,usage]=m
    if(m.length<2||m.length>3||card.store!=='cards'||card.kind!=='replace'||event.store!=='reviewHistory'||event.kind!=='delete'||
      event.id!==sm2ReviewEventId(card.record.id,sm2HistoryCount(card.record))||
      (usage&&(usage.store!=='dailyUsage'||usage.kind==='insert')))invalid('Invalid undo plan.')
    return repo.commitAcrossScopes(request)
  }
  async function prepareMetadata(operationId:string,expected:Revision<K>,cardId:string,field:'flagged'|'suspended',value:boolean) {
    const {card}=await target(expected,cardId)
    if(field!=='flagged'&&field!=='suspended')return invalid('Invalid card metadata command.')
    const updated:R['cards']=field==='flagged'?setCardFlag(card,value):setCardSuspension(card,value)
    return updated===card?null:plan('metadata',operationId,expected,[{store:'cards',kind:'replace',record:updated}])
  }
  async function prepareReset(operationId:string,expected:Revision<K>,cardId:string,now:number) {
    const {card,tail}=await target(expected,cardId)
    if(!Number.isSafeInteger(now)||now<0||!Number.isFinite(new Date(now).getTime())||now<(card.lastResetAt??0)||now<(tail?.timestamp??0))invalid('Invalid reset timestamp or timestamp precedes card history.')
    const {dueAt,...scheduling}=getScheduler('sm2').initialize(now,DEFAULT_SM2_CONFIG)
    const updated:R['cards']={...card,dueAt,scheduling,lastResetAt:now,historySequenceOffset:sm2HistoryCount(card)}
    return equal(updated,card)?null:plan('metadata',operationId,expected,[{store:'cards',kind:'replace',record:updated}])
  }
  async function commitMetadata(request:Request<R>) {
    const mutations=validate(request,'metadata')
    if(mutations.length!==1||mutations[0].store!=='cards'||mutations[0].kind!=='replace')invalid('Invalid metadata plan.')
    return repo.commitAcrossScopes(request)
  }
  /** Publish only the one card changed by a confirmed Review command.
   * The base was fully validated at its revision; the atomic receipt proves
   * that neither hierarchy nor other module records changed in this commit.
   * Pin every verification read to the returned revision, including replay. */
  async function refreshSnapshot(base:Awaited<ReturnType<typeof library.read>>,request:Request<R>,receipt:MultiScopeRepositoryReceipt) {
    const [module,folder]=request.participants
    const moduleRevision=receipt.revisions.find(r=>r.feature===feature)?.revision
    const folderRevision=receipt.revisions.find(r=>r.feature==='folders')?.revision
    const mutations=module?.mutations??[]
    const [card]=mutations
    if(request.collectionId!==collectionId||!request.operationId.startsWith(prefix)||
      request.participants.length!==2||module?.feature!==feature||folder?.feature!=='folders'||
      module.expectedRevision!==base[revisionKey]||base.revision!==base[revisionKey]||
      folder.expectedRevision!==base.folderRevision||folder.mutations.length||
      receipt.operationId!==request.operationId||receipt.revisions.length!==2||
      !moduleRevision||moduleRevision===base[revisionKey]||folderRevision!==base.folderRevision||
      !card||card.store!=='cards'||card.kind!=='replace'||
      mutations.slice(1).some(m=>m.store!=='reviewHistory'&&m.store!=='dailyUsage'))
      throw new RepositoryError('conflict','Review receipt cannot update this library snapshot.')
    const index=base.cards.findIndex(c=>c.id===card.record.id)
    const old=base.cards[index]
    if(!old||old.entryId!==card.record.entryId||old.direction!==card.record.direction||old.position!==card.record.position)
      return corrupt('Review command changed card identity or order.')
    const verified=await readKey('cards',card.record.id,revisions(moduleRevision,folderRevision))
    if(!verified||!equal(verified,card.record))return corrupt(`Committed ${label} card does not match the review plan.`)
    // Ensure both scope revisions are still current before publication. No
    // history, entry, membership, or other card hydration is required.
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},folderRevision)
    await repo.read(scope,'settings',{kind:'keys',ids:[]},moduleRevision)
    const cards=base.cards.slice()
    cards[index]=verified
    return {...base,cards,revision:moduleRevision,...revisions(moduleRevision,folderRevision)}
  }
  return {readReviewDay,prepareRating,commitRating,prepareUndo,commitUndo,prepareMetadata,prepareReset,commitMetadata,refreshSnapshot}
}
