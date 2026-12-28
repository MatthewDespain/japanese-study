import { RepositoryError } from '../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, MultiScopeRepositoryCommit, RepositoryMutation, RepositoryStore, MultiScopeRepositoryReceipt, DailyUsageRecord } from '../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { validateMultiScopeCommit } from '../../../shared/storage/repository/validation'
import { readSharedFolderAuthority } from '../../../shared/folders/repository/sharedFolderAuthority'
import { DEFAULT_SM2_CONFIG, getScheduler } from '../../../shared/study/scheduling'
import { setCardFlag, setCardSuspension } from '../../../shared/study/metadata/cardMetadata'
import type { ReviewRating } from '../../../shared/study/scheduling'
import { applyGrammarReview, undoGrammarReview, validateGrammarDailyUsage, validateGrammarReviewChange } from '../study/review/grammarReview'
import type { GrammarReviewChange, GrammarReviewPreview } from '../study/review/grammarReview'
import { createGrammarRepository } from './grammarRepository'
import type { GrammarRevision } from './grammarRepository'
import { grammarHistoryCount, validateStoredGrammarCards, validateStoredGrammarEntry } from './grammarRecords'
import type { GrammarRepositoryRecords, GrammarCardRecord } from './grammarRecords'
import { grammarReviewEventId, validateGrammarHistoryTail } from './grammarReviewHistory'

type Records = GrammarRepositoryRecords
type Repo = MultiScopeStudyRepository<Records>
type Request = MultiScopeRepositoryCommit<Records>
type Mutation = RepositoryMutation<Records>
const equal = (a:unknown,b:unknown) => canonicalJson(a) === canonicalJson(b)
const invalid = (message:string):never => { throw new RepositoryError('invalid-request',message) }
const corrupt = (message:string):never => { throw new RepositoryError('corrupt',message) }

export interface GrammarRatingPlan { readonly request: Request; readonly change: GrammarReviewChange }
export interface GrammarUndoToken extends GrammarRevision { readonly change: GrammarReviewChange }
export interface GrammarRatingReceipt { readonly receipt: MultiScopeRepositoryReceipt; readonly undo: GrammarUndoToken }

function usageMutation(before:DailyUsageRecord|null,after:DailyUsageRecord|null):Mutation[] {
  if(equal(before,after))return []
  return after ? [{store:'dailyUsage',kind:before?'replace':'insert',record:after}] :
    [{store:'dailyUsage',kind:'delete',id:before!.id}]
}
function ratingMutations(change:GrammarReviewChange):Mutation[] {
  return [{store:'cards',kind:'replace',record:change.after},{store:'reviewHistory',kind:'insert',record:change.event},
    ...usageMutation(change.usageBefore,change.usageAfter)]
}

/** Trusted, scoped command service. Prepare once; retry the exact plan only.
 * No subscriptions, no UI state, no implicit writes during reads. */
