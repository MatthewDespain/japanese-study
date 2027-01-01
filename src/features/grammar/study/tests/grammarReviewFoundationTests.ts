import { createGrammarCard, GRAMMAR_SETTINGS } from '../../storage/grammarRecords'
import type { GrammarCardRecord, GrammarEntryRecord, GrammarRepositoryRecords } from '../../storage/grammarRecords'
import { createGrammarReviewDay, grammarReviewUsage, grammarSchedulingState, previewGrammarReview, applyGrammarReview, undoGrammarReview } from '../review/grammarReview'
import { getGrammarReviewPool } from '../adapters/grammarReviewPool'
import { getGrammarPracticePool } from '../adapters/grammarStudyPool'
import { getScheduler, DEFAULT_SM2_CONFIG, DEFAULT_DAILY_LIMITS, REVIEW_RATINGS, MINUTE_MS } from '../../../../shared/study/scheduling'
import { localReviewDay } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { encodeReviewHistory, decodeReviewHistory } from '../../../../shared/storage/repository/indexeddb/reviewCodec'
import { createBuiltInFolders } from '../../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'
import { createGrammarRepository } from '../../storage/grammarRepository'
import { seedGrammarFolderFixture } from '../../storage/tests/grammarRepositoryTests'

const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const now=new Date(2026,11,26,12,0,0).getTime()
const day=localReviewDay(now)
const fresh=(id:string,direction:'japanese-recall'|'english-recall'='japanese-recall')=>createGrammarCard(id,direction,now,0)
const settings={...GRAMMAR_SETTINGS,dailyLimits:{newCards:1,reviewCards:1}}
const recorded={id:day,newCards:0,reviewCards:0}

