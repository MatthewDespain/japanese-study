import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation, ReviewHistoryRecord } from '../../shared/storage/repository/contracts'
import { REPOSITORY_STORES, RepositoryError } from '../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { createGrammarReviewRepository } from '../../features/grammar/storage/grammarReviewRepository'
import { previewGrammarReview } from '../../features/grammar/study/review/grammarReview'
import { createGrammarRepository } from '../../features/grammar/storage/grammarRepository'
import type { GrammarRepositoryRecords } from '../../features/grammar/storage/grammarRecords'
import { createKanjiRepository } from '../../features/kanji/storage/kanjiRepository'
import { createKanjiCard, KANJI_SETTINGS, kanjiCardId } from '../../features/kanji/storage/kanjiRecords'
import type { KanjiRepositoryRecords, KanjiCardRecord } from '../../features/kanji/storage/kanjiRecords'
import { kanjiReviewEventId } from '../../features/kanji/storage/kanjiReviewHistory'
import { getScheduler, DEFAULT_SM2_CONFIG } from '../../shared/study/scheduling'
import { localReviewDay } from '../../shared/study/scheduling/eligibility/dailyLimits'
import { membershipRecordId } from '../../shared/storage/repository/validation'
import { exportCollection,prepareCollectionRestore,restoreCollection,verifyCollectionBackup,COLLECTION_RESTORE_CONFIRMATION,rehearseCollectionInEmptyRepository } from './collectionBackup'
import type { CollectionBackup } from './collectionBackup'

