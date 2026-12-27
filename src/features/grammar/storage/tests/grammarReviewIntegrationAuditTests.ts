import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { RepositoryError } from '../../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository } from '../../../../shared/storage/repository/contracts'
import { createStudySession } from '../../../../shared/study/engine/session'
import { reconcileReviewQueue } from '../../../../shared/study/engine/reviewQueue'
import { createGrammarRepository } from '../grammarRepository'
import { createGrammarReviewRepository } from '../grammarReviewRepository'
import type { GrammarRepositoryRecords } from '../grammarRecords'
import { GRAMMAR_RECALL_DIRECTIONS } from '../grammarRecords'
import { validateGrammarReviewHistory } from '../grammarReviewHistory'
import { previewGrammarReview } from '../../study/review/grammarReview'
import { createGrammarReviewPoolCache, getGrammarReviewPool } from '../../study/adapters/grammarReviewPool'
import { getGrammarPracticePool } from '../../study/adapters/grammarStudyPool'
import { seedGrammarFolderFixture } from './grammarRepositoryTests'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'

type Repo=MultiScopeStudyRepository<GrammarRepositoryRecords>
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const scope={collectionId:'local-user',feature:'grammar'}
const at=new Date(2026,11,26,12).getTime()

export async function runGrammarReviewIntegrationAuditTests() {
  let passed=0,failed=0
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error('FAIL: '+name)}}
  const conflict=async(fn:()=>unknown)=>{try{await fn();return false}catch(error){return error instanceof RepositoryError&&error.code==='conflict'}}
  const repo=createMemoryRepository<GrammarRepositoryRecords>()
  await seedGrammarFolderFixture(repo)
  const library=createGrammarRepository(repo)
  const reads:string[]=[]
  const spy:Repo={read(...args){reads.push(args[0].feature+':'+args[1]+':'+args[2].kind);return repo.read(...args)},commit:r=>repo.commit(r),commitAcrossScopes:r=>repo.commitAcrossScopes(r)}
  const review=createGrammarReviewRepository(spy)
  await library.commit(await library.prepareCreate('seed-audit',await library.read(),Array.from({length:250},(_,i)=>({
    id:'audit-'+i,input:{grammar:'文法'+i,meaning:'Grammar '+i,formations:[],examples:[]},folderIds:[],
  })),at))
  const initial=await library.read(),selection=[CUSTOM_CONTENT_FOLDER_ID]
  const initialDay=await review.readReviewDay(initial,at)
  const initialPool=getGrammarReviewPool(initial,selection,initialDay,at)
  check('500 independent recall cards for 250 entries',initialPool.cards.length===500&&initialPool.eligibleCount===500)
  const card=initial.cards[0],sibling=initial.cards[1]
  let queue=reconcileReviewQueue(createStudySession([]),initialPool.ids,()=>0.5)
  check('Initial shuffle contains each eligible card once',queue.queue.length===500&&new Set(queue.queue).size===500)
  const plan=await review.prepareRating('audit-again',initial,previewGrammarReview(card,initialDay,at),'again',at)
  const rating=await review.commitRating(plan)
  reads.length=0
  let snapshot=await review.refreshSnapshot(initial,plan.request,rating.receipt)
  check('Rating refresh uses exactly three keyed reads',reads.join() === 'grammar:cards:keys,folders:settings:keys,grammar:settings:keys')
  const full=await library.read()
  check('Targeted rating matches full repository read',eq(snapshot.cards,full.cards)&&snapshot.revision===full.revision&&snapshot.grammarRevision===full.grammarRevision&&snapshot.folderRevision===full.folderRevision)
  check('Unchanged entries, hierarchy, assignments and settings reused',snapshot.entries===initial.entries&&snapshot.nodes===initial.nodes&&snapshot.effectiveFolderIds===initial.effectiveFolderIds&&snapshot.memberships===initial.memberships&&snapshot.settings===initial.settings)
  check('Only the changed card object is replaced',snapshot.cards[0]!==card&&snapshot.cards.slice(1).every((c,i)=>c===initial.cards[i+1]))
  check('Recall sibling remains independently due',snapshot.cards[1]===sibling&&snapshot.cards[1].dueAt===at)
  check('Base snapshot is not mutated',card.scheduling.reviewCount===0&&card.dueAt===at)
  const day=await review.readReviewDay(snapshot,at)
  const cache=createGrammarReviewPoolCache()
  const pool=cache(snapshot,selection,day,at)
  queue=reconcileReviewQueue(queue,pool.ids,()=>0.5)
  check('Rated card leaves live queue, sibling stays',!queue.queue.includes(card.id)&&queue.queue.includes(sibling.id)&&pool.eligibleCount===499)
  check('59 one-second evaluations reuse one projection',Array.from({length:59},(_,i)=>cache(snapshot,selection,day,at+(i+1)*1000)).every(p=>p===pool))
  const due=cache(snapshot,selection,day,at+60_000)
  queue=reconcileReviewQueue(queue,due.ids,()=>0.5)
  check('Exact learning deadline returns one card to queue',due!==pool&&due.eligibleCount===500&&queue.queue.filter(id=>id===card.id).length===1)
  check('Clock rollback removes newly due card again',!cache(snapshot,selection,day,at).ids.includes(card.id))
  check('Practice includes both directions irrespective of due time',getGrammarPracticePool(snapshot,selection,GRAMMAR_RECALL_DIRECTIONS).cards.length===500)
  check('Practice projection makes no persisted changes',eq((await library.read()).cards,snapshot.cards))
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
  const flag=await review.prepareMetadata('audit-flag',snapshot,card.id,'flagged',true)
  const flagged=await review.commitMetadata(flag!)
  reads.length=0
  snapshot=await review.refreshSnapshot(snapshot,flag!,flagged)
  check('Flag refresh bounded, schedule unchanged',reads.length===3&&snapshot.cards[0].flagged===true&&eq(snapshot.cards[0].scheduling,card.scheduling))
  const suspend=await review.prepareMetadata('audit-suspend',snapshot,card.id,'suspended',true)
  const suspended=await review.commitMetadata(suspend!)
  snapshot=await review.refreshSnapshot(snapshot,suspend!,suspended)
  const suspendedPool=getGrammarReviewPool(snapshot,selection,await review.readReviewDay(snapshot,at),at)
  check('Suspended card excluded immediately, sibling unaffected',suspendedPool.eligibleCount===499&&!suspendedPool.ids.includes(card.id)&&suspendedPool.ids.includes(sibling.id))
  const history=(await repo.read(scope,'reviewHistory',{kind:'page',filter:{kind:'all'},limit:10})).records
  validateGrammarReviewHistory(snapshot.cards,history)
  check('Metadata and undone rating leave no history',history.length===0)
  const resume=await review.prepareMetadata('audit-resume',snapshot,card.id,'suspended',false)
  const resumed=await review.commitMetadata(resume!)
  // Intervening folder authority write after commit but before publication.
  const marker=(await repo.read({...scope,feature:'folders'},'settings',{kind:'keys',ids:['study']})).records[0]
  await repo.commit({scope:{...scope,feature:'folders'},expectedRevision:snapshot.folderRevision,operationId:'audit-folder-change',mutations:[{store:'settings',kind:'replace',record:marker}]})
  check('Folder conflict after commit blocks publishing stale snapshot',await conflict(()=>review.refreshSnapshot(snapshot,resume!,resumed)))
  const recovered=await library.read()
  check('Full reload recovers committed resume',!recovered.cards[0].suspended&&recovered.cards[0].flagged===true)
  return {passed,failed}
}
