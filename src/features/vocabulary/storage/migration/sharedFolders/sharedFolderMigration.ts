import { REPOSITORY_STORES } from '../../../../../shared/storage/repository/contracts'
import type { MultiScopeRepositoryCommit, MultiScopeStudyRepository, RepositoryMutation, RepositoryRevision, RepositoryScope, RepositoryStore } from '../../../../../shared/storage/repository/contracts'
import { readRepositoryPages } from '../../../../../shared/storage/repository/readPages'
import { canonicalJson, requestDigest } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import { createSharedFolderRepository } from '../../../../../shared/folders/repository/sharedFolderRepository'
import { projectModuleFolders, validateSharedFolderTree } from '../../../../../shared/folders/repository/sharedFolderDomain'
import { getLessonFolderId } from '../../../../../shared/folders/tree'
import { buildVocabularyFolderNodes, createWordFolderLookup } from '../../../folders/utils/vocabularyFolderMembership'
import { countFolderItems } from '../../../../../shared/folders/folderItemCounts'
import { normalizeVocabularyPositions } from '../vocabularyRecordOrder'
import { prepareVocabularyMigration, reconstructLegacyVocabulary } from '../vocabularyMigration'
import type { VocabularyEntryRecord, VocabularyMigrationRecords, VocabularyRepositoryRecords } from '../vocabularyMigration'
import { diffVocabularyRecords, readVocabularyRecords, VOCABULARY_SCOPE } from '../../live/vocabularyRepositorySession'
import { exportVocabularySnapshotBackup } from '../../live/currentVocabularyBackup'

type Repo = MultiScopeStudyRepository<VocabularyRepositoryRecords>
type Records = VocabularyMigrationRecords
const modules = ['vocabulary', 'folders', 'grammar', 'kanji'] as const
const emptyRecords = (): Records => ({ entries: [], cards: [], reviewHistory: [], folders: [], folderMemberships: [], dailyUsage: [], settings: [] })
const counts = (records: Records) => Object.fromEntries(REPOSITORY_STORES.map(s => [s, records[s].length])) as Record<RepositoryStore, number>
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b)
const fail = (message: string): never => { throw new Error(message) }
const scope = (collectionId: string, feature: string): RepositoryScope => ({collectionId, feature})

export interface SharedFolderMigrationBackup {
  format: 'japanese-study-shared-folder-source-v1'
  createdAt: number
  sourceRevision: string
  records: Records
  sha256: string
}

function orderedById(records: Records): Records {
  const result = emptyRecords()
  for (const store of REPOSITORY_STORES) {
    const rows = records[store]
    if (!Array.isArray(rows) || rows.some(r => !r || typeof r.id !== 'string' || !r.id.trim()) || new Set(rows.map(r=>r.id)).size !== rows.length) fail('Invalid or duplicate records: '+store)
    Object.assign(result, {[store]: [...rows].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)})
  }
  return result
}

export function vocabularyAcademicFolders(entry: VocabularyEntryRecord): string[] {
  return entry.course && entry.lesson ? [getLessonFolderId(entry.course, entry.lesson)] : []
}

/** Validate every logical record using the accepted portable migration validator,
 * AND preserve sparse stable positions in the new exact-record backup. */
async function validateRecords(records: Records) {
  if (!records || !same(Object.keys(records).sort(), [...REPOSITORY_STORES].sort())) fail('Invalid backup stores.')
  const sorted = orderedById(records)
  const snapshot = reconstructLegacyVocabulary(sorted)
  const validated = await prepareVocabularyMigration(await exportVocabularySnapshotBackup(snapshot, 0))
  if (diffVocabularyRecords(normalizeVocabularyPositions(sorted), validated.records).length) fail('Backup normalization would alter records.')
  const nodes = validateSharedFolderTree(sorted.folders)
  const projected = projectModuleFolders('vocabulary', nodes, sorted.entries, sorted.folderMemberships, vocabularyAcademicFolders)
  const oldNodes = buildVocabularyFolderNodes(snapshot.folders.folders)
  const oldLookup = createWordFolderLookup(oldNodes, snapshot.folders.memberships)
  if (!same(nodes, oldNodes) ||
    snapshot.vocabulary.words.some(w=>!same(oldLookup(w), projected.effectiveFolderIds.get(w.id))) ||
    !same([...countFolderItems(oldNodes,snapshot.vocabulary.words,w=>w.id,oldLookup)], [...projected.counts])) fail('Folder hierarchy or membership parity failed.')
  return sorted
}

