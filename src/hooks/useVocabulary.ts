
import { useState } from 'react'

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
} from '../utils/vocabStorage'

import {
  createCard,
  rateCard,
  getDueCards,
  getDifficultCards
} from '../utils/spacedRepetition'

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

  // Save and update vocabulary data.
  function commitData(nextData: VocabularyData): boolean {
    // Protect existing data if loading failed.
    if (initial.error) {
      return false
    }

    try {
      saveVocabulary(nextData)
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

    if (
      data.words.some(word => word.id === wordId)
    ) {
      return false
    }

    const now = Date.now()

    const newWord: VocabularyWord = {
      ...input,
      id: wordId,
      createdAt: now,
      updatedAt: now
    }

    const newCards = [

      createCard(
        newWord.id,
        'english-recall'
      ),

      createCard(
        newWord.id,
        'japanese-recall'
      )

    ]

    return commitData({

      ...data,

      words: [
        ...data.words,
        newWord
      ],

      cards: [
        ...data.cards,
        ...newCards
      ]

    })
  }

  // Add multiple vocabulary words.
  function addWords(inputs: VocabularyInput[]): boolean {
    const now = Date.now()

    const newWords: VocabularyWord[] =
      inputs.map(input => ({
        ...input,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now
      }))

    // Generate two independent flashcards per word.
    const newCards = newWords.flatMap(word => [
      createCard(word.id, 'english-recall'),
      createCard(word.id, 'japanese-recall')
    ])

    return commitData({
      ...data,

      words: [...data.words, ...newWords],

      cards: [...data.cards, ...newCards]
    })
  }

  // Update an existing vocabulary word.
  // Associated flashcards and study history are preserved.
  function updateWord(
    wordId: string,
    input: VocabularyInput
  ): boolean {
    return commitData({
      ...data,

      words: data.words.map(word =>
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
      ...data,

      words: data.words.filter(
        word => word.id !== wordId
      ),

      cards: data.cards.filter(
        card => card.wordId !== wordId
      )
    })
  }

  // Record a flashcard review.
  function reviewCard(
    cardId: string,
    rating: CardRating,
    mode: ReviewMode = 'scheduled'
  ): boolean {
    return commitData({
      ...data,

      cards: data.cards.map(card =>
        card.id === cardId
          ? rateCard(card, rating, mode)
          : card
      )
    })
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
    deleteWord,

    // Flashcard management
    reviewCard
  }
}
