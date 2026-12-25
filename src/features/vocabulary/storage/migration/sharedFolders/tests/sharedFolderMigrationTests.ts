import { openIndexedDbRepository } from '../../../../../../shared/storage/repository/indexeddb/indexedDbRepository'
import { createMemoryRepository } from '../../../../../../shared/storage/repository/tests/memoryRepository'
import { canonicalJson, requestDigest } from '../../../../../../shared/storage/repository/indexeddb/requestDigest'
import { REPOSITORY_STORES } from '../../../../../../shared/storage/repository/contracts'
import type { MultiScopeStudyRepository, RepositoryMutation } from '../../../../../../shared/storage/repository/contracts'
import type { VocabularyMigrationRecords, VocabularyRepositoryRecords } from '../../vocabularyMigration'
import { projectVocabularyRecords } from '../../vocabularyMigration'
import { migrationFixture } from '../../tests/migrationFixture'
import { VOCABULARY_SCOPE } from '../../../live/vocabularyRepositorySession'
import { captureSharedFolderBackup, rehearseSharedFolderMigrationInRepository, verifySharedFolderBackup } from '../sharedFolderMigration'
import { rehearseSharedFolderMigration } from '../sharedFolderRehearsal'

type Repo = MultiScopeStudyRepository<VocabularyRepositoryRecords>
async function seed(repo: Repo, records: VocabularyMigrationRecords) {
  await repo.commit({scope:VOCABULARY_SCOPE,operationId:'seed-source',expectedRevision:null,mutations:REPOSITORY_STORES.flatMap(store=>records[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<VocabularyRepositoryRecords>))})
}
function fixture() {
  const {vocabulary,folders} = migrationFixture()
  const records = projectVocabularyRecords(vocabulary,folders)
  // Force sparse stable positions, tied history timestamps, nested memberships.
  for (const store of ['entries','cards','folders','folderMemberships'] as const)
    records[store].forEach((r,i)=>Object.assign(r,{position:20+i*100}))
  return records
}
async function resign<T extends {sha256:string}>(backup:T): Promise<T> {
  const body = {...backup}
  Reflect.deleteProperty(body,'sha256')
  return {...backup,sha256:await requestDigest(canonicalJson(body))}
}
export async function verifySharedFolderMigration(repo: Repo) {
  let passed=0,failed=0
  const failures:string[]=[]
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;failures.push(label)}}
  async function rejects(fn:()=>Promise<unknown>) {try{await fn();return false}catch{return true}}
  const records=fixture()
  await seed(repo,records)
  const backup=await captureSharedFolderBackup(repo,100)
  check('Backup captures all seven stores',REPOSITORY_STORES.every(s=>backup.records[s].length===records[s].length))
  check('Positions preserved',backup.records.folders.some(f=>f.position===120)&&backup.records.cards.some(c=>c.position===120))
  check('History preserved',backup.records.reviewHistory.length===2&&backup.records.reviewHistory.every(r=>records.reviewHistory.some(x=>canonicalJson(x)===canonicalJson(r))))
  check('Checksum valid',(await verifySharedFolderBackup(JSON.parse(JSON.stringify(backup)))).sha256===backup.sha256)
  check('Tampered checksum rejected',await rejects(()=>verifySharedFolderBackup({...backup,sha256:'0'.repeat(64)})))
  check('Tampered record rejected',await rejects(()=>verifySharedFolderBackup({...backup,records:{...backup.records,folders:[]}})))
  check('Missing store rejected',await rejects(()=>verifySharedFolderBackup({...backup,records:{entries:[]}})))
  check('Wrong format rejected',await rejects(()=>verifySharedFolderBackup({...backup,format:'old'})))
  const orphan=structuredClone(backup); orphan.records.folders[0]={...orphan.records.folders[0],parentId:'missing'}
  check('Re-signed orphan rejected',await rejects(async()=>verifySharedFolderBackup(await resign(orphan))))
  const duplicate=structuredClone(backup); duplicate.records.entries.push(duplicate.records.entries[0])
  check('Re-signed duplicate rejected',await rejects(async()=>verifySharedFolderBackup(await resign(duplicate))))
  const broken=structuredClone(backup); broken.records.folderMemberships[0]={...broken.records.folderMemberships[0],folderId:'missing'}
  check('Re-signed missing membership folder rejected',await rejects(async()=>verifySharedFolderBackup(await resign(broken))))
  check('Production collection rejected',await rejects(()=>rehearseSharedFolderMigrationInRepository(repo,backup,'local-user')))
  const report=await rehearseSharedFolderMigrationInRepository(repo,backup,'g2b3-rehearsal:test')
  check('Exact records preserved',report.recordParity&&report.counts.cards===2&&report.counts.reviewHistory===2)
  check('Folder parity',report.folderParity&&report.foldersMoved===2)
  check('Module isolation',report.moduleIsolation)
  check('Replay verified',report.replay===true)
  check('Inverse recovery verified',report.recoveryParity)
  check('Source not changed',canonicalJson(await captureSharedFolderBackup(repo,100))===canonicalJson(backup))
  check('Existing rehearsal target rejected',await rejects(()=>rehearseSharedFolderMigrationInRepository(repo,backup,'g2b3-rehearsal:test')))
  const empty=structuredClone(backup); empty.records.folders=[];empty.records.folderMemberships=[]
  const emptyReport=await rehearseSharedFolderMigrationInRepository(repo,await resign(empty),'g2b3-rehearsal:empty')
  check('No custom folders is valid no-op',emptyReport.foldersMoved===0&&emptyReport.replay==='not-needed'&&emptyReport.recoveryParity)
  // An initialization between preparation and commit must abort the move.
  const racingCollection='g2b3-rehearsal:race'
  const racing:Repo={...repo,async commitAcrossScopes(plan) {
    if(plan.operationId.startsWith('move:')) await repo.commit({scope:{collectionId:racingCollection,feature:'grammar'},expectedRevision:null,operationId:'racing-write',mutations:[{store:'settings',kind:'insert',record:{id:'study',reviewDaysPresent:false}}]})
    return repo.commitAcrossScopes(plan)
  }}
  check('Concurrent module initialization blocks move',await rejects(()=>rehearseSharedFolderMigrationInRepository(racing,backup,racingCollection)))
  const raceSource=await repo.read({collectionId:racingCollection,feature:'vocabulary'},'folders',{kind:'page',filter:{kind:'all'},limit:10})
  const raceTarget=await repo.read({collectionId:racingCollection,feature:'folders'},'folders',{kind:'page',filter:{kind:'all'},limit:10})
  check('Aborted move leaves source folders intact',raceSource.records.length===2&&raceTarget.revision===null&&raceTarget.records.length===0)
  const many=structuredClone(backup)
  many.records.reviewHistory=Array.from({length:501},(_,i)=>({...backup.records.reviewHistory[0],id:'event-'+String(i).padStart(4,'0'),sequence:i}))
  const largeReport=await rehearseSharedFolderMigrationInRepository(repo,await resign(many),'g2b3-rehearsal:large')
  check('Multi-page history readback',largeReport.counts.reviewHistory===501&&largeReport.recoveryParity)
  const stale=await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:[]})
  await repo.commit({scope:{collectionId:'local-user',feature:'folders'},expectedRevision:null,operationId:'target',mutations:[{store:'folders',kind:'insert',record:records.folders[0]}]})
  check('Initialized target blocks capture',await rejects(()=>captureSharedFolderBackup(repo)))
  check('Source revision still unchanged',(await repo.read(VOCABULARY_SCOPE,'settings',{kind:'keys',ids:[]})).revision===stale.revision)
  return {passed,failed,failures}
}
export function runSharedFolderMigrationTests() {return verifySharedFolderMigration(createMemoryRepository<VocabularyRepositoryRecords>())}

