import { REPOSITORY_STORES } from '../../../shared/storage/repository/contracts'
import type { AsyncStudyRepository, RepositoryFilters, RepositoryReadQuery, RepositoryScope, RepositoryStore } from '../../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { readScopedVocabulary } from '../storage/live/vocabularyScopedHydration'
import { dailyReviewUsage, historySummaryTimeZone, vocabularySchedulingState } from '../study/review/vocabularyReview'
import { localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { readVocabularyRecords, VOCABULARY_SCOPE } from '../storage/live/vocabularyRepositorySession'
import { projectVocabularyRecords, reconstructLegacyVocabulary } from '../storage/migration/vocabularyMigration'
import type { VocabularyMigrationPlan, VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { stagePlan, verifyVocabularyPlan } from '../storage/migration/stageVocabularyMigration'
import { createVocabularyFixture } from './vocabularyFixture'
import { TRANSACTION_CASES, EXTENDED_TRANSACTION_CASE, summarizeSamples, validateTransactionOptions } from './vocabularyTransactionBenchmark'
import type { TransactionCase } from './vocabularyTransactionBenchmark'

type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
type Row = VocabularyRepositoryRecords[RepositoryStore]
export const READ_CASES = TRANSACTION_CASES
export const EXTENDED_READ_CASE = EXTENDED_TRANSACTION_CASE
export const READ_OPERATIONS = ['full-hydration','scoped-hydration','library-scoped','entry-key','cards-by-entry','memberships-by-folder','due-index','due-scan','card-history','history-first-page','history-time-range','history-all'] as const
type Operation = typeof READ_OPERATIONS[number]
const PAGE = 500
const FIRST_PAGE = 100
const compareId = (a: Row,b: Row) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0
const sortId = <T extends Row>(rows: readonly T[]) => [...rows].sort(compareId)
const equal = (a:unknown,b:unknown) => canonicalJson(a)===canonicalJson(b)
const emptyRecords = (): Record<RepositoryStore,Row[]> => ({entries:[],cards:[],reviewHistory:[],folders:[],folderMemberships:[],dailyUsage:[],settings:[]})

export function createReadFixture(options:TransactionCase) {
  const fixture=createVocabularyFixture({...options,seed:42,historyDistribution:'exact'})
  const records=projectVocabularyRecords(fixture.data,fixture.folderData)
  const entryId=records.entries[0].id,cardId=records.cards[0].id,folderId=records.folderMemberships[0].folderId
  const now=fixture.now,fromInclusive=now-7*86400000,toExclusive=now+1
  const due=records.cards.filter(c=>c.dueAt<=now).sort((a,b)=>a.dueAt-b.dueAt||compareId(a,b))
  const recent=records.reviewHistory.filter(r=>r.timestamp>=fromInclusive&&r.timestamp<toExclusive).sort((a,b)=>a.timestamp-b.timestamp||compareId(a,b))
  const libraryStores=REPOSITORY_STORES.filter(s=>s!=='reviewHistory')
  const snapshot=reconstructLegacyVocabulary(records)
  function expected(op:Operation):unknown {
    switch(op){
      case 'full-hydration': return {records:Object.fromEntries(REPOSITORY_STORES.map(s=>[s,sortId(records[s] as Row[])])),snapshot}
      case 'scoped-hydration': {
        // Independent oracle from the full domain model, not the summary loader.
        const cards = snapshot.vocabulary.cards.map(card => {
          const days = new Map(card.history.filter(event=>event.mode==='scheduled').map(event=>[localReviewDay(event.timestamp),event.timestamp]))
          const fallbackUsage = Object.fromEntries([...days].filter(([day])=>snapshot.vocabulary.reviewDays?.[day]===undefined).flatMap(([day,timestamp])=>{
            const usage = dailyReviewUsage({ ...snapshot.vocabulary, cards:[card], reviewDays:undefined },timestamp)
            return usage.newCards || usage.reviewCards ? [[day,usage]] : []
          }))
          return { ...card, history: [], historySummary: { count:card.history.length, fallbackUsage, ...(!card.scheduling?{inferredState:vocabularySchedulingState(card)}:{}) } }
        })
        return {
          records: Object.fromEntries(REPOSITORY_STORES.map(s=>[s,s==='reviewHistory'?[]:sortId(records[s] as Row[])])),
          snapshot: { ...snapshot, vocabulary:{...snapshot.vocabulary,cards,historySummaryTimeZone:historySummaryTimeZone()} },
          metrics: { historyRows:records.reviewHistory.length,maxHistoryPage:Math.min(PAGE,records.reviewHistory.length),residentHistoryRows:0 }
        }
      }
      case 'library-scoped': return Object.fromEntries(libraryStores.map(s=>[s,sortId(records[s] as Row[])]))
      case 'entry-key': return [records.entries[0]]
      case 'cards-by-entry': return sortId(records.cards.filter(c=>c.entryId===entryId))
      case 'memberships-by-folder': return sortId(records.folderMemberships.filter(m=>m.folderId===folderId))
      case 'due-index': case 'due-scan':return due
      case 'card-history':return records.reviewHistory.filter(r=>r.cardId===cardId).sort((a,b)=>a.sequence-b.sequence||compareId(a,b))
      case 'history-first-page':return {records:recent.slice(0,FIRST_PAGE),hasMore:recent.length>FIRST_PAGE}
      case 'history-time-range':return recent
      case 'history-all':return sortId(records.reviewHistory)
    }
  }
  return {records,entryId,cardId,folderId,now,fromInclusive,toExclusive,libraryStores,expected}
}

function trackReads(repo:Repo) {
  let calls=0,elapsed=0
  const rows=Object.fromEntries(REPOSITORY_STORES.map(s=>[s,0])) as Record<RepositoryStore,number>
  const port:Repo={
    async read<K extends RepositoryStore>(scope:RepositoryScope,store:K,query:RepositoryReadQuery<K>,revision?:string|null){
      const start=performance.now()
      const page=await repo.read(scope,store,query,revision)
      elapsed+=performance.now()-start;calls++;rows[store]+=page.records.length
      return page
    },
    async commit(){throw new Error('Read benchmark may not write')}
  }
  return {port,metrics:()=>({calls,rows:{...rows},recordsReturned:Object.values(rows).reduce((a,b)=>a+b,0)}),elapsed:()=>elapsed}
}

async function allPages<K extends RepositoryStore>(repo:Repo,store:K,filter:RepositoryFilters[K],revision:string) {
  const out:VocabularyRepositoryRecords[K][]=[]
  const seen=new Set<string>()
  let cursor:string|undefined
  do{
    const result=await repo.read(VOCABULARY_SCOPE,store,{kind:'page',filter,limit:PAGE,...(cursor===undefined?{}:{cursor})},revision)
    if(result.revision!==revision||result.records.length>PAGE)throw new Error('Invalid read page: '+store)
    out.push(...result.records)
    cursor=result.nextCursor??undefined
    if(cursor!==undefined){if(!result.records.length||seen.has(cursor))throw new Error('Cursor did not advance');seen.add(cursor)}
  }while(cursor!==undefined)
  return out
}

async function execute(op:Operation,repo:Repo,revision:string,f:ReturnType<typeof createReadFixture>):Promise<unknown>{
  const range={kind:'timeRange' as const,fromInclusive:f.fromInclusive,toExclusive:f.toExclusive}
  switch(op){
    case 'full-hydration':{
      const loaded=await readVocabularyRecords(repo)
      if(loaded.revision!==revision)throw new Error('Unexpected hydration revision')
      return {records:loaded.records,snapshot:loaded.snapshot}
    }
    case 'scoped-hydration': {
      const loaded = await readScopedVocabulary(repo)
      if (loaded.revision!==revision) throw new Error('Unexpected scoped hydration revision')
      return { records:loaded.records, snapshot:loaded.snapshot, metrics:loaded.metrics }
    }
    case 'library-scoped':{
      // Same initial revision handshake as hydration; no historical events read,
      // no reconstruction into a legacy domain object and no integrity audit.
      const first=await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:['study']},revision)
      if(first.revision!==revision||first.records.length!==1)throw new Error('Invalid settings')
      const out=emptyRecords()
      async function read<K extends RepositoryStore>(store:K){out[store]=await allPages(repo,store,{kind:'all'},revision)}
      for(const s of f.libraryStores)await read(s)
      return Object.fromEntries(f.libraryStores.map(s=>[s,out[s]]))
    }
    case 'entry-key':{
      const result=await repo.read(VOCABULARY_SCOPE,'entries',{kind:'keys',ids:[f.entryId]},revision)
      if(result.revision!==revision||result.nextCursor!==null)throw new Error('Invalid key read')
      return result.records
    }
    case 'cards-by-entry':return allPages(repo,'cards',{kind:'byEntry',entryId:f.entryId},revision)
    case 'memberships-by-folder':return allPages(repo,'folderMemberships',{kind:'byFolder',folderId:f.folderId},revision)
    case 'due-index':return allPages(repo,'cards',{kind:'dueBy',at:f.now},revision)
    case 'due-scan':return (await allPages(repo,'cards',{kind:'all'},revision)).filter(c=>c.dueAt<=f.now).sort((a,b)=>a.dueAt-b.dueAt||compareId(a,b))
    case 'card-history':return allPages(repo,'reviewHistory',{kind:'byCard',cardId:f.cardId},revision)
    case 'history-first-page':{
      const result=await repo.read(VOCABULARY_SCOPE,'reviewHistory',{kind:'page',filter:range,limit:FIRST_PAGE},revision)
      if(result.revision!==revision)throw new Error('Unexpected history revision')
      return {records:result.records,hasMore:result.nextCursor!==null}
    }
    case 'history-time-range':return allPages(repo,'reviewHistory',range,revision)
    case 'history-all':return allPages(repo,'reviewHistory',{kind:'all'},revision)
  }
}

