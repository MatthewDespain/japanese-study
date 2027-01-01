import { isCardFlagged } from '../../../../shared/study/metadata/cardMetadata'
import { countFolderItems } from '../../../../shared/folders/folderItemCounts'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../../folders/types/folder'
import { createWordFolderLookup } from '../../folders/utils/vocabularyFolderMembership'
import type { VocabularyCard, VocabularyData, VocabularyWord } from '../../types/vocab'
import { eligibleVocabularyReviews } from '../review/vocabularyReview'

export function getVocabularyReviewCounts(data: VocabularyData, nodes: FolderNode[], memberships: FolderMembership[], now: number, readEligible: (data: VocabularyData, now: number) => readonly VocabularyCard[] = eligibleVocabularyReviews) {
  return countEligibleVocabularyFolders(data.words, nodes, memberships, readEligible(data, now))
}

export function countEligibleVocabularyFolders(entries: VocabularyWord[], nodes: FolderNode[], memberships: FolderMembership[], eligible: readonly VocabularyCard[], flaggedOnly = false) {
  if (flaggedOnly) eligible = eligible.filter(isCardFlagged)
  const words = new Map(entries.map(word => [word.id, word]))
  const getFolderIds = createWordFolderLookup(nodes, memberships)
  const assignments = new Map<string, string[]>()
  for (const card of eligible) {
    const word = words.get(card.wordId)
    if (word && !assignments.has(word.id)) assignments.set(word.id, getFolderIds(word))
  }
  return countFolderItems(nodes, eligible, card => card.id, card => assignments.get(card.wordId) ?? [])
}
