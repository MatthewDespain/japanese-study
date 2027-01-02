import { LOCAL_COLLECTION_ID } from '../../../shared/profile/domain/localProfile'
import type { MultiScopeStudyRepository } from '../../../shared/storage/repository/contracts'
import { createStructuredReviewRepository } from '../../../shared/storage/repository/structuredReviewRepository'
import type { StructuredRatingPlan, StructuredRatingReceipt, StructuredUndoToken } from '../../../shared/storage/repository/structuredReviewRepository'
import { createGrammarRepository } from './grammarRepository'
import { validateStoredGrammarEntry, validateStoredGrammarCards } from './grammarRecords'
import type { GrammarRepositoryRecords } from './grammarRecords'

export type GrammarRatingPlan=StructuredRatingPlan<GrammarRepositoryRecords>
export type GrammarUndoToken=StructuredUndoToken<GrammarRepositoryRecords,'grammarRevision'>
export type GrammarRatingReceipt=StructuredRatingReceipt<GrammarRepositoryRecords,'grammarRevision'>

export function createGrammarReviewRepository(repo:MultiScopeStudyRepository<GrammarRepositoryRecords>,collectionId=LOCAL_COLLECTION_ID) {
  const library=createGrammarRepository(repo,collectionId)
  return createStructuredReviewRepository(repo,collectionId,'grammar','Grammar','grammarRevision',library,validateStoredGrammarEntry,validateStoredGrammarCards)
}