export async function runReadDataset(repo:Repo,options:TransactionCase,runs:number,warmups:number,progress:(message:string)=>void=()=>{}){
  validateTransactionOptions(options,runs,warmups)
  const fixture=createReadFixture(options)
  const plan:VocabularyMigrationPlan={records:fixture.records,sourceDigest:await requestDigest(canonicalJson(options)),counts:Object.fromEntries(REPOSITORY_STORES.map(s=>[s,fixture.records[s].length])) as VocabularyMigrationPlan['counts'],normalizations:[]}
  const {revision}=await stagePlan(repo,plan,VOCABULARY_SCOPE)
  const operations=[]
  for(const name of READ_OPERATIONS){
    progress(options.size+' words / '+options.history+' reviews: '+name)
    const expected=fixture.expected(name),encoded=canonicalJson(expected)
    const resultUtf8Bytes=new TextEncoder().encode(encoded).length
    const total:number[]=[],adapter:number[]=[],outside:number[]=[]
    let metrics:ReturnType<ReturnType<typeof trackReads>['metrics']>|undefined
    for(let i=-warmups;i<runs;i++){
      const tracked=trackReads(repo)
      const start=performance.now()
      const value=await execute(name,tracked.port,revision,fixture)
      const duration=performance.now()-start,readMs=tracked.elapsed()
      if(!equal(value,expected))throw new Error('Read result mismatch: '+name)
      const current=tracked.metrics()
      if(metrics&&!equal(metrics,current))throw new Error('Read shape changed: '+name)
      metrics=current
      if(i>=0){total.push(duration);adapter.push(readMs);outside.push(Math.max(0,duration-readMs))}
    }
    operations.push({name,metrics:metrics!,resultUtf8Bytes,retainedHistoryRecords:name==='full-hydration'?fixture.records.reviewHistory.length:name==='scoped-hydration'?0:null,timing:{total:summarizeSamples(total),adapterRead:summarizeSamples(adapter),outsideRead:summarizeSamples(outside)},verified:true})
  }
  await verifyVocabularyPlan(repo,plan,VOCABULARY_SCOPE,revision)
  return {...options,counts:plan.counts,revision,query:{entryId:fixture.entryId,cardId:fixture.cardId,folderId:fixture.folderId,at:fixture.now,fromInclusive:fixture.fromInclusive,toExclusive:fixture.toExclusive,pageSize:PAGE,firstPageSize:FIRST_PAGE},operations,verified:true}
}
