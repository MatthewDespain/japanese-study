import { assertLegacyVocabularyWritable } from './live/authorityKey'
import { createRevisionedStore } from '../../../shared/storage/revisionedStore'
import { validateCardMetadata } from '../../../shared/study/metadata/cardMetadata'
import type {
  VocabularyData,
  VocabularyWord
} from '../types/vocab'

import { parseFurigana } from '../../../shared/japanese/furigana'

import {
  isValidCourseLesson
} from '../../../shared/data/courses'

import {
  normalizePartsOfSpeech
} from '../data/partsOfSpeech'


// ========================================
// Storage configuration
// ========================================

export const VOCABULARY_STORAGE_KEY = 'japanese-study-vocab-v1'


// ========================================
// Legacy vocabulary types
// ========================================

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
  dailyLimits?: VocabularyData['dailyLimits']
  reviewDays?: VocabularyData['reviewDays']
}


// ========================================
// Empty vocabulary data
// ========================================

export function createEmptyVocabulary(): VocabularyData {

  return {
    version: 3,
    words: [],
    cards: []
  }
}


// ========================================
// Load vocabulary
// ========================================

export function decodeVocabulary(saved: string): VocabularyData {

  const data =
    JSON.parse(saved) as LegacyVocabularyData


  // ========================================
  // Validate stored data
  // ========================================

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


  // ========================================
  // Normalize vocabulary records
  // ========================================

  data.cards.forEach(validateCardMetadata)

  const words: VocabularyWord[] =
    data.words.map(word => {


      // ========================================
      // Optional Furigana
      // ========================================

      let furigana =
        word.furigana ?? ''


      // ========================================
      // Preserve version 1 Furigana migration
      // ========================================

      if (
        data.version === 1 &&
        furigana.trim()
      ) {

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


      // ========================================
      // Validate academic assignment
      // ========================================

      const lesson =
        word.lesson &&

        isValidCourseLesson(
          word.course,
          word.lesson
        )

          ? word.lesson

          : ''


      // ========================================
      // Restore vocabulary record
      // ========================================

      return {

        id: word.id,

        japanese: word.japanese,

        furigana,

        meaning: word.meaning,

        ...(typeof word.notes === 'string' ? { notes: word.notes } : {}),

        partOfSpeech:
          normalizePartsOfSpeech(
            word.partOfSpeech ?? ''
          ),

        course: word.course,

        lesson,

        createdAt: word.createdAt,

        updatedAt: word.updatedAt

      }
    })


  // ========================================
  // Return vocabulary and existing flashcards
  // ========================================

  return {
    version: 3,
    words,
    cards: data.cards,
    ...(data.dailyLimits !== undefined ? { dailyLimits: data.dailyLimits } : {}),
    ...(data.reviewDays !== undefined ? { reviewDays: data.reviewDays } : {})
  }
}


// ========================================
// Save vocabulary
// ========================================

export const vocabularyStore = createRevisionedStore({
  key: VOCABULARY_STORAGE_KEY,
  beforeWrite: assertLegacyVocabularyWritable,
  createEmpty: createEmptyVocabulary,
  decode: decodeVocabulary,
  conflictMessage: 'Saved vocabulary changed. Reload before saving.'
})

// Retain the established feature API for callers and migration tests.
export const loadVocabularySnapshot = vocabularyStore.loadSnapshot
export const vocabularyStorageRevision = vocabularyStore.readRevision
export const saveVocabulary = vocabularyStore.save
export const commitVocabularyRevision = vocabularyStore.commit
export function loadVocabulary(): VocabularyData {
  return loadVocabularySnapshot().data
}
