import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import { openIndexedDbRepository } from '../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { encodeReviewHistory, decodeReviewHistory } from '../../../../shared/storage/repository/indexeddb/reviewCodec'
import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'
import { connectKanjiRepository } from '../openKanjiRepository'
import { SHARED_FOLDER_DATABASE_VERSION } from '../../../../shared/storage/repository/indexeddb/schema'
import { createKanjiRepository } from '../kanjiRepository'
import { createKanjiReviewRepository } from '../kanjiReviewRepository'
import type { KanjiRepositoryRecords } from '../kanjiRecords'
import { kanjiReviewEventId, validateKanjiReviewHistory } from '../kanjiReviewHistory'
import { previewKanjiReview } from '../../study/review/kanjiReview'
import { runKanjiReviewIntegrationAuditTests } from './kanjiReviewIntegrationAuditTests'
import { seedKanjiFolderFixture } from './kanjiRepositoryTests'

type Repo=MultiScopeStudyRepository<KanjiRepositoryRecords>
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const now=new Date(2026,11,26,12).getTime()
const scope={collectionId:'local-user',feature:'kanji'}
const input={character:'父',meaning:'Father',onyomi:['フ'],kunyomi:['ちち','とう']}
const page={kind:'page',filter:{kind:'all'},limit:50} as const
async function setup(repo:Repo) {
  await seedKanjiFolderFixture(repo)
  const library=createKanjiRepository(repo)
  await library.commit(await library.prepareCreate('seed',await library.read(),[{id:'kanji',input,folderIds:[]}],now))
  return {library,review:createKanjiReviewRepository(repo)}
}

