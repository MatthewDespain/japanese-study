import { openIndexedDbRepository } from '../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { VOCABULARY_SCOPE } from '../storage/live/vocabularyRepositorySession'
import type { VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { READ_CASES, EXTENDED_READ_CASE, runReadDataset } from './vocabularyReadBenchmark'
import { summarizeSamples, validateTransactionOptions } from './vocabularyTransactionBenchmark'
import type { TransactionCase } from './vocabularyTransactionBenchmark'

const PREFIX='japanese-study-f7c7d-read-'
export const READ_ORIGIN='http://127.0.0.1:5182'
function deleteFixture(name:string){
  if(!name.startsWith(PREFIX))throw new Error('Refusing to delete non-benchmark database')
  return new Promise<void>((resolve,reject)=>{
    const req=indexedDB.deleteDatabase(name)
    req.onsuccess=()=>resolve()
    req.onerror=()=>reject(new Error('Unable to delete benchmark database '+name+': '+String(req.error)))
    req.onblocked=()=>reject(new Error('Benchmark database cleanup blocked: '+name))
  })
}
async function runCase(options:TransactionCase,runs:number,warmups:number,progress:(message:string)=>void){
  let estimate:StorageEstimate|undefined
  try{estimate=await navigator.storage?.estimate()}catch{/* Optional estimate. */}
  if(estimate?.quota!==undefined&&estimate.usage!==undefined&&estimate.quota-estimate.usage<128*1048576)throw new Error('Less than 128 MiB estimated headroom.')
  const name=PREFIX+crypto.randomUUID()
  let result:Awaited<ReturnType<typeof runReadDataset>>
  const samples:number[]=[]
  try{
    const repo=await openIndexedDbRepository<VocabularyRepositoryRecords>({name})
    try{result=await runReadDataset(repo,options,runs,warmups,progress)}
    finally{repo.close()}
    progress(options.size+' words / '+options.history+' reviews: reopen existing database')
    for(let i=-warmups;i<runs;i++){
      const start=performance.now()
      const reopened=await openIndexedDbRepository<VocabularyRepositoryRecords>({name})
      const elapsed=performance.now()-start
      try{
        const page=await reopened.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:['study']},result.revision)
        if(page.revision!==result.revision||page.records.length!==1)throw new Error('Reopened database mismatch')
      }finally{reopened.close()}
      if(i>=0)samples.push(elapsed)
    }
  }finally{await deleteFixture(name)}
  return {...result!,openExisting:summarizeSamples(samples),cleanupSucceeded:true}
}
export async function runBrowserReadBenchmark(runs:number,warmups:number,extended:boolean,progress:(message:string)=>void){
  if(location.origin!==READ_ORIGIN)throw new Error('Use dedicated benchmark origin '+READ_ORIGIN)
  if(!navigator.locks||!crypto?.randomUUID)throw new Error('Secure browser context with Web Locks required')
  const cases=extended?[...READ_CASES,EXTENDED_READ_CASE]:READ_CASES
  for(const c of cases)validateTransactionOptions(c,runs,warmups)
  return navigator.locks.request('japanese-study-f7c7d-read',{ifAvailable:true},async lock=>{
    if(!lock)throw new Error('Another read benchmark is running.')
    const report={schemaVersion:2,milestone:'F.7C.7D',kind:'native-indexeddb-read-benchmark',generatedAt:new Date().toISOString(),seed:42,runs,warmups,extended,origin:location.origin,runtime:{userAgent:navigator.userAgent,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone},datasets:[] as Awaited<ReturnType<typeof runCase>>[],error:null as string|null}
    for(const c of cases){
      try{report.datasets.push(await runCase(c,runs,warmups,progress))}
      catch(error){report.error=String(error);break}
    }
    return report
  })
}
