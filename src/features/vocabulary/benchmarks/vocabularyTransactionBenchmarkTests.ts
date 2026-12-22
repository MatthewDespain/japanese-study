import { createMemoryRepository } from '../../../shared/storage/repository/tests/memoryRepository'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import type { VocabularyRepositoryRecords } from '../storage/migration/vocabularyMigration'
import { alignVocabularyPositions } from '../storage/migration/vocabularyRecordOrder'
import { projectVocabularyRecords } from '../storage/migration/vocabularyMigration'
import { diffVocabularyRecords, readVocabularyRecords } from '../storage/live/vocabularyRepositorySession'
import { createTransactionFixture, EXTENDED_TRANSACTION_CASE, mutationMetrics, runTransactionDataset, summarizeSamples, TRANSACTION_CASES, TRANSACTION_OPERATIONS, validateTransactionOptions } from './vocabularyTransactionBenchmark'

export async function runVocabularyTransactionBenchmarkTests(){
  let passed=0,failed=0
  function check(label:string,condition:boolean){if(condition)passed++;else{failed++;console.error('FAIL: '+label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const options={size:20,history:2}
  const fixture=createTransactionFixture(options)
  const snapshot=fixture.baseline
  const projected=projectVocabularyRecords(snapshot.vocabulary,snapshot.folders)
  const scenarios=(name:Parameters<typeof fixture.scenario>[0])=>{
    const {before,after}=fixture.scenario(name)
    const old=projectVocabularyRecords(before.vocabulary,before.folders)
    return mutationMetrics(diffVocabularyRecords(old,alignVocabularyPositions(old,projectVocabularyRecords(after.vocabulary,after.folders))))
  }
  check('Four bounded default datasets',TRANSACTION_CASES.length===4&&TRANSACTION_CASES.every(c=>c.size*2*c.history<=50000))
  check('Extended case is separately bounded',EXTENDED_TRANSACTION_CASE.size===5000&&EXTENDED_TRANSACTION_CASE.history===5)
  check('Twelve unique operation profiles',TRANSACTION_OPERATIONS.length===12&&new Set(TRANSACTION_OPERATIONS).size===12)
  check('Median odd and nearest rank p95',summarizeSamples([9,1,3]).medianMs===3&&summarizeSamples([9,1,3]).p95Ms===9)
  check('Median even',summarizeSamples([4,1,3,2]).medianMs===2.5)
  check('Raw sample order retained',eq(summarizeSamples([9,1,3]).samples,[9,1,3]))
  check('Zero-duration valid',summarizeSamples([0]).medianMs===0)
  let rejected=false;try{summarizeSamples([-1])}catch{rejected=true}
  check('Invalid timing rejected',rejected)
  rejected=false;try{validateTransactionOptions({size:50000,history:100},1,0)}catch{rejected=true}
  check('Oversized fixture rejected',rejected)
  rejected=false;try{validateTransactionOptions(options,21,0)}catch{rejected=true}
  check('Excess repetitions rejected',rejected)
  const add=scenarios('add-one')
  check('Add entry + two cards + membership',add.domainMutations===4&&add.byStore.entries.insert===1&&add.byStore.cards.insert===2&&add.byStore.folderMemberships.insert===1)
  const edit=scenarios('edit-one')
  check('Edit only entry',edit.domainMutations===1&&edit.byStore.entries.replace===1)
  const imp=scenarios('import-100')
  check('Prepared batch 400 inserts',imp.domainMutations===400&&imp.byStore.entries.insert===100&&imp.byStore.cards.insert===200&&imp.byStore.folderMemberships.insert===100)
  const del=scenarios('delete-first-10')
  check('Cascading deletes include all history',del.byStore.entries.delete===10&&del.byStore.cards.delete===20&&del.byStore.reviewHistory.delete===40)
  check('Stable deletion has no surviving position replacements',del.byStore.entries.replace===0&&del.byStore.cards.replace===0&&del.byStore.folderMemberships.replace===0)
  check('Delete key bytes separate',del.deleteKeyUtf8Bytes>0&&edit.deleteKeyUtf8Bytes===0)
  const cold=scenarios('rate-cold-day'),warm=scenarios('rate-warm-day')
  check('Cold review initializes daily record and presence',cold.domainMutations===4&&cold.byStore.dailyUsage.insert===1&&cold.byStore.settings.replace===1)
  check('Warm review avoids settings write',warm.byStore.settings.replace===0&&warm.domainMutations<=3)
  check('Prepared commit same mutation plan',eq(cold,scenarios('rate-prepared-commit')))
  const undo=scenarios('undo')
  check('Undo deletes exact event and replaces card',undo.byStore.reviewHistory.delete===1&&undo.byStore.cards.replace===1)
  check('Flag and suspend one card each',['flag','suspend'].every(op=>scenarios(op as 'flag'|'suspend').domainMutations===1))
  const repo=createMemoryRepository<VocabularyRepositoryRecords>()
  const result=await runTransactionDataset(repo,repo,options,2,1)
  check('All operations verified',result.verified&&result.operations.length===12&&result.operations.every(o=>o.verified))
  check('Measured vs warmups excluded',result.operations.every(o=>o.timing.total.samples.length===2))
  check('Timing phase samples present for successful command profiles',result.operations.slice(0,10).every(o=>o.timing.preCommit?.samples.length===2&&o.timing.adapterCommit?.samples.length===2&&o.timing.postCommit?.samples.length===2))
  check('Phases sum to total per sample',result.operations.slice(0,10).every(o=>o.timing.total.samples.every((value,i)=>Math.abs(value-o.timing.preCommit!.samples[i]-o.timing.adapterCommit!.samples[i]-o.timing.postCommit!.samples[i])<0.001)))
  check('Stale commit no mutations',result.operations.find(o=>o.name==='stale-revision')?.metrics.domainMutations===0)
  check('Competing exactly one replace',result.operations.find(o=>o.name==='competing-writes')?.metrics.domainMutations===1)
  check('Conflict operations use total only',result.operations.slice(-2).every(o=>o.timing.preCommit===null&&o.timing.adapterCommit===null))
  check('Measured commit count excludes stale and failed competitor',result.measuredCommits===22&&result.warmupCommits===11)
  check('Setup/reset commits counted separately',result.setupCommits>result.measuredCommits)
  check('Benchmark measures actual scoped sessions',result.sessionMode==='scoped')
  const op=(name:string)=>result.operations.find(o=>o.name===name)!
  check('Scoped add/edit/import/flag/suspend have zero history reads',['add-one','edit-one','import-100','flag','suspend'].every(name=>eq(op(name).commandReads,{calls:0,historyRows:0,recordsReturned:0})))
  check('Deletion reads only 20 affected cards',eq(op('delete-first-10').commandReads,{calls:20,historyRows:40,recordsReturned:40}))
  check('Review checks missing event ID by key',['rate-cold-day','rate-warm-day'].every(name=>eq(op(name).commandReads,{calls:1,historyRows:0,recordsReturned:0})))
  check('Undo reads exactly appended event',eq(op('undo').commandReads,{calls:1,historyRows:1,recordsReturned:1}))
  check('Prepared commit has no command reads',eq(op('rate-prepared-commit').commandReads,{calls:0,historyRows:0,recordsReturned:0}))
  check('Command read timings are part of pre-commit',result.operations.slice(0,10).every(o=>o.timing.commandRead!.samples.every((v,i)=>v<=o.timing.preCommit!.samples[i]+0.001)))
  check('CAS profiles have no session command read measurement',result.operations.slice(-2).every(o=>o.commandReads===null&&o.timing.commandRead===null))
  check('Fixture exact after repeats',eq((await readVocabularyRecords(repo)).snapshot,snapshot))
  check('Baseline records intact',eq(projectVocabularyRecords((await readVocabularyRecords(repo)).snapshot.vocabulary,(await readVocabularyRecords(repo)).snapshot.folders),projected))
  return {passed,failed}
}
