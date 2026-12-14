
import { useRef, useState } from 'react'
import type { BulkDeletionPlan } from '../types/bulkVocabularyDeletion'
import { applyVocabularyDeletion } from '../library/utils/bulkVocabularyDeletion'
import type { AcademicAssignmentUpdate } from '../folders/types/bulkFolderAssignment'
import { applyAcademicAssignmentBatch } from '../folders/storage/bulkAssignmentStorage'

import type {
  VocabularyData,
  VocabularyInput,
  VocabularyWord,
  CardRating,
  ReviewMode
} from '../types/vocab'

import {
  loadVocabulary,
  saveVocabulary,
  createEmptyVocabulary
} from '../storage/vocabStorage'

import {
  createCard,
  rateCard,
  getDueCards,
  getDifficultCards
} from '../flashcards/spacedRepetition'

export function useVocabulary() {
  const [initial] = useState(() => {
    try {
      return {
        data: loadVocabulary(),
        error: null
      }
    } catch {
      return {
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

  // Save and update vocabulary data.
  function commitData(nextData: VocabularyData): boolean {
    // Protect existing data if loading failed.
    if (initial.error) {
      return false
    }

    try {
      saveVocabulary(nextData)
      dataRef.current = nextData
      setData(nextData)
      setStorageError(null)

      return true
    } catch {
      setStorageError(
        'Unable to save vocabulary to browser storage.'
      )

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

  // Record a flashcard review.
  function reviewCard(
    cardId: string,
    rating: CardRating,
    mode: ReviewMode = 'scheduled'
  ): boolean {
    return commitData({
      ...dataRef.current,

      cards: dataRef.current.cards.map(card =>
        card.id === cardId
          ? rateCard(card, rating, mode)
          : card
      )
    })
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
    reviewCard
  }
}
