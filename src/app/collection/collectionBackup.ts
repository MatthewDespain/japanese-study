import { LOCAL_COLLECTION_ID } from '../../shared/profile/domain/localProfile'
import { normalizePartsOfSpeech } from '../../shared/data/partsOfSpeech'
import { diffRepositoryRecords } from '../../shared/storage/repository/recordDiff'
import { REPOSITORY_STORES, RepositoryError } from '../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryRevision, RepositoryStore } from '../../shared/storage/repository/contracts'
import { readRepositoryPages } from '../../shared/storage/repository/readPages'
import { validateRepositoryCommit } from '../../shared/storage/repository/validation'
import { orderByPosition } from '../../shared/storage/repository/stableOrder'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { encodeReviewHistory } from '../../shared/storage/repository/indexeddb/reviewCodec'
import { validateSharedFolderTree, projectModuleFolders } from '../../shared/folders/repository/sharedFolderDomain'
import { verifyVocabularyProjection } from '../../features/vocabulary/storage/live/vocabularyRepositorySession'
import { prepareVocabularyMigration } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import type { VocabularyMigrationRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { exportVocabularySnapshotBackup } from '../../features/vocabulary/storage/live/currentVocabularyBackup'
import { normalizeVocabularyPositions } from '../../features/vocabulary/storage/migration/vocabularyRecordOrder'
import { GRAMMAR_SETTINGS, validateStoredGrammarCards, validateStoredGrammarEntry, validateStoredGrammarSettings } from '../../features/grammar/storage/grammarRecords'
import type { GrammarRepositoryRecords } from '../../features/grammar/storage/grammarRecords'
import { validateGrammarReviewHistory } from '../../features/grammar/storage/grammarReviewHistory'
import { normalizeGrammarName } from '../../features/grammar/domain/grammarIdentity'
import { KANJI_SETTINGS, validateStoredKanjiCards, validateStoredKanjiEntry, validateStoredKanjiSettings, validateKanjiAcademicMemberships } from '../../features/kanji/storage/kanjiRecords'
import type { KanjiRepositoryRecords } from '../../features/kanji/storage/kanjiRecords'
import { validateKanjiReviewHistory } from '../../features/kanji/storage/kanjiReviewHistory'
import { DEFAULT_SM2_CONFIG, DAY_MINUTES } from '../../shared/study/scheduling'

export const COLLECTION_FEATURES = ['folders','vocabulary','grammar','kanji'] as const
type Feature = typeof COLLECTION_FEATURES[number]
type Tables = { [K in RepositoryStore]: RepositoryRecords[K][] }
type Collection = Record<Feature,Tables>
type Revisions = Record<Feature,RepositoryRevision>
export const COLLECTION_BACKUP_VERSION = 2 as const
export type CollectionBackupVersion = 1 | typeof COLLECTION_BACKUP_VERSION
type Repo = MultiScopeStudyRepository<RepositoryRecords>
export const COLLECTION_RESTORE_CONFIRMATION = 'RESTORE COLLECTION'
const collectionId = LOCAL_COLLECTION_ID
const scope = (feature:Feature)=>({collectionId,feature})
const eq = (a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const empty = ():Tables=>({entries:[],cards:[],reviewHistory:[],folders:[],folderMemberships:[],dailyUsage:[],settings:[]})
const rowCount = (t:Tables)=>REPOSITORY_STORES.reduce((n,s)=>n+t[s].length,0)
const keys = (v:unknown,expected:readonly string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===expected.length&&expected.every(key=>Object.hasOwn(v,key))
const assert = (test:unknown,message:string)=>{if(!test)throw new Error(message)}
const diff = diffRepositoryRecords<RepositoryRecords>

/** Full logical records, not IndexedDB implementation bytes or a UI projection. */
export interface CollectionBackup {
  format:'japanese-study-collection'
  version:CollectionBackupVersion
  createdAt:number
  scopes:Collection
  sha256:string
}
async function validateCollection(scopes:Collection,version:CollectionBackupVersion) {
  assert(keys(scopes,COLLECTION_FEATURES),'Invalid collection scopes.')
  for(const feature of COLLECTION_FEATURES){
    const t=scopes[feature]
    assert(keys(t,REPOSITORY_STORES),'Invalid stores: '+feature)
    for(const store of REPOSITORY_STORES){
      const records=t[store]
      assert(Array.isArray(records)&&records.every(r=>r&&typeof r.id==='string'&&r.id.trim()===r.id&&r.id.length>0),'Invalid records: '+feature+'/'+store)
      assert(new Set(records.map(r=>r.id)).size===records.length,'Duplicate record ID: '+store)
      if(['entries','cards','folders','folderMemberships'].includes(store))orderByPosition(records as RepositoryRecords['entries'][])
    }
    const inserts=diff(empty(),t)
    if(inserts.length)validateRepositoryCommit({scope:scope(feature),operationId:'validate',expectedRevision:null,mutations:inserts})
    const cardIds=new Set(t.cards.map(c=>c.id)),sequences=new Set<string>()
    for(const event of t.reviewHistory){
      encodeReviewHistory(event)
      const sequence=JSON.stringify([event.cardId,event.sequence])
      assert(cardIds.has(event.cardId)&&!sequences.has(sequence),'Orphan or duplicate review event.')
      sequences.add(sequence)
    }
    for(const usage of t.dailyUsage)assert(keys(usage,['id','newCards','reviewCards'])&&/^\d{4}-\d{2}-\d{2}$/.test(usage.id)&&[usage.newCards,usage.reviewCards].every(n=>Number.isSafeInteger(n)&&n>=0),'Invalid daily usage.')
  }
  const {folders,vocabulary,grammar,kanji}=scopes
  if(version===1)assert(rowCount(kanji)===0,'Kanji storage is not supported in collection format v1.')
  assert(REPOSITORY_STORES.filter(s=>s!=='folders'&&s!=='settings').every(s=>!folders[s].length),'Unexpected study records in shared folder scope.')
  const marker=folders.settings[0] as RepositoryRecords['settings'] & {sharedFolderVersion?:number;reviewDaysPresent?:boolean;sourceDigest?:string}
  assert(folders.settings.length===1&&keys(marker,['id','sharedFolderVersion','reviewDaysPresent','sourceDigest'])&&marker.id==='study'&&marker.sharedFolderVersion===1&&marker.reviewDaysPresent===false&&/^[a-f0-9]{64}$/.test(marker.sourceDigest??''),'Invalid shared folder marker.')
  const nodes=validateSharedFolderTree(folders.folders)
  assert(!vocabulary.folders.length&&!grammar.folders.length&&!kanji.folders.length,'Private folders are not supported after shared activation.')
  const records={...vocabulary,folders:folders.folders} as VocabularyMigrationRecords
  const snapshot=verifyVocabularyProjection(records)
  // The legacy migration validator normalizes positions and POS taxonomy.
  // Current IndexedDB records may retain older labels or the former category
  // order. Compare only their canonical POS representation in this temporary
  // projection; the collection backup/restore retains the exact source records.
  const portable=await prepareVocabularyMigration(await exportVocabularySnapshotBackup(snapshot,0))
  const normalized=normalizeVocabularyPositions(records)
  normalized.entries=normalized.entries.map(entry=>{
    assert(typeof entry.partOfSpeech==='string','Invalid stored vocabulary partOfSpeech (entry '+entry.id+').')
    return {...entry,partOfSpeech:normalizePartsOfSpeech(entry.partOfSpeech)}
  })
  for(const store of REPOSITORY_STORES){
    const expected=new Map(normalized[store].map(r=>[r.id,r]))
    assert(expected.size===portable.records[store].length,'Vocabulary portable validation would alter '+store+' (record count).')
    for(const row of portable.records[store]){
      const original=expected.get(row.id)
      if(eq(row,original??null))continue
      const before=(original??{}) as Record<string,unknown>,after=row as unknown as Record<string,unknown>
      const fields=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(key=>!eq({value:before[key]},{value:after[key]}))
      throw new Error('Vocabulary portable validation would alter '+store+' (ID '+row.id+'; fields: '+fields.join(', ')+').')
    }
  }
  const g=grammar as unknown as {[K in RepositoryStore]:GrammarRepositoryRecords[K][]}
  if(rowCount(grammar)){
    assert(g.settings.length===1,'Invalid Grammar settings.')
    validateStoredGrammarSettings(g.settings[0])
    g.entries.forEach(validateStoredGrammarEntry)
    assert(new Set(g.entries.map(e=>normalizeGrammarName(e.grammar))).size===g.entries.length,'Duplicate Grammar name.')
    validateStoredGrammarCards(g.entries,g.cards)
    validateGrammarReviewHistory(g.cards,g.reviewHistory)
    projectModuleFolders('grammar',nodes,g.entries,g.folderMemberships,()=>[])
  }
  // Kanji is new in v2. No reinterpretation of v1 or existing module records.
  const k=kanji as unknown as {[K in RepositoryStore]:KanjiRepositoryRecords[K][]}
  if(rowCount(kanji)){
    assert(k.settings.length===1,'Invalid Kanji settings.')
    validateStoredKanjiSettings(k.settings[0])
    k.entries.forEach(validateStoredKanjiEntry)
    assert(new Set(k.entries.map(e=>e.character)).size===k.entries.length,'Duplicate Kanji character.')
    validateStoredKanjiCards(k.entries,k.cards)
    validateKanjiReviewHistory(k.cards,k.reviewHistory)
    projectModuleFolders('kanji',nodes,k.entries,k.folderMemberships,()=>[])
    validateKanjiAcademicMemberships(nodes,k.folderMemberships)
    for(const membership of k.folderMemberships)
      assert(keys(membership,['id','entryId','folderId','position']),'Invalid Kanji membership fields.')
    for(const usage of k.dailyUsage){
      const date=new Date(usage.id+'T00:00:00Z')
      assert(Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===usage.id,'Invalid Kanji daily usage date.')
    }
    for(const card of k.cards)if(card.lastResetAt!==undefined)
      assert(Number.isFinite(new Date(card.lastResetAt).getTime()),'Invalid Kanji reset timestamp.')
    const maxMinutes=DEFAULT_SM2_CONFIG.maximumDays*DAY_MINUTES
    for(const event of k.reviewHistory)
      assert(Number.isFinite(new Date(event.timestamp).getTime())&&event.intervalBefore<=maxMinutes&&event.intervalAfter<=maxMinutes,'Invalid Kanji review event time or interval.')
  }
}
async function seal(scopes:Collection,createdAt:number,version:CollectionBackupVersion=COLLECTION_BACKUP_VERSION):Promise<CollectionBackup>{
  const payload={format:'japanese-study-collection' as const,version,createdAt,scopes}
  return {...payload,sha256:await requestDigest(canonicalJson(payload))}
}
export async function verifyCollectionBackup(input:unknown):Promise<CollectionBackup>{
  assert(keys(input,['format','version','createdAt','scopes','sha256']),'Invalid backup format.')
  const b=structuredClone(input) as CollectionBackup
  assert(b.format==='japanese-study-collection'&&(b.version===1||b.version===COLLECTION_BACKUP_VERSION)&&Number.isSafeInteger(b.createdAt)&&b.createdAt>=0,'Unsupported backup version.')
  if(b.version===COLLECTION_BACKUP_VERSION)assert(Number.isFinite(new Date(b.createdAt).getTime()),'Invalid backup creation timestamp.')
  assert((await seal(b.scopes,b.createdAt,b.version)).sha256===b.sha256,'Backup checksum does not match.')
  await validateCollection(b.scopes,b.version)
  for(const f of COLLECTION_FEATURES)for(const store of REPOSITORY_STORES)assert(b.scopes[f][store].every((row,i,rows)=>i===0||rows[i-1].id<row.id),'Backup records must be in ID order.')
  return b
}
export function collectionCounts(scopes:Collection){
  return Object.fromEntries(COLLECTION_FEATURES.map(f=>[f,Object.fromEntries(REPOSITORY_STORES.map(s=>[s,scopes[f][s].length]))]))
}
async function capture(repo:Repo){
  const scopes={} as Collection,revisions={} as Revisions
  for(const feature of COLLECTION_FEATURES){
    const t=empty()
    const rev=(await repo.read(scope(feature),'settings',{kind:'keys',ids:[]})).revision
    revisions[feature]=rev
    for(const store of REPOSITORY_STORES){
      if(rev===null){
        const page=await repo.read(scope(feature),store,{kind:'page',filter:{kind:'all'},limit:1},null)
        assert(!page.records.length&&page.nextCursor===null,'Uninitialized scope contains records.')
      }else for await(const page of readRepositoryPages(repo,scope(feature),store,{kind:'all'},rev)) (t[store] as RepositoryRecords[RepositoryStore][]).push(...page)
    }
    assert(rev!==null||!rowCount(t),'Uninitialized scope contains data.')
    if(feature==='folders'||feature==='vocabulary')assert(rev!==null,'Activate Vocabulary and shared folders first.')
    if((feature==='grammar'||feature==='kanji')&&rev!==null)assert(t.settings.length===1,'Missing '+feature+' settings.')
    scopes[feature]=t
  }
  // All captured partitions must still have their original revisions, including absent Kanji.
  for(const f of COLLECTION_FEATURES)await repo.read(scope(f),'settings',{kind:'keys',ids:[]},revisions[f])
  await validateCollection(scopes,COLLECTION_BACKUP_VERSION)
  // Recheck after asynchronous domain validation.
  for(const f of COLLECTION_FEATURES)await repo.read(scope(f),'settings',{kind:'keys',ids:[]},revisions[f])
  return {scopes,revisions}
}
export async function exportCollection(repo:Repo,now=Date.now()){
  assert(Number.isSafeInteger(now)&&now>=0&&Number.isFinite(new Date(now).getTime()),'Invalid backup creation timestamp.')
  const current=await capture(repo)
  return {backup:await seal(current.scopes,now),revisions:current.revisions}
}
export async function prepareCollectionRestore(repo:Repo,input:unknown){
  const source=await verifyCollectionBackup(input)
  const {backup:safetyBackup,revisions}=await exportCollection(repo)
  const target=await restoreTarget(source,safetyBackup,revisions)
  const changes=Object.fromEntries(COLLECTION_FEATURES.map(f=>[f,diff(safetyBackup.scopes[f],target[f]).length]))
  return {sourceDigest:source.sha256,revisions,safetyBackup,sourceCounts:collectionCounts(target),currentCounts:collectionCounts(safetyBackup.scopes),changes}
}
export type CollectionRestorePreview=Awaited<ReturnType<typeof prepareCollectionRestore>>
async function restoreTarget(source:CollectionBackup,current:CollectionBackup,revisions:Revisions){
  // V1 cannot express a Kanji collection. Do not interpret absence as permission to erase it.
  assert(source.version!==1||revisions.kanji===null,'Version 1 backup cannot replace an initialized Kanji collection. Use a Version 2 backup.')
  const target=structuredClone(source.scopes)
  // Destination authority/provenance is installation-specific, never copied from another origin.
  target.folders.settings=structuredClone(current.scopes.folders.settings)
  // The port cannot uninitialize a scope. Empty initialized Grammar is equivalent to an empty library.
  if(revisions.grammar!==null&&!target.grammar.settings.length)target.grammar.settings=[{...GRAMMAR_SETTINGS}]
  if(revisions.kanji!==null&&!target.kanji.settings.length)target.kanji.settings=[{...KANJI_SETTINGS}]
  await validateCollection(target,COLLECTION_BACKUP_VERSION)
  return target
}
export async function restoreCollection(repo:Repo,input:unknown,preview:CollectionRestorePreview,savedSafety:unknown,confirmation:string,assertAuthority:()=>Promise<void>=async()=>{}){
  assert(confirmation===COLLECTION_RESTORE_CONFIRMATION,'Explicit restore confirmation required.')
  const source=await verifyCollectionBackup(input),safety=await verifyCollectionBackup(savedSafety)
  assert(source.sha256===preview.sourceDigest,'Restore source changed.')
  assert(safety.sha256===preview.safetyBackup.sha256,'Reselect the exact safety backup.')
  const current=await exportCollection(repo)
  assert(eq(current.revisions,preview.revisions)&&eq(current.backup.scopes,safety.scopes),'Collection changed since preview. Prepare again.')
  const target=await restoreTarget(source,current.backup,current.revisions)
  const participants=COLLECTION_FEATURES.map(f=>({feature:f,expectedRevision:current.revisions[f],mutations:diff(current.backup.scopes[f],target[f])}))
  await assertAuthority()
  const count=participants.reduce((n,p)=>n+p.mutations.length,0)
  if(count){
    const request={collectionId,operationId:'collection-restore:'+crypto.randomUUID(),participants}
    try{await repo.commitAcrossScopes(request)}catch(e){
      if(!(e instanceof RepositoryError)||e.code!=='unknown-outcome')throw e
      // Only replay the exact request; never generate a second operation for an uncertain save.
      try{await repo.commitAcrossScopes(request)}catch{throw new Error('Restore outcome uncertain. Reload and inspect the collection before any further restore.')}
    }
  }
  const verified=await capture(repo)
  assert(eq(verified.scopes,target),'Post-restore verification failed. Inspect current collection; do not blindly retry.')
  await assertAuthority()
  return {mutations:count,counts:collectionCounts(verified.scopes)}
}

/** Rehearse a verified file on a supplied, wholly uninitialized repository.
 * Always compare the original backup version and checksum, not a v1 envelope
 * to the current v2 export format. The caller owns disposable DB cleanup. */
export async function rehearseCollectionInEmptyRepository(repo:Repo,input:unknown){
  const backup=await verifyCollectionBackup(input)
  const participants=COLLECTION_FEATURES.map(feature=>({feature,expectedRevision:null,mutations:diff(empty(),backup.scopes[feature])}))
  await repo.commitAcrossScopes({collectionId,operationId:'collection-rehearsal:'+crypto.randomUUID(),participants})
  const verified=await capture(repo)
  const readback=await seal(verified.scopes,backup.createdAt,backup.version)
  assert(eq(readback,backup),'Rehearsal did not reproduce the original backup exactly.')
  return {version:backup.version,sha256:backup.sha256}
}
