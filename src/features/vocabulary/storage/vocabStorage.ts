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

const STORAGE_KEY = 'japanese-study-vocab-v1'

export function vocabularyStorageRevision(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}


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

export function loadVocabulary(): VocabularyData {

  const saved =
    localStorage.getItem(STORAGE_KEY)

  if (!saved) {
    return createEmptyVocabulary()
  }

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

export function saveVocabulary(
  data: VocabularyData
): void {

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(data)
  )
}
/** Commit only against the revision originally loaded by the caller.
 * Returns the new revision only after the storage write succeeds.
 */
export function commitVocabularyRevision(data: VocabularyData, expected: string | null): string {
  if (vocabularyStorageRevision() !== expected) {
    throw new Error('Saved vocabulary changed. Reload before saving.')
  }
  const revision = JSON.stringify(data)
  localStorage.setItem(STORAGE_KEY, revision)
  return revision
}
