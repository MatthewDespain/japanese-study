import type { VocabularyData, VocabularyWord, VocabularyCard } from '../../types/vocab'
import type { FolderMembership } from '../../folders/types/folder'
import type { FolderNode } from '../../../../shared/folders/types'
import { vocabularyHistoryCount } from '../../study/review/vocabularyReview'
import type { BulkDeletionPlan } from '../../types/bulkVocabularyDeletion'

interface PreviewOptions {
  selectedIds: readonly string[]
  words: readonly VocabularyWord[]
  cards: readonly VocabularyCard[]
  nodes: readonly FolderNode[]
  memberships: readonly FolderMembership[]
}

// A detached snapshot prevents later edits from changing the reviewed plan.
export function planBulkDeletion(options: PreviewOptions): BulkDeletionPlan {
  const ids = new Set(options.selectedIds)
  if ([...ids].some(id => !id.trim())) throw new Error('Invalid selected vocabulary ID.')
  const words = options.words.filter(word => ids.has(word.id))
  if (words.length !== ids.size || new Set(words.map(word => word.id)).size !== ids.size) {
    throw new Error('Selected vocabulary is missing or duplicated. Review the selection again.')
  }
  const cards = options.cards.filter(card => ids.has(card.wordId))
  const validFolders = new Set(options.nodes.filter(node => node.type === 'custom').map(node => node.id))
  const byWord = new Map<string, string[]>()
  for (const membership of options.memberships) {
    if (!ids.has(membership.wordId)) continue
    if (!validFolders.has(membership.folderId)) throw new Error('A selected word has an invalid folder membership.')
    const folders = byWord.get(membership.wordId) ?? []
    if (folders.includes(membership.folderId)) throw new Error('A selected word has duplicate memberships. Repair storage before deleting.')
    folders.push(membership.folderId)
    byWord.set(membership.wordId, folders)
  }
  return {
    words: words.map(word => ({ ...word })).sort((a, b) => a.id.localeCompare(b.id)),
    cards: cards.map(card => ({ ...card, ...(card.scheduling ? { scheduling: { ...card.scheduling } } : {}), history: card.history.map(record => ({ ...record })), ...(card.historySummary ? { historySummary: structuredClone(card.historySummary) } : {}) })).sort((a, b) => a.id.localeCompare(b.id)),
    memberships: [...byWord].sort(([a], [b]) => a.localeCompare(b)).map(([wordId, folders]) => ({ wordId, beforeFolderIds: folders.sort(), folderIds: [] })),
    summary: {
      words: words.length,
      flashcards: cards.length,
      memberships: [...byWord.values()].reduce((sum, ids) => sum + ids.length, 0),
      reviewRecords: cards.reduce((sum, card) => sum + vocabularyHistoryCount(card), 0)
    }
  }
}

export function sameDeletionPlan(a: BulkDeletionPlan, b: BulkDeletionPlan): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

// Validate the vocabulary and card snapshot again immediately before deleting.
export function applyVocabularyDeletion(data: VocabularyData, plan: BulkDeletionPlan): VocabularyData {
  const ids = new Set(plan.words.map(word => word.id))
  if (!ids.size) return data
  if (ids.size !== plan.words.length) throw new Error('Duplicate IDs in deletion plan.')
  const current = planBulkDeletion({ selectedIds: [...ids], words: data.words, cards: data.cards, nodes: [], memberships: [] })
  if (JSON.stringify(current.words) !== JSON.stringify(plan.words) || JSON.stringify(current.cards) !== JSON.stringify(plan.cards)) {
    throw new Error('Vocabulary or study progress changed. Review deletion again.')
  }
  return { ...data, words: data.words.filter(word => !ids.has(word.id)), cards: data.cards.filter(card => !ids.has(card.wordId)) }
}
