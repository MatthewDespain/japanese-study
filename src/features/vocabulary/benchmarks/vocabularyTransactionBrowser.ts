import { openIndexedDbRepository } from '../../../shared/storage/repository/indexeddb/indexedDbRepository'
import type { VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { EXTENDED_TRANSACTION_CASE, TRANSACTION_CASES, runTransactionDataset, validateTransactionOptions } from './vocabularyTransactionBenchmark'
import type { TransactionCase } from './vocabularyTransactionBenchmark'

const PREFIX='japanese-study-f7c7d-transaction-'
export const TRANSACTION_ORIGIN='http://127.0.0.1:5181'
function deleteFixture(name:string){
  if(!name.startsWith(PREFIX))throw new Error('Refusing to delete non-benchmark database')
  return new Promise<void>((resolve,reject)=>{
    const req=indexedDB.deleteDatabase(name)
    req.onsuccess=()=>resolve()
    req.onerror=()=>reject(new Error('Unable to delete benchmark database '+name+': '+String(req.error)))
    req.onblocked=()=>reject(new Error('Benchmark database cleanup blocked: '+name))
  })
}
async function checkHeadroom(){
  let estimate:StorageEstimate|undefined
  try{estimate=await navigator.storage?.estimate()}catch{/* Estimates are optional. */}
  if(estimate?.quota!==undefined&&estimate.usage!==undefined&&estimate.quota-estimate.usage<128*1048576)throw new Error('Less than 128 MiB estimated headroom; stopped before creating a database.')
}
async function runCase(options:TransactionCase,runs:number,warmups:number,progress:(message:string)=>void){
  await checkHeadroom()
  const name=PREFIX+crypto.randomUUID()
  let result
  try{
    const repo=await openIndexedDbRepository<VocabularyRepositoryRecords>({name})
    try{
      const competitor=await openIndexedDbRepository<VocabularyRepositoryRecords>({name})
      try{result=await runTransactionDataset(repo,competitor,options,runs,warmups,progress)}
      finally{competitor.close()}
    }finally{repo.close()}
  }finally{await deleteFixture(name)}
  return {...result!,cleanupSucceeded:true}
}

export async function runBrowserTransactionBenchmark(runs:number,warmups:number,extended:boolean,progress:(message:string)=>void){
  if(location.origin!==TRANSACTION_ORIGIN)throw new Error('Use the dedicated benchmark origin '+TRANSACTION_ORIGIN)
  if(!navigator.locks||!crypto?.randomUUID)throw new Error('Secure browser context with Web Locks required')
  const cases=extended?[...TRANSACTION_CASES,EXTENDED_TRANSACTION_CASE]:TRANSACTION_CASES
  for(const c of cases)validateTransactionOptions(c,runs,warmups)
  return navigator.locks.request('japanese-study-f7c7d-transaction',{ifAvailable:true},async lock=>{
    if(!lock)throw new Error('Another transaction benchmark is running.')
    const report={schemaVersion:2,milestone:'F.7C.7D',kind:'native-indexeddb-transaction-benchmark',generatedAt:new Date().toISOString(),seed:42,runs,warmups,extended,origin:location.origin,runtime:{userAgent:navigator.userAgent,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone},datasets:[] as Awaited<ReturnType<typeof runCase>>[],error:null as string|null}
    for(const c of cases){
      try{report.datasets.push(await runCase(c,runs,warmups,progress))}
      catch(error){report.error=String(error);break}
    }
    return report
  })
}
