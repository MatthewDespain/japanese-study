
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
  function commitData(nextData: VocabularyData) {
    // Protect existing data if loading failed.
    if (initial.error) {
      return
    }

    try {
      saveVocabulary(nextData)
      setData(nextData)
      setStorageError(null)
    } catch {
      setStorageError(
        'Unable to save vocabulary to browser storage.'
      )
    }
  }

  function addWord(input: VocabularyInput) {
    addWords([input])
  }

  function addWords(inputs: VocabularyInput[]) {
    const now = Date.now()

    const newWords: VocabularyWord[] =
      inputs.map(input => ({
        ...input,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now
      }))

    const newCards = newWords.flatMap(word => [
      createCard(word.id, 'english-recall'),
      createCard(word.id, 'japanese-recall')
    ])

    commitData({
      ...data,
      words: [...data.words, ...newWords],
      cards: [...data.cards, ...newCards]
    })
  }

  function updateWord(
    wordId: string,
    input: VocabularyInput
  ) {
    commitData({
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

  function deleteWord(wordId: string) {
    commitData({
      ...data,

      words: data.words.filter(
        word => word.id !== wordId
      ),

      cards: data.cards.filter(
        card => card.wordId !== wordId
      )
    })
  }

  function reviewCard(
    cardId: string,
    rating: CardRating,
    mode: ReviewMode = 'scheduled'
  ) {
    commitData({
      ...data,

      cards: data.cards.map(card =>
        card.id === cardId
          ? rateCard(card, rating, mode)
          : card
      )
    })
  }

  const dueCards = getDueCards(data.cards)

  const difficultCards =
    getDifficultCards(data.cards)

  return {
    words: data.words,
    cards: data.cards,

    dueCards,
    difficultCards,

    storageError,

    addWord,
    addWords,
    updateWord,
    deleteWord,
    reviewCard
  }
}