async function readScope(repo: Repo, partition: RepositoryScope, expected?: RepositoryRevision) {
  const first = await repo.read(partition,'settings',{kind:'keys',ids:[]},expected)
  const revision = first.revision
  const records = emptyRecords()
  async function read<K extends RepositoryStore>(store: K) {
    if (revision === null) {
      const page = await repo.read(partition,store,{kind:'page',filter:{kind:'all'},limit:1},null)
      if (page.records.length || page.nextCursor !== null) fail('Uninitialized scope contains records: '+partition.feature)
      return
    }
    const rows: VocabularyRepositoryRecords[K][] = []
    for await (const page of readRepositoryPages(repo,partition,store,{kind:'all'},revision)) rows.push(...page)
    Object.assign(records, {[store]:rows})
  }
  for (const store of REPOSITORY_STORES) await read(store)
  return {revision, records:orderedById(records)}
}

async function assertEmptyTargets(repo: Repo, collectionId: string) {
  for (const feature of modules.slice(1)) {
    const target = await readScope(repo,scope(collectionId,feature),null)
    if (target.revision !== null) fail('Target is initialized: '+feature)
  }
}

/** Read-only capture. No authority, legacy, or repository writes. */
export async function captureSharedFolderBackup(repo: Repo, createdAt = Date.now()): Promise<SharedFolderMigrationBackup> {
  if (!Number.isSafeInteger(createdAt) || createdAt < 0) fail('Invalid backup time.')
  const source = await readVocabularyRecords(repo)
  await assertEmptyTargets(repo,VOCABULARY_SCOPE.collectionId)
  const records = await validateRecords(source.records)
  const body = {format:'japanese-study-shared-folder-source-v1' as const, createdAt, sourceRevision:source.revision, records}
  const sha256 = await requestDigest(canonicalJson(body))
  await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:[]},source.revision)
  await assertEmptyTargets(repo,VOCABULARY_SCOPE.collectionId)
  return {...body,sha256}
}

export async function verifySharedFolderBackup(input: unknown): Promise<SharedFolderMigrationBackup> {
  // Copy the untrusted input before asynchronous checks.
  const backup = structuredClone(input) as SharedFolderMigrationBackup
  if (!backup || !same(Object.keys(backup).sort(),['createdAt','format','records','sha256','sourceRevision']) ||
      backup.format !== 'japanese-study-shared-folder-source-v1' || !Number.isSafeInteger(backup.createdAt) || backup.createdAt < 0 ||
      typeof backup.sourceRevision !== 'string' || !backup.sourceRevision.trim() || !/^[a-f0-9]{64}$/.test(backup.sha256)) fail('Invalid shared-folder backup.')
  const {sha256,...body} = backup
  if (await requestDigest(canonicalJson(body)) !== sha256) fail('Backup checksum mismatch.')
  const records = await validateRecords(backup.records)
  if (!same(records,backup.records)) fail('Noncanonical backup ordering.')
  return backup
}

function inserts(records: Records): RepositoryMutation<VocabularyRepositoryRecords>[] {
  return REPOSITORY_STORES.flatMap(store => records[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<VocabularyRepositoryRecords>))
}

async function verifyScope(repo: Repo, partition: RepositoryScope, revision: RepositoryRevision, expected: Records) {
  const actual = await readScope(repo,partition,revision)
  if (!same(actual.records,orderedById(expected))) fail('Readback mismatch: '+partition.feature)
}

/** Test/internal seam. Only call with a disposable repository and collection.
 * Stages the exact backup, moves just folder rows, verifies every store,
 * rehearses the inverse transaction, and verifies exact recovery. */
