import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'
import { createStudySession } from '../../../../shared/study/engine/session'
import { reconcileReviewQueue } from '../../../../shared/study/engine/reviewQueue'
import { createKanjiRepository } from '../kanjiRepository'
import { createKanjiReviewRepository } from '../kanjiReviewRepository'
import type { KanjiRepositoryRecords } from '../kanjiRecords'
import { KANJI_RECALL_DIRECTIONS } from '../kanjiRecords'
import { validateKanjiReviewHistory } from '../kanjiReviewHistory'
import { previewKanjiReview } from '../../study/review/kanjiReview'
import { createKanjiReviewPoolCache, getKanjiReviewPool } from '../../study/adapters/kanjiReviewPool'
import { getKanjiPracticePool } from '../../study/adapters/kanjiStudyPool'
import { seedKanjiFolderFixture } from './kanjiRepositoryTests'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'

type Repo=MultiScopeStudyRepository<KanjiRepositoryRecords>
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const scope={collectionId:'local-user',feature:'kanji'}
const at=new Date(2026,11,26,12).getTime()

export async function runKanjiReviewIntegrationAuditTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<KanjiRepositoryRecords>()) {
  let passed=0,failed=0
  const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;failures.push(name);console.error('FAIL: '+name)}}
  const conflict=async(fn:()=>unknown)=>{try{await fn();return false}catch(error){return error instanceof RepositoryError&&error.code==='conflict'}}
  const repo=await makeRepo()
  await seedKanjiFolderFixture(repo)
  const library=createKanjiRepository(repo)
  const empty=await library.read()
  const lesson=empty.nodes.find(n=>n.type==='lesson')!.id
  const reads:string[]=[]
  const spy:Repo={read(...args){reads.push(args[0].feature+':'+args[1]+':'+args[2].kind+('filter' in args[2]?':'+args[2].filter.kind:''));return repo.read(...args)},commit:r=>repo.commit(r),commitAcrossScopes:r=>repo.commitAcrossScopes(r)}
  const review=createKanjiReviewRepository(spy)
  await library.commit(await library.prepareCreate('seed-audit',await library.read(),Array.from({length:250},(_,i)=>({
    id:'audit-'+i,input:{character:String.fromCodePoint(0x4e00+i),meaning:'Kanji '+i,onyomi:[],kunyomi:[]},folderIds:i%2===0?[lesson,'shared-custom']:['shared-custom'],
  })),at))
  const initial=await library.read(),selection=[lesson,'shared-custom']
  const initialDay=await review.readReviewDay(initial,at)
  const initialPool=getKanjiReviewPool(initial,selection,initialDay,at)
  check('Overlapping lesson/custom membership never duplicates recall cards',initialPool.ids.length===500&&initialPool.counts.get(lesson)===250&&initialPool.counts.get('shared-custom')===500)
  check('Selected folder projection distinct from global count',getKanjiReviewPool(initial,[lesson],initialDay,at).cards.length===250&&getKanjiReviewPool(initial,[],initialDay,at).eligibleCount===500)
  check('500 independent recall cards for 250 entries',initialPool.cards.length===500&&initialPool.eligibleCount===500)
  const card=initial.cards[0],sibling=initial.cards[1]
  let queue=reconcileReviewQueue(createStudySession([]),initialPool.ids,()=>0.5)
  check('Initial shuffle contains each eligible card once',queue.queue.length===500&&new Set(queue.queue).size===500)
  reads.length=0
  const plan=await review.prepareRating('audit-again',initial,previewKanjiReview(card,initialDay,at),'again',at)
  check('Rating preparation has no unbounded scans',reads.every(r=>r.endsWith(':keys')||r==='kanji:cards:page:byEntry'||r==='kanji:reviewHistory:page:byCard'))
  const rating=await review.commitRating(plan)
  reads.length=0
  let snapshot=await review.refreshSnapshot(initial,plan.request,rating.receipt)
  check('Rating refresh uses exactly three keyed reads',reads.join() === 'kanji:cards:keys,folders:settings:keys,kanji:settings:keys')
  const full=await library.read()
  check('Targeted rating matches full repository read',eq(snapshot.cards,full.cards)&&snapshot.revision===full.revision&&snapshot.kanjiRevision===full.kanjiRevision&&snapshot.folderRevision===full.folderRevision)
  check('Unchanged entries, hierarchy, assignments and settings reused',snapshot.entries===initial.entries&&snapshot.nodes===initial.nodes&&snapshot.effectiveFolderIds===initial.effectiveFolderIds&&snapshot.memberships===initial.memberships&&snapshot.settings===initial.settings)
  check('Only the changed card object is replaced',snapshot.cards[0]!==card&&snapshot.cards.slice(1).every((c,i)=>c===initial.cards[i+1]))
  check('Recall sibling remains independently due',snapshot.cards[1]===sibling&&snapshot.cards[1].dueAt===at)
  check('Base snapshot is not mutated',card.scheduling.reviewCount===0&&card.dueAt===at)
  const day=await review.readReviewDay(snapshot,at)
  const cache=createKanjiReviewPoolCache()
  const pool=cache(snapshot,selection,day,at)
  queue=reconcileReviewQueue(queue,pool.ids,()=>0.5)
  check('Rated card leaves live queue, sibling stays',!queue.queue.includes(card.id)&&queue.queue.includes(sibling.id)&&pool.eligibleCount===499)
  check('59 one-second evaluations reuse one projection',Array.from({length:59},(_,i)=>cache(snapshot,selection,day,at+(i+1)*1000)).every(p=>p===pool))
  const due=cache(snapshot,selection,day,at+60_000)
  queue=reconcileReviewQueue(queue,due.ids,()=>0.5)
  check('Exact learning deadline returns one card to queue',due!==pool&&due.eligibleCount===500&&queue.queue.filter(id=>id===card.id).length===1)
  check('Clock rollback removes newly due card again',!cache(snapshot,selection,day,at).ids.includes(card.id))
  check('Practice includes both directions irrespective of due time',getKanjiPracticePool(snapshot,selection,KANJI_RECALL_DIRECTIONS).cards.length===500)
  check('Practice projection makes no persisted changes',(await library.read()).kanjiRevision===snapshot.kanjiRevision&&eq((await library.read()).cards,snapshot.cards))
  const replay=await review.commitRating(plan)
  check('Exact replay can recover same verified snapshot',replay.receipt.replayed&&eq((await review.refreshSnapshot(initial,plan.request,replay.receipt)).cards,snapshot.cards))
  check('Wrong receipt operation ID refused',await conflict(()=>review.refreshSnapshot(initial,plan.request,{...rating.receipt,operationId:'wrong'})))
  check('Wrong base revision refused',await conflict(()=>review.refreshSnapshot(snapshot,plan.request,rating.receipt)))
  const undo=await review.prepareUndo('audit-undo',rating.undo)
  const undone=await review.commitUndo(undo)
  reads.length=0
  snapshot=await review.refreshSnapshot(snapshot,undo,undone)
  check('Undo refresh same bounded reads and restored cards',reads.length===3&&eq(snapshot.cards,initial.cards))
  check('Undo rolls back current-day counter',(await review.readReviewDay(snapshot,at)).storedUsage===null)
  check('Old receipt rejected by live revision guard even with original base',await conflict(()=>review.refreshSnapshot(initial,plan.request,rating.receipt)))
  const flag=await library.prepareMetadata('audit-flag',snapshot,card.id,'flagged',true)
  const flagged=await library.commit(flag!)
  reads.length=0
  snapshot=await createKanjiRepository(spy).refreshCardSnapshot(snapshot,flag!,flagged)
  check('Flag refresh bounded, schedule unchanged',reads.length===3&&snapshot.cards[0].flagged===true&&eq(snapshot.cards[0].scheduling,card.scheduling))
  const suspend=await library.prepareMetadata('audit-suspend',snapshot,card.id,'suspended',true)
  const suspended=await library.commit(suspend!)
  snapshot=await createKanjiRepository(spy).refreshCardSnapshot(snapshot,suspend!,suspended)
  const suspendedPool=getKanjiReviewPool(snapshot,selection,await review.readReviewDay(snapshot,at),at)
  check('Suspended card excluded immediately, sibling unaffected',suspendedPool.eligibleCount===499&&!suspendedPool.ids.includes(card.id)&&suspendedPool.ids.includes(sibling.id))
  const history=(await repo.read(scope,'reviewHistory',{kind:'page',filter:{kind:'all'},limit:10})).records
  validateKanjiReviewHistory(snapshot.cards,history)
  check('Metadata and undone rating leave no history',history.length===0)
  const resume=await library.prepareMetadata('audit-resume',snapshot,card.id,'suspended',false)
  const resumed=await library.commit(resume!)
  // Intervening folder authority write after commit but before publication.
  const marker=(await repo.read({...scope,feature:'folders'},'settings',{kind:'keys',ids:['study']})).records[0]
  await repo.commit({scope:{...scope,feature:'folders'},expectedRevision:snapshot.folderRevision,operationId:'audit-folder-change',mutations:[{store:'settings',kind:'replace',record:marker}]})
  check('Folder conflict after commit blocks publishing stale snapshot',await conflict(()=>createKanjiRepository(spy).refreshCardSnapshot(snapshot,resume!,resumed)))
  const recovered=await library.read()
  check('Full reload recovers committed resume',!recovered.cards[0].suspended&&recovered.cards[0].flagged===true)
  // Reassign a reviewed entry; its sibling and schedule must not change.
  const assigned=await library.prepareMemberships('audit-move',recovered,[{entryId:card.entryId,folderIds:[CUSTOM_CONTENT_FOLDER_ID]}])
  await library.commit(assigned!)
  const moved=await library.read(), movedDay=await review.readReviewDay(moved,at)
  check('Moving entry updates due folder projection without losing cards',getKanjiReviewPool(moved,[CUSTOM_CONTENT_FOLDER_ID],movedDay,at).ids.length===2&&getKanjiReviewPool(moved,selection,movedDay,at).ids.length===498&&eq(moved.cards,recovered.cards))
  // Daily limits are enforced at rating, not by arbitrarily truncating the queue.
  await repo.commit({scope,expectedRevision:moved.kanjiRevision,operationId:'audit-limits',mutations:[{store:'settings',kind:'replace',record:{id:'study',kanjiVersion:1,dailyLimits:{newCards:1,reviewCards:0}}}]})
  const limited=await library.read(), limitedDay=await review.readReviewDay(limited,at)
  check('Configured allowance does not reserve queue slots',getKanjiReviewPool(limited,[CUSTOM_CONTENT_FOLDER_ID],limitedDay,at).ids.length===2)
  const limitedPlan=await review.prepareRating('audit-limit-rate',limited,previewKanjiReview(limited.cards[0],limitedDay,at),'again',at)
  const limitedReceipt=await review.commitRating(limitedPlan)
  const ratedLimited=await review.refreshSnapshot(limited,limitedPlan.request,limitedReceipt.receipt)
  const usedDay=await review.readReviewDay(ratedLimited,at)
  check('Exhausted new limit excludes all remaining new cards',getKanjiReviewPool(ratedLimited,selection,usedDay,at).eligibleCount===0)
  check('Due learning card bypasses exhausted new and zero review limits',getKanjiReviewPool(ratedLimited,[CUSTOM_CONTENT_FOLDER_ID],usedDay,at+60_000).ids.join()===card.id)
  const midnight=new Date(at);midnight.setHours(24,0,0,0)
  const nextDay=await review.readReviewDay(ratedLimited,midnight.getTime())
  check('Midnight restores allowance without writing a new usage row',nextDay.storedUsage===null&&getKanjiReviewPool(ratedLimited,[CUSTOM_CONTENT_FOLDER_ID],nextDay,midnight.getTime()).ids.length===2)
  const oldDayUndo=await review.prepareUndo('audit-old-day-undo',limitedReceipt.undo)
  const oldDayReceipt=await review.commitUndo(oldDayUndo)
  const afterUndo=await review.refreshSnapshot(ratedLimited,oldDayUndo,oldDayReceipt)
  check('Cross-day undo restores original schedule and removes original-day usage',eq(afterUndo.cards,limited.cards)&&(await review.readReviewDay(afterUndo,at)).storedUsage===null&&(await review.readReviewDay(afterUndo,midnight.getTime())).storedUsage===null)
  return {passed,failed,failures}
}
