import { kanjiLibraryAcceptanceBenchmark } from './kanjiLibraryAcceptanceBenchmark'
import { KANJI_RECALL_DIRECTIONS } from '../storage/kanjiRecords'
import { createKanjiStudyMemo, getKanjiPracticePool } from '../study/adapters/kanjiStudyPool'
import { createKanjiReviewPoolCache, getKanjiReviewPool } from '../study/adapters/kanjiReviewPool'
import { createKanjiReviewDay } from '../study/review/kanjiReview'
import { createKanjiQuestionBuilder } from '../study/adapters/kanjiMultipleChoice'
import { createStudyRandom } from '../../../shared/study/engine/multipleChoice'

/** Extend the accepted library benchmark with the actual study projections.
 * Do not load reference assets or access study storage. */
export const kanjiAcceptanceBenchmark={
  ...kanjiLibraryAcceptanceBenchmark,
  name:'Kanji module acceptance (synthetic in-memory projections)',
  operations(fixture:ReturnType<typeof kanjiLibraryAcceptanceBenchmark.create>){
    const all=fixture.nodes.map(n=>n.id)
    const now=fixture.cards.reduce((latest,card)=>Math.max(latest,card.dueAt),0)
    const selected=new Set([fixture.entries[0].id])
    const memo=createKanjiStudyMemo(),cache=createKanjiReviewPoolCache(),day=createKanjiReviewDay(now,null)
    const buildQuestion=createKanjiQuestionBuilder()
    const question=()=>buildQuestion(fixture.entries[0],'japanese-recall',fixture.entries,selected,createStudyRandom('kanji-bench'))
    if(memo.practice(fixture,all,KANJI_RECALL_DIRECTIONS).cards.length!==fixture.cards.length||
      cache(fixture,all,day,now).eligibleCount!==fixture.cards.length||
      (fixture.entries.length>=4&&question()?.choices.length!==4)) throw new Error('Study fixture result mismatch')
    return [
      ...kanjiLibraryAcceptanceBenchmark.operations(fixture),
      {name:'practice-pool-rebuild',group:'study',run:()=>getKanjiPracticePool(fixture,all,KANJI_RECALL_DIRECTIONS)},
      {name:'practice-pool-cached-1000',group:'study',run:()=>{for(let i=0;i<1000;i++)memo.practice(fixture,all,KANJI_RECALL_DIRECTIONS)}},
      {name:'review-pool-rebuild',group:'study',run:()=>getKanjiReviewPool(fixture,all,day,now)},
      {name:'review-pool-cached-1000',group:'study',run:()=>{for(let i=0;i<1000;i++)cache(fixture,all,day,now)}},
      {name:'mcq-four-choices',group:'study',run:question},
    ]
  }
}
