
import type {
  VocabularyData,
  VocabularyWord
} from '../types/vocab'

import { parseFurigana } from './furigana'

import {
  isValidCourseLesson
} from '../data/courses'

import {
  normalizePartOfSpeech
} from '../data/partsOfSpeech'

const STORAGE_KEY = 'japanese-study-vocab-v1'

type LegacyVocabularyWord =
  Omit<VocabularyWord, 'lesson'> & {
    lesson?: string
    unit?: string
    chapter?: string
  }

interface LegacyVocabularyData {
  version: number
  words: LegacyVocabularyWord[]
  cards: VocabularyData['cards']
}

export function createEmptyVocabulary(): VocabularyData {
  return {
    version: 3,
    words: [],
    cards: []
  }
}

export function loadVocabulary(): VocabularyData {
  const saved = localStorage.getItem(STORAGE_KEY)

  if (!saved) {
    return createEmptyVocabulary()
  }

  const data =
    JSON.parse(saved) as LegacyVocabularyData

  if (
    !Array.isArray(data.words) ||
    !Array.isArray(data.cards)
  ) {
    throw new Error('Invalid vocabulary data.')
  }

  if (
    data.version !== 1 &&
    data.version !== 2 &&
    data.version !== 3
  ) {
    throw new Error(
      'Unsupported vocabulary data version.'
    )
  }

  const words: VocabularyWord[] =
    data.words.map(word => {
      let furigana = word.furigana

      // Preserve the version 1 furigana migration.
      if (data.version === 1) {
        const bracketed = `[${furigana}]`

        if (
          !parseFurigana(
            word.japanese,
            furigana
          ) &&
          parseFurigana(
            word.japanese,
            bracketed
          )
        ) {
          furigana = bracketed
        }
      }

      const lesson =
        word.lesson &&
        isValidCourseLesson(
          word.course,
          word.lesson
        )
          ? word.lesson
          : ''

      return {
        id: word.id,
        japanese: word.japanese,
        furigana,
        meaning: word.meaning,
        partOfSpeech: normalizePartOfSpeech(word.partOfSpeech),
        course: word.course,
        lesson,
        createdAt: word.createdAt,
        updatedAt: word.updatedAt
      }
    })

  return {
    version: 3,
    words,
    cards: data.cards
  }
}

export function saveVocabulary(
  data: VocabularyData
): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(data)
  )
}
