import { countFolderItems } from '../../../../shared/folders/folderItemCounts'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../../folders/types/folder'
import { createWordFolderLookup } from '../../folders/utils/vocabularyFolderMembership'
import type { VocabularyData } from '../../types/vocab'
import { eligibleVocabularyReviews } from '../review/vocabularyReview'

export function getVocabularyReviewCounts(data: VocabularyData, nodes: FolderNode[], memberships: FolderMembership[], now: number) {
  const eligible = eligibleVocabularyReviews(data, now)
  const words = new Map(data.words.map(word => [word.id, word]))
  const getFolderIds = createWordFolderLookup(nodes, memberships)
  const assignments = new Map<string, string[]>()
  for (const card of eligible) {
    const word = words.get(card.wordId)
    if (word && !assignments.has(word.id)) assignments.set(word.id, getFolderIds(word))
  }
  return countFolderItems(nodes, eligible, card => card.id, card => assignments.get(card.wordId) ?? [])
}
