import { CAPACITY_CASES, CAPACITY_SCOPE, capacityMetadata, measureIndexedDbCapacity } from './vocabularyIndexedDbCapacity'
import { createVocabularyFixture } from './vocabularyFixture'
import { measureVocabularyStorage } from './vocabularyStorageAudit'
import { projectVocabularyRecords } from '../storage/migration/vocabularyMigration'
import { REPOSITORY_STORES } from '../../../shared/storage/repository/contracts'
import { encodeRecord, decodeRecord } from '../../../shared/storage/repository/indexeddb/records'
import { canonicalJson } from '../../../shared/storage/repository/indexeddb/requestDigest'
import { DEFAULT_DAILY_LIMITS } from '../../../shared/study/scheduling'
import { dailyBucket, localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { BROWSER_CASES } from './vocabularyIndexedDbCapacityBrowser'

export function runVocabularyIndexedDbCapacityTests() {
  let passed=0, failed=0
  function check(label:string, condition:boolean) { if(condition)passed++;else{failed++;console.error('FAIL: '+label)} }
  const bytes=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v)).length
  const equal=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const options={size:100,history:5,distribution:'uniform' as const}
  const measured=measureIndexedDbCapacity(options)
  const old=measureVocabularyStorage(100,5,42,'uniform')
  const {data,folderData}=createVocabularyFixture({size:100,history:5,seed:42})
  const reviewDays:Record<string,DailyUsage>={}
  for(const card of data.cards)for(const e of card.history){
    const bucket=e.mode==='scheduled'&&e.stageBefore?dailyBucket(e.stageBefore):null
    if(bucket)(reviewDays[localReviewDay(e.timestamp)]??={newCards:0,reviewCards:0})[bucket]++
  }
  const records=projectVocabularyRecords({...data,dailyLimits:DEFAULT_DAILY_LIMITS,reviewDays},folderData)
  check('40 original configurations, unique',CAPACITY_CASES.length===40&&new Set(CAPACITY_CASES.map(c=>JSON.stringify(c))).size===40)
  check('4A control exact history count',measured.historyRecords===483&&measured.historyRecords===old.historyRecords)
  check('Legacy UTF8 base exact',measured.legacyBase.utf8Bytes===old.total.utf8Bytes)
  check('Legacy UTF16 base exact',measured.legacyBase.utf16CodeUnits===old.total.utf16CodeUnits)
  check('Legacy metadata UTF8 exact',measured.legacyWithDailyMetadata.utf8Bytes===old.totalWithDailyMetadata.utf8Bytes)
  check('Legacy metadata UTF16 exact',measured.legacyWithDailyMetadata.utf16CodeUnits===old.totalWithDailyMetadata.utf16CodeUnits)
  check('Legacy history exact',equal(measured.legacyHistory,{utf8Bytes:old.components.reviewHistory.utf8Bytes,utf16CodeUnits:old.components.reviewHistory.utf16CodeUnits}))
  check('All store counts match projection',REPOSITORY_STORES.every(s=>measured.stores[s].records===records[s].length))
  const envelopes=REPOSITORY_STORES.flatMap(store=>records[store].map(record=>({store,row:encodeRecord(CAPACITY_SCOPE,store,record)})))
  check('Direct production encoding UTF8 total',measured.domainEnvelopes.utf8Bytes===envelopes.reduce((n,e)=>n+bytes(e.row),0))
  check('Direct production encoding UTF16 total',measured.domainEnvelopes.utf16CodeUnits===envelopes.reduce((n,e)=>n+JSON.stringify(e.row).length,0))
  check('Each store byte count exact',REPOSITORY_STORES.every(s=>measured.stores[s].envelope.utf8Bytes===envelopes.filter(e=>e.store===s).reduce((n,e)=>n+bytes(e.row),0)))
  check('Primary key proxy exact',measured.primaryKeyJson.utf8Bytes===envelopes.reduce((n,{row})=>n+bytes([row.c,row.f,row.i]),0))
  const secondaryCount=2*records.cards.length+2*records.reviewHistory.length+records.folders.length+2*records.folderMemberships.length
  check('Secondary index entry count exact',measured.secondaryEntries===secondaryCount)
  const {collectionId:c,feature:f}=CAPACITY_SCOPE
  const reviewKeys=records.reviewHistory.reduce((n,r)=>n+bytes([c,f,r.cardId,r.sequence,r.id])+bytes([c,f,r.timestamp,r.id]),0)
  check('Review secondary key proxy exact',measured.stores.reviewHistory.secondaryKeyJson.utf8Bytes===reviewKeys)
  const verbose=records.reviewHistory.reduce((n,{id,...d})=>n+bytes({c,f,i:id,d}),0)
  check('Equivalent verbose envelope exact',measured.verboseReviewEnvelope.utf8Bytes===verbose)
  check('Compact envelope smaller',measured.compactReviewEnvelope.utf8Bytes<verbose)
  check('History codec roundtrip exact',records.reviewHistory.every(r=>equal(decodeRecord(CAPACITY_SCOPE,'reviewHistory',encodeRecord(CAPACITY_SCOPE,'reviewHistory',r)),r)))
  check('Cards have no embedded histories',envelopes.filter(e=>e.store==='cards').every(e=>!('history' in e.row.d)))
  const meta=capacityMetadata(483)
  check('One revision + migration receipt',meta.stagedOnly.receipts===1&&meta.stagedOnly.envelope.utf8Bytes===meta.revisionRow.utf8Bytes+meta.initialReceipt.utf8Bytes)
  check('Review receipt scenario explicit',meta.oneReceiptPerReview.receipts===484&&meta.oneReceiptPerReview.envelope.utf8Bytes===meta.stagedOnly.envelope.utf8Bytes+483*meta.ordinaryReceipt.utf8Bytes)
  check('Metadata key model grows by receipt',meta.oneReceiptPerReview.primaryKeyJson.utf8Bytes-meta.stagedOnly.primaryKeyJson.utf8Bytes===483*bytes([c,f,'00000000-0000-4000-8000-000000000000']))
  check('Staged total excludes index key proxies',measured.stagedEnvelopeTotal.utf8Bytes===measured.domainEnvelopes.utf8Bytes+meta.stagedOnly.envelope.utf8Bytes)
  check('Review receipt scenario total exact',measured.reviewReceiptScenarioEnvelopeTotal.utf8Bytes===measured.domainEnvelopes.utf8Bytes+meta.oneReceiptPerReview.envelope.utf8Bytes)
  const zero=measureIndexedDbCapacity({size:10,history:0,distribution:'exact'})
  check('Zero events means zero event bytes and indexes',zero.historyRecords===0&&zero.compactReviewEnvelope.utf8Bytes===0&&zero.stores.reviewHistory.secondaryEntries===0)
  check('Zero history keeps settings and metadata',zero.stores.settings.records===1&&zero.metadata.oneReceiptPerReview.receipts===1)
  const exact=measureIndexedDbCapacity({size:10,history:100,distribution:'exact'})
  check('Exact 100 review case count',exact.historyRecords===2000)
  check('Exact case legacy audit parity',exact.legacyBase.utf8Bytes===measureVocabularyStorage(10,100).total.utf8Bytes)
  check('Deterministic repeat',equal(measured,measureIndexedDbCapacity(options)))
  let rejected=false;try{measureIndexedDbCapacity({size:50000,history:100,distribution:'exact'})}catch{rejected=true}
  check('Excessive dataset rejected',rejected)
  rejected=false;try{capacityMetadata(-1)}catch{rejected=true}
  check('Invalid metadata count rejected',rejected)
  check('Native test bounded and exact',BROWSER_CASES.length===4&&BROWSER_CASES.every(o=>o.size<=1000&&o.size*2*o.history<=10000&&o.distribution==='exact'))
  return {passed,failed}
}
