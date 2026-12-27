import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation } from '../../shared/storage/repository/contracts'
import { REPOSITORY_STORES, RepositoryError } from '../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { createGrammarReviewRepository } from '../../features/grammar/storage/grammarReviewRepository'
import { previewGrammarReview } from '../../features/grammar/study/review/grammarReview'
import { createGrammarRepository } from '../../features/grammar/storage/grammarRepository'
import type { GrammarRepositoryRecords } from '../../features/grammar/storage/grammarRecords'
import { exportCollection,prepareCollectionRestore,restoreCollection,verifyCollectionBackup,COLLECTION_RESTORE_CONFIRMATION } from './collectionBackup'
import type { CollectionBackup } from './collectionBackup'

type Repo=MultiScopeStudyRepository<RepositoryRecords>
export async function runCollectionBackupTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<RepositoryRecords>()){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rejects=async(fn:()=>unknown)=>{try{await fn();return false}catch{return true}}
  const scope=(feature:string,collectionId='local-user')=>({feature,collectionId})
  const fixture=migrationFixture(),data=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
  async function seed(full:boolean){
    const repo=await makeRepo()
    const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:(full?'a':'b').repeat(64)}
    await repo.commit({scope:scope('folders'),operationId:'folders',expectedRevision:null,mutations:[{store:'settings',kind:'insert',record:marker},...(full?data.folders.map(record=>({store:'folders',kind:'insert',record}) as const):[])]})
    await repo.commit({scope:scope('vocabulary'),operationId:'vocab',expectedRevision:null,mutations:REPOSITORY_STORES.filter(s=>s!=='folders'&&(full||s==='settings')).flatMap(store=>data[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
    if(full){
      const service=createGrammarRepository(repo as MultiScopeStudyRepository<GrammarRepositoryRecords>)
      const snapshot=await service.read()
      await service.commit(await service.prepareCreate('g',snapshot,[{id:'grammar-a',input:{grammar:'〜ながら',meaning:'While',formations:[{id:'f',category:'verb',rule:'Stem + ながら'}],examples:[]},folderIds:['folder-z']}],100))
      const review=createGrammarReviewRepository(repo as MultiScopeStudyRepository<GrammarRepositoryRecords>)
      const ready=await service.read()
      const context=await review.readReviewDay(ready,100)
      await review.commitRating(await review.prepareRating('backup-rating',ready,previewGrammarReview(ready.cards[0],context,100),'good',100))
    }
    return repo
  }
  const sourceRepo=await seed(true),targetRepo=await seed(false)
  const source=(await exportCollection(sourceRepo,100)).backup
  check('Includes both module entries',source.scopes.vocabulary.entries.length===1&&source.scopes.grammar.entries.length===1)
  check('Complete history and usage',source.scopes.vocabulary.reviewHistory.length===2&&source.scopes.vocabulary.dailyUsage.length===2)
  check('Folders only stored once',source.scopes.folders.folders.length===2&&!source.scopes.vocabulary.folders.length&&!source.scopes.grammar.folders.length)
  check('Grammar review history and usage included',source.scopes.grammar.reviewHistory.length===1&&source.scopes.grammar.dailyUsage.length===1)
  check('Exact card count',source.scopes.vocabulary.cards.length===2&&source.scopes.grammar.cards.length===2)
  check('Verify JSON roundtrip',eq(await verifyCollectionBackup(JSON.parse(JSON.stringify(source))),source))
  check('Checksum mismatch rejects',await rejects(()=>verifyCollectionBackup({...source,createdAt:101})))
  async function altered(fn:(b:CollectionBackup)=>void){const b=structuredClone(source);fn(b);const {sha256,...payload}=b;void sha256;b.sha256=await requestDigest(canonicalJson(payload));return b}
  check('Unknown format rejected',await rejects(()=>verifyCollectionBackup({...source,version:2})))
  const orphan=await altered(b=>{b.scopes.grammar.cards=[]})
  check('Valid checksum cannot bypass Grammar integrity',await rejects(()=>verifyCollectionBackup(orphan)))
  const badFolders=await altered(b=>{b.scopes.folders.folders=[]})
  check('Orphaned memberships rejected',await rejects(()=>verifyCollectionBackup(badFolders)))
  const badHistory=await altered(b=>{b.scopes.vocabulary.reviewHistory[0]={...b.scopes.vocabulary.reviewHistory[0],cardId:'missing'}})
  check('Orphan review history rejected',await rejects(()=>verifyCollectionBackup(badHistory)))
  const missingGrammarEvent=await altered(b=>{b.scopes.grammar.reviewHistory=[]})
  check('Missing Grammar event rejected despite valid checksum',await rejects(()=>verifyCollectionBackup(missingGrammarEvent)))
  const wrongGrammarEvent=await altered(b=>{b.scopes.grammar.reviewHistory[0]={...b.scopes.grammar.reviewHistory[0],id:'wrong'}})
  check('Noncanonical Grammar event rejected despite valid checksum',await rejects(()=>verifyCollectionBackup(wrongGrammarEvent)))
  const wrongGrammarTail=await altered(b=>{b.scopes.grammar.reviewHistory[0]={...b.scopes.grammar.reviewHistory[0],intervalAfter:123}})
  check('Grammar history tail mismatch rejected',await rejects(()=>verifyCollectionBackup(wrongGrammarTail)))
  const duplicate=await altered(b=>{b.scopes.vocabulary.entries.push(b.scopes.vocabulary.entries[0])})
  check('Duplicate IDs rejected',await rejects(()=>verifyCollectionBackup(duplicate)))
  const invalidWord=await altered(b=>{Object.assign(b.scopes.vocabulary.entries[0],{meaning:42})})
  check('Invalid vocabulary domain fields rejected even with valid checksum',await rejects(()=>verifyCollectionBackup(invalidWord)))
  const badScheduler=await altered(b=>{Object.assign(b.scopes.vocabulary.cards.find(c=>c.id==='card-z')!,{easeFactor:-1})})
  check('Invalid vocabulary scheduler rejected even with valid checksum',await rejects(()=>verifyCollectionBackup(badScheduler)))
  const before=await exportCollection(targetRepo,101),preview=await prepareCollectionRestore(targetRepo,source)
  check('Preview read-only',eq(await exportCollection(targetRepo,101),before))
  check('Safety snapshot captures current destination',eq(preview.safetyBackup.scopes,before.backup.scopes))
  check('Missing confirmation rejects',await rejects(()=>restoreCollection(targetRepo,source,preview,preview.safetyBackup,'wrong')))
  check('Wrong safety rejects',await rejects(()=>restoreCollection(targetRepo,source,preview,source,COLLECTION_RESTORE_CONFIRMATION)))
  check('Rejected restores do not write',eq(await exportCollection(targetRepo,101),before))
  await targetRepo.commit({scope:scope('vocabulary','unrelated'),operationId:'foreign',expectedRevision:null,mutations:[{store:'entries',kind:'insert',record:{id:'foreign',position:0}}]})
  const foreign=await targetRepo.read(scope('vocabulary','unrelated'),'entries',{kind:'keys',ids:['foreign']})
  const broken:Repo={read:(...args)=>targetRepo.read(...args),commit:r=>targetRepo.commit(r),commitAcrossScopes:r=>targetRepo.commitAcrossScopes({...r,participants:r.participants.map(p=>p.feature==='grammar'?{...p,mutations:[...p.mutations,{kind:'delete',store:'entries',id:'nonexistent'}]}:p)})}
  check('Failed transaction rejected',await rejects(()=>restoreCollection(broken,source,preview,preview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)))
  check('Atomic rollback across scopes',eq(await exportCollection(targetRepo,101),before))
  let attempts=0,requestIdentity=''
  const ambiguous:Repo={read:(...args)=>targetRepo.read(...args),commit:r=>targetRepo.commit(r),commitAcrossScopes:async r=>{
    attempts++
    if(attempts===1){requestIdentity=canonicalJson(r);await targetRepo.commitAcrossScopes(r);throw new RepositoryError('unknown-outcome','simulated lost receipt')}
    if(canonicalJson(r)!==requestIdentity)throw new Error('Different retry request')
    return targetRepo.commitAcrossScopes(r)
  }}
  const report=await restoreCollection(ambiguous,source,preview,preview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  check('Unknown outcome retries identical committed operation once',attempts===2)
  const restored=(await exportCollection(targetRepo)).backup.scopes
  check('Restore creates records',report.mutations>0)
  check('Vocabulary exact',eq(restored.vocabulary,source.scopes.vocabulary))
  check('Grammar exact',eq(restored.grammar,source.scopes.grammar))
  check('Folders exact',eq(restored.folders.folders,source.scopes.folders.folders))
  check('Destination provenance preserved',eq(restored.folders.settings,before.backup.scopes.folders.settings))
  check('Other collection untouched',eq(await targetRepo.read(scope('vocabulary','unrelated'),'entries',{kind:'keys',ids:['foreign']}),foreign))
  check('Stale preview refused',await rejects(()=>restoreCollection(targetRepo,source,preview,preview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)))
  const again=await prepareCollectionRestore(targetRepo,source)
  check('Same backup is no-op',(await restoreCollection(targetRepo,source,again,again.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)).mutations===0)
  const emptyPreview=await prepareCollectionRestore(targetRepo,before.backup)
  await restoreCollection(targetRepo,before.backup,emptyPreview,emptyPreview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const empty=(await exportCollection(targetRepo)).backup.scopes
  check('Replacement removes all omitted entries, cards, history and assignments',!empty.grammar.entries.length&&!empty.grammar.cards.length&&!empty.grammar.folderMemberships.length&&!empty.vocabulary.entries.length&&!empty.vocabulary.reviewHistory.length&&!empty.folders.folders.length)
  check('Cannot uninitialize scope; empty grammar settings retained',empty.grammar.settings.length===1)
  await targetRepo.commit({scope:scope('kanji'),expectedRevision:null,operationId:'kanji',mutations:[{store:'settings',kind:'insert',record:{id:'study'}}]})
  check('Initialized Kanji fails closed',await rejects(()=>exportCollection(targetRepo)))
  return {passed,failed}
}