export function createGrammarReviewRepository(repo:Repo,collectionId='local-user') {
  const scope={collectionId,feature:'grammar'}
  const library=createGrammarRepository(repo,collectionId)
  const readReviewDay=library.readReviewDay
  async function readKey<K extends RepositoryStore>(store:K,id:string,expected:GrammarRevision) {
    const result=await repo.read(scope,store,{kind:'keys',ids:[id]},expected.grammarRevision)
    return result.records[0]
  }
  async function authority(expected:GrammarRevision) {
    const current=await readSharedFolderAuthority(repo,collectionId)
    if(!current||current.revision!==expected.folderRevision)throw new RepositoryError('conflict','Shared folders changed. Reload Grammar.')
  }
  async function target(expected:GrammarRevision,id:string) {
    await authority(expected)
    const card=await readKey('cards',id,expected)
    if(!card)throw new RepositoryError('not-found','Grammar card was not found.')
    const entry=await readKey('entries',card.entryId,expected)
    if(!entry)return corrupt('Grammar card has no entry.')
    validateStoredGrammarEntry(entry)
    const siblings=await repo.read(scope,'cards',{kind:'page',filter:{kind:'byEntry',entryId:entry.id},limit:3},expected.grammarRevision)
    if(siblings.nextCursor!==null||!siblings.records.some(c=>equal(c,card)))return corrupt('Invalid Grammar card pair.')
    validateStoredGrammarCards([entry],siblings.records)
    const count=grammarHistoryCount(card)
    const tail=count?await readKey('reviewHistory',grammarReviewEventId(id,count-1),expected):undefined
    validateGrammarHistoryTail(card,tail)
    if(await readKey('reviewHistory',grammarReviewEventId(id,count),expected))corrupt('Grammar history sequence already exists.')
    if(!count) {
      const history=await repo.read(scope,'reviewHistory',{kind:'page',filter:{kind:'byCard',cardId:id},limit:1},expected.grammarRevision)
      if(history.records.length)corrupt('New Grammar card has review history.')
    }
    return {card,tail}
  }
  function plan(kind:string,operationId:string,expected:GrammarRevision,mutations:Mutation[]):Request {
    if(!operationId.trim()||operationId!==operationId.trim()||expected.grammarRevision===null)invalid('Invalid Grammar review operation.')
    return {collectionId,operationId:'grammar-review:'+kind+':'+operationId,participants:[
      {feature:'grammar',expectedRevision:expected.grammarRevision,mutations},
      {feature:'folders',expectedRevision:expected.folderRevision,mutations:[]},
    ]}
  }
  function validate(request:Request,kind:string) {
    validateMultiScopeCommit(request)
    const [g,f]=request.participants
    if(request.collectionId!==collectionId||!request.operationId.startsWith('grammar-review:'+kind+':')||
      request.participants.length!==2||g.feature!=='grammar'||g.expectedRevision===null||
      f.feature!=='folders'||f.expectedRevision===null||f.mutations.length)invalid('Invalid Grammar review transaction.')
    return g.mutations
  }
  async function prepareRating(operationId:string,expected:GrammarRevision,preview:GrammarReviewPreview,rating:ReviewRating,now:number):Promise<GrammarRatingPlan> {
    const {card}=await target(expected,preview.cardId)
    const day=await readReviewDay(expected,now)
    const change=applyGrammarReview(card,day,preview,rating,now,grammarReviewEventId(card.id,grammarHistoryCount(card)))
    validateGrammarHistoryTail(change.after,change.event)
    return {request:plan('rate',operationId,expected,ratingMutations(change)),change}
  }
  async function commitRating(prepared:GrammarRatingPlan):Promise<GrammarRatingReceipt> {
    const {request,change}=prepared
    const mutations=validate(request,'rate')
    if(!equal(mutations,ratingMutations(change))||change.before.id!==change.after.id||
      change.after.scheduling.reviewCount!==change.before.scheduling.reviewCount+1)invalid('Invalid rating plan.')
    validateGrammarReviewChange(change)
    validateGrammarHistoryTail(change.after,change.event)
    const receipt=await repo.commitAcrossScopes(request)
    const grammarRevision=receipt.revisions.find(r=>r.feature==='grammar')?.revision
    const folderRevision=receipt.revisions.find(r=>r.feature==='folders')?.revision
    if(!grammarRevision||!folderRevision)throw new RepositoryError('unknown-outcome','Invalid review receipt.')
    return {receipt,undo:{grammarRevision,folderRevision,change:structuredClone(change)}}
  }
  async function prepareUndo(operationId:string,token:GrammarUndoToken) {
    const {change}=token
    validateGrammarReviewChange(change)
    const {card,tail}=await target(token,change.after.id)
    if(!tail)return invalid('No committed review to undo.')
    const usage=await readKey('dailyUsage',change.day,token)??null
    if(usage)validateGrammarDailyUsage(usage,change.day)
    const previousCount=grammarHistoryCount(change.before)
    const previous=previousCount?await readKey('reviewHistory',grammarReviewEventId(card.id,previousCount-1),token):undefined
    validateGrammarHistoryTail(change.before,previous)
    const inverse=undoGrammarReview(card,usage,tail,change)
    return plan('undo',operationId,token,[{store:'cards',kind:'replace',record:inverse.card},
      {store:'reviewHistory',kind:'delete',id:inverse.deleteEventId},...usageMutation(usage,inverse.usage)])
  }
  async function commitUndo(request:Request) {
    const m=validate(request,'undo')
    const [card,event,usage]=m
    if(m.length<2||m.length>3||card.store!=='cards'||card.kind!=='replace'||event.store!=='reviewHistory'||event.kind!=='delete'||
      event.id!==grammarReviewEventId(card.record.id,grammarHistoryCount(card.record))||
      (usage&&(usage.store!=='dailyUsage'||usage.kind==='insert')))invalid('Invalid undo plan.')
    return repo.commitAcrossScopes(request)
  }
  async function prepareMetadata(operationId:string,expected:GrammarRevision,cardId:string,field:'flagged'|'suspended',value:boolean) {
    const {card}=await target(expected,cardId)
    if(field!=='flagged'&&field!=='suspended')return invalid('Invalid card metadata command.')
    const updated:GrammarCardRecord=field==='flagged'?setCardFlag(card,value):setCardSuspension(card,value)
    return updated===card?null:plan('metadata',operationId,expected,[{store:'cards',kind:'replace',record:updated}])
  }
  async function prepareReset(operationId:string,expected:GrammarRevision,cardId:string,now:number) {
    const {card,tail}=await target(expected,cardId)
    if(!Number.isSafeInteger(now)||now<0||!Number.isFinite(new Date(now).getTime())||now<(card.lastResetAt??0)||now<(tail?.timestamp??0))invalid('Invalid reset timestamp or timestamp precedes card history.')
    const {dueAt,...scheduling}=getScheduler('sm2').initialize(now,DEFAULT_SM2_CONFIG)
    const updated:GrammarCardRecord={...card,dueAt,scheduling,lastResetAt:now,historySequenceOffset:grammarHistoryCount(card)}
    return equal(updated,card)?null:plan('metadata',operationId,expected,[{store:'cards',kind:'replace',record:updated}])
  }
  async function commitMetadata(request:Request) {
    const mutations=validate(request,'metadata')
    if(mutations.length!==1||mutations[0].store!=='cards'||mutations[0].kind!=='replace')invalid('Invalid metadata plan.')
    return repo.commitAcrossScopes(request)
  }
  /** Publish only the one card changed by a confirmed Review command.
   * The base was fully validated at its revision; the atomic receipt proves
   * that neither hierarchy nor other module records changed in this commit.
   * Pin every verification read to the returned revision, including replay. */
  async function refreshSnapshot(base:Awaited<ReturnType<typeof library.read>>,request:Request,receipt:MultiScopeRepositoryReceipt) {
    const [grammar,folder]=request.participants
    const grammarRevision=receipt.revisions.find(r=>r.feature==='grammar')?.revision
    const folderRevision=receipt.revisions.find(r=>r.feature==='folders')?.revision
    const mutations=grammar?.mutations??[]
    const [card]=mutations
    if(request.collectionId!==collectionId||!request.operationId.startsWith('grammar-review:')||
      request.participants.length!==2||grammar?.feature!=='grammar'||folder?.feature!=='folders'||
      grammar.expectedRevision!==base.grammarRevision||base.revision!==base.grammarRevision||
      folder.expectedRevision!==base.folderRevision||folder.mutations.length||
      receipt.operationId!==request.operationId||receipt.revisions.length!==2||
      !grammarRevision||grammarRevision===base.grammarRevision||folderRevision!==base.folderRevision||
      !card||card.store!=='cards'||card.kind!=='replace'||
      mutations.slice(1).some(m=>m.store!=='reviewHistory'&&m.store!=='dailyUsage'))
      throw new RepositoryError('conflict','Review receipt cannot update this library snapshot.')
    const index=base.cards.findIndex(c=>c.id===card.record.id)
    const old=base.cards[index]
    if(!old||old.entryId!==card.record.entryId||old.direction!==card.record.direction||old.position!==card.record.position)
      return corrupt('Review command changed card identity or order.')
    const verified=await readKey('cards',card.record.id,{grammarRevision,folderRevision})
    if(!verified||!equal(verified,card.record))return corrupt('Committed Grammar card does not match the review plan.')
    // Ensure both scope revisions are still current before publication. No
    // history, entry, membership, or other card hydration is required.
    await repo.read({collectionId,feature:'folders'},'settings',{kind:'keys',ids:[]},folderRevision)
    await repo.read(scope,'settings',{kind:'keys',ids:[]},grammarRevision)
    const cards=base.cards.slice()
    cards[index]=verified
    return {...base,cards,revision:grammarRevision,grammarRevision,folderRevision}
  }
  return {readReviewDay,prepareRating,commitRating,prepareUndo,commitUndo,prepareMetadata,prepareReset,commitMetadata,refreshSnapshot}
}
