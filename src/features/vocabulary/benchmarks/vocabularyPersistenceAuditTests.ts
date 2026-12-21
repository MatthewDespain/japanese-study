import { createMeasuredStorage, measurePersistence } from './vocabularyPersistenceAudit'
import { measureVocabularyStorage } from './vocabularyStorageAudit'

export function runVocabularyPersistenceAuditTests() {
  let passed=0, failed=0
  function check(label:string, condition:boolean) { if(condition) passed++; else { failed++; console.error('FAIL: '+label) } }
  const storage=createMeasuredStorage({ a:'日本' })
  check('Seed does not count',storage.stats.writes===0)
  check('Read counts code units',storage.getItem('a')==='日本' && storage.stats.readCodeUnits===2 && storage.stats.reads===1)
  check('Absent key',storage.getItem('b')===null)
  storage.setItem('b','abc')
  check('Write counts code units',storage.stats.writes===1 && storage.stats.writtenCodeUnits===3)
  storage.reset()
  check('Reset preserves storage',storage.peek('b')==='abc' && storage.stats.reads===0 && storage.stats.writes===0)
  const result=measurePersistence(10,5,2,0)
  const lookup=(name:string)=>result.operations.find(op=>op.name===name)!
  const capacity=measureVocabularyStorage(10,5)
  check('Exact history',result.historyRecords===100)
  check('Fixture size matches capacity',result.vocabularyUtf8===capacity.vocabulary.utf8Bytes && result.folderUtf8===capacity.folders.utf8Bytes)
  check('Eleven operations',result.operations.length===11)
  check('Two samples per operation',result.operations.every(op=>op.samples.length===2 && op.samples.every(t=>Number.isFinite(t)&&t>=0)))
  check('Serialization not a write',lookup('serialize snapshot').writes===0)
  check('Load reads once',lookup('load and parse (core)').reads===1 && lookup('load and parse (core)').writes===0)
  check('Rating commit reads and writes once',lookup('rating commit').reads===1 && lookup('rating commit').writes===1)
  check('Rating combined matches commit',lookup('rating calculation and commit').writtenUtf8===lookup('rating commit').writtenUtf8)
  check('Undo commits once',lookup('Undo calculation and commit').writes===1)
  check('Edit commits once',lookup('single vocabulary edit commit').writes===1)
  check('Batch commits twice',lookup('prepared batch import commit (100 words, custom memberships)').writes===2)
  check('Stale rejection no write',lookup('stale revision rejection').writes===0 && lookup('stale revision rejection').reads===1)
  check('Amplification exact',result.operations.every(op=>op.logicalPayloadUtf8===null || op.amplification===op.writtenUtf8/op.logicalPayloadUtf8))
  let rejected=false
  try { measurePersistence(10001,25,1,0) } catch { rejected=true }
  check('Oversized rejected',rejected)
  const zero=measurePersistence(10,0,1,0)
  check('Zero history supported',zero.historyRecords===0 && zero.operations.length===11)
  return {passed,failed}
}
