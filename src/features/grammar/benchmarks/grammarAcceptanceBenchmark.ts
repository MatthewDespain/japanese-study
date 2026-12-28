import { createBuiltInFolders } from '../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../shared/folders/types'
import { createGrammarCard, GRAMMAR_RECALL_DIRECTIONS, validateStoredGrammarCards, validateStoredGrammarEntry } from '../storage/grammarRecords'
import type { GrammarEntryRecord } from '../storage/grammarRecords'
import { getGrammarLibraryEntries } from '../library/utils/grammarLibraryView'
import { getGrammarPracticePool } from '../study/adapters/grammarStudyPool'
import { createGrammarStudyMemo } from '../study/adapters/grammarStudyMemo'
import { getGrammarReviewPool, createGrammarReviewPoolCache } from '../study/adapters/grammarReviewPool'
import { createGrammarReviewDay } from '../study/review/grammarReview'
import { buildGrammarQuestion } from '../study/adapters/grammarMultipleChoice'
import { createStudyRandom } from '../../../shared/study/engine/multipleChoice'

const now=1798286400000
function create({size}:{size:number}){
  const nodes=createBuiltInFolders(),lesson=nodes.find(n=>n.type==='lesson')!.id
  const entries:GrammarEntryRecord[]=Array.from({length:size},(_,i)=>({
    id:'bench-'+i,position:i,createdAt:now,updatedAt:now,
    grammar:'間[あいだ]に '+i,meaning:'During period '+i,
    formations:[{id:'formation',category:'verb',rule:'Plain form + 間[あいだ]に'}],
    explanation:'**Usage**\n- Synthetic description '+i,
    examples:[{id:'example',japanese:'寝[ね]ている間[あいだ]に',english:'While sleeping'}],
    jlpt:'N4',
  }))
  const cards=entries.flatMap((entry,i)=>GRAMMAR_RECALL_DIRECTIONS.map((direction,j)=>createGrammarCard(entry.id,direction,now,i*2+j)))
  const effectiveFolderIds=new Map(entries.map((entry,i)=>[entry.id,[i%2===0?lesson:CUSTOM_CONTENT_FOLDER_ID]]))
  return {entries,cards,nodes,effectiveFolderIds}
}
type Fixture=ReturnType<typeof create>
export const grammarAcceptanceBenchmark={
  name:'Grammar acceptance (in-memory projections)',
  create,
  collections(fixture:Fixture){return {entries:fixture.entries,cards:fixture.cards,nodes:fixture.nodes,effectiveFolderIds:[...fixture.effectiveFolderIds]}},
  summarize(fixture:Fixture){return {entries:fixture.entries.length,cards:fixture.cards.length,historyRecords:0}},
  operations(fixture:Fixture){
    const all=fixture.nodes.map(n=>n.id),selected=new Set([fixture.entries[0].id])
    const memo=createGrammarStudyMemo(),cache=createGrammarReviewPoolCache(),day=createGrammarReviewDay(now,null)
    memo.practice(fixture,all,GRAMMAR_RECALL_DIRECTIONS);cache(fixture,all,day,now)
    return [
      {name:'library-search-warm',group:'library',run:()=>getGrammarLibraryEntries(fixture.entries,fixture.effectiveFolderIds,all,'aida',['N4'],{field:'grammar',direction:'asc'})},
      {name:'practice-pool-rebuild',group:'study',run:()=>getGrammarPracticePool(fixture,all,GRAMMAR_RECALL_DIRECTIONS)},
      {name:'practice-pool-cached-1000',group:'study',run:()=>{for(let i=0;i<1000;i++)memo.practice(fixture,all,GRAMMAR_RECALL_DIRECTIONS)}},
      {name:'review-pool-rebuild',group:'study',run:()=>getGrammarReviewPool(fixture,all,day,now)},
      {name:'review-pool-cached-1000',group:'study',run:()=>{for(let i=0;i<1000;i++)cache(fixture,all,day,now)}},
      {name:'mcq-four-choices',group:'study',run:()=>buildGrammarQuestion(fixture.entries[0],'japanese-recall',fixture.entries,selected,createStudyRandom('grammar-bench'))},
      {name:'validate-entries-and-cards',group:'integrity',run:()=>{fixture.entries.forEach(validateStoredGrammarEntry);validateStoredGrammarCards(fixture.entries,fixture.cards)}},
    ]
  }
}
