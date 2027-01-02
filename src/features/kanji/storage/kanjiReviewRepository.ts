import { LOCAL_COLLECTION_ID } from '../../../shared/profile/domain/localProfile'
import type { MultiScopeStudyRepository } from '../../../shared/storage/repository/contracts'
import { createStructuredReviewRepository } from '../../../shared/storage/repository/structuredReviewRepository'
import type { StructuredRatingPlan, StructuredRatingReceipt, StructuredUndoToken } from '../../../shared/storage/repository/structuredReviewRepository'
import { createKanjiRepository } from './kanjiRepository'
import { validateStoredKanjiEntry, validateStoredKanjiCards } from './kanjiRecords'
import type { KanjiRepositoryRecords } from './kanjiRecords'

export type KanjiRatingPlan=StructuredRatingPlan<KanjiRepositoryRecords>
export type KanjiUndoToken=StructuredUndoToken<KanjiRepositoryRecords,'kanjiRevision'>
export type KanjiRatingReceipt=StructuredRatingReceipt<KanjiRepositoryRecords,'kanjiRevision'>

export function createKanjiReviewRepository(repo:MultiScopeStudyRepository<KanjiRepositoryRecords>,collectionId=LOCAL_COLLECTION_ID) {
  const library=createKanjiRepository(repo,collectionId)
  const {readReviewDay,prepareRating,commitRating,prepareUndo,commitUndo,refreshSnapshot}=createStructuredReviewRepository(repo,collectionId,'kanji','Kanji','kanjiRevision',library,validateStoredKanjiEntry,validateStoredKanjiCards)
  return {readReviewDay,prepareRating,commitRating,prepareUndo,commitUndo,refreshSnapshot}
}