export async function rehearseSharedFolderMigrationInRepository(repo: Repo, input: unknown, collectionId: string) {
  if (!collectionId.startsWith('g2b3-rehearsal:') || collectionId.length <= 'g2b3-rehearsal:'.length) fail('Rehearsal requires an isolated collection.')
  const backup = await verifySharedFolderBackup(input)
  const original = backup.records
  await assertEmptyTargets(repo,collectionId)
  await readScope(repo,scope(collectionId,'vocabulary'),null)
  const seed = await repo.commit({scope:scope(collectionId,'vocabulary'),expectedRevision:null,operationId:'seed:'+backup.sha256,mutations:inserts(original)})
  await verifyScope(repo,scope(collectionId,'vocabulary'),seed.revision,original)
  const migrated = {...original, folders:[]}
  const hierarchy = {...emptyRecords(), folders:original.folders}
  let vocabularyRevision: RepositoryRevision = seed.revision, folderRevision: RepositoryRevision = null
  let replayVerified = false
  if (original.folders.length) {
    const plan: MultiScopeRepositoryCommit<VocabularyRepositoryRecords> = {
      collectionId,operationId:'move:'+backup.sha256,participants:[
        {feature:'vocabulary',expectedRevision:seed.revision,mutations:original.folders.map(f=>({store:'folders',kind:'delete',id:f.id}))},
        {feature:'folders',expectedRevision:null,mutations:inserts(hierarchy)},
        {feature:'grammar',expectedRevision:null,mutations:[]},
        {feature:'kanji',expectedRevision:null,mutations:[]}
      ]
    }
    const receipt = await repo.commitAcrossScopes(plan)
    vocabularyRevision = receipt.revisions[0].revision
    folderRevision = receipt.revisions[1].revision
    const replay = await repo.commitAcrossScopes(plan)
    replayVerified = replay.replayed && same(receipt.revisions,replay.revisions)
    if (!replayVerified) fail('Migration replay mismatch.')
  }
  await verifyScope(repo,scope(collectionId,'vocabulary'),vocabularyRevision,migrated)
  await verifyScope(repo,scope(collectionId,'folders'),folderRevision,hierarchy)
  const service = createSharedFolderRepository(repo,collectionId,vocabularyAcademicFolders)
  const vocabulary = await service.readModule('vocabulary')
  const expected = projectModuleFolders('vocabulary',validateSharedFolderTree(original.folders),original.entries,original.folderMemberships,vocabularyAcademicFolders)
  if (!same(vocabulary.nodes,validateSharedFolderTree(original.folders)) || !same([...vocabulary.effectiveFolderIds],[...expected.effectiveFolderIds]) || !same([...vocabulary.counts],[...expected.counts])) fail('Migrated folder projection mismatch.')
  for (const module of ['grammar','kanji'] as const) {
    const view = await service.readModule(module)
    if (view.entries.length || view.memberships.length || [...view.counts.values()].some(n=>n!==0)) fail('Module isolation failed.')
    await verifyScope(repo,scope(collectionId,module),null,emptyRecords())
  }
  let recoveredRevision = vocabularyRevision
  if (original.folders.length) {
    const rollback = await repo.commitAcrossScopes({
      collectionId,operationId:'rollback:'+backup.sha256,participants:[
        {feature:'vocabulary',expectedRevision:vocabularyRevision,mutations:inserts(hierarchy)},
        {feature:'folders',expectedRevision:folderRevision,mutations:original.folders.map(f=>({store:'folders',kind:'delete',id:f.id}))},
        {feature:'grammar',expectedRevision:null,mutations:[]},
        {feature:'kanji',expectedRevision:null,mutations:[]}
      ]
    })
    recoveredRevision = rollback.revisions[0].revision
    await verifyScope(repo,scope(collectionId,'folders'),rollback.revisions[1].revision,emptyRecords())
  }
  await verifyScope(repo,scope(collectionId,'vocabulary'),recoveredRevision,original)
  return {sourceRevision:backup.sourceRevision,sha256:backup.sha256,counts:counts(original),foldersMoved:original.folders.length,
    recordParity:true,folderParity:true,moduleIsolation:true,replay:original.folders.length?replayVerified:'not-needed',recoveryParity:true}
}
