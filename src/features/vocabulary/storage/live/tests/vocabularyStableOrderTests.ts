import { allocateStablePositions, orderByPosition } from '../../../../../shared/storage/repository/stableOrder'
import { createMemoryRepository } from '../../../../../shared/storage/repository/tests/memoryRepository'
import { canonicalJson } from '../../../../../shared/storage/repository/indexeddb/requestDigest'
import type { AsyncStudyRepository, RepositoryMutation } from '../../../../../shared/storage/repository/contracts'
import { createVocabularyFixture } from '../../../benchmarks/vocabularyFixture'
import { projectVocabularyRecords } from '../../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../../migration/vocabularyMigration'
import { stagePlan } from '../../migration/stageVocabularyMigration'
import { readVocabularyRecords, VocabularyRepositorySession, VOCABULARY_SCOPE } from '../vocabularyRepositorySession'
import { previewVocabularyReview } from '../../../study/review/vocabularyReview'
import { createCard } from '../../../flashcards/spacedRepetition'
type Repo=AsyncStudyRepository<VocabularyRepositoryRecords>
export async function runVocabularyStableOrderTests(makeRepo:()=>Promise<Repo>=async()=>createMemoryRepository<VocabularyRepositoryRecords>()){
  let passed=0,failed=0
  const failures:string[]=[]
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;failures.push(name);console.error('FAIL: '+name)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)
  const rows=[{id:'a',position:0},{id:'b',position:1},{id:'c',position:2},{id:'d',position:3}]
  check('Delete first retains survivor labels',eq(allocateStablePositions(rows,['b','c','d']),[1,2,3]))
  check('Delete middle preserves labels',eq(allocateStablePositions(rows,['a','c','d']),[0,2,3]))
  check('Append preserves labels',eq(allocateStablePositions(rows,['a','b','c','d','e']),[0,1,2,3,4]))
  check('Insert uses existing gap',eq(allocateStablePositions(rows,['a','x','c','d']),[0,1,2,3]))
  check('Empty collection',eq(allocateStablePositions(rows,[]),[]))
  check('New collection',eq(allocateStablePositions([],['a','b']),[0,1]))
  check('Dense front insertion has valid order',eq(allocateStablePositions(rows,['x','a','b','c','d']),[0,1,2,3,4]))
  const high=allocateStablePositions([{id:'a',position:Number.MAX_SAFE_INTEGER}],['a','b'])
  check('Exhaustion safely relabels without overflow',high.every(Number.isSafeInteger)&&high[0]<high[1])
  check('High position preserved when feasible',eq(allocateStablePositions([{id:'a',position:Number.MAX_SAFE_INTEGER}],['a']),[Number.MAX_SAFE_INTEGER]))
  let bad=false;try{orderByPosition([{id:'a',position:0},{id:'b',position:0}])}catch{bad=true}
  check('Duplicate positions rejected',bad)
  bad=false;try{allocateStablePositions(rows,['a','a'])}catch{bad=true}check('Duplicate desired IDs rejected',bad)
  bad=false;try{orderByPosition([{id:'a',position:-1}])}catch{bad=true}check('Negative position rejected',bad)
  bad=false;try{orderByPosition([{id:'a',position:Number.MAX_SAFE_INTEGER+1}])}catch{bad=true}check('Unsafe position rejected',bad)
  // Exhaustively compare retained-position count with an independent brute-force
  // oracle for all permutations/subsets of four IDs plus one new ID.
  const sequences:string[][]=[[]]
  function permute(prefix:string[],remaining:string[]){
    for(const id of remaining){const seq=[...prefix,id];sequences.push(seq);permute(seq,remaining.filter(x=>x!==id))}
  }
  permute([],['a','b','c','d','x'])
  let exhaustive=true
  for(const prior of [rows,rows.map((r,i)=>({...r,position:i*3+1})),rows.map((r,i)=>({...r,position:Number.MAX_SAFE_INTEGER-3+i}))]){
    const byId=new Map(prior.map(r=>[r.id,r.position]))
    for(const ids of sequences){
      const positions=allocateStablePositions(prior,ids)
      const actual=ids.filter((id,i)=>byId.get(id)===positions[i]).length
      let best=0
      for(let mask=0;mask<2**ids.length;mask++){
        let last=-1,count=0,valid=true
        for(let i=0;i<ids.length;i++){
          if(mask&(1<<i)){
            const at=byId.get(ids[i])
            if(at===undefined||at<=last){valid=false;break}
            last=at;count++
          }else last++
          if(!Number.isSafeInteger(last)){valid=false;break}
        }
        if(valid)best=Math.max(best,count)
      }
      exhaustive&&=actual===best&&positions.every((v,i)=>Number.isSafeInteger(v)&&v>=0&&(i===0||v>positions[i-1]))
    }
  }
  check('Exhaustive small-sequence optimality including extreme positions',exhaustive)
  const fixture=createVocabularyFixture({size:20,history:2,seed:42,historyDistribution:'exact'})
  const snapshot={vocabulary:fixture.data,folders:fixture.folderData}
  const records=projectVocabularyRecords(snapshot.vocabulary,snapshot.folders)
  const repo=await makeRepo()
  const {revision}=await stagePlan(repo,{sourceDigest:'b'.repeat(64),records,normalizations:[],counts:Object.fromEntries(Object.entries(records).map(([s,r])=>[s,r.length])) as Record<keyof VocabularyRepositoryRecords,number>},VOCABULARY_SCOPE)
  let last:readonly RepositoryMutation<VocabularyRepositoryRecords>[]=[]
  const observed:Repo={read:repo.read,async commit(request){last=request.mutations;return repo.commit(request)}}
  const session=new VocabularyRepositorySession(observed,revision,snapshot,records)
  const removedWord=snapshot.vocabulary.words[0], removeId=removedWord.id
  const next={vocabulary:{...snapshot.vocabulary,words:snapshot.vocabulary.words.slice(1),cards:snapshot.vocabulary.cards.filter(c=>c.wordId!==removeId)},folders:{...snapshot.folders,memberships:snapshot.folders.memberships.filter(m=>m.wordId!==removeId)}}
  const save=(s:VocabularyRepositorySession,n:typeof snapshot)=>s.run(()=>s.setVocabulary(n.vocabulary)&&s.setFolders(n.folders),Boolean)
  await save(session,next)
  check('Deletion only deletes records, never replaces unrelated rows',last.length>0&&last.every(m=>m.kind==='delete'))
  const loaded=await readVocabularyRecords(repo)
  check('Sparse positions hydrate exact domain order',eq(loaded.snapshot,next))
  check('Entries and cards retain original physical positions',loaded.records.entries.every(r=>records.entries.find(x=>x.id===r.id)?.position===r.position)&&loaded.records.cards.every(r=>records.cards.find(x=>x.id===r.id)?.position===r.position))
  check('Memberships retain original physical positions',loaded.records.folderMemberships.every(r=>records.folderMemberships.find(x=>x.id===r.id)?.position===r.position))
  const reloaded=new VocabularyRepositorySession(observed,loaded.revision,loaded.snapshot,loaded.records)
  const v=loaded.snapshot.vocabulary
  const newWord={...removedWord,id:'new-stable-word',japanese:'新規テスト'}
  const after={...loaded.snapshot,vocabulary:{...v,words:[...v.words,newWord],cards:[...v.cards,createCard(newWord.id,'english-recall'),createCard(newWord.id,'japanese-recall')]}}
  await save(reloaded,after)
  const added=await readVocabularyRecords(repo)
  check('Append after sparse reload uses only inserts',last.length===3&&last.every(m=>m.kind==='insert'))
  check('Appended word position follows last surviving position',added.records.entries.find(r=>r.id===newWord.id)?.position===records.entries.length)
  check('Append and sparse reload preserve full snapshot',eq(added.snapshot,after))
  const card=after.vocabulary.cards.find(c=>c.wordId===newWord.id)!
  const now=card.dueAt
  const review=await reloaded.review(previewVocabularyReview(after.vocabulary,card.id,now),'good',now,'stable-review')
  const reviewed=await readVocabularyRecords(repo)
  check('Rating preserves stable card position',reviewed.records.cards.find(c=>c.id===card.id)?.position===added.records.cards.find(c=>c.id===card.id)?.position)
  await reloaded.undoReview(review)
  check('Undo preserves stable card position',(await readVocabularyRecords(repo)).records.cards.find(c=>c.id===card.id)?.position===added.records.cards.find(c=>c.id===card.id)?.position)
  const current=reloaded.current()
  const moved={...current,folders:{...current.folders,folders:[...current.folders.folders.slice(1),current.folders.folders[0]],memberships:[...current.folders.memberships.slice(1),current.folders.memberships[0]]}}
  await save(reloaded,moved)
  const reordered=await readVocabularyRecords(repo)
  check('Folder and independent membership order survive reload',eq(reordered.snapshot,moved))
  check('Move to end updates only moved folder and membership positions',last.length===2&&last.every(m=>m.kind==='replace'&&(m.store==='folders'||m.store==='folderMemberships')))
  const corrupt=await readVocabularyRecords(repo)
  const [x,y]=corrupt.records.entries
  await repo.commit({scope:VOCABULARY_SCOPE,expectedRevision:corrupt.revision,operationId:'stable-corruption',mutations:[{store:'entries',kind:'replace',record:{...x,position:y.position}}]})
  let rejected=false;try{await readVocabularyRecords(repo)}catch{rejected=true}
  check('Hydration fails closed on duplicate positions',rejected)
  return {passed,failed,failures}
}
