import { applyVocabularyCardAction } from '../study/review/vocabularyCardMetadata'
import type { VocabularyCardAction } from '../study/review/vocabularyCardMetadata'

import { useRef, useState } from 'react'
import { applyVocabularyReview, previewVocabularyReview, undoVocabularyReview, eligibleVocabularyReviews } from '../study/review/vocabularyReview'
import type { VocabularyReviewPreview, ReviewUndo } from '../study/review/vocabularyReview'
import { validateDailyLimits } from '../../../shared/study/scheduling/eligibility/dailyLimits'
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
  loadVocabulary,
  commitVocabularyRevision,
  createEmptyVocabulary,
  vocabularyStorageRevision
} from '../storage/vocabStorage'

import {
  createCard,
  getDueCards,
  getDifficultCards
} from '../flashcards/spacedRepetition'

export function useVocabulary() {
  const [initial] = useState(() => {
    try {
      return {
        revision: vocabularyStorageRevision(),
        data: loadVocabulary(),
        error: null
      }
    } catch {
      return {
        revision: null,
        data: createEmptyVocabulary(),
        error: 'Unable to load saved vocabulary.'
      }
    }
  })

  const [data, setData] =
    useState<VocabularyData>(initial.data)

  const [storageError, setStorageError] =
    useState<string | null>(initial.error)

  const dataRef = useRef(data)
  const storageRevision = useRef(initial.revision)
  const undoRef = useRef<ReviewUndo | null>(null)

  // Save and update vocabulary data.
  function commitData(nextData: VocabularyData): boolean {
    // Protect existing data if loading failed.
    if (initial.error) {
      return false
    }

    try {
      storageRevision.current = commitVocabularyRevision(nextData, storageRevision.current)
      dataRef.current = nextData
      setData(nextData)
      setStorageError(null)

      return true
    } catch (error) {
      setStorageError(error instanceof Error && error.message === 'Saved vocabulary changed. Reload before saving.'
        ? error.message : 'Unable to save vocabulary to browser storage.')

      return false
    }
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
      dataRef.current.words.map(word => word.id)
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
      ...dataRef.current,

      words: [
        ...dataRef.current.words,
        ...newWords
      ],

      cards: [
        ...dataRef.current.cards,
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
      ...dataRef.current,

      words: dataRef.current.words.map(word =>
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
      ...dataRef.current,

      words: dataRef.current.words.filter(
        word => word.id !== wordId
      ),

      cards: dataRef.current.cards.filter(
        card => card.wordId !== wordId
      )
    })
  }

  // Delete a reviewed batch of words and all associated study data.
  function deleteWords(plan: BulkDeletionPlan): boolean {
    if (initial.error) return false
    try {
      const current = dataRef.current
      const next = applyVocabularyDeletion(current, plan)
      return next === current || commitData(next)
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Invalid deletion batch.')
      return false
    }
  }

  function getCurrentVocabularySnapshot() {
    const { words, cards } = dataRef.current
    return { words, cards }
  }

  // Review-only API. A preview binds the submission to the card revision.
  function assertReviewStorageCurrent() {
    if (initial.error || vocabularyStorageRevision() !== storageRevision.current) {
      throw new Error('Saved vocabulary changed. Reload before reviewing.')
    }
  }
  function previewReview(cardId: string, now = Date.now()) {
    assertReviewStorageCurrent()
    return previewVocabularyReview(dataRef.current, cardId, now)
  }
  function reviewCard(preview: VocabularyReviewPreview, rating: CardRating): boolean {
    try {
      assertReviewStorageCurrent()
      const result = applyVocabularyReview(dataRef.current, preview, rating, Date.now(), crypto.randomUUID())
      if (!commitData(result.data)) return false
      undoRef.current = result.undo
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Unable to save review.')
      return false
    }
  }
  function undoReview(): boolean {
    if (!undoRef.current) return false
    try {
      assertReviewStorageCurrent()
      if (!commitData(undoVocabularyReview(dataRef.current, undoRef.current))) return false
      undoRef.current = null
      return true
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Unable to undo review.')
      return false
    }
  }
  // Manual card management is not a study encounter, including in Practice.
  function updateCardMetadata(cardId: string, action: VocabularyCardAction): boolean {
    try {
      assertReviewStorageCurrent()
      const current = dataRef.current
      const next = applyVocabularyCardAction(current, cardId, action)
      if (next === current) return true
      if (!commitData(next)) return false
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
  function setDailyReviewLimits(limits: DailyStudyLimits): boolean {
    try {
      validateDailyLimits(limits)
      assertReviewStorageCurrent()
      return commitData({ ...dataRef.current, dailyLimits: { ...limits } })
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Invalid daily review limits.')
      return false
    }
  }
  function getEligibleReviews(now = Date.now()) {
    return eligibleVocabularyReviews(dataRef.current, now)
  }

  // Batch academic updates also touch the update timestamp of custom-only changes.
  function updateAcademicAssignments(updates: AcademicAssignmentUpdate[]): boolean {
    if (initial.error) return false

    try {
      const current = dataRef.current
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
    reviewStorageBlocked: !!initial.error,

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
    getCurrentWords: () => dataRef.current.words,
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
