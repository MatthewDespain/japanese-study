import type { VocabularyData } from '../../../types/vocab'
import type { FolderData } from '../../../folders/types/folder'
import { exportVocabularyLegacyBackup, VOCABULARY_BACKUP_KEYS } from '../vocabularyMigration'

export function migrationFixture(): { vocabulary: VocabularyData; folders: FolderData } {
  const base = {
    wordId: 'word-z', dueAt: 1797854400123, interval: 4320, repetitions: 2, easeFactor: 2.5,
    totalReviews: 2, correctReviews: 2, incorrectReviews: 0, consecutiveCorrect: 2,
    lastReviewedAt: 1797854400000, lastRating: 'good' as const, flagged: true, suspended: true, lastResetAt: 1797850000000
  }
  return {
    vocabulary: {
      version: 3,
      words: [{ id: 'word-z', japanese: '余韻', furigana: '[よ][いん]', meaning: 'Lingering impression', partOfSpeech: 'Noun', course: 'Japanese II', lesson: 'Lesson 6', createdAt: 100, updatedAt: 200 }],
      cards: [
        { ...base, id: 'card-z', direction: 'english-recall',
          scheduling: { schedulerId: 'sm2', schedulerVersion: 1, stage: 'review', learningStep: null, recoveryDays: null, reviewCount: 2, lapses: 0, isLeech: false },
          history: [
            { id: 'review-z', timestamp: 1797854400000, rating: 'good', mode: 'scheduled', intervalBefore: 1440, intervalAfter: 4320, stageBefore: 'review', stageAfter: 'review', schedulerId: 'sm2', schedulerVersion: 1 },
            { id: 'review-a', timestamp: 1797854400000, rating: 'hard', mode: 'extra', intervalBefore: 4320, intervalAfter: 4320 }
          ] },
        { ...base, id: 'card-a', direction: 'japanese-recall', dueAt: 0, interval: 0, repetitions: 0, totalReviews: 0, correctReviews: 0, consecutiveCorrect: 0, lastReviewedAt: null, lastRating: null, history: [] }
      ],
      dailyLimits: { newCards: 10, reviewCards: null },
      reviewDays: { '2026-12-21': { newCards: 0, reviewCards: 1 }, '2026-12-20': { newCards: 1, reviewCards: 0 } }
    },
    folders: {
      version: 3,
      folders: [{ id: 'folder-z', name: 'Custom', parentId: 'root:custom', createdAt: 1, updatedAt: 2 },
        { id: 'folder-a', name: 'Nested', parentId: 'folder-z', createdAt: 3, updatedAt: 4 }],
      memberships: [{ wordId: 'word-z', folderId: 'folder-z' }, { wordId: 'word-z', folderId: 'folder-a' }]
    }
  }
}

export async function fixtureBackup(vocabulary: unknown, folders: unknown) {
  const values = new Map<string,string>()
  if (vocabulary !== null) values.set(VOCABULARY_BACKUP_KEYS[0], JSON.stringify(vocabulary, null, 2))
  if (folders !== null) values.set(VOCABULARY_BACKUP_KEYS[1], JSON.stringify(folders, null, 2))
  const storage = { getItem: (key: string) => values.get(key) ?? null }
  return { backup: await exportVocabularyLegacyBackup(storage, 1797854400000), values, storage }
}
