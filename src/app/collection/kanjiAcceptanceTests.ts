import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation } from '../../shared/storage/repository/contracts'
import { REPOSITORY_STORES, RepositoryError } from '../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { createKanjiRepository } from '../../features/kanji/storage/kanjiRepository'
import { createKanjiReviewRepository } from '../../features/kanji/storage/kanjiReviewRepository'
import { createModuleFolderManagement } from '../../shared/folders/repository/moduleFolderManagement'
import { createGrammarRepository } from '../../features/grammar/storage/grammarRepository'
import { createGrammarReviewRepository } from '../../features/grammar/storage/grammarReviewRepository'
import { previewGrammarReview } from '../../features/grammar/study/review/grammarReview'
import type { GrammarRepositoryRecords } from '../../features/grammar/storage/grammarRecords'
import { KANJI_RECALL_DIRECTIONS, validateStoredKanjiCards } from '../../features/kanji/storage/kanjiRecords'
import type { KanjiRepositoryRecords, KanjiCardRecord } from '../../features/kanji/storage/kanjiRecords'
import { buildKanjiImportBatch, parseKanjiImport, suggestKanjiMapping, validateKanjiImport } from '../../features/kanji/import/kanjiImport'
import { getKanjiLibraryEntries } from '../../features/kanji/library/utils/kanjiLibraryView'
import { getKanjiPracticePool } from '../../features/kanji/study/adapters/kanjiStudyPool'
import { createKanjiStudyMemo } from '../../features/kanji/study/adapters/kanjiStudyPool'
import { buildKanjiQuestion } from '../../features/kanji/study/adapters/kanjiMultipleChoice'
import { kanjiAcceptedAnswers, matchesKanjiTypedAnswer } from '../../features/kanji/study/adapters/kanjiTypedAnswer'
import { getKanjiReviewPool } from '../../features/kanji/study/adapters/kanjiReviewPool'
import { previewKanjiReview } from '../../features/kanji/study/review/kanjiReview'
import { createStudyRandom } from '../../shared/study/engine/multipleChoice'
import { answerRememberedQuestion, rememberQuestion, quizHistoryScore } from '../../shared/study/engine/quizHistory'
import { changeTypedAnswer, submitTypedAnswer, typedAnswerScore } from '../../shared/study/engine/typedAnswer'
import { createFolderSelectionStore, selectedFolderIds } from '../../shared/folders/folderSelectionStore'
import { exportCollection, prepareCollectionRestore, restoreCollection, verifyCollectionBackup, COLLECTION_RESTORE_CONFIRMATION } from './collectionBackup'
import type { CollectionBackup } from './collectionBackup'

type Repo=MultiScopeStudyRepository<RepositoryRecords>
const scope=(feature:string)=>({collectionId:'local-user',feature})
const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
const now=new Date(2026,11,26,12).getTime()

/** Full lifecycle using actual module services and portable collection recovery.
 * No real user data. The same suite can run against memory or native IndexedDB. */
