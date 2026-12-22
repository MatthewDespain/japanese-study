import type { RepositoryMutation } from '../../../../shared/storage/repository/contracts'
import { allocateStablePositions } from '../../../../shared/storage/repository/stableOrder'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { validateCardMetadata } from '../../../../shared/study/metadata/cardMetadata'
import { inspectVocabularyIntegrity } from '../../diagnostics/vocabularyDiagnostics'
import { vocabularySchedulingState } from '../../study/review/vocabularyReview'
import { projectVocabularyCard } from '../migration/vocabularyMigration'
import type { VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import type { VocabularySnapshot } from './vocabularyRepositorySession'
import type { VocabularyRecordCache } from './vocabularyRecordCache'

type Mutation = RepositoryMutation<VocabularyRepositoryRecords>
type OrderedStore = 'entries' | 'cards' | 'folders' | 'folderMemberships'

/** Diff only an affected ordered collection. Existing immutable row references
 * and unchanged positions need no projection or canonical serialization.
 * Stable labels preserve unaffected records across deletions and inserts. */
function orderedChanges<K extends OrderedStore, T>(
  cache: VocabularyRecordCache, store: K, before: readonly T[], after: readonly T[],
  idOf: (row: T) => string, project: (row: T, position: number) => VocabularyRepositoryRecords[K]
): Mutation[] {
  if (before === after) return []
  const previous = new Map(before.map(row => {
    const id=idOf(row), record=cache.get(store,id)
    if(!record)throw new Error('Missing committed ' + store + ' position.')
    return [id,{row,position:record.position}] as const
  }))
  const positions=allocateStablePositions([...previous].map(([id,prior])=>({id,position:prior.position})),after.map(idOf))
  const mutations: Mutation[] = []
  after.forEach((row, index) => {
    const position=positions[index]
    const id = idOf(row), prior = previous.get(id)
    if (prior && prior.row === row) {
      if (prior.position !== position) {
        const committed = cache.get(store, id)
        if (!committed || committed.position !== prior.position) throw new Error('Missing committed ' + store + ' position.')
        mutations.push({ store, kind: 'replace', record: { ...committed, position } } as Mutation)
      }
    } else {
      mutations.push(...cache.upsert(store, project(row, position)))
    }
    previous.delete(id)
  })
  for (const id of previous.keys()) {
    if (!cache.has(store, id)) throw new Error('Missing committed ' + store + ' record.')
    mutations.push({ store, kind: 'delete', id } as Mutation)
  }
  return mutations
}

/** The Library is allowed to change entries/folders/memberships, create new
 * empty recall cards and delete both cards of removed entries. Study state
 * changes use dedicated review commands instead. The existing domain helpers
 * build immutable drafts and perform duplicate/assignment/confirmation checks;
 * this planner validates the final graph, then derives the exact write set.
 * It never materializes the review-history store or walks surviving histories. */
export function planLibraryMutations(cache: VocabularyRecordCache, before: VocabularySnapshot, next: VocabularySnapshot, deletedHistory: ReadonlyMap<string, readonly string[]> = new Map()): Mutation[] {
  const old = before.vocabulary, data = next.vocabulary
  if (data.version !== old.version || next.folders.version !== before.folders.version ||
      data.dailyLimits !== old.dailyLimits || data.reviewDays !== old.reviewDays || data.historySummaryTimeZone !== old.historySummaryTimeZone) {
    throw new Error('Library commands cannot change study settings, daily usage or data versions.')
  }
  // The same structural/reference checks as the former full projection path;
  // integrity inspection treats each card as a row, never traverses history.
  const report = inspectVocabularyIntegrity(data, next.folders)
  if (report.failed) throw new Error('Vocabulary integrity check failed: ' + report.checks.filter(check => check.issues.length).map(check => check.name).join(', '))

  const historyDeletes: Mutation[] = []
  if (old.cards !== data.cards) {
    const oldCards = new Map(old.cards.map(card => [card.id, card]))
    const oldWords = new Set(old.words.map(word => word.id))
    const newWords = new Set(data.words.map(word => word.id))
    for (const card of data.cards) {
      const previous = oldCards.get(card.id)
      if (previous) {
        if (card !== previous) throw new Error('Library commands cannot modify existing flashcard study state.')
        oldCards.delete(card.id)
        continue
      }
      if (oldWords.has(card.wordId) || !Array.isArray(card.history) || card.history.length || card.historySummary ||
          card.totalReviews !== 0 || card.correctReviews !== 0 || card.incorrectReviews !== 0 ||
          card.repetitions !== 0 || card.consecutiveCorrect !== 0 || card.lastReviewedAt !== null || card.lastRating !== null) {
        throw new Error('Library commands can only create unstudied cards for new vocabulary.')
      }
      validateCardMetadata(card)
      if (vocabularySchedulingState(card).stage !== 'new') throw new Error('New vocabulary must have new flashcards.')
    }
    for (const card of oldCards.values()) {
      if (newWords.has(card.wordId)) throw new Error('Library commands cannot remove flashcards from retained vocabulary.')
      // Deferred cards must be read from the pinned repository, never
      // interpreted as empty history. Only removed cards are queried.
      if (card.historySummary) {
        const events = deletedHistory.get(card.id)
        if (!events || events.length !== card.historySummary.count) throw new Error('Missing deferred review history.')
        events.forEach(id => historyDeletes.push({ store: 'reviewHistory', kind: 'delete', id }))
      } else {
        card.history.forEach((event, sequence) => {
          const record = cache.get('reviewHistory', event.id)
          if (!record || record.cardId !== card.id || record.sequence !== sequence) throw new Error('Missing committed review event.')
          historyDeletes.push({ store: 'reviewHistory', kind: 'delete', id: event.id })
        })
      }
    }
  }
  return [
    ...orderedChanges(cache, 'entries', old.words, data.words, w => w.id, (w, position) => ({ ...w, position })),
    ...orderedChanges(cache, 'cards', old.cards, data.cards, c => c.id, projectVocabularyCard),
    ...historyDeletes,
    ...orderedChanges(cache, 'folders', before.folders.folders, next.folders.folders, f => f.id, (f, position) => ({ ...f, position })),
    ...orderedChanges(cache, 'folderMemberships', before.folders.memberships, next.folders.memberships,
      m => membershipRecordId(m.wordId, m.folderId),
      (m, position) => ({ id: membershipRecordId(m.wordId, m.folderId), entryId: m.wordId, folderId: m.folderId, position }))
  ]
}