export async function verifyKanjiReviewRepository(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<KanjiRepositoryRecords>()) {
  let passed=0;const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failures.push(label);console.error(label)}}
  const rejects=async(fn:()=>unknown,code?:string)=>{try{await fn();return false}catch(e){return !code||(e instanceof RepositoryError&&e.code===code)}}
  const repo=await makeRepo()
  const {library,review}=await setup(repo)
  const original=await library.read(),card=original.cards[0],sibling=original.cards[1]
  const history=async()=> (await repo.read(scope,'reviewHistory',page)).records
  const usage=async()=> (await repo.read(scope,'dailyUsage',page)).records
  const preview=previewKanjiReview(card,await review.readReviewDay(original,now),now)
  const foreignFeatures=['vocabulary','grammar']
  for(const feature of foreignFeatures)await repo.commit({scope:{...scope,feature},expectedRevision:null,operationId:'foreign',mutations:[
    {store:'entries',kind:'insert',record:original.entries[0]},{store:'cards',kind:'insert',record:card}
  ]})
  const foreignRecords=()=>Promise.all(foreignFeatures.flatMap(feature=>[
    repo.read({...scope,feature},'entries',page),repo.read({...scope,feature},'cards',page),
    repo.read({...scope,feature},'reviewHistory',page),repo.read({...scope,feature},'dailyUsage',page)
  ]))
  const foreign=await foreignRecords()
  const reads:string[]=[]
  const spy:Repo={read(...args){reads.push(args[1]+':'+args[2].kind+('filter' in args[2]?':'+args[2].filter.kind:''));return repo.read(...args)},commit:r=>repo.commit(r),commitAcrossScopes:r=>repo.commitAcrossScopes(r)}
  const tracked=createKanjiReviewRepository(spy)
  const plan=await tracked.prepareRating('rate',original,preview,'again',now)
  check('Preparation performs no write',eq((await library.read()).cards,original.cards)&&!(await history()).length&&!(await usage()).length)
  check('Reads are targeted and bounded',reads.every(r=>r.endsWith(':keys')||r==='cards:page:byEntry'||r==='reviewHistory:page:byCard'))
  check('Plan writes card, event, day only',plan.request.participants[0].mutations.map(m=>m.store).join()==='cards,reviewHistory,dailyUsage'&&plan.request.participants[1].mutations.length===0)
  check('Library refuses review transaction',await rejects(()=>library.commit(plan.request),'invalid-request'))
  check('Reject stale preview',await rejects(()=>review.prepareRating('bad',original,{...preview,revision:'wrong'},'again',now)))
  check('Reject stale folder revision',await rejects(()=>review.prepareRating('bad',{...original,folderRevision:'wrong'},preview,'again',now),'conflict'))
  const badCounter={...plan,change:{...plan.change,usageAfter:{...plan.change.usageAfter!,newCards:2}}}
  // Construct a matching write request with a forged count; validation must
  // reject the transition even if the envelope and mutations agree.
  const badRequest={...badCounter.request,participants:badCounter.request.participants.map(p=>({...p,mutations:p.mutations.map(m=>m.store==='dailyUsage'&&m.kind==='insert'?{...m,record:{...m.record,newCards:2}}:m)}))}
  check('Invalid counter transition rejected even with matching mutation',await rejects(()=>review.commitRating({...badCounter,request:badRequest})))
  const race=await review.prepareRating('race',original,preview,'hard',now)
  const broken:Repo={read:(...a)=>repo.read(...a),commit:r=>repo.commit(r),commitAcrossScopes:r=>repo.commitAcrossScopes({...r,participants:r.participants.map(p=>p.feature==='kanji'?{...p,mutations:[...p.mutations,{store:'entries',kind:'delete',id:'missing'}]}:p)})}
  check('Failed underlying transaction rejects',await rejects(()=>createKanjiReviewRepository(broken).commitRating(plan)))
  check('Failure leaves card, event and usage unchanged',eq((await library.read()).cards,original.cards)&&!(await history()).length&&!(await usage()).length)
  let calls=0
  const uncertain:Repo={read:(...a)=>repo.read(...a),commit:r=>repo.commit(r),commitAcrossScopes:async r=>{
    calls++
    const receipt=await repo.commitAcrossScopes(r)
    if(calls===1)throw new RepositoryError('unknown-outcome','lost receipt')
    return receipt
  }}
  const recovery=createKanjiReviewRepository(uncertain)
  check('Lost receipt remains unknown until retried',await rejects(()=>recovery.commitRating(plan),'unknown-outcome'))
  const rated=await recovery.commitRating(structuredClone(plan))
  check('Exact retry returns original receipt',rated.receipt.replayed&&calls===2)
  const after=await library.read()
  reads.length=0
  const scoped=await tracked.refreshSnapshot(original,plan.request,rated.receipt)
  check('Scoped refresh matches full read and preserves unchanged references',eq(scoped.cards,after.cards)&&scoped.kanjiRevision===after.kanjiRevision&&scoped.cards[1]===original.cards[1]&&scoped.entries===original.entries&&scoped.nodes===original.nodes)
  check('Scoped refresh performs only three key reads',reads.length===3&&reads.every(r=>r.endsWith(':keys')))
  check('Wrong receipt cannot publish',await rejects(()=>tracked.refreshSnapshot(original,plan.request,{...rated.receipt,operationId:'wrong'}),'conflict'))

  check('Verified receipt revisions match storage',rated.undo.kanjiRevision===after.kanjiRevision&&rated.undo.folderRevision===after.folderRevision)
  check('Exactly one card changed',eq(after.cards.find(c=>c.id===card.id),plan.change.after)&&eq(after.cards.find(c=>c.id===sibling.id),sibling))
  check('Again yields one minute',plan.change.after.dueAt===now+60000&&plan.change.after.scheduling.stage==='learning')
  check('Event stored with deterministic sequence',eq(await history(),[plan.change.event])&&plan.change.event.id===kanjiReviewEventId(card.id,0))
  check('Event compact codec is lossless',eq(decodeReviewHistory(plan.change.event.id,encodeReviewHistory(plan.change.event)),plan.change.event))
  check('Daily new allowance consumed only once',(await usage())[0].newCards===1&&(await usage())[0].reviewCards===0)
  check('Entries, assignments and foreign module unchanged',eq(after.entries,original.entries)&&eq(after.memberships,original.memberships)&&eq(await foreignRecords(),foreign))
  check('Concurrent prepared rating conflicts',await rejects(()=>review.commitRating(race),'conflict'))
  check('Same operation ID different valid plan rejected',await rejects(()=>review.commitRating({...race,request:{...race.request,operationId:plan.request.operationId}}),'operation-id-reused'))
  check('Review before due fails',await rejects(()=>previewKanjiReview(after.cards[0],{day:plan.change.day,storedUsage:plan.change.usageAfter,limits:{newCards:20,reviewCards:200}},now)))
  check('Tampered undo token fails before write',await rejects(()=>review.prepareUndo('bad-undo',{...rated.undo,change:{...rated.undo.change,usageBefore:{id:plan.change.day,newCards:4,reviewCards:0}}})))
  const undoPlan=await review.prepareUndo('undo',rated.undo)
  check('Undo targets only verified event/card/day',undoPlan.participants[0].mutations.map(m=>m.store+':'+m.kind).join()==='cards:replace,reviewHistory:delete,dailyUsage:delete')
  const undone=await review.commitUndo(undoPlan)
  check('Undo refresh restores original cards',eq((await review.refreshSnapshot(scoped,undoPlan,undone)).cards,original.cards))
  check('Stale rating receipt cannot refresh after undo',await rejects(()=>review.refreshSnapshot(original,plan.request,rated.receipt),'conflict'))

  check('Undo restores exact pre-rating card',eq((await library.read()).cards,original.cards))
  check('Undo removes original event and absent day row',!(await history()).length&&!(await usage()).length)
  const undoReplay=await review.commitUndo(undoPlan)
  check('Undo retry is idempotent',undoReplay.replayed&&eq(undoReplay.revisions,undone.revisions))
  check('Old receipt cannot undo again',await rejects(()=>review.prepareUndo('stale-undo',rated.undo),'conflict'))
  const ready=await library.read()
  const secondPlan=await review.prepareRating('rate-again',ready,previewKanjiReview(ready.cards[0],await review.readReviewDay(ready,now),now),'again',now)
  await review.commitRating(secondPlan)
  const learning=await library.read(),later=now+60000
  const learningPlan=await review.prepareRating('learn',learning,previewKanjiReview(learning.cards[0],await review.readReviewDay(learning,later),later),'good',later)
  check('Learning creates no extra daily usage write',learningPlan.request.participants[0].mutations.length===2&&learningPlan.change.event.sequence===1)
  const learned=await review.commitRating(learningPlan)
  check('Learning event chain preserved',(await history()).length===2&&(await usage())[0].newCards===1)
  validateKanjiReviewHistory((await library.read()).cards,await history())
  check('Complete history validator accepts chain',true)
  check('Missing sequence rejected',await rejects(async()=>validateKanjiReviewHistory((await library.read()).cards,(await history()).slice(1))))
  await review.commitUndo(await review.prepareUndo('undo-learning',learned.undo))
  check('Undo learning preserves original usage and prior event',(await history()).length===1&&(await usage())[0].newCards===1)
  const beforeFlag=await library.read()
  const flag=await library.prepareMetadata('flag',beforeFlag,card.id,'flagged',true)
  check('Flag changes one card only',flag?.participants[0].mutations.length===1)
  await library.commit(flag!)
  const flagged=await library.read()
  check('Flag leaves schedule and history unchanged',flagged.cards[0].flagged===true&&eq(flagged.cards[0].scheduling,beforeFlag.cards[0].scheduling)&&(await history()).length===1)
  check('Repeated flag is no-op',await library.prepareMetadata('flag-noop',flagged,card.id,'flagged',true)===null)
  await library.commit((await library.prepareMetadata('suspend',flagged,card.id,'suspended',true))!)
  const suspended=await library.read()
  check('Suspended card not eligible',await rejects(async()=>previewKanjiReview(suspended.cards[0],await review.readReviewDay(suspended,later),later)))
  await library.commit((await library.prepareMetadata('resume',suspended,card.id,'suspended',false))!)
  const resume=await library.read()
  const beforeFolder=await review.prepareRating('folder-race',resume,previewKanjiReview(resume.cards[0],await review.readReviewDay(resume,later),later),'good',later)
  const folderScope={...scope,feature:'folders'}
  const marker=(await repo.read(folderScope,'settings',{kind:'keys',ids:['study']})).records[0]
  await repo.commit({scope:folderScope,expectedRevision:resume.folderRevision,operationId:'folder-change',mutations:[{store:'settings',kind:'replace',record:marker}]})
  check('Folder revision change between prepare and commit rejects',await rejects(()=>review.commitRating(beforeFolder),'conflict'))
  const current=await library.read()
  check('Stale rating does not write history or counter',(await history()).length===1&&(await usage())[0].newCards===1)
  const otherPreview=previewKanjiReview(current.cards[1],await review.readReviewDay(current,now),now)
  const other=await review.commitRating(await review.prepareRating('other',current,otherPreview,'good',now))
  check('Second recall direction has independent event sequence',other.undo.change.event.sequence===0&&other.undo.change.event.cardId===sibling.id)
  check('Existing day row incremented',(await usage())[0].newCards===2)
  await review.commitUndo(await review.prepareUndo('undo-other',other.undo))
  check('Undo existing day decrements without removing it',(await usage()).length===1&&(await usage())[0].newCards===1)
  // Explicitly verify old receipt replay cannot be mistaken for fresh state.
  const replay=await review.commitRating(plan)
  check('Old rating replay cannot write again',replay.receipt.replayed&&(await history()).length===1)
  check('Old rating replay has stale revision',replay.undo.kanjiRevision!==(await library.read()).kanjiRevision)
  // Cross-midnight undo: restore the original day key regardless of current day.
  const midnight=new Date(2026,11,26,23,59,59).getTime()
  const midnightState=await library.read()
  const late=await review.commitRating(await review.prepareRating('midnight',midnightState,previewKanjiReview(midnightState.cards[1],await review.readReviewDay(midnightState,midnight),midnight),'good',midnight))
  const tomorrow=await review.readReviewDay(await library.read(),midnight+60000)
  check('Next day counter separate',tomorrow.day!==late.undo.change.day&&tomorrow.storedUsage===null)
  await review.commitUndo(await review.prepareUndo('midnight-undo',late.undo))
  check('Undo restores stored original day only',(await usage())[0].newCards===1&&(await usage()).length===1)
  const resetBase=await library.read(),beforeHistory=await history(),beforeUsage=await usage()
  const resetAt=now+30_000
  check('Reset rejects time before last encounter and invalid calendar times',await rejects(()=>library.prepareReset('early-reset',resetBase,card.id,now-1),'invalid-request')&&await rejects(()=>library.prepareReset('invalid-reset',resetBase,card.id,Number.MAX_SAFE_INTEGER),'invalid-request'))
  const resetPlan=(await library.prepareReset('reset',resetBase,card.id,resetAt))!
  const resetReceipt=await library.commit(resetPlan)
  const reset=await library.read(),resetCard=reset.cards.find(c=>c.id===card.id)!
  check('Reset clears current schedule and preserves identity, flag and lifetime offset',resetCard.scheduling.stage==='new'&&resetCard.scheduling.reviewCount===0&&resetCard.dueAt===resetAt&&resetCard.flagged===true&&resetCard.historySequenceOffset===1&&resetCard.lastResetAt===resetAt&&eq(reset.cards[1],resetBase.cards[1]))
  check('Reset retains review history and daily usage without refund',eq(await history(),beforeHistory)&&eq(await usage(),beforeUsage))
  check('Reset uses verified targeted refresh',eq((await library.refreshCardSnapshot(resetBase,resetPlan,resetReceipt)).cards,reset.cards))
  validateKanjiReviewHistory(reset.cards,await history())
  check('Reset card with previous history passes full integrity validation',true)
  const ratedAfterReset=await review.commitRating(await review.prepareRating('post-reset',reset,previewKanjiReview(resetCard,await review.readReviewDay(reset,resetAt),resetAt),'good',resetAt))
  const afterResetRating=await library.read()
  check('First rating after reset appends lifetime sequence and starts new cycle',ratedAfterReset.undo.change.event.sequence===1&&ratedAfterReset.undo.change.after.scheduling.reviewCount===1&&(await history()).length===2&&(await usage())[0].newCards===2)
  validateKanjiReviewHistory(afterResetRating.cards,await history())
  check('History accepts intentional reset before previous due timestamp',true)
  await review.commitUndo(await review.prepareUndo('post-reset-undo',ratedAfterReset.undo))
  check('Undo after reset restores reset card and prior history/usage',eq((await library.read()).cards,reset.cards)&&eq(await history(),beforeHistory)&&eq(await usage(),beforeUsage))
  // Regression: a previously flagged card retains explicit false when cleared.
  // Undo must restore that exact pre-rating record, not omit its metadata.
  const beforeUnflag=await library.read()
  await library.commit((await library.prepareMetadata('clear-before-rating',beforeUnflag,card.id,'flagged',false))!)
  const unflagged=await library.read()
  const unflaggedCard=unflagged.cards.find(c=>c.id===card.id)!
  const unflaggedPreview=previewKanjiReview(unflaggedCard,await review.readReviewDay(unflagged,resetAt),resetAt)
  const unflaggedRating=await review.commitRating(await review.prepareRating('unflagged-rating',unflagged,unflaggedPreview,'good',resetAt))
  await review.commitUndo(await review.prepareUndo('unflagged-undo',unflaggedRating.undo))
  check('Undo restores explicit false flag and exact pre-rating records',unflaggedCard.flagged===false&&eq((await library.read()).cards,unflagged.cards)&&eq(await history(),beforeHistory)&&eq(await usage(),beforeUsage))
  const final=await library.read()
  const deletePlan=await library.prepareDelete('delete',final,['kanji'])
  await library.commit(deletePlan)
  check('Library cascade deletes review history and both cards',!(await history()).length&&!(await library.read()).cards.length)
  check('Deletion retains historical daily usage',(await usage())[0].newCards===1)
  const limited=await makeRepo()
  const {library:limitedLibrary,review:limitedReview}=await setup(limited)
  const snapshot=await limitedLibrary.read()
  await limited.commit({scope,expectedRevision:snapshot.kanjiRevision,operationId:'limits',mutations:[
    {store:'settings',kind:'replace',record:{id:'study',kanjiVersion:1,dailyLimits:{newCards:1,reviewCards:1}}},
  ]})
  const rateAt=async(operationId:string,index:number,rating:'again'|'good',at:number)=>{
    const data=await limitedLibrary.read()
    const day=await limitedReview.readReviewDay(data,at)
    return limitedReview.commitRating(await limitedReview.prepareRating(operationId,data,previewKanjiReview(data.cards[index],day,at),rating,at))
  }
  const first=await rateAt('first',0,'good',now)
  check('Initial Good still learning',first.undo.change.after.scheduling.stage==='learning'&&first.undo.change.after.scheduling.intervalMinutes===1440)
  const firstDay=await limitedReview.readReviewDay(await limitedLibrary.read(),now)
  check('New limit blocks sibling even with fresh preview context',await rejects(async()=>previewKanjiReview((await limitedLibrary.read()).cards[1],firstDay,now)))
  const graduated=await rateAt('graduate',0,'good',first.undo.change.after.dueAt)
  check('Learning graduates without consuming either allowance',graduated.undo.change.after.scheduling.stage==='review'&&graduated.undo.change.usageAfter===null)
  const lapse=await rateAt('lapse',0,'again',graduated.undo.change.after.dueAt)
  check('Graduated Again consumes review allowance and enters relearning',lapse.undo.change.after.scheduling.stage==='relearning'&&lapse.undo.change.usageAfter?.reviewCards===1&&lapse.undo.change.after.scheduling.intervalMinutes===10)
  const relearned=await rateAt('relearn',0,'good',lapse.undo.change.after.dueAt)
  check('Relearning bypasses exhausted review allowance and leaves usage unchanged',relearned.undo.change.after.scheduling.stage==='review'&&eq(relearned.undo.change.usageBefore,relearned.undo.change.usageAfter))
  let leech=relearned
  for(let i=2;i<=6;i++){
    const lost=await rateAt('lapse-'+i,0,'again',leech.undo.change.after.dueAt)
    if(i===6){leech=lost;break}
    leech=await rateAt('relearn-'+i,0,'good',lost.undo.change.after.dueAt)
  }
  check('Sixth persisted lapse marks leech',leech.undo.change.after.scheduling.isLeech&&leech.undo.change.after.scheduling.lapses===6)
  const leechHistory=(await limited.read(scope,'reviewHistory',page)).records
  validateKanjiReviewHistory((await limitedLibrary.read()).cards,leechHistory)
  check('Full history chain valid through learning and six lapses',leechHistory.length===13)
  await limitedReview.commitUndo(await limitedReview.prepareUndo('undo-leech',leech.undo))
  check('Undo sixth lapse exactly restores previous leech state',(await limitedLibrary.read()).cards[0].scheduling.lapses===5&&!(await limitedLibrary.read()).cards[0].scheduling.isLeech)
  const beforeCorrupt=await limitedLibrary.read()
  const tailId=kanjiReviewEventId(beforeCorrupt.cards[0].id,beforeCorrupt.cards[0].scheduling.reviewCount-1)
  await limited.commit({scope,expectedRevision:beforeCorrupt.kanjiRevision,operationId:'damage',mutations:[{store:'reviewHistory',kind:'delete',id:tailId}]})
  const damaged=await limitedLibrary.read()
  const at=damaged.cards[0].dueAt
  check('Corrupt history tail prevents rating',await rejects(async()=>limitedReview.prepareRating('corrupt',damaged,previewKanjiReview(damaged.cards[0],await limitedReview.readReviewDay(damaged,at),at),'good',at),'corrupt'))
  // Exercise the actual browser connection's authority wrappers without touching
  // the production collection. The test owns the underlying repo lifetime.
  const connectionRepo=await makeRepo()
  const {library:connectedLibrary}=await setup(connectionRepo)
  let allowed=true,exclusiveCalls=0
  const connection=await connectKanjiRepository({
    databaseVersion:SHARED_FOLDER_DATABASE_VERSION,close(){},
    read:(...args)=>connectionRepo.read(...args),commit:r=>connectionRepo.commit(r),
    commitAcrossScopes:r=>connectionRepo.commitAcrossScopes(r)
  },{assert(){if(!allowed)throw new Error('Authority lost')},async exclusive(work){exclusiveCalls++;return work()}})
  const initial=connection.snapshot,service=connection.reviewService
  const connectedPreview=previewKanjiReview(initial.cards[0],await service.readReviewDay(initial,now),now)
  const connectedPlan=await service.prepareRating('connected',initial,connectedPreview,'hard',now)
  allowed=false
  check('Authority loss blocks rating read and commit',await rejects(()=>service.readReviewDay(initial,now))&&await rejects(()=>service.commitRating(connectedPlan)))
  check('Authority loss leaves both cards unchanged',eq((await connectedLibrary.read()).cards,initial.cards))
  allowed=true
  const connectedReceipt=await service.commitRating(connectedPlan)
  const connectedSnapshot=await service.refreshSnapshot(initial,connectedPlan.request,connectedReceipt.receipt)
  check('Guarded rating publishes expected ten-minute interval',connectedSnapshot.cards[0].dueAt===now+600000)
  const connectedUndo=await service.prepareUndo('connected-undo',connectedReceipt.undo)
  const connectedUndoReceipt=await service.commitUndo(connectedUndo)
  check('Guarded undo restores original cards and uses exclusive authority',eq((await service.refreshSnapshot(connectedSnapshot,connectedUndo,connectedUndoReceipt)).cards,initial.cards)&&exclusiveCalls===3)
  connection.close()
  check('Closed connection rejects review commands',await rejects(()=>service.readReviewDay(initial,now)))
  return {passed,failed:failures.length,failures}
}
export const runKanjiReviewRepositoryTests=()=>verifyKanjiReviewRepository()

