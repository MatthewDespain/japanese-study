import { createMemoryRepository } from '../../../shared/storage/repository/tests/memoryRepository'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import type { AsyncStudyRepository, RepositoryStore } from '../../../shared/storage/repository/contracts'
import type { VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { createReadFixture, READ_CASES, EXTENDED_READ_CASE, READ_OPERATIONS, runReadDataset } from './vocabularyReadBenchmark'

export async function runVocabularyReadBenchmarkTests(){
  let passed=0,failed=0
  function check(label:string,condition:boolean){if(condition)passed++;else{failed++;console.error('FAIL: '+label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const options={size:20,history:2},fixture=createReadFixture(options)
  check('Default sizes bounded',READ_CASES.length===4&&READ_CASES.every(c=>c.size*2*c.history<=50000))
  check('Extended size bounded',EXTENDED_READ_CASE.size*2*EXTENDED_READ_CASE.history===50000)
  check('Unique operation profiles',READ_OPERATIONS.length===12&&new Set(READ_OPERATIONS).size===12)
  check('Fixture deterministic',eq(fixture.records,createReadFixture(options).records))
  check('Fixture review count',fixture.records.reviewHistory.length===80)
  const memory=createMemoryRepository<VocabularyRepositoryRecords>()
  let commits=0
  const repo:AsyncStudyRepository<VocabularyRepositoryRecords>={read:memory.read,async commit(request){commits++;return memory.commit(request)}}
  const result=await runReadDataset(repo,options,2,1)
  const op=(name:typeof READ_OPERATIONS[number])=>result.operations.find(o=>o.name===name)!
  check('Fixture staged exactly once',commits===1)
  check('Every operation verified',result.verified&&result.operations.length===12&&result.operations.every(o=>o.verified))
  check('Warmups excluded',result.operations.every(o=>o.timing.total.samples.length===2&&o.timing.adapterRead.samples.length===2&&o.timing.outsideRead.samples.length===2))
  check('Read and outside durations sum',result.operations.every(o=>o.timing.total.samples.every((t,i)=>Math.abs(t-o.timing.adapterRead.samples[i]-o.timing.outsideRead.samples[i])<0.001)))
  check('Full hydration includes all history',op('full-hydration').metrics.rows.reviewHistory===80)
  check('Production scoped hydration validates all history',op('scoped-hydration').metrics.rows.reviewHistory===80)
  check('Scoped hydration output is smaller than full hydration',op('scoped-hydration').resultUtf8Bytes<op('full-hydration').resultUtf8Bytes)
  check('Scoped reads omit history',op('library-scoped').metrics.rows.reviewHistory===0)
  check('Scoped retains other store counts',Object.entries(op('library-scoped').metrics.rows).every(([s,v])=>s==='reviewHistory'||v===op('full-hydration').metrics.rows[s as RepositoryStore]))
  check('Single keyed entry',op('entry-key').metrics.calls===1&&op('entry-key').metrics.recordsReturned===1)
  check('Two recall cards',op('cards-by-entry').metrics.recordsReturned===2)
  check('Folder memberships not entire table',op('memberships-by-folder').metrics.recordsReturned>0&&op('memberships-by-folder').metrics.recordsReturned<fixture.records.folderMemberships.length)
  check('Due index and scan return identical result',eq(fixture.expected('due-index'),fixture.expected('due-scan'))&&op('due-index').resultUtf8Bytes===op('due-scan').resultUtf8Bytes)
  check('Due index fetches fewer cards than scan',op('due-index').metrics.recordsReturned<op('due-scan').metrics.recordsReturned&&op('due-scan').metrics.recordsReturned===40)
  check('Card history stays scoped',op('card-history').metrics.recordsReturned===2)
  check('Full history read',op('history-all').metrics.recordsReturned===80)
  check('Recent page bounded',op('history-first-page').metrics.recordsReturned<=100&&op('history-first-page').metrics.calls===1)
  const zero=await runReadDataset(createMemoryRepository(),{size:100,history:0},1,0)
  check('Empty history profiles valid',zero.verified&&zero.operations.filter(o=>o.name.startsWith('history-')||o.name==='card-history').every(o=>o.metrics.recordsReturned===0))
  const paged=await runReadDataset(createMemoryRepository(),{size:100,history:5},1,0)
  check('Full history pages counted',paged.operations.find(o=>o.name==='history-all')?.metrics.calls===2)
  check('Bounded first page with more records',paged.operations.find(o=>o.name==='history-first-page')?.metrics.recordsReturned===100)
  let rejected=false
  try{await runReadDataset(createMemoryRepository(),{size:10000,history:50},1,0)}catch{rejected=true}
  check('Oversized fixture rejected',rejected)
  const bad=createMemoryRepository<VocabularyRepositoryRecords>()
  const broken:AsyncStudyRepository<VocabularyRepositoryRecords>={commit:bad.commit,async read(scope,store,query,revision){
    const result=await bad.read(scope,store,query,revision)
    return query.kind==='page'&&query.filter.kind==='dueBy'?{...result,records:[]}:result
  }}
  rejected=false
  try{await runReadDataset(broken,options,1,0)}catch(e){rejected=String(e).includes('Read result mismatch: due-index')}
  check('Incorrect query result rejected',rejected)
  return {passed,failed}
}