type Repo=MultiScopeStudyRepository<RepositoryRecords>
export async function runCollectionBackupTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<RepositoryRecords>()){
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rejects=async(fn:()=>unknown)=>{try{await fn();return false}catch{return true}}
  const scope=(feature:string,collectionId='local-user')=>({feature,collectionId})
  const fixture=migrationFixture()
  fixture.vocabulary.words[0].notes='**Vocabulary note**\n- 地[ち]理[り]'
  const data=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
  async function seed(full:boolean){
    const repo=await makeRepo()
    const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:(full?'a':'b').repeat(64)}
    await repo.commit({scope:scope('folders'),operationId:'folders',expectedRevision:null,mutations:[{store:'settings',kind:'insert',record:marker},...(full?data.folders.map(record=>({store:'folders',kind:'insert',record}) as const):[])]})
    await repo.commit({scope:scope('vocabulary'),operationId:'vocab',expectedRevision:null,mutations:REPOSITORY_STORES.filter(s=>s!=='folders'&&(full||s==='settings')).flatMap(store=>data[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
    if(full){
      const service=createGrammarRepository(repo as MultiScopeStudyRepository<GrammarRepositoryRecords>)
      const snapshot=await service.read()
      await service.commit(await service.prepareCreate('g',snapshot,[{id:'grammar-a',input:{grammar:'〜ながら',meaning:'While',explanation:'**Grammar note**',formations:[{id:'f',category:'verb',rule:'Stem + ながら'}],examples:[]},folderIds:['folder-z']}],100))
      const review=createGrammarReviewRepository(repo as MultiScopeStudyRepository<GrammarRepositoryRecords>)
      const ready=await service.read()
      const context=await review.readReviewDay(ready,100)
      await review.commitRating(await review.prepareRating('backup-rating',ready,previewGrammarReview(ready.cards[0],context,100),'good',100))
    }
    return repo
  }
  const sourceRepo=await seed(true),targetRepo=await seed(false)
  const source=(await exportCollection(sourceRepo,100)).backup
  check('Includes both module entries',source.scopes.vocabulary.entries.length===1&&source.scopes.grammar.entries.length===1&&('notes' in source.scopes.vocabulary.entries[0]&&source.scopes.vocabulary.entries[0].notes===fixture.vocabulary.words[0].notes)&&('explanation' in source.scopes.grammar.entries[0]&&source.scopes.grammar.entries[0].explanation==='**Grammar note**'))
  check('Complete history and usage',source.scopes.vocabulary.reviewHistory.length===2&&source.scopes.vocabulary.dailyUsage.length===2)
  check('Folders only stored once',source.scopes.folders.folders.length===2&&!source.scopes.vocabulary.folders.length&&!source.scopes.grammar.folders.length)
  check('Grammar review history and usage included',source.scopes.grammar.reviewHistory.length===1&&source.scopes.grammar.dailyUsage.length===1)
  check('Exact card count',source.scopes.vocabulary.cards.length===2&&source.scopes.grammar.cards.length===2)
  check('Verify JSON roundtrip',eq(await verifyCollectionBackup(JSON.parse(JSON.stringify(source))),source))
  check('Checksum mismatch rejects',await rejects(()=>verifyCollectionBackup({...source,createdAt:101})))
  async function altered(fn:(b:CollectionBackup)=>void){const b=structuredClone(source);fn(b);const {sha256,...payload}=b;void sha256;b.sha256=await requestDigest(canonicalJson(payload));return b}
  check('Unknown format rejected',await rejects(()=>verifyCollectionBackup({...source,version:3})))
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
  check('Initialized Kanji without valid settings fails closed',await rejects(()=>exportCollection(targetRepo)))
  // V1 and V2 compatibility. The historical envelope is independently sealed
  // with its original version field (never silently upgraded before verification).
  async function reseal(b:CollectionBackup):Promise<CollectionBackup>{
    const {sha256,...payload}=b;void sha256
    return {...payload,sha256:await requestDigest(canonicalJson(payload))}
  }
  const legacy=await reseal({...structuredClone(source),version:1})
  check('New export defaults to V2 with empty Kanji scope',source.version===2&&REPOSITORY_STORES.every(s=>!source.scopes.kanji[s].length))
  check('V1 checksum verifies in original envelope',eq(await verifyCollectionBackup(JSON.parse(JSON.stringify(legacy))),legacy))
  check('Original checksum binds the version field',source.sha256!==legacy.sha256&&await rejects(()=>verifyCollectionBackup({...legacy,version:2})))
  check('Invalid export timestamp rejected',await rejects(()=>exportCollection(sourceRepo,Number.MAX_SAFE_INTEGER)))
  check('V2 invalid creation timestamp rejected despite valid checksum',await rejects(async()=>verifyCollectionBackup(await reseal({...source,createdAt:Number.MAX_SAFE_INTEGER}))))
  const legacyRehearsal=await makeRepo()
  const legacyResult=await rehearseCollectionInEmptyRepository(legacyRehearsal,legacy)
  check('V1 rehearsal checks original version and digest',legacyResult.version===1&&legacyResult.sha256===legacy.sha256)
  check('Rehearsal may subsequently export as V2',eq((await exportCollection(legacyRehearsal,legacy.createdAt)).backup,source))
  check('Rehearsal refuses an already initialized repository',await rejects(()=>rehearseCollectionInEmptyRepository(legacyRehearsal,legacy))&&eq((await exportCollection(legacyRehearsal,legacy.createdAt)).backup,source))
  const legacyTarget=await seed(false)
  const legacyPreview=await prepareCollectionRestore(legacyTarget,legacy)
  check('V1 restore preview produces V2 safety backup',legacyPreview.safetyBackup.version===2&&legacyPreview.revisions.kanji===null)
  await restoreCollection(legacyTarget,legacy,legacyPreview,legacyPreview.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const legacyRestored=await exportCollection(legacyTarget)
  check('V1 restores Vocabulary and Grammar exactly',eq(legacyRestored.backup.scopes.vocabulary,legacy.scopes.vocabulary)&&eq(legacyRestored.backup.scopes.grammar,legacy.scopes.grammar))
  check('V1 restore does not initialize Kanji',legacyRestored.revisions.kanji===null)
  check('V1 restore preserves destination folder provenance',eq(legacyRestored.backup.scopes.folders.settings,legacyPreview.safetyBackup.scopes.folders.settings))

  // Genuine Kanji records and scheduler state; a synthetic rated/reset case
  // uses the existing scheduler, not a new review command.
  const ks=createKanjiRepository(sourceRepo as MultiScopeStudyRepository<KanjiRepositoryRecords>)
  const k0=await ks.read()
  const lessons=k0.nodes.filter(n=>n.type==='lesson')
  const time=1798000000000
  await ks.commit(await ks.prepareCreate('kanji-fixture',k0,[
    {id:'word-z',input:{character:'生',meaning:'Life',notes:'**Kanji note**',onyomi:['セイ','ショウ'],kunyomi:['い','なま'],jlpt:'N5'},folderIds:[lessons[0].id,'folder-z','folder-a']},
    {id:'kanji-b',input:{character:'𠮷',meaning:'Good fortune',onyomi:['キチ'],kunyomi:[]},folderIds:[]}
  ],time))
  const k1=await ks.read()
  const firstCard=k1.cards.find(c=>c.id===kanjiCardId('word-z','english-recall'))!
  const secondCard=k1.cards.find(c=>c.id===kanjiCardId('word-z','japanese-recall'))!
  function rating(card:KanjiCardRecord):{card:KanjiCardRecord;event:ReviewHistoryRecord}{
    const {dueAt,...scheduling}=getScheduler('sm2').rate({...card.scheduling,dueAt:card.dueAt},'good',{now:time,seed:card.id},DEFAULT_SM2_CONFIG).state
    return {card:{...card,dueAt,scheduling},event:{id:kanjiReviewEventId(card.id,0),cardId:card.id,sequence:0,timestamp:time,rating:'good',mode:'scheduled',intervalBefore:0,intervalAfter:scheduling.intervalMinutes,stageBefore:'new',stageAfter:scheduling.stage,schedulerId:'sm2',schedulerVersion:1}}
  }
  const a=rating(firstCard),b=rating(secondCard)
  const reset={...createKanjiCard(secondCard.entryId,secondCard.direction,time+1,secondCard.position),lastResetAt:time+1,historySequenceOffset:1,suspended:true}
  await sourceRepo.commit({scope:scope('kanji'),expectedRevision:k1.kanjiRevision,operationId:'kanji-review-fixture',mutations:[
    {store:'cards',kind:'replace',record:{...a.card,flagged:true}},
    {store:'cards',kind:'replace',record:reset},
    {store:'reviewHistory',kind:'insert',record:a.event},
    {store:'reviewHistory',kind:'insert',record:b.event},
    {store:'settings',kind:'replace',record:{...KANJI_SETTINGS,dailyLimits:{newCards:8,reviewCards:30}}},
    {store:'dailyUsage',kind:'insert',record:{id:localReviewDay(time),newCards:2,reviewCards:0}}
  ]})
  const v2=(await exportCollection(sourceRepo,time+5)).backup
  const k=v2.scopes.kanji
  check('V2 contains all three modules',v2.version===2&&v2.scopes.vocabulary.entries.length===1&&v2.scopes.grammar.entries.length===1&&k.entries.length===2&&k.entries.some(row=>'notes' in row&&row.notes==='**Kanji note**'))
  check('Kanji cards, history, usage, assignments and settings included',k.cards.length===4&&k.reviewHistory.length===2&&k.dailyUsage.length===1&&k.folderMemberships.length===3&&k.settings.length===1)
  check('Shared folder records stored once',k.folders.length===0&&eq(v2.scopes.folders,source.scopes.folders))
  check('Kanji addition does not modify other module records',eq(v2.scopes.vocabulary,source.scopes.vocabulary)&&eq(v2.scopes.grammar,source.scopes.grammar))
  check('Reset lifetime history and metadata included',eq(k.cards.find(c=>c.id===reset.id),reset)&&eq(k.cards.find(c=>c.id===a.card.id),{...a.card,flagged:true}))
  check('V2 verifies exact JSON roundtrip',eq(await verifyCollectionBackup(JSON.parse(JSON.stringify(v2))),v2))
  check('V1 cannot include Kanji even with a valid checksum',await rejects(async()=>verifyCollectionBackup(await reseal({...structuredClone(v2),version:1}))))
  async function badKanji(change:(b:CollectionBackup)=>void){
    const damaged=structuredClone(v2);change(damaged)
    return rejects(async()=>verifyCollectionBackup(await reseal(damaged)))
  }
  check('Missing Kanji settings refused',await badKanji(b=>{b.scopes.kanji.settings=[]}))
  check('Wrong Kanji settings marker refused',await badKanji(b=>{b.scopes.kanji.settings=[{id:'study',grammarVersion:1} as RepositoryRecords['settings']]}))
  check('Invalid Kanji limits refused',await badKanji(b=>{b.scopes.kanji.settings[0]={...b.scopes.kanji.settings[0],dailyLimits:{newCards:-1,reviewCards:30}}}))
  check('Unsupported Kanji field refused',await badKanji(b=>{Object.assign(b.scopes.kanji.entries[0],{strokeCount:5})}))
  check('Noncanonical readings refused',await badKanji(b=>{Object.assign(b.scopes.kanji.entries[0],{onyomi:['せい']})}))
  check('Duplicate Kanji identity refused',await badKanji(b=>{const rows=b.scopes.kanji.entries as KanjiRepositoryRecords['entries'][];rows[1].character=rows[0].character}))
  check('Missing recall card refused',await badKanji(b=>{b.scopes.kanji.cards.pop()}))
  check('Incorrect direction refused',await badKanji(b=>{Object.assign(b.scopes.kanji.cards[0],{direction:'onyomi-recall'})}))
  check('Invalid Kanji scheduler refused',await badKanji(b=>{const c=b.scopes.kanji.cards[0] as KanjiCardRecord;Object.assign(c.scheduling,{easeFactor:4})}))
  check('Missing Kanji history refused',await badKanji(b=>{b.scopes.kanji.reviewHistory=[]}))
  check('Incorrect Kanji review event identity refused',await badKanji(b=>{b.scopes.kanji.reviewHistory[0]={...b.scopes.kanji.reviewHistory[0],id:'wrong'}}))
  check('Incorrect Kanji history tail refused',await badKanji(b=>{b.scopes.kanji.reviewHistory[0]={...b.scopes.kanji.reviewHistory[0],intervalAfter:123}}))
  check('Orphan Kanji membership refused',await badKanji(b=>{b.scopes.kanji.folderMemberships[0]={...b.scopes.kanji.folderMemberships[0],entryId:'missing',id:membershipRecordId('missing',b.scopes.kanji.folderMemberships[0].folderId)}}))
  check('Two academic lesson memberships refused',await badKanji(b=>{const rows=b.scopes.kanji.folderMemberships;rows.push({id:membershipRecordId('word-z',lessons[1].id),entryId:'word-z',folderId:lessons[1].id,position:100});rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)}))
  check('Unexpected membership fields refused',await badKanji(b=>{Object.assign(b.scopes.kanji.folderMemberships[0],{unexpected:true})}))
  check('Private Kanji folders refused',await badKanji(b=>{b.scopes.kanji.folders=structuredClone(b.scopes.folders.folders)}))
  check('Impossible Kanji usage date refused',await badKanji(b=>{b.scopes.kanji.dailyUsage[0]={...b.scopes.kanji.dailyUsage[0],id:'2026-02-30'}}))
  check('Noncanonical record order refused',await badKanji(b=>{b.scopes.kanji.entries.reverse()}))
  const rehearseV2=await makeRepo()
  const v2Result=await rehearseCollectionInEmptyRepository(rehearseV2,v2)
  check('V2 isolated rehearsal reproduces original checksum',v2Result.version===2&&v2Result.sha256===v2.sha256&&eq((await exportCollection(rehearseV2,v2.createdAt)).backup,v2))
  const freshV2=await seed(false)
  const v2Before=await exportCollection(freshV2,time)
  check('New Kanji scope remains uninitialized before restore',v2Before.revisions.kanji===null)
  const p2=await prepareCollectionRestore(freshV2,v2)
  check('V2 preview read-only and reports Kanji changes',eq(await exportCollection(freshV2,time),v2Before)&&p2.changes.kanji>0)
  check('Authority failure blocks Kanji restore before transaction',await rejects(()=>restoreCollection(freshV2,v2,p2,p2.safetyBackup,COLLECTION_RESTORE_CONFIRMATION,async()=>{throw new Error('Authority changed')}))&&eq(await exportCollection(freshV2,time),v2Before))
  const failV2:Repo={read:(...args)=>freshV2.read(...args),commit:r=>freshV2.commit(r),commitAcrossScopes:r=>freshV2.commitAcrossScopes({...r,participants:r.participants.map(p=>p.feature==='kanji'?{...p,mutations:[...p.mutations,{store:'entries',kind:'delete',id:'missing'}]}:p)})}
  check('Failure in Kanji participant rolls back entire collection',await rejects(()=>restoreCollection(failV2,v2,p2,p2.safetyBackup,COLLECTION_RESTORE_CONFIRMATION))&&eq(await exportCollection(freshV2,time),v2Before))
  let retries=0,digest=''
  const lostV2:Repo={read:(...args)=>freshV2.read(...args),commit:r=>freshV2.commit(r),commitAcrossScopes:async r=>{
    retries++
    if(retries===1){digest=canonicalJson(r);await freshV2.commitAcrossScopes(r);throw new RepositoryError('unknown-outcome','lost V2 receipt')}
    if(canonicalJson(r)!==digest)throw new Error('Different retry')
    return freshV2.commitAcrossScopes(r)
  }}
  await restoreCollection(lostV2,v2,p2,p2.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const restoredV2=await exportCollection(freshV2,time)
  check('V2 unknown outcome replays exact operation once',retries===2)
  check('V2 restores every Kanji logical record exactly',eq(restoredV2.backup.scopes.kanji,k))
  check('V2 restores both prior module scopes exactly',eq(restoredV2.backup.scopes.vocabulary,v2.scopes.vocabulary)&&eq(restoredV2.backup.scopes.grammar,v2.scopes.grammar))
  check('V2 restore preserves destination provenance',eq(restoredV2.backup.scopes.folders.settings,v2Before.backup.scopes.folders.settings))
  check('Kanji repository can read restored library', (await createKanjiRepository(freshV2 as MultiScopeStudyRepository<KanjiRepositoryRecords>).read()).entries.length===2)
  check('V1 preview refused after Kanji initialization',await rejects(()=>prepareCollectionRestore(freshV2,legacy)))
  const forged={...p2,sourceDigest:legacy.sha256,revisions:restoredV2.revisions,safetyBackup:restoredV2.backup}
  check('V1 execute refused even given a substituted preview',await rejects(()=>restoreCollection(freshV2,legacy,forged,restoredV2.backup,COLLECTION_RESTORE_CONFIRMATION))&&eq(await exportCollection(freshV2,time),restoredV2))
  check('Initialized destination preview does not mutate Kanji',(await prepareCollectionRestore(freshV2,source)).revisions.kanji===restoredV2.revisions.kanji&&eq(await exportCollection(freshV2,time),restoredV2))
  const pSame=await prepareCollectionRestore(freshV2,v2)
  check('V2 same backup is no-op',(await restoreCollection(freshV2,v2,pSame,pSame.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)).mutations===0)
  const pEmpty=await prepareCollectionRestore(freshV2,source)
  check('V2 explicitly previews clearing Kanji',pEmpty.changes.kanji>0)
  await restoreCollection(freshV2,source,pEmpty,pEmpty.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const cleared=await exportCollection(freshV2,time)
  check('Explicit V2 replacement clears records, keeps marker',cleared.revisions.kanji!==null&&eq(cleared.backup.scopes.kanji.settings,[KANJI_SETTINGS])&&REPOSITORY_STORES.filter(s=>s!=='settings').every(s=>!cleared.backup.scopes.kanji[s].length))
  check('V1 also refused for initialized empty Kanji',await rejects(()=>prepareCollectionRestore(freshV2,legacy)))
  const staleDest=await seed(false)
  const stale=await prepareCollectionRestore(staleDest,legacy)
  const emptyService=createKanjiRepository(staleDest as MultiScopeStudyRepository<KanjiRepositoryRecords>)
  await emptyService.commit(await emptyService.prepareCreate('concurrent-init',await emptyService.read(),[{id:'concurrent',input:{character:'山',meaning:'Mountain',notes:'**Kanji note**',onyomi:[],kunyomi:[]},folderIds:[]}],time))
  const concurrent=await exportCollection(staleDest,time)
  check('Concurrent Kanji initialization invalidates old V1 preview',await rejects(()=>restoreCollection(staleDest,legacy,stale,stale.safetyBackup,COLLECTION_RESTORE_CONFIRMATION))&&eq(await exportCollection(staleDest,time),concurrent))
  check('Source collection unchanged throughout recovery trials',eq((await exportCollection(sourceRepo,v2.createdAt)).backup,v2))
  return {passed,failed}
}
