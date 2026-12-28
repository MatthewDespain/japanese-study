import { createMemoryRepository } from '../../shared/storage/repository/tests/memoryRepository'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryMutation } from '../../shared/storage/repository/contracts'
import { REPOSITORY_STORES, RepositoryError } from '../../shared/storage/repository/contracts'
import { canonicalJson, requestDigest } from '../../shared/storage/repository/indexeddb/requestDigest'
import { migrationFixture } from '../../features/vocabulary/storage/migration/tests/migrationFixture'
import { projectVocabularyRecords } from '../../features/vocabulary/storage/migration/vocabularyMigration'
import { createGrammarRepository } from '../../features/grammar/storage/grammarRepository'
import { createGrammarReviewRepository } from '../../features/grammar/storage/grammarReviewRepository'
import { createGrammarFolderManagement } from '../../features/grammar/storage/grammarFolderManagement'
import { GRAMMAR_RECALL_DIRECTIONS, validateStoredGrammarCards } from '../../features/grammar/storage/grammarRecords'
import type { GrammarRepositoryRecords, GrammarCardRecord } from '../../features/grammar/storage/grammarRecords'
import { buildGrammarImportBatch, parseGrammarImport, suggestGrammarMapping, validateGrammarImport } from '../../features/grammar/import/grammarImport'
import { getGrammarLibraryEntries } from '../../features/grammar/library/utils/grammarLibraryView'
import { getGrammarPracticePool } from '../../features/grammar/study/adapters/grammarStudyPool'
import { createGrammarStudyMemo } from '../../features/grammar/study/adapters/grammarStudyMemo'
import { buildGrammarQuestion } from '../../features/grammar/study/adapters/grammarMultipleChoice'
import { grammarAcceptedAnswers, matchesGrammarJapaneseTypedAnswer } from '../../features/grammar/study/adapters/grammarTypedAnswer'
import { getGrammarReviewPool } from '../../features/grammar/study/adapters/grammarReviewPool'
import { previewGrammarReview } from '../../features/grammar/study/review/grammarReview'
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
export async function runGrammarAcceptanceTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<RepositoryRecords>()){
  let passed=0,failed=0
  const check=(label:string,result:boolean)=>{if(result)passed++;else{failed++;console.error('FAIL: '+label)}}
  const rejects=async(run:()=>unknown)=>{try{await run();return false}catch{return true}}
  const fixture=migrationFixture(),data=projectVocabularyRecords(fixture.vocabulary,fixture.folders)
  async function seed(){
    const repo=await makeRepo()
    const marker={id:'study' as const,reviewDaysPresent:false,sharedFolderVersion:1,sourceDigest:'a'.repeat(64)}
    await repo.commit({scope:scope('folders'),expectedRevision:null,operationId:'seed-folders',mutations:[
      {store:'settings',kind:'insert',record:marker},
      ...data.folders.map(record=>({store:'folders',kind:'insert',record}) as const)]})
    await repo.commit({scope:scope('vocabulary'),expectedRevision:null,operationId:'seed-vocab',mutations:REPOSITORY_STORES.filter(s=>s!=='folders').flatMap(store=>data[store].map(record=>({store,kind:'insert',record}) as RepositoryMutation<RepositoryRecords>))})
    return repo
  }
  const repo=await seed(),g=repo as MultiScopeStudyRepository<GrammarRepositoryRecords>
  const library=createGrammarRepository(g),review=createGrammarReviewRepository(g),folders=createGrammarFolderManagement(repo)
  const before=(await exportCollection(repo,now)).backup
  const empty=await library.read()
  check('Opening empty Grammar does not initialize scope',empty.grammarRevision===null&&empty.entries.length===0)
  // Use the current dialog wording, reorder columns, and preserve multiline content.
  const tsv='Description\tEnglish meaning\tJapanese\tJLPT\tFormation\tExamples\n'+
    '"**Secret note**\n- Usage"\tDuring\t間[あいだ]に\tN4\tPhrase: Plain form\t寝[ね]ている間[あいだ]に | While sleeping\n'+
    '\tWhile doing\t〜ながら\tN4\tVerb: Stem + ながら\t\n'+
    '\tEven if\t〜ても\tN3\t\t\n'+
    '\tBecause\t〜から\tN5\t\t\n'+
    '\tDuring\t間に\tN4\t\t\n'+
    '\t\t〜ので\tN4\t\t'
  const document=parseGrammarImport(tsv),mapping=suggestGrammarMapping(document)
  check('Current labels detect a reordered header',document.hasHeader&&mapping.grammar===2&&mapping.meaning===1&&mapping.explanation===0)
  const validated=validateGrammarImport(document,mapping,[])
  check('Preview rejects duplicate and invalid rows',validated.summary.valid===4&&validated.summary.duplicate===1&&validated.summary.invalid===1)
  check('Multiline description and furigana preserved',validated.rows[0].input.explanation==='**Secret note**\n- Usage'&&validated.rows[0].input.grammar==='間[あいだ]に')
  const legacy=parseGrammarImport('Grammar\tMeaning\tExplanation\n〜なら\tIf\tOld header')
  check('Legacy headers remain compatible',legacy.hasHeader&&validateGrammarImport(legacy,suggestGrammarMapping(legacy),[]).rows[0].input.explanation==='Old header')
  const simple=parseGrammarImport('Japanese\tEnglish meaning\n〜なら\tIf')
  check('Two-column current labels never become an entry',simple.hasHeader&&simple.rows.length===1&&validateGrammarImport(simple,suggestGrammarMapping(simple),[]).summary.valid===1)
  let id=0
  const batch=buildGrammarImportBatch(validated,['folder-z'],()=> 'g6-'+(++id))
  await library.commit(await library.prepareCreate('import',empty,batch,now))
  let snapshot=await library.read()
  check('Import creates four entries and eight independent cards',snapshot.entries.length===4&&snapshot.cards.length===8&&snapshot.entries.every(e=>snapshot.cards.filter(c=>c.entryId===e.id).length===2))
  check('Shared folders count only Grammar entries',snapshot.counts.get('folder-z')===4)
  const selection=createFolderSelectionStore()
  selection.selectOnly([...snapshot.nodes],'folder-z')
  const checked=selectedFolderIds(snapshot.nodes,selection.getSnapshot())
  const sort={field:'createdAt',direction:'desc'} as const
  const filter=(query:string)=>getGrammarLibraryEntries(snapshot.entries,snapshot.effectiveFolderIds,checked,query,[],sort)
  check('Library search matches annotated reading via romaji',filter('aida').map(e=>e.id).join()==='g6-1')
  check('Description is not a searchable field',filter('Secret note').length===0)
  const practice=getGrammarPracticePool(snapshot,checked,GRAMMAR_RECALL_DIRECTIONS)
  check('Mixed Practice offers both independent directions',practice.cards.length===8&&practice.cards.every(c=>checked.some(f=>snapshot.effectiveFolderIds.get(c.entryId)?.includes(f))))
  const memo=createGrammarStudyMemo()
  const cached=memo.practice(snapshot,checked,GRAMMAR_RECALL_DIRECTIONS)
  check('Practice navigation can reuse exactly one cached pool',Array.from({length:100},()=>memo.practice(snapshot,checked,GRAMMAR_RECALL_DIRECTIONS)).every(p=>p===cached))
  const entry=snapshot.entries[0]
  const q=buildGrammarQuestion(entry,'japanese-recall',snapshot.entries,new Set([entry.id]),createStudyRandom('g6'))
  check('MCQ falls back outside preferred selection to four distinct answers',q?.choices.length===4&&new Set(q.choices.map(c=>c.id)).size===4)
  const quiz=answerRememberedQuestion(rememberQuestion(new Map(),'q',()=>q),'q',entry.id)
  check('MCQ answers persist in temporary history',quizHistoryScore(quiz).correct===1)
  const typed=submitTypedAnswer(changeTypedAnswer(new Map(),'q',' あいだに '),'q',grammarAcceptedAnswers(entry),matchesGrammarJapaneseTypedAnswer)
  check('Typed answer accepts explicit reading and whitespace',typedAnswerScore(typed,['q']).correct===1)
  check('Typed answer rejects English definition',!matchesGrammarJapaneseTypedAnswer(entry.meaning,grammarAcceptedAnswers(entry)))
  const practiceBackup=(await exportCollection(repo,now)).backup
  check('Practice does not write scheduled history, usage or card changes',practiceBackup.scopes.grammar.reviewHistory.length===0&&practiceBackup.scopes.grammar.dailyUsage.length===0&&eq(practiceBackup.scopes.grammar.cards,[...snapshot.cards].sort((a,b)=>a.id<b.id?-1:1)))
  const card=snapshot.cards.find(c=>c.entryId===entry.id&&c.direction==='english-recall')!
  const plan=await review.prepareRating('rate',snapshot,previewGrammarReview(card,await review.readReviewDay(snapshot,now),now),'good',now)
  const rating=await review.commitRating(plan)
  snapshot=await review.refreshSnapshot(snapshot,plan.request,rating.receipt)
  check('Review changes exactly one recall card',snapshot.cards.find(c=>c.id===card.id)?.scheduling.stage==='learning'&&snapshot.cards.find(c=>c.entryId===entry.id&&c.direction==='japanese-recall')?.scheduling.stage==='new')
  const reviewPool=getGrammarReviewPool(snapshot,checked,await review.readReviewDay(snapshot,now),now)
  check('Review removes only rated card while Practice still includes it',reviewPool.eligibleCount===7&&!reviewPool.ids.includes(card.id)&&getGrammarPracticePool(snapshot,checked,GRAMMAR_RECALL_DIRECTIONS).orderedIds.includes(card.id))
  const oldCards=snapshot.cards
  await library.commit((await library.prepareEdit('edit',snapshot,{id:entry.id,input:{...entry,meaning:'During a period'},folderIds:['folder-a']},now+1000))!)
  snapshot=await library.read()
  check('Editing name/details or folder preserves all card IDs and scheduling',eq(snapshot.cards,oldCards)&&snapshot.entries[0].meaning==='During a period')
  check('Moved entry immediately appears in selected child folder',getGrammarPracticePool(snapshot,['folder-a'],GRAMMAR_RECALL_DIRECTIONS).cards.length===2)
  check('Old review undo invalidated by edit',await rejects(()=>review.prepareUndo('stale-undo',rating.undo)))
  await folders.commit((await folders.rename('rename',snapshot.folderRevision,'folder-a','Renamed nested',now+2000))!)
  snapshot=await library.read()
  check('Shared rename retains stable ID, membership and selected folder',snapshot.nodes.some(n=>n.id==='folder-a'&&n.name==='Renamed nested')&&snapshot.effectiveFolderIds.get(entry.id)?.[0]==='folder-a'&&selectedFolderIds(snapshot.nodes,selection.getSnapshot()).includes('folder-a'))
  const backup=(await exportCollection(repo,now+2000)).backup
  check('Vocabulary logical records unchanged after Grammar lifecycle',eq(backup.scopes.vocabulary,before.scopes.vocabulary))
  check('Backup contains all reviewed history and daily usage',backup.scopes.grammar.reviewHistory.length===1&&backup.scopes.grammar.dailyUsage.length===1)
  check('Portable backup survives JSON roundtrip',eq(await verifyCollectionBackup(JSON.parse(JSON.stringify(backup))),backup))
  // Shape-valid but impossible scheduler states must fail closed at hydration
  // and at restore, rather than becoming schedulable or exportable.
  const known=snapshot.cards.find(c=>c.id===card.id)!
  const bad:GrammarCardRecord[]=[
    {...known,scheduling:{...known.scheduling,reviewCount:0}},
    {...known,scheduling:{...known.scheduling,isLeech:true}},
    {...known,scheduling:{...known.scheduling,intervalMinutes:731*1440}},
    {...known,scheduling:{...known.scheduling,stage:'review',learningStep:null,intervalMinutes:10}},
    {...known,dueAt:Number.MAX_SAFE_INTEGER},
  ]
  for(const invalid of bad){check('Impossible stored state rejected: '+JSON.stringify(invalid.scheduling),await rejects(()=>validateStoredGrammarCards(snapshot.entries,snapshot.cards.map(c=>c.id===invalid.id?invalid:c))))}
  const altered=structuredClone(backup)
  const alteredCard=altered.scopes.grammar.cards.find(c=>c.id===card.id)!
  Object.assign(alteredCard,bad[1])
  const {sha256:oldDigest,...payload}=altered;void oldDigest
  altered.sha256=await requestDigest(canonicalJson(payload))
  check('Recomputed checksum cannot bless impossible scheduler state',await rejects(()=>verifyCollectionBackup(altered as CollectionBackup)))
  const target=await seed(),targetLibrary=createGrammarRepository(target as MultiScopeStudyRepository<GrammarRepositoryRecords>)
  const restore=await prepareCollectionRestore(target,backup)
  await restoreCollection(target,backup,restore,restore.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  const restored=(await exportCollection(target,now+2000)).backup
  check('Fresh database restores grammar content, cards, history and memberships exactly',eq(restored.scopes.grammar,backup.scopes.grammar)&&eq(restored.scopes.folders,backup.scopes.folders)&&eq(restored.scopes.vocabulary,backup.scopes.vocabulary))
  const restoredSnapshot=await targetLibrary.read()
  check('Restored entry is immediately usable in Practice',getGrammarPracticePool(restoredSnapshot,['folder-a'],GRAMMAR_RECALL_DIRECTIONS).cards.length===2)
  const targetReview=createGrammarReviewRepository(target as MultiScopeStudyRepository<GrammarRepositoryRecords>)
  const resetPlan=(await targetReview.prepareReset('backup-reset',restoredSnapshot,card.id,now+2000))!
  await targetReview.commitMetadata(resetPlan)
  const resetBackup=(await exportCollection(target,now+2500)).backup
  const resetCard=resetBackup.scopes.grammar.cards.find(c=>c.id===card.id) as GrammarCardRecord
  check('Backup preserves reset offset, previous events and daily usage',resetCard.historySequenceOffset===1&&resetCard.scheduling.stage==='new'&&eq(resetBackup.scopes.grammar.reviewHistory,backup.scopes.grammar.reviewHistory)&&eq(resetBackup.scopes.grammar.dailyUsage,backup.scopes.grammar.dailyUsage))
  const resetTarget=await seed()
  const resetRestore=await prepareCollectionRestore(resetTarget,resetBackup)
  await restoreCollection(resetTarget,resetBackup,resetRestore,resetRestore.safetyBackup,COLLECTION_RESTORE_CONFIRMATION)
  check('Fresh collection restore preserves reset schedule and history',eq((await exportCollection(resetTarget,now+2600)).backup.scopes.grammar,resetBackup.scopes.grammar))
  const deletePlan=await targetLibrary.prepareDelete('delete',await targetLibrary.read(),[entry.id])
  await targetLibrary.commit(deletePlan)
  const deleted=(await exportCollection(target,now+3000)).backup
  check('Entry cascade removes both cards, history and memberships only',deleted.scopes.grammar.entries.length===3&&deleted.scopes.grammar.cards.length===6&&!deleted.scopes.grammar.reviewHistory.length&&!deleted.scopes.grammar.folderMemberships.some(m=>m.entryId===entry.id))
  check('Deletion does not erase historical daily usage',eq(deleted.scopes.grammar.dailyUsage,backup.scopes.grammar.dailyUsage))
  check('Deletion leaves shared hierarchy and Vocabulary unchanged',eq(deleted.scopes.folders,backup.scopes.folders)&&eq(deleted.scopes.vocabulary,backup.scopes.vocabulary))
  check('Source remains unchanged after target cleanup',eq((await exportCollection(repo,now+2000)).backup,backup))
  // Simultaneous external mutation must invalidate a stale library intent.
  const stale=await library.prepareMemberships('stale',snapshot,[{entryId:entry.id,folderIds:[]}])
  await folders.commit((await folders.rename('second-rename',snapshot.folderRevision,'folder-a','Another name',now+3000))!)
  let conflict=false
  try{await library.commit(stale!)}catch(error){conflict=error instanceof RepositoryError&&error.code==='conflict'}
  check('Another folder revision cannot silently rebase stale entry mutation',conflict&&eq((await library.read()).effectiveFolderIds.get(entry.id),['folder-a']))
  const fresh=await library.read()
  check('Creation rejects calendar-overflow timestamp before committing',await rejects(()=>library.prepareCreate('invalid-time',fresh,[{id:'time',input:{grammar:'〜はず',meaning:'Expected',formations:[],examples:[]},folderIds:[]}],Number.MAX_SAFE_INTEGER)))
  const damaged=await g.commit({scope:scope('grammar'),expectedRevision:fresh.grammarRevision,operationId:'synthetic-corruption',mutations:[{store:'cards',kind:'replace',record:bad[0]}]})
  check('Repository hydration rejects corrupted durable schedule',await rejects(()=>library.read()))
  await g.commit({scope:scope('grammar'),expectedRevision:damaged.revision,operationId:'restore-fixture',mutations:[{store:'cards',kind:'replace',record:known}]})
  check('Synthetic corruption recovery restores exact card set',eq((await library.read()).cards,fresh.cards))
  check('Kanji scope remains uninitialized', (await repo.read(scope('kanji'),'settings',{kind:'keys',ids:[]})).revision===null)
  return {passed,failed}
}