export async function runNativeKanjiReviewRepositoryTests() {
  const names:string[]=[],opened:{close():void}[]=[]
  async function makeRepo(){
    const name='japanese-study-k5b-native-'+crypto.randomUUID()
    names.push(name)
    const repo=await openIndexedDbRepository<KanjiRepositoryRecords>({name})
    opened.push(repo);return repo
  }
  try {
    const checks=await verifyKanjiReviewRepository(makeRepo)
    const audit=await runKanjiReviewIntegrationAuditTests(makeRepo)
    const repo=await makeRepo(),name=names.at(-1)!
    const {library,review}=await setup(repo)
    const snapshot=await library.read()
    const plan=await review.prepareRating('persist',snapshot,previewKanjiReview(snapshot.cards[0],await review.readReviewDay(snapshot,now),now),'good',now)
    const receipt=await review.commitRating(plan)
    repo.close()
    const reopened=await openIndexedDbRepository<KanjiRepositoryRecords>({name,existingOnly:true});opened.push(reopened)
    const restored=createKanjiRepository(reopened),reviewRestored=createKanjiReviewRepository(reopened)
    const loaded=await restored.read()
    const history=await reopened.read(scope,'reviewHistory',page)
    const scoped=await reviewRestored.refreshSnapshot(snapshot,plan.request,receipt.receipt)
    const tests=[
      ['Native scoped refresh matches full reopened snapshot',eq(scoped.cards,loaded.cards)&&scoped.kanjiRevision===loaded.kanjiRevision&&scoped.folderRevision===loaded.folderRevision],
      ['Native scoped refresh retains sibling and folder projection',scoped.cards[1]===snapshot.cards[1]&&scoped.nodes===snapshot.nodes],
      ['Reopen preserves exact card',eq(loaded.cards[0],plan.change.after)],
      ['Reopen preserves compact event',eq(history.records,[plan.change.event])],
      ['Reopen preserves usage',(await reviewRestored.readReviewDay(loaded,now)).storedUsage?.newCards===1],
      ['Reopen replays rating receipt',(await reviewRestored.commitRating(plan)).receipt.replayed],
    ] as const
    const undoPlan=await reviewRestored.prepareUndo('persist-undo',receipt.undo)
    const undoReceipt=await reviewRestored.commitUndo(undoPlan)
    const scopedUndo=await reviewRestored.refreshSnapshot(scoped,undoPlan,undoReceipt)
    const undoChecks=[
      ['Native scoped undo restores original card pair',eq(scopedUndo.cards,snapshot.cards)],
      ['Reopened undo restores original card',eq((await restored.read()).cards,snapshot.cards)],
      ['Reopened undo removes persisted event',!(await reopened.read(scope,'reviewHistory',page)).records.length],
      ['Reopened undo removes first day row',(await reviewRestored.readReviewDay(await restored.read(),now)).storedUsage===null],
    ] as const
    const all=[...tests,...undoChecks]
    return {passed:checks.passed+audit.passed+all.filter(([,ok])=>ok).length,failed:checks.failed+audit.failed+all.filter(([,ok])=>!ok).length,failures:[...checks.failures,...audit.failures,...all.filter(([,ok])=>!ok).map(([label])=>label)]}
  }finally{
    for(const repo of opened)repo.close()
    for(const name of names)await new Promise<void>((resolve,reject)=>{
      const req=indexedDB.deleteDatabase(name)
      req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Native Kanji Review cleanup blocked'))
    })
  }
}
