import type { VocabularyCardAction } from '../study/review/vocabularyCardMetadata'

import { useRef } from 'react'
import { useVocabularyRepository } from '../storage/live/useVocabularyRepository'
import { previewVocabularyReview, eligibleVocabularyReviews } from '../study/review/vocabularyReview'
import type { VocabularyReviewPreview, ReviewUndo } from '../study/review/vocabularyReview'
import type { DailyStudyLimits } from '../../../shared/study/scheduling'
import type { BulkDeletionPlan } from '../types/bulkVocabularyDeletion'
import { applyVocabularyDeletion } from '../library/utils/bulkVocabularyDeletion'
import type { AcademicAssignmentUpdate } from '../folders/types/bulkFolderAssignment'
import { applyAcademicAssignmentBatch } from '../folders/storage/bulkAssignmentStorage'

import type {
  VocabularyData,
  VocabularyInput,
  VocabularyWord,
  CardRating
} from '../types/vocab'

import {
  createCard,
  getDueCards,
  getDifficultCards
} from '../flashcards/spacedRepetition'

export function useVocabulary() {
  const { session, snapshot, error: storageError, pending } = useVocabularyRepository()
  const data = snapshot.vocabulary
  const undoRef = useRef<ReviewUndo | null>(null)
  function commitData(nextData: VocabularyData): boolean {
    return session.setVocabulary(nextData)
  }
  function setStorageError(message: string) {
    // Domain failures are returned to their caller; never publish a draft.
    console.warn(message)
  }

  // Add a single vocabulary word.

  function addWord(
    input: VocabularyInput,
    wordId: string = crypto.randomUUID()
  ): boolean {

    return addWords(
      [input],
      [wordId]
    )
  }

  // Add multiple vocabulary words.
  function addWords(
    inputs: VocabularyInput[],
    wordIds?: string[]
  ): boolean {

    if (inputs.length === 0) {
      return true
    }

    // Validate the number of preallocated IDs.

    if (
      wordIds !== undefined &&
      wordIds.length !== inputs.length
    ) {
      return false
    }

    const ids = wordIds ??
      inputs.map(() => crypto.randomUUID())

    // Prevent duplicate or empty IDs.

    if (
      new Set(ids).size !== ids.length ||
      ids.some(id => !id.trim())
    ) {
      return false
    }

    // Prevent collisions with existing vocabulary.

    const existingIds = new Set(
      session.current().vocabulary.words.map(word => word.id)
    )

    if (
      ids.some(id => existingIds.has(id))
    ) {
      return false
    }

    const now = Date.now()

    // Create all vocabulary records.

    const newWords: VocabularyWord[] =
      inputs.map((input, index) => ({
        ...input,

        id: ids[index],

        createdAt: now,

        updatedAt: now
      }))

    // Generate two independent flashcards
    // for each vocabulary entry.

    const newCards = newWords.flatMap(word => [
      createCard(
        word.id,
        'english-recall'
      ),

      createCard(
        word.id,
        'japanese-recall'
      )
    ])

    // Save the entire batch together.

    return commitData({
      ...session.current().vocabulary,

      words: [
        ...session.current().vocabulary.words,
        ...newWords
      ],

      cards: [
        ...session.current().vocabulary.cards,
        ...newCards
      ]
    })
  }

  // Update an existing vocabulary word.
  // Associated flashcards and study history are preserved.
  function updateWord(
    wordId: string,
    input: VocabularyInput
  ): boolean {
    return commitData({
      ...session.current().vocabulary,

      words: session.current().vocabulary.words.map(word =>
        word.id === wordId
          ? {
              ...word,
              ...input,
              updatedAt: Date.now()
            }
          : word
      )
    })
  }

  // Delete a vocabulary word and its associated flashcards.
  function deleteWord(wordId: string): boolean {
    return commitData({
      ...session.current().vocabulary,

      words: session.current().vocabulary.words.filter(
        word => word.id !== wordId
      ),

      cards: session.current().vocabulary.cards.filter(
        card => card.wordId !== wordId
      )
    })
  }

  // Delete a reviewed batch of words and all associated study data.
  function deleteWords(plan: BulkDeletionPlan): boolean {
    if (storageError) return false
    try {
      const current = session.current().vocabulary
      const next = applyVocabularyDeletion(current, plan)
      return next === current || commitData(next)
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Invalid deletion batch.')
      return false
    }
  }

  function getCurrentVocabularySnapshot() {
    const { words, cards } = session.current().vocabulary
    return { words, cards }
  }

  // Review-only API. A preview binds the submission to the card revision.
  function assertReviewStorageCurrent() {
    if (storageError) {
      throw new Error('Saved vocabulary changed. Reload before reviewing.')
    }
  }
  function previewReview(cardId: string, now = Date.now()) {
    assertReviewStorageCurrent()
    return previewVocabularyReview(session.current().vocabulary, cardId, now)
  }
  async function reviewCard(preview: VocabularyReviewPreview, rating: CardRating): Promise<boolean> {
    try {
      assertReviewStorageCurrent()
      undoRef.current = await session.review(preview, rating, Date.now(), crypto.randomUUID())
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Unable to save review.')
      return false
    }
  }
  async function undoReview(): Promise<boolean> {
    if (!undoRef.current) return false
    try {
      assertReviewStorageCurrent()
      if (!await session.undoReview(undoRef.current)) return false
      undoRef.current = null
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Unable to undo review.')
      return false
    }
  }
  // Manual card management is not a study encounter, including in Practice.
  async function updateCardMetadata(cardId: string, action: VocabularyCardAction): Promise<boolean> {
    try {
      assertReviewStorageCurrent()
      const before = session.current().vocabulary.cards.find(card => card.id === cardId)
      if (!await session.updateCardMetadata(cardId, action)) return false
      const after = session.current().vocabulary.cards.find(card => card.id === cardId)
      if (before === after) return true
      // An older undo snapshot must not overwrite a newer manual card change.
      if (undoRef.current?.after.id === cardId) undoRef.current = null
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Unable to update flashcard.')
      return false
    }
  }
  function setCardFlag(cardId: string, flagged: boolean) {
    return updateCardMetadata(cardId, { type: 'flag', value: flagged })
  }
  function setCardSuspended(cardId: string, suspended: boolean) {
    return updateCardMetadata(cardId, { type: 'suspend', value: suspended })
  }
  function resetCardProgress(cardId: string) {
    return updateCardMetadata(cardId, { type: 'reset', now: Date.now() })
  }
  async function setDailyReviewLimits(limits: DailyStudyLimits): Promise<boolean> {
    try {
      assertReviewStorageCurrent()
      return await session.setDailyLimits(limits)
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Invalid daily review limits.')
      return false
    }
  }
  function getEligibleReviews(now = Date.now()) {
    return eligibleVocabularyReviews(session.current().vocabulary, now)
  }

  // Batch academic updates also touch the update timestamp of custom-only changes.
  function updateAcademicAssignments(updates: AcademicAssignmentUpdate[]): boolean {
    if (storageError) return false

    try {
      const current = session.current().vocabulary
      const next = applyAcademicAssignmentBatch(current, updates)
      return next === current || commitData(next)
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Invalid batch assignment.')
      return false
    }
  }

  // Retrieve cards currently due for spaced repetition.
  const dueCards = getDueCards(data.cards)

  // Retrieve cards requiring additional practice.
  const difficultCards =
    getDifficultCards(data.cards)

  return {
    // Vocabulary data
    words: data.words,
    cards: data.cards,
    reviewData: data,
    reviewStorageBlocked: !!storageError,
    session, pending,

    // Study queues
    dueCards,
    difficultCards,

    // Storage status
    storageError,

    // Vocabulary management
    addWord,
    addWords,
    updateWord,
    updateAcademicAssignments,
    getCurrentWords: () => session.current().vocabulary.words,
    deleteWord,
    deleteWords,
    getCurrentVocabularySnapshot,

    // Flashcard management
    setCardFlag,
    setCardSuspended,
    resetCardProgress,
    previewReview,
    reviewCard,
    undoReview,
    clearReviewUndo: () => { undoRef.current = null },
    setDailyReviewLimits,
    getEligibleReviews
  }
}