export async function runNativeSharedFolderRehearsalTest() {
  const name='japanese-study-g2b3-native-test-'+crypto.randomUUID()
  let missingRejected=false
  try {const missing=await openIndexedDbRepository({name,existingOnly:true});missing.close()}catch{missingRejected=true}
  const absent=typeof indexedDB.databases==='function' && !(await indexedDB.databases()).some(db=>db.name===name)
  const repo=await openIndexedDbRepository<VocabularyRepositoryRecords>({name})
  try {
    const result=await verifySharedFolderMigration(repo)
    const reopened=await openIndexedDbRepository<VocabularyRepositoryRecords>({name,existingOnly:true})
    const preserved=(await reopened.read(VOCABULARY_SCOPE,'entries',{kind:'keys',ids:['word-z']})).records.length===1
    reopened.close()
    const source=createMemoryRepository<VocabularyRepositoryRecords>()
    await seed(source,fixture())
    const backup=await captureSharedFolderBackup(source,100)
    const report=await rehearseSharedFolderMigration(backup)
    const checks=[
      ['Missing existing-only database rejected without creation',missingRejected&&absent],
      ['Existing-only database reopened',preserved],
      ['Native full rehearsal wrapper',report.recordParity&&report.folderParity&&report.moduleIsolation&&report.recoveryParity&&report.replay===true]
    ] as const
    return {passed:result.passed+checks.filter(([,ok])=>ok).length,failed:result.failed+checks.filter(([,ok])=>!ok).length,failures:[...result.failures,...checks.filter(([,ok])=>!ok).map(([label])=>label)]}
  } finally {
    repo.close()
    await new Promise<void>((resolve,reject)=>{
      const request=indexedDB.deleteDatabase(name)
      request.onsuccess=()=>resolve()
      request.onerror=()=>reject(request.error)
      request.onblocked=()=>reject(new Error('Native test cleanup blocked'))
    })
  }
}