export async function runKanjiAcceptanceTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<RepositoryRecords>()){
  let passed=0,failed=0
  const failures:string[]=[]
  const check=(label:string,result:boolean)=>{if(result)passed++;else{failed++;failures.push(label);console.error('FAIL: '+label)}}
  const rejects=async(run:()=>unknown)=>{try{await run();return false}catch{return true}}
  const fixture=migrationFixture(),data=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
  async function seed(){
    const repo=await makeRepo()
    const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:'a'.repeat(64)}
    await repo.commit({scope:scope('folders'),expectedRevision:null,operationId:'seed-folders',mutations:[
      {store:'settings',kind:'insert',record:marker},
      ...data.folders.map(record=>({store:'folders',kind:'insert',record}) as const)]})
    await repo.commit({scope:scope('vocabulary'),expectedRevision:null,operationId:'seed-vocab',mutations:REPOSITORY_STORES.filter(s=>s!=='folders').flatMap(store=>data[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
    const grammarRepo=repo as MultiScopeStudyRepository<GrammarRepositoryRecords>
    const grammar=createGrammarRepository(grammarRepo)
    await grammar.commit(await grammar.prepareCreate('seed-grammar',await grammar.read(),[{id:'k6-1',input:{grammar:'〜ながら',meaning:'While',formations:[],examples:[]},folderIds:['folder-z']}],now))
    const grammarReview=createGrammarReviewRepository(grammarRepo),ready=await grammar.read()
    await grammarReview.commitRating(await grammarReview.prepareRating('seed-grammar-review',ready,previewGrammarReview(ready.cards[0],await grammarReview.readReviewDay(ready,now),now),'good',now))
    return repo
  }
  const repo=await seed(),g=repo as MultiScopeStudyRepository<KanjiRepositoryRecords>
  const library=createKanjiRepository(g),review=createKanjiReviewRepository(g),folders=createModuleFolderManagement(repo,'kanji')
  const before=(await exportCollection(repo,now)).backup
  const empty=await library.read()
  check('Opening empty Kanji does not initialize scope',empty.kanjiRevision===null&&empty.entries.length===0)
  // Current labels, reordered columns, quoted fields and kana normalization.
  const tsv="Kun’yomi (Japanese reading)\tEnglish meaning\tJapanese character\tJLPT level\tOn'yomi (Chinese reading)\n"+
    'チチ / トウ\t"Father, parent"\t父\tN5\tふ\n'+
    'やま\tMountain\t山\tN5\tサン\n'+
    'かわ\tRiver\t川\tN5\tセン\n'+
    'き\tTree\t木\tN5\tモク\n'+
    'ちち\tFather\t父\tN5\tフ\n'+
    'やま\t\t山\tN5\tサン'
  const document=parseKanjiImport(tsv),mapping=suggestKanjiMapping(document)
  check('Current labels detect a reordered header',document.hasHeader&&mapping.character===2&&mapping.meaning===1&&mapping.kunyomi===0&&mapping.onyomi===4)
  const validated=validateKanjiImport(document,mapping,[])
  check('Preview rejects duplicate and invalid rows',validated.summary.valid===4&&validated.summary.duplicate===1&&validated.summary.invalid===1)
  check('Quoted meaning and kana normalization preserved',validated.rows[0].input.meaning==='Father, parent'&&eq(validated.rows[0].input.kunyomi,['ちち','とう'])&&eq(validated.rows[0].input.onyomi,['フ']))
  const legacy=parseKanjiImport('Kanji\tMeaning\tOnyomi\tKunyomi\n日\tSun\tニチ\tひ')
  check('Standard headers remain compatible',legacy.hasHeader&&validateKanjiImport(legacy,suggestKanjiMapping(legacy),[]).summary.valid===1)
  const simple=parseKanjiImport('Japanese\tEnglish meaning\n月\tMoon')
  check('Two-column current labels never become an entry',simple.hasHeader&&simple.rows.length===1&&validateKanjiImport(simple,suggestKanjiMapping(simple),[]).summary.valid===1)
  let id=0
  const batch=buildKanjiImportBatch(validated,['folder-z'],()=> 'k6-'+(++id))
  await library.commit(await library.prepareCreate('import',empty,batch,now))
  let snapshot=await library.read()
  check('Import creates four entries and eight independent cards',snapshot.entries.length===4&&snapshot.cards.length===8&&snapshot.entries.every(e=>snapshot.cards.filter(c=>c.entryId===e.id).length===2))
  check('Shared folders count only Kanji entries',snapshot.counts.get('folder-z')===4)
  const selection=createFolderSelectionStore()
  selection.selectOnly([...snapshot.nodes],'folder-z')
  const checked=selectedFolderIds(snapshot.nodes,selection.getSnapshot())
  const sort={field:'createdAt',direction:'desc'} as const
  const filter=(query:string)=>getKanjiLibraryEntries(snapshot.entries,snapshot.effectiveFolderIds,checked,query,[],sort)
  check('Library search matches kana reading via romaji',filter('chichi').map(e=>e.id).join()==='k6-1')
  check('Reading, character and meaning search agree',filter('フ').some(e=>e.character==='父')&&filter('父').length===1&&filter('Father').length===1)
  const practice=getKanjiPracticePool(snapshot,checked,KANJI_RECALL_DIRECTIONS)
  check('Mixed Practice offers both independent directions',practice.cards.length===8&&practice.cards.every(c=>checked.some(f=>snapshot.effectiveFolderIds.get(c.entryId)?.includes(f))))
  const memo=createKanjiStudyMemo()
  const cached=memo.practice(snapshot,checked,KANJI_RECALL_DIRECTIONS)
  check('Practice navigation can reuse exactly one cached pool',Array.from({length:100},()=>memo.practice(snapshot,checked,KANJI_RECALL_DIRECTIONS)).every(p=>p===cached))
  const entry=snapshot.entries[0]
  const q=buildKanjiQuestion(entry,'japanese-recall',snapshot.entries,new Set([entry.id]),createStudyRandom('k6'))
  check('MCQ falls back outside preferred selection to four distinct answers',q?.choices.length===4&&new Set(q.choices.map(c=>c.id)).size===4)
  const quiz=answerRememberedQuestion(rememberQuestion(new Map(),'q',()=>q),'q',entry.id)
  check('MCQ answers persist in temporary history',quizHistoryScore(quiz).correct===1)
  const typed=submitTypedAnswer(changeTypedAnswer(new Map(),'q',' 父 '),'q',kanjiAcceptedAnswers(entry),matchesKanjiTypedAnswer)
  check('Typed answer accepts exact stored character and surrounding whitespace',typedAnswerScore(typed,['q']).correct===1)
  check('Typed answer rejects English definition',!matchesKanjiTypedAnswer(entry.meaning,kanjiAcceptedAnswers(entry))&&!matchesKanjiTypedAnswer('ちち',kanjiAcceptedAnswers(entry)))
  const practiceBackup=(await exportCollection(repo,now)).backup
  check('Practice does not write scheduled history, usage or card changes',practiceBackup.scopes.kanji.reviewHistory.length===0&&practiceBackup.scopes.kanji.dailyUsage.length===0&&eq(practiceBackup.scopes.kanji.cards,[...snapshot.cards].sort((a,b)=>a.id<b.id?-1:1)))
  const card=snapshot.cards.find(c=>c.entryId===entry.id&&c.direction==='english-recall')!
  const plan=await review.prepareRating('rate',snapshot,previewKanjiReview(card,await review.readReviewDay(snapshot,now),now),'good',now)
  const rating=await review.commitRating(plan)
  snapshot=await review.refreshSnapshot(snapshot,plan.request,rating.receipt)
  check('Review changes exactly one recall card',snapshot.cards.find(c=>c.id===card.id)?.scheduling.stage==='learning'&&snapshot.cards.find(c=>c.entryId===entry.id&&c.direction==='japanese-recall')?.scheduling.stage==='new')
  const reviewPool=getKanjiReviewPool(snapshot,checked,await review.readReviewDay(snapshot,now),now)
  check('Review removes only rated card while Practice still includes it',reviewPool.eligibleCount===7&&!reviewPool.ids.includes(card.id)&&getKanjiPracticePool(snapshot,checked,KANJI_RECALL_DIRECTIONS).orderedIds.includes(card.id))
  const oldCards=snapshot.cards
  await library.commit((await library.prepareEdit('edit',snapshot,{id:entry.id,input:{...entry,meaning:'Father, parent (edited)',notes:'**Private note**'},folderIds:['folder-a']},now+1000))!)
  snapshot=await library.read()
  check('Editing name/details or folder preserves all card IDs and scheduling',eq(snapshot.cards,oldCards)&&snapshot.entries[0].meaning==='Father, parent (edited)'&&snapshot.entries[0].notes==='**Private note**')
  check('Notes are not a searchable field',getKanjiLibraryEntries(snapshot.entries,snapshot.effectiveFolderIds,['folder-a'],'Private note',[],sort).length===0)
  check('Moved entry immediately appears in selected child folder',getKanjiPracticePool(snapshot,['folder-a'],KANJI_RECALL_DIRECTIONS).cards.length===2)
  check('Old review undo invalidated by edit',await rejects(()=>review.prepareUndo('stale-undo',rating.undo)))
  await folders.commit((await folders.rename('rename',snapshot.folderRevision,'folder-a','Renamed nested',now+2000))!)
  snapshot=await library.read()
  check('Shared rename retains stable ID, membership and selected folder',snapshot.nodes.some(n=>n.id==='folder-a'&&n.name==='Renamed nested')&&snapshot.effectiveFolderIds.get(entry.id)?.[0]==='folder-a'&&selectedFolderIds(snapshot.nodes,selection.getSnapshot()).includes('folder-a'))
  const backup=(await exportCollection(repo,now+2000)).backup
  check('Vocabulary and rated Grammar records unchanged after Kanji lifecycle',eq(backup.scopes.vocabulary,before.scopes.vocabulary)&&eq(backup.scopes.grammar,before.scopes.grammar))
  check('Backup contains all reviewed history and daily usage',backup.scopes.kanji.reviewHistory.length===1&&backup.scopes.kanji.dailyUsage.length===1)
  check('Portable backup survives JSON roundtrip',eq(await verifyCollectionBackup(JSON.parse(JSON.stringify(backup))),backup))
  // Shape-valid but impossible scheduler states must fail closed at hydration
  // and at restore, rather than becoming schedulable or exportable.
  const known=snapshot.cards.find(c=>c.id===card.id)!
  const bad:KanjiCardRecord[]=[
    {...known,scheduling:{...known.scheduling,reviewCount:0}},
    {...known,scheduling:{...known.scheduling,isLeech:true}},
    {...known,scheduling:{...known.scheduling,intervalMinutes:731*1440}},
    {...known,scheduling:{...known.scheduling,stage:'review',learningStep:null,intervalMinutes:10}},
    {...known,dueAt:Number.MAX_SAFE_INTEGER},
  ]
  for(const invalid of bad){check('Impossible stored state rejected: '+JSON.stringify(invalid.scheduling),await rejects(()=>validateStoredKanjiCards(snapshot.entries,snapshot.cards.map(c=>c.id===invalid.id?invalid:c))))}
  const altered=structuredClone(backup)
  const alteredCard=altered.scopes.kanji.cards.find(c=>c.id===card.id)!
  Object.assign(alteredCard,bad[1])
  const {sha256:oldDigest,...payload}=altered;void oldDigest
  altered.sha256=await requestDigest(canonicalJson(payload))
  check('Recomputed checksum cannot bless impossible scheduler state',await rejects(()=>verifyCollectionBackup(altered as CollectionBackup)))
  const target=await seed(),targetLibrary=createKanjiRepository(target as MultiScopeStudyRepository<KanjiRepositoryRecords>)
  const restore=await prepareCollectionRestore(target,backup)
  await restoreCollection(target,backup,restore,restore.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const restored=(await exportCollection(target,now+2000)).backup
  check('Fresh database restores kanji content, cards, history and memberships exactly',eq(restored.scopes.kanji,backup.scopes.kanji)&&eq(restored.scopes.folders,backup.scopes.folders)&&eq(restored.scopes.vocabulary,backup.scopes.vocabulary)&&eq(restored.scopes.grammar,backup.scopes.grammar))
  const restoredSnapshot=await targetLibrary.read()
  check('Restored entry is immediately usable in Practice',getKanjiPracticePool(restoredSnapshot,['folder-a'],KANJI_RECALL_DIRECTIONS).cards.length===2)
  const targetReview=createKanjiReviewRepository(target as MultiScopeStudyRepository<KanjiRepositoryRecords>)
  const resetPlan=(await targetLibrary.prepareReset('backup-reset',restoredSnapshot,card.id,now+2000))!
  await targetLibrary.commit(resetPlan)
  const resetSnapshot=await targetLibrary.read()
  const newRate=await targetReview.prepareRating('after-reset',resetSnapshot,previewKanjiReview(resetSnapshot.cards.find(c=>c.id===card.id)!,await targetReview.readReviewDay(resetSnapshot,now+2000),now+2000),'again',now+2000)
  const newReceipt=await targetReview.commitRating(newRate)
  check('Reset review continues lifetime sequence',newRate.change.event.sequence===1)
  await targetReview.commitUndo(await targetReview.prepareUndo('undo-reset-review',newReceipt.undo))
  const resetBackup=(await exportCollection(target,now+2500)).backup
  const resetCard=resetBackup.scopes.kanji.cards.find(c=>c.id===card.id) as KanjiCardRecord
  check('Backup preserves reset offset, previous events and daily usage',resetCard.historySequenceOffset===1&&resetCard.scheduling.stage==='new'&&eq(resetBackup.scopes.kanji.reviewHistory,backup.scopes.kanji.reviewHistory)&&eq(resetBackup.scopes.kanji.dailyUsage,backup.scopes.kanji.dailyUsage))
  const resetTarget=await seed()
  const resetRestore=await prepareCollectionRestore(resetTarget,resetBackup)
  await restoreCollection(resetTarget,resetBackup,resetRestore,resetRestore.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  check('Fresh collection restore preserves reset schedule and history',eq((await exportCollection(resetTarget,now+2600)).backup.scopes.kanji,resetBackup.scopes.kanji))
  const deletePlan=await targetLibrary.prepareDelete('delete',await targetLibrary.read(),[entry.id])
  await targetLibrary.commit(deletePlan)
  const deleted=(await exportCollection(target,now+3000)).backup
  check('Entry cascade removes both cards, history and memberships only',deleted.scopes.kanji.entries.length===3&&deleted.scopes.kanji.cards.length===6&&!deleted.scopes.kanji.reviewHistory.length&&!deleted.scopes.kanji.folderMemberships.some(m=>m.entryId===entry.id))
  check('Deletion does not erase historical daily usage',eq(deleted.scopes.kanji.dailyUsage,backup.scopes.kanji.dailyUsage))
  check('Deletion leaves shared hierarchy and Vocabulary unchanged',eq(deleted.scopes.folders,backup.scopes.folders)&&eq(deleted.scopes.vocabulary,backup.scopes.vocabulary)&&eq(deleted.scopes.grammar,backup.scopes.grammar))
  check('Source remains unchanged after target cleanup',eq((await exportCollection(repo,now+2000)).backup,backup))
  // Simultaneous external mutation must invalidate a stale library intent.
  const stale=await library.prepareMemberships('stale',snapshot,[{entryId:entry.id,folderIds:[]}])
  await folders.commit((await folders.rename('second-rename',snapshot.folderRevision,'folder-a','Another name',now+3000))!)
  let conflict=false
  try{await library.commit(stale!)}catch(error){conflict=error instanceof RepositoryError&&error.code==='conflict'}
  check('Another folder revision cannot silently rebase stale entry mutation',conflict&&eq((await library.read()).effectiveFolderIds.get(entry.id),['folder-a']))
  const fresh=await library.read()
  check('Creation rejects calendar-overflow timestamp before committing',await rejects(()=>library.prepareCreate('invalid-time',fresh,[{id:'time',input:{character:'月',meaning:'Moon',onyomi:[],kunyomi:[]},folderIds:[]}],Number.MAX_SAFE_INTEGER)))
  const damaged=await g.commit({scope:scope('kanji'),expectedRevision:fresh.kanjiRevision,operationId:'synthetic-corruption',mutations:[{store:'cards',kind:'replace',record:bad[0]}]})
  check('Repository hydration rejects corrupted durable schedule',await rejects(()=>library.read()))
  await g.commit({scope:scope('kanji'),expectedRevision:damaged.revision,operationId:'restore-fixture',mutations:[{store:'cards',kind:'replace',record:known}]})
  check('Synthetic corruption recovery restores exact card set',eq((await library.read()).cards,fresh.cards))
  check('Other module logical records unchanged through corruption recovery',eq((await exportCollection(repo,now+3000)).backup.scopes.grammar,before.scopes.grammar)&&eq((await exportCollection(repo,now+3000)).backup.scopes.vocabulary,before.scopes.vocabulary))
  return {passed,failed,failures}
}
