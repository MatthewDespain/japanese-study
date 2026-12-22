import { REPOSITORY_STORES, RepositoryError } from '../../../shared/storage/repository/contracts'
import type { AsyncStudyRepository, RepositoryCommit, RepositoryMutation, RepositoryStore } from '../../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { encodeRecord } from '../../../shared/storage/repository/indexeddb/records'
import { localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { alignVocabularyPositions } from '../storage/migration/vocabularyRecordOrder'
import { readScopedVocabulary } from '../storage/live/vocabularyScopedHydration'
import { projectVocabularyRecords, projectVocabularyCard } from '../storage/migration/vocabularyMigration'
import type { VocabularyMigrationPlan, VocabularyMigrationRecords, VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { stagePlan, verifyVocabularyPlan } from '../storage/migration/stageVocabularyMigration'
import { VOCABULARY_SCOPE, VocabularyRepositorySession, diffVocabularyRecords } from '../storage/live/vocabularyRepositorySession'
import type { VocabularySnapshot } from '../storage/live/vocabularyRepositorySession'
import { applyVocabularyReview, dailyReviewUsage, eligibleVocabularyReviews, previewVocabularyReview, undoVocabularyReview, vocabularyHistoryCount, vocabularySchedulingState } from '../study/review/vocabularyReview'
import { applyVocabularyCardAction } from '../study/review/vocabularyCardMetadata'
import { applyVocabularyDeletion, planBulkDeletion } from '../library/utils/bulkVocabularyDeletion'
import { createVocabularyFixture } from './vocabularyFixture'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
type Mutation = RepositoryMutation<VocabularyRepositoryRecords>
type Commit = RepositoryCommit<VocabularyRepositoryRecords>
export type TransactionCase = { size: number; history: number }
export const TRANSACTION_CASES: readonly TransactionCase[] = [{size:100,history:0},{size:100,history:5},{size:1000,history:5},{size:1000,history:25}]
export const EXTENDED_TRANSACTION_CASE = {size:5000,history:5}
export const TRANSACTION_OPERATIONS = ['add-one','edit-one','import-100','delete-first-10','rate-cold-day','rate-warm-day','rate-prepared-commit','undo','flag','suspend','stale-revision','competing-writes'] as const
type Operation = typeof TRANSACTION_OPERATIONS[number]
const enc = new TextEncoder()
const bytes = (v: unknown) => enc.encode(canonicalJson(v)).length
const eq = (a: unknown,b: unknown) => canonicalJson(a)===canonicalJson(b)
const key = (m: Mutation) => JSON.stringify([m.store,m.kind==='delete'?m.id:m.record.id])
const ordered = (mutations: readonly Mutation[]) => [...mutations].sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0)
const project = (s: VocabularySnapshot) => projectVocabularyRecords(s.vocabulary,s.folders)
const operationId = () => crypto.randomUUID()
function request(revision: string, mutations: readonly Mutation[]): Commit { return { scope:VOCABULARY_SCOPE,expectedRevision:revision,operationId:operationId(),mutations } }
export function summarizeSamples(samples: number[]) {
  if (!samples.length || samples.some(v=>!Number.isFinite(v)||v<0)) throw new Error('Invalid timing samples')
  const sorted=[...samples].sort((a,b)=>a-b), mid=Math.floor(sorted.length/2)
  return { samples, minMs:sorted[0], medianMs:sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2,p95Ms:sorted[Math.ceil(sorted.length*0.95)-1],maxMs:sorted.at(-1)! }
}
export function mutationMetrics(mutations: readonly Mutation[]) {
  const byStore=Object.fromEntries(REPOSITORY_STORES.map(s=>[s,{insert:0,replace:0,delete:0}])) as Record<RepositoryStore,{insert:number;replace:number;delete:number}>
  let envelopeUtf8Bytes=0,deleteKeyUtf8Bytes=0
  for(const m of mutations){
    byStore[m.store][m.kind]++
    if(m.kind==='delete')deleteKeyUtf8Bytes+=bytes([VOCABULARY_SCOPE.collectionId,VOCABULARY_SCOPE.feature,m.id])
    else envelopeUtf8Bytes+=bytes(encodeRecord(VOCABULARY_SCOPE,m.store,m.record))
  }
  return {byStore,domainMutations:mutations.length,envelopeUtf8Bytes,deleteKeyUtf8Bytes}
}
export function validateTransactionOptions(options:TransactionCase,runs:number,warmups:number) {
  if (![...TRANSACTION_CASES,EXTENDED_TRANSACTION_CASE,{size:20,history:2}].some(c=>c.size===options.size&&c.history===options.history)) throw new Error('Unapproved benchmark dataset')
  if(!Number.isSafeInteger(runs)||runs<1||runs>20||!Number.isSafeInteger(warmups)||warmups<0||warmups>3) throw new Error('Invalid repetitions (1–20 runs, 0–3 warmups)')
}

interface Scenario {
  before:VocabularySnapshot
  after:VocabularySnapshot
  prepare:(session:VocabularyRepositorySession)=>()=>Promise<unknown>
}
export function createTransactionFixture(options:TransactionCase) {
  const fixture=createVocabularyFixture({...options,seed:42,historyDistribution:'exact'})
  const baseline:VocabularySnapshot={vocabulary:fixture.data,folders:fixture.folderData}
  const {now}=fixture, active=eligibleVocabularyReviews(fixture.data,now)[0]
  if(!active)throw new Error('No active card in benchmark')
  const batch=createVocabularyFixture({size:100,seed:43,history:0})
  const addedWords=batch.data.words.map(w=>({...w,id:'audit-import-'+w.id,japanese:w.japanese+'追加'}))
  const addedCards=batch.data.cards.map(c=>({...c,id:'audit-import-'+c.id,wordId:'audit-import-'+c.wordId}))
  const addedMemberships=addedWords.map(w=>({wordId:w.id,folderId:baseline.folders.folders[0].id}))
  const reviewId='audit-next-review'
  function generic(after:VocabularySnapshot):Scenario {
    return {before:baseline,after,prepare:s=>{
      // The independent full fixture defines the intended mutation, but actual
      // commands must retain the live scoped card references and settings.
      const live=s.current(), oldWords=new Map(baseline.vocabulary.words.map(w=>[w.id,w])), liveWords=new Map(live.vocabulary.words.map(w=>[w.id,w]))
      const liveCards=new Map(live.vocabulary.cards.map(c=>[c.id,c]))
      const next={...live.vocabulary,
        words:after.vocabulary.words===baseline.vocabulary.words?live.vocabulary.words:after.vocabulary.words.map(w=>oldWords.get(w.id)===w?liveWords.get(w.id)!:w),
        cards:after.vocabulary.cards===baseline.vocabulary.cards?live.vocabulary.cards:after.vocabulary.cards.map(c=>liveCards.get(c.id)??c)}
      const folders=after.folders===baseline.folders?live.folders:{...live.folders,memberships:[...live.folders.memberships,...after.folders.memberships.slice(baseline.folders.memberships.length)]}
      return ()=>s.run(()=>s.setFolders(folders)&&s.setVocabulary(next),Boolean)
    }}
  }
  function append(count:number):Scenario {
    return generic({vocabulary:{...baseline.vocabulary,words:[...baseline.vocabulary.words,...addedWords.slice(0,count)],cards:[...baseline.vocabulary.cards,...addedCards.slice(0,2*count)]},folders:{...baseline.folders,memberships:[...baseline.folders.memberships,...addedMemberships.slice(0,count)]}})
  }
  function edited(suffix:string) {
    const word={...baseline.vocabulary.words[0],meaning:baseline.vocabulary.words[0].meaning+suffix,updatedAt:now}
    return {...baseline,vocabulary:{...baseline.vocabulary,words:[word,...baseline.vocabulary.words.slice(1)]}}
  }
  function rating(before:VocabularySnapshot):Scenario {
    const preview=previewVocabularyReview(before.vocabulary,active.id,now)
    const result=applyVocabularyReview(before.vocabulary,preview,'good',now,reviewId)
    return {before,after:{...before,vocabulary:result.data},prepare:s=>()=>s.review(previewVocabularyReview(s.current().vocabulary,active.id,now),'good',now,reviewId)}
  }
  function scenario(op:Exclude<Operation,'stale-revision'|'competing-writes'>):Scenario {
    switch(op){
      case 'add-one':return append(1)
      case 'edit-one':return generic(edited('; audit edit'))
      case 'import-100':return append(100)
      case 'delete-first-10':{
        const selectedIds=baseline.vocabulary.words.slice(0,10).map(w=>w.id), ids=new Set(selectedIds)
        const plan=planBulkDeletion({selectedIds,words:baseline.vocabulary.words,cards:baseline.vocabulary.cards,nodes:fixture.nodes,memberships:baseline.folders.memberships})
        const folders={...baseline.folders,memberships:baseline.folders.memberships.filter(m=>!ids.has(m.wordId))}
        const after={vocabulary:applyVocabularyDeletion(baseline.vocabulary,plan),folders}
        return {before:baseline,after,prepare:s=>{
          const live=s.current()
          const reviewed=planBulkDeletion({selectedIds,words:live.vocabulary.words,cards:live.vocabulary.cards,nodes:fixture.nodes,memberships:live.folders.memberships})
          if(!eq(reviewed.summary,plan.summary))throw new Error('Scoped deletion preview mismatch')
          const nextFolders={...live.folders,memberships:live.folders.memberships.filter(m=>!ids.has(m.wordId))}
          return ()=>s.run(()=>s.setFolders(nextFolders)&&s.setVocabulary(applyVocabularyDeletion(s.current().vocabulary,reviewed)),Boolean)
        }}
      }
      case 'rate-cold-day':
      case 'rate-prepared-commit':return rating(baseline)
      case 'rate-warm-day':return rating({...baseline,vocabulary:{...baseline.vocabulary,reviewDays:{[localReviewDay(now)]:dailyReviewUsage(baseline.vocabulary,now)}}})
      case 'undo':{
        const applied=applyVocabularyReview(baseline.vocabulary,previewVocabularyReview(baseline.vocabulary,active.id,now),'good',now,reviewId)
        const before={...baseline,vocabulary:applied.data}
        return {before,after:{...baseline,vocabulary:undoVocabularyReview(applied.data,applied.undo)},prepare:()=>{throw new Error('Undo must use a token from scoped review setup')}}
      }
      case 'flag':
      case 'suspend':{
        const action=op==='flag'?{type:'flag' as const,value:!active.flagged}:{type:'suspend' as const,value:!active.suspended}
        return {before:baseline,after:{...baseline,vocabulary:applyVocabularyCardAction(baseline.vocabulary,active.id,action)},prepare:s=>()=>s.updateCardMetadata(active.id,action)}
      }
    }
  }
  return {baseline,scenario,edited,activeId:active.id,now,reviewId}
}

function verificationPlan(records:VocabularyMigrationRecords,sourceDigest:string):VocabularyMigrationPlan {
  return {records,counts:Object.fromEntries(REPOSITORY_STORES.map(s=>[s,records[s].length])) as VocabularyMigrationPlan['counts'],sourceDigest,normalizations:[]}
}
/** Each trial verifies every touched key at the committed revision. Full
 * readback after first measured trial and after restoring each operation. */
async function verifyTouched(repo:Repo,mutations:readonly Mutation[],revision:string) {
  for(const store of REPOSITORY_STORES){
    const items=mutations.filter(m=>m.store===store)
    for(let offset=0;offset<items.length;offset+=500){
      const group=items.slice(offset,offset+500)
      const page=await repo.read(VOCABULARY_SCOPE,store,{kind:'keys',ids:group.map(m=>m.kind==='delete'?m.id:m.record.id)},revision)
      const expected=group.flatMap(m=>m.kind==='delete'?[]:[m.record])
      if(page.revision!==revision||!eq(page.records,expected))throw new Error('Mutation readback mismatch: '+store)
    }
  }
}


/** Compare the live lightweight graph with the independent full-state oracle.
 * Fallback day maps may include a day subsequently committed to dailyUsage;
 * effective daily counts and scheduling must match, not redundant summaries. */
function verifyScopedSession(actual:VocabularySnapshot, expected:VocabularySnapshot, now:number) {
  const a=actual.vocabulary,b=expected.vocabulary
  if(!a.historySummaryTimeZone||!eq(actual.folders,expected.folders)||!eq(a.words,b.words)||!eq(a.dailyLimits??null,b.dailyLimits??null)||!eq(a.reviewDays??null,b.reviewDays??null)||a.version!==b.version||a.cards.length!==b.cards.length) throw new Error('Scoped session core mismatch')
  for(let i=0;i<a.cards.length;i++){
    const card=a.cards[i], full=b.cards[i]
    if(!card.historySummary||card.history.length!==0||vocabularyHistoryCount(card)!==full.history.length||!eq(projectVocabularyCard(card,i),projectVocabularyCard(full,i))||!eq(vocabularySchedulingState(card),vocabularySchedulingState(full)))throw new Error('Scoped card parity mismatch: '+card.id)
  }
  if(!eq(dailyReviewUsage(a,now),dailyReviewUsage(b,now)))throw new Error('Scoped daily usage mismatch')
}

export async function runTransactionDataset(repo:Repo,competitor:Repo,options:TransactionCase,runs:number,warmups:number,onProgress:(message:string)=>void=()=>{}) {
  validateTransactionOptions(options,runs,warmups)
  const fixture=createTransactionFixture(options), base=project(fixture.baseline)
  const sourceDigest=await requestDigest(canonicalJson(options))
  const initialPlan=verificationPlan(base,sourceDigest)
  let revision=(await stagePlan(repo,initialPlan,VOCABULARY_SCOPE)).revision
  let setupCommits=1, measuredCommits=0, warmupCommits=0
  async function transition(mutations:readonly Mutation[]) {
    if(mutations.length){revision=(await repo.commit(request(revision,mutations))).revision;setupCommits++}
  }
  const operations=[]
  for(const op of TRANSACTION_OPERATIONS){
    onProgress(`${options.size} words / ${options.history} reviews: ${op}`)
    const totals:number[]=[], prepare:number[]=[], commit:number[]=[], publish:number[]=[], requestSizes:number[]=[]
    let metrics:ReturnType<typeof mutationMetrics>|undefined
    let commandReads:{calls:number;historyRows:number;recordsReturned:number}|null=null
    const readDurations:number[]=[]
    if(op==='stale-revision'||op==='competing-writes'){
      const changes=diffVocabularyRecords(base,project(fixture.edited('; competing A')))
      const other=diffVocabularyRecords(base,project(fixture.edited('; competing B')))
      const reverseA=diffVocabularyRecords(project(fixture.edited('; competing A')),base)
      const reverseB=diffVocabularyRecords(project(fixture.edited('; competing B')),base)
      for(let i=-warmups;i<runs;i++){
        const originalRevision=revision
        const a=request(op==='stale-revision'?'benchmark-invalid-revision':revision,changes)
        const b=request(revision,other)
        const start=performance.now()
        const results=await Promise.allSettled(op==='competing-writes'?[repo.commit(a),competitor.commit(b)]:[repo.commit(a)])
        const duration=performance.now()-start
        const winners=results.flatMap((r,index)=>r.status==='fulfilled'?[{receipt:r.value,index}]:[])
        const losers=results.filter(r=>r.status==='rejected')
        if(winners.length!==(op==='competing-writes'?1:0)||losers.length!==1||!(losers[0].reason instanceof RepositoryError)||losers[0].reason.code!=='conflict')throw new Error('CAS result mismatch: '+op)
        if(i>=0){totals.push(duration);requestSizes.push(bytes(a)+(op==='competing-writes'?bytes(b):0))}
        if(winners.length){
          const winner=winners[0], won=winner.index===0?changes:other
          if(winner.receipt.replayed||winner.receipt.revision===originalRevision)throw new Error('Invalid competing receipt')
          revision=winner.receipt.revision
          await verifyTouched(repo,won,revision)
          if(i>=0)measuredCommits++;else warmupCommits++
          await transition(winner.index===0?reverseA:reverseB)
        }else{
          const check=await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:['study']},originalRevision)
          if(check.revision!==originalRevision)throw new Error('Rejected transaction changed revision')
        }
      }
      metrics=mutationMetrics(op==='competing-writes'?changes:[])
    }else{
      const scenario=fixture.scenario(op), before=project(scenario.before), after=alignVocabularyPositions(before,project(scenario.after))
      const forward=diffVocabularyRecords(before,after), reverse=diffVocabularyRecords(after,before)
      const expected=ordered(forward)
      metrics=mutationMetrics(forward)
      const undoSetup=op==='undo'
      if(!undoSetup)await transition(diffVocabularyRecords(base,before))
      // Once per operation, hydrate the same records used by production.
      // Each trial starts with this immutable state and the current restored revision.
      const scoped=await readScopedVocabulary(repo)
      if(scoped.revision!==revision)throw new Error('Setup revision mismatch')
      verifyScopedSession(scoped.snapshot,undoSetup?fixture.baseline:scenario.before,fixture.now)
      for(let i=-warmups;i<runs;i++){
        let captured:Commit|undefined
        let receiptRevision:string|undefined
        let commitStarted=0,commitFinished=0
        let reads=0,historyRows=0,readRows=0,readMs=0
        const observed:Repo={
          async read(...args){
            const started=performance.now()
            const page=await repo.read(...args)
            readMs+=performance.now()-started
            reads++;readRows+=page.records.length
            if(args[1]==='reviewHistory')historyRows+=page.records.length
            return page
          },
          async commit(value){
            if(captured)throw new Error('Unexpected second commit')
            captured=value;commitStarted=performance.now()
            const receipt=await repo.commit(value)
            commitFinished=performance.now()
            if(receipt.replayed)throw new Error('Unexpected duplicate operation receipt')
            receiptRevision=receipt.revision
            return receipt
          }
        }
        // Undo must use an actual live scoped review token, not a reconstructed
        // full-history token or a token created by a reload.
        let session:VocabularyRepositorySession
        let execute:()=>Promise<unknown>
        if(undoSetup){
          const setup=new VocabularyRepositorySession(repo,revision,scoped.snapshot,scoped.records)
          const token=await setup.review(previewVocabularyReview(setup.current().vocabulary,fixture.activeId,fixture.now),'good',fixture.now,fixture.reviewId)
          const current=await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:['study']})
          if(!current.revision||current.revision===revision)throw new Error('Undo setup did not commit')
          revision=current.revision;setupCommits++
          verifyScopedSession(setup.current(),scenario.before,fixture.now)
          if(i===0)await verifyVocabularyPlan(repo,verificationPlan(before,sourceDigest),VOCABULARY_SCOPE,revision)
          // Core records are exact durable oracle; history stays unloaded.
          session=new VocabularyRepositorySession(observed,revision,setup.current(),{...before,reviewHistory:[]})
          execute=()=>session.undoReview(token)
        }else{
          session=new VocabularyRepositorySession(observed,revision,scoped.snapshot,scoped.records)
          execute=scenario.prepare(session)
        }
        const preparedRequest=request(revision,forward)
        const started=performance.now()
        if(op==='rate-prepared-commit')await observed.commit(preparedRequest)
        else await execute()
        const finished=performance.now()
        if(!captured||!receiptRevision||receiptRevision===revision||!eq(ordered(captured.mutations),expected))throw new Error('Unexpected command mutation plan: '+op)
        if(op!=='rate-prepared-commit'){
          verifyScopedSession(session.current(),scenario.after,fixture.now)
          if(session.getView().pending||session.getView().error)throw new Error('Unexpected session state: '+op)
        }
        const observedReads={calls:reads,historyRows,recordsReturned:readRows}
        if(commandReads&&!eq(commandReads,observedReads))throw new Error('Unstable command reads: '+op)
        commandReads=observedReads
        const expectedReadCalls=op==='delete-first-10'?(options.history?20:0):op==='rate-cold-day'||op==='rate-warm-day'||op==='undo'?1:0
        const expectedReadRows=op==='delete-first-10'?20*options.history:op==='undo'?1:0
        if(reads!==expectedReadCalls||historyRows!==expectedReadRows||readRows!==historyRows)throw new Error('Unexpected command read scope: '+op)
        revision=receiptRevision
        await verifyTouched(repo,forward,revision)
        if(i===0)await verifyVocabularyPlan(repo,verificationPlan(after,sourceDigest),VOCABULARY_SCOPE,revision)
        if(i>=0){
          totals.push(finished-started);prepare.push(commitStarted-started);commit.push(commitFinished-commitStarted);publish.push(finished-commitFinished)
          requestSizes.push(bytes(captured));readDurations.push(readMs);measuredCommits++
        }else warmupCommits++
        // Undo leaves the materialized day counters, so reset directly to base.
        await transition(undoSetup?diffVocabularyRecords(after,base):reverse)
      }
      if(!undoSetup)await transition(diffVocabularyRecords(before,base))
    }
    await verifyVocabularyPlan(repo,initialPlan,VOCABULARY_SCOPE,revision)
    operations.push({name:op,metrics,commandReads,requestUtf8Bytes:{min:Math.min(...requestSizes),max:Math.max(...requestSizes)},timing:{total:summarizeSamples(totals),preCommit:prepare.length?summarizeSamples(prepare):null,adapterCommit:commit.length?summarizeSamples(commit):null,postCommit:publish.length?summarizeSamples(publish):null,commandRead:readDurations.length?summarizeSamples(readDurations):null},verified:true})
  }
  return {...options,sessionMode:'scoped' as const,historyRecords:base.reviewHistory.length,activeCardId:fixture.activeId,operations,setupCommits,measuredCommits,warmupCommits,verified:true}
}