export async function runGrammarReviewFoundationTests() {
  let passed=0,failed=0
  function check(name:string,ok:boolean){if(ok)passed++;else{failed++;console.error('FAIL: '+name)}}
  function rejects(run:()=>unknown){try{run();return false}catch{return true}}
  async function rejectsAsync(run:()=>Promise<unknown>){try{await run();return false}catch{return true}}
  const a=fresh('a'), sibling=fresh('a','english-recall'), b=fresh('b')
  const empty=createGrammarReviewDay(now,null)
  const limited=createGrammarReviewDay(now,recorded,settings)
  check('Missing day uses zero and unlimited defaults without creating record',empty.storedUsage===null&&eq(grammarReviewUsage(empty,now),{newCards:0,reviewCards:0})&&eq(empty.limits,DEFAULT_DAILY_LIMITS))
  check('Settings and usage preserved independently',eq(limited.limits,settings.dailyLimits)&&eq(limited.storedUsage,recorded))
  check('Day and settings copied',limited.storedUsage!==recorded&&limited.limits!==settings.dailyLimits)
  check('Wrong-day counter rejected',rejects(()=>createGrammarReviewDay(now,{...recorded,id:'2000-01-01'})))
  check('Negative, fractional and extra usage fields rejected',rejects(()=>createGrammarReviewDay(now,{...recorded,newCards:-1}))&&rejects(()=>createGrammarReviewDay(now,{...recorded,reviewCards:0.5}))&&rejects(()=>createGrammarReviewDay(now,{...recorded,extra:1} as typeof recorded)))
  check('Invalid limits and timestamps rejected',rejects(()=>createGrammarReviewDay(now,null,{...settings,dailyLimits:{newCards:-1,reviewCards:null}}))&&rejects(()=>createGrammarReviewDay(-1,null)))
  const tomorrow=new Date(now);tomorrow.setHours(24,0,0,0)
  check('Old day context rejected at midnight',rejects(()=>grammarReviewUsage(limited,tomorrow.getTime())))
  check('Scheduling state reproduces indexed due and initial shared state',eq(grammarSchedulingState(a),getScheduler('sm2').initialize(now,DEFAULT_SM2_CONFIG)))
  const preview=previewGrammarReview(a,empty,now)
  check('Initial rating preview uses four exact approved first intervals',REVIEW_RATINGS.map(r=>preview.ratings[r].state.intervalMinutes).join()==='1,10,1440,4320')
  check('No immediate graduation on any first rating',REVIEW_RATINGS.every(r=>preview.ratings[r].state.stage==='learning'))
  check('Stable preview identical at same timestamp',eq(preview,previewGrammarReview(a,empty,now)))
  check('Preview blocks future and suspended cards',rejects(()=>previewGrammarReview({...a,dueAt:now+1},empty,now))&&rejects(()=>previewGrammarReview({...a,suspended:true},empty,now)))
  const exhausted=createGrammarReviewDay(now,{...recorded,newCards:1,reviewCards:1},settings)
  check('Preview blocks new card at exhausted limit',rejects(()=>previewGrammarReview(a,exhausted,now)))

  const original=canonicalJson(a)
  const result=applyGrammarReview(a,empty,preview,'again',now,'event-0')
  check('Apply is immutable, including nested state',canonicalJson(a)===original&&result.before!==a&&result.before.scheduling!==a.scheduling)
  check('Rating uses exact shared scheduler output',eq(grammarSchedulingState(result.after),preview.ratings.again.state))
  check('Card identity, entry, direction and position preserved',result.after.id===a.id&&result.after.entryId===a.entryId&&result.after.direction===a.direction&&result.after.position===a.position&&!('history' in result.after)&&!('dueAt' in result.after.scheduling))
  check('First new encounter creates one daily counter row',result.day===day&&result.usageBefore===null&&eq(result.usageAfter,{id:day,newCards:1,reviewCards:0}))
  check('Compact event contains only approved logical fields',Object.keys(result.event).sort().join()==='cardId,id,intervalAfter,intervalBefore,mode,rating,schedulerId,schedulerVersion,sequence,stageAfter,stageBefore,timestamp'&&result.event.sequence===0&&result.event.timestamp===now)
  check('Compact codec roundtrip preserves Grammar event',eq(decodeReviewHistory(result.event.id,encodeReviewHistory(result.event)),result.event))
  check('Sibling remains untouched',eq(sibling,fresh('a','english-recall')))
  check('Apply rejects stale card metadata or scheduling',rejects(()=>applyGrammarReview({...a,flagged:true},empty,preview,'good',now,'e'))&&rejects(()=>applyGrammarReview(result.after,empty,preview,'good',result.after.dueAt,'e')))
  check('Apply rechecks exhausted limit even after valid preview',rejects(()=>applyGrammarReview(a,exhausted,preview,'good',now,'e')))
  check('Apply rejects wrong card, invalid event ID and earlier submission',rejects(()=>applyGrammarReview(b,empty,preview,'again',now,'e'))&&rejects(()=>applyGrammarReview(a,empty,preview,'again',now,' '))&&rejects(()=>applyGrammarReview(a,empty,preview,'again',now-1,'e')))
  check('Apply rejects midnight rollover even if still due',rejects(()=>applyGrammarReview(a,createGrammarReviewDay(tomorrow.getTime(),null),preview,'again',tomorrow.getTime(),'e')))
  const later=applyGrammarReview(a,empty,preview,'again',now+1000,'later')
  check('Actual submission timestamp drives exact new due time',later.event.timestamp===now+1000&&later.after.dueAt===now+1000+MINUTE_MS)
  const undo=undoGrammarReview(result.after,result.usageAfter,result.event,result)
  check('Undo restores card and absence of first day row, deletes exact event',eq(undo.card,a)&&undo.usage===null&&undo.deleteEventId==='event-0')
  check('Undo rejects changed card, usage or event',rejects(()=>undoGrammarReview({...result.after,flagged:true},result.usageAfter,result.event,result))&&rejects(()=>undoGrammarReview(result.after,{id:day,newCards:2,reviewCards:0},result.event,result))&&rejects(()=>undoGrammarReview(result.after,result.usageAfter,{...result.event,rating:'easy'},result)))
  const firstFollowup=result.after.dueAt
  const followContext=createGrammarReviewDay(firstFollowup,{id:day,newCards:1,reviewCards:1},settings)
  const follow=applyGrammarReview(result.after,followContext,previewGrammarReview(result.after,followContext,firstFollowup),'good',firstFollowup,'event-1')
  check('Learning can continue at exhausted limits without incrementing counters',eq(follow.usageAfter,followContext.storedUsage)&&follow.event.sequence===1&&follow.after.scheduling.stage==='learning'&&follow.after.scheduling.intervalMinutes===10)
  const secondFollowup=follow.after.dueAt
  const graduateContext=createGrammarReviewDay(secondFollowup,follow.usageAfter,settings)
  const graduated=applyGrammarReview(follow.after,graduateContext,previewGrammarReview(follow.after,graduateContext,secondFollowup),'good',secondFollowup,'event-2')
  check('Learning graduation uses shared 1 day interval',graduated.after.scheduling.stage==='review'&&graduated.after.scheduling.intervalMinutes===1440)
  const reviewAt=graduated.after.dueAt
  const reviewDay=createGrammarReviewDay(reviewAt,null,settings)
  const reviewPreview=previewGrammarReview(graduated.after,reviewDay,reviewAt)
  const lapse=applyGrammarReview(graduated.after,reviewDay,reviewPreview,'again',reviewAt,'event-3')
  check('Graduated lapse uses relearning step and consumes review allowance',lapse.after.scheduling.stage==='relearning'&&lapse.after.scheduling.intervalMinutes===10&&lapse.after.scheduling.lapses===1&&lapse.usageAfter?.reviewCards===1)
  const learningNextDay=createGrammarReviewDay(lapse.after.dueAt,null)
  const recovery=applyGrammarReview(lapse.after,learningNextDay,previewGrammarReview(lapse.after,learningNextDay,lapse.after.dueAt),'good',lapse.after.dueAt,'event-4')
  check('Relearning does not create zero daily usage row',recovery.day===learningNextDay.day&&recovery.usageAfter===null&&recovery.after.scheduling.stage==='review')
  const longCard:GrammarCardRecord={...graduated.after,dueAt:reviewAt,scheduling:{...graduated.after.scheduling,intervalMinutes:20*1440,lapses:5,reviewCount:10}}
  const longPreview=previewGrammarReview(longCard,reviewDay,reviewAt)
  check('Hard, lapse and ease/fuzz use approved shared algorithm',REVIEW_RATINGS.every(r=>eq(longPreview.ratings[r],getScheduler('sm2').rate(grammarSchedulingState(longCard),r,{now:reviewAt,seed:longCard.id},DEFAULT_SM2_CONFIG))))
  const leech=applyGrammarReview(longCard,reviewDay,longPreview,'again',reviewAt,'leech')
  check('Sixth lapse marks leech and keeps 50 percent recovery',leech.after.scheduling.isLeech&&leech.after.scheduling.lapses===6&&leech.after.scheduling.recoveryDays===10)
  check('Stale interval preview cannot be forged',rejects(()=>applyGrammarReview(longCard,reviewDay,{...longPreview,ratings:{...longPreview.ratings,good:{...longPreview.ratings.good,state:{...longPreview.ratings.good.state,intervalMinutes:1}}}},'good',reviewAt,'e')))

  const nodes=createBuiltInFolders()
  const lesson=nodes.find(n=>n.type==='lesson')!
  const other=nodes.filter(n=>n.type==='lesson')[1]
  const custom=nodes.find(n=>n.id===CUSTOM_CONTENT_FOLDER_ID)!
  const entry=(id:string,position:number):GrammarEntryRecord=>({id,position,grammar:id,meaning:id,createdAt:now,updatedAt:now,formations:[],examples:[]})
  const future={...b,dueAt:now+120_000}
  const suspended={...fresh('c'),suspended:true}
  const source={nodes,entries:[entry('a',0),entry('b',1),entry('c',2)],cards:[a,sibling,a,future,suspended,fresh('orphan')],effectiveFolderIds:new Map([['a',[lesson.id,other.id]],['b',[custom.id]],['c',[lesson.id]]])}
  const flaggedSource={...source,cards:[{...a,flagged:true},sibling,{...future,flagged:true},{...suspended,flagged:true}]}
  const flaggedPool=getGrammarReviewPool(flaggedSource,[lesson.id,other.id,custom.id],empty,now,true)
  check('Flagged Review excludes unflagged, future and suspended cards',flaggedPool.ids.join()===a.id&&flaggedPool.counts.get(lesson.id)===1&&flaggedPool.eligibleCount===2)
  check('Flagged Review forecast includes flagged future only when selected',flaggedPool.forecast.total===2&&getGrammarReviewPool(flaggedSource,[],empty,now,true).ids.length===0)
  check('Flagged Review never bypasses daily limits',getGrammarReviewPool(flaggedSource,[lesson.id],exhausted,now,true).ids.length===0)
  const pool=getGrammarReviewPool(source,[lesson.id,other.id],empty,now)
  check('Both independent recall cards selected once, duplicate and orphan excluded',pool.ids.length===2&&pool.ids.includes(a.id)&&pool.ids.includes(sibling.id))
  check('Folder counts count cards once across shared ancestry',pool.counts.get(lesson.id)===2&&pool.counts.get(other.id)===2&&pool.counts.get(lesson.parentId!)===2)
  check('Global due count is independent of folder selection',getGrammarReviewPool(source,[],empty,now).eligibleCount===2)
  check('Resolved parent only does not re-expand deselected children',getGrammarReviewPool(source,[lesson.parentId!],empty,now).ids.length===0)
  check('Future card is not available but forecast includes it',getGrammarReviewPool(source,[custom.id],empty,now).forecast.shortly===1&&getGrammarReviewPool(source,[custom.id],empty,now).ids.length===0)
  check('Future card becomes due at exact timestamp',getGrammarReviewPool(source,[custom.id],empty,now+120_000).ids.join()===b.id)
  check('Global boundary reflects outside-folder due timestamp',pool.nextAt===future.dueAt)
  check('Daily allowance is eligibility not preallocated queue slots',getGrammarReviewPool(source,[lesson.id],limited,now).ids.length===2)
  check('Exhausted allowance removes both new cards and forecast reports blocked',getGrammarReviewPool(source,[lesson.id],exhausted,now).ids.length===0&&getGrammarReviewPool(source,[lesson.id],exhausted,now).forecast.blocked===2)
  check('Suspended card excluded from forecast',pool.forecast.total===2)
  check('Practice remains unrestricted by due times or daily usage',getGrammarPracticePool(source,[custom.id],['japanese-recall']).orderedIds.join()===b.id)

  // The existing Grammar repository reads one day's records without touching
  // entries, cards or history. Use a synthetic in-memory repository only.
  const repo=createMemoryRepository<GrammarRepositoryRecords>()
  await seedGrammarFolderFixture(repo)
  const service=createGrammarRepository(repo)
  const initial=await service.read()
  check('Uninitialized scope has read-only zero usage context',(await service.readReviewDay(initial,now)).storedUsage===null&&(await service.read()).grammarRevision===null)
  await service.commit(await service.prepareCreate('seed',initial,[{id:'first',input:{grammar:'〜ても',meaning:'Even if',formations:[],examples:[]},folderIds:[]}],now))
  const committed=await service.read()
  const scope={collectionId:'local-user',feature:'grammar'}
  await repo.commit({scope,expectedRevision:committed.grammarRevision,operationId:'seed-usage',mutations:[
    {store:'settings',kind:'replace',record:settings},
    {store:'dailyUsage',kind:'insert',record:{...recorded,newCards:1}},
    {store:'dailyUsage',kind:'insert',record:{id:'2000-01-01',newCards:77,reviewCards:88}},
  ]})
  const snapshot=await service.read()
  const reads:string[]=[]
  const spy:MultiScopeStudyRepository<GrammarRepositoryRecords>={...repo,read(...args){reads.push(args[0].feature+':'+args[1]+':'+args[2].kind);return repo.read(...args)}}
  const scoped=createGrammarRepository(spy)
  const dayContext=await scoped.readReviewDay(snapshot,now)
  check('Day read uses only pinned settings and requested counter',dayContext.storedUsage?.newCards===1&&dayContext.limits.newCards===1&&reads.every(r=>/:(settings|dailyUsage):keys$/.test(r))&&reads.filter(r=>r==='grammar:dailyUsage:keys').length===1)
  check('Historical days not read, no history hydration or writes',(await service.readReviewDay(snapshot,tomorrow.getTime())).storedUsage===null&&(await service.read()).grammarRevision===snapshot.grammarRevision)
  check('Stale Grammar revision rejected',await rejectsAsync(()=>service.readReviewDay(committed,now)))
  check('Stale folder revision rejected',await rejectsAsync(()=>service.readReviewDay({...snapshot,folderRevision:'wrong'},now)))
  await repo.commit({scope,expectedRevision:snapshot.grammarRevision,operationId:'malformed-day',mutations:[{store:'dailyUsage',kind:'replace',record:{...recorded,unknown:true} as typeof recorded}]})
  check('Malformed persisted usage fails closed',await rejectsAsync(async()=>service.readReviewDay(await service.read(),now)))
  return {passed,failed}
}
