import { orderByPosition } from '../../../../shared/storage/repository/stableOrder'
import { captureLegacyBackup, verifyLegacyBackup } from '../../../../shared/storage/migration/legacyBackup'
import type { LegacyBackup } from '../../../../shared/storage/migration/legacyBackup'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { encodeReviewHistory } from '../../../../shared/storage/repository/indexeddb/reviewCodec'
import type { RepositoryRecords, StudyCardRecord, StudySettingsRecord, ReviewHistoryRecord, RepositoryStore } from '../../../../shared/storage/repository/contracts'
import { membershipRecordId } from '../../../../shared/storage/repository/validation'
import { validateDailyLimits } from '../../../../shared/study/scheduling/eligibility/dailyLimits'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { inspectVocabularyIntegrity } from '../../diagnostics/vocabularyDiagnostics'
import { VOCABULARY_FOLDER_STORAGE_KEY, createEmptyFolderData, migrateFolderData } from '../../folders/storage/folderStorage'
import { LEGACY_VOCABULARY_ROOT_ID } from '../../folders/types/folder'
import type { FolderData } from '../../folders/types/folder'
import { vocabularySchedulingState } from '../../study/review/vocabularyReview'
import type { VocabularyCard, VocabularyData, VocabularyWord } from '../../types/vocab'
import { VOCABULARY_STORAGE_KEY, createEmptyVocabulary, decodeVocabulary } from '../vocabStorage'

export const VOCABULARY_BACKUP_KEYS = [VOCABULARY_STORAGE_KEY, VOCABULARY_FOLDER_STORAGE_KEY] as const
export type VocabularyEntryRecord = VocabularyWord & { position: number }
export type VocabularyStudyCardRecord = Omit<VocabularyCard, 'wordId' | 'history' | 'historySummary'> & StudyCardRecord
export interface VocabularyRepositoryRecords extends RepositoryRecords<VocabularyEntryRecord, VocabularyStudyCardRecord> {
  settings: StudySettingsRecord & { reviewDaysPresent: boolean }
}
export type VocabularyMigrationRecords = { [K in RepositoryStore]: VocabularyRepositoryRecords[K][] }
export interface VocabularyMigrationPlan {
  readonly sourceDigest: string
  readonly records: VocabularyMigrationRecords
  readonly counts: Record<RepositoryStore, number>
  readonly normalizations: readonly string[]
}

type Row = Record<string, unknown>
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const id = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const ratings = ['again','hard','good','easy']
function fail(message: string): never { throw new Error(message) }
function row(value: unknown, label: string): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Invalid ' + label)
  return value as Row
}
function fields(r: Row, allowed: readonly string[], label: string) {
  const unknown = Object.keys(r).find(key => !allowed.includes(key))
  if (unknown !== undefined) fail(label + ': unknown field ' + unknown)
}
function array(value: unknown, label: string): Row[] {
  if (!Array.isArray(value)) fail('Invalid ' + label + ' array')
  return value.map((item, i) => row(item, label + '[' + i + ']'))
}
function omit<T extends object, K extends keyof T>(record: T, ...keys: K[]): Omit<T,K> {
  const copy = { ...record }
  for (const key of keys) Reflect.deleteProperty(copy, key)
  return copy
}
function timestamps(r: Row, label: string) {
  if (!integer(r.createdAt) || !integer(r.updatedAt)) fail(label + ': invalid timestamps')
}
export function exportVocabularyLegacyBackup(storage: Pick<Storage,'getItem'>, createdAt = Date.now()): Promise<LegacyBackup> {
  return captureLegacyBackup(storage, 'vocabulary', VOCABULARY_BACKUP_KEYS, createdAt)
}

function parseSource(raw: string | null, empty: () => object, label: string): Row {
  return row(raw === null ? empty() : JSON.parse(raw), label)
}

/** Prepare from verified portable data only. Existing normalization is allowed
 * for known legacy fields; repairs that lose membership or alter topology fail. */
export async function prepareVocabularyMigration(input: unknown): Promise<VocabularyMigrationPlan> {
  const backup = await verifyLegacyBackup(input, 'vocabulary', VOCABULARY_BACKUP_KEYS)
  const raw = parseSource(backup.values[0].raw, createEmptyVocabulary, 'vocabulary')
  const folderRaw = parseSource(backup.values[1].raw, createEmptyFolderData, 'folders')
  fields(raw, ['version','words','cards','dailyLimits','reviewDays'], 'Vocabulary')
  fields(folderRaw, ['version','folders','memberships'], 'Folders')
  const rawWords = array(raw.words, 'words'), rawCards = array(raw.cards, 'cards')
  const rawFolders = array(folderRaw.folders, 'folders'), rawMemberships = array(folderRaw.memberships, 'memberships')
  const notes: string[] = []
  for (const [i, w] of rawWords.entries()) {
    const label = 'Word ' + (i + 1)
    fields(w, ['id','japanese','furigana','meaning','notes','partOfSpeech','course','lesson','unit','chapter','createdAt','updatedAt'], label)
    if ((w.notes !== undefined && typeof w.notes !== 'string') || !id(w.id) || !id(w.japanese) || !id(w.meaning) || typeof w.course !== 'string' ||
        ['furigana','partOfSpeech','lesson'].some(key => w[key] !== undefined && w[key] !== null && typeof w[key] !== 'string')) fail(label + ': invalid fields')
    timestamps(w, label)
    if ('unit' in w || 'chapter' in w) notes.push(label + ': obsolete unit/chapter fields retained only in original backup')
  }
  const seenHistory = new Set<string>()
  const history: ReviewHistoryRecord[] = []
  for (const [i, r] of rawCards.entries()) {
    const label = 'Card ' + (i + 1)
    fields(r, ['id','wordId','direction','dueAt','interval','repetitions','easeFactor','scheduling','totalReviews','correctReviews','incorrectReviews','consecutiveCorrect','lastReviewedAt','lastRating','history','flagged','suspended','lastResetAt'], label)
    if (!id(r.id) || !id(r.wordId) || !(r.lastReviewedAt === null || integer(r.lastReviewedAt)) ||
        !(r.lastRating === null || typeof r.lastRating === 'string' && ratings.includes(r.lastRating))) fail(label + ': invalid review metadata')
    if (r.scheduling !== undefined) {
      fields(row(r.scheduling, label + ' scheduler'), ['schedulerId','schedulerVersion','stage','learningStep','recoveryDays','reviewCount','lapses','isLeech'], label + ' scheduler')
    }
    for (const [sequence, event] of array(r.history, label + ' history').entries()) {
      fields(event, ['id','timestamp','rating','mode','intervalBefore','intervalAfter','stageBefore','stageAfter','schedulerId','schedulerVersion'], label + ' history')
      const record = { ...event, cardId: r.id, sequence } as unknown as ReviewHistoryRecord
      encodeReviewHistory(record) // validates every field without materializing optional legacy fields
      if (seenHistory.has(record.id)) fail('Duplicate review ID: ' + record.id)
      seenHistory.add(record.id)
      history.push(record)
    }
    // Existing scheduler validates card invariants; never replace its stored state.
    vocabularySchedulingState(r as unknown as VocabularyCard)
  }
  for (const [i, f] of rawFolders.entries()) {
    const label = 'Folder ' + (i + 1)
    fields(f, ['id','name','parentId','createdAt','updatedAt'], label)
    if (!id(f.id) || !id(f.name) || !(f.parentId === null || id(f.parentId))) fail(label + ': invalid fields')
    timestamps(f, label)
  }
  rawMemberships.forEach((m, i) => {
    fields(m, ['wordId','folderId'], 'Membership ' + (i + 1))
    if (!id(m.wordId) || !id(m.folderId)) fail('Invalid membership')
  })
  const vocabulary = backup.values[0].raw === null ? createEmptyVocabulary() : decodeVocabulary(backup.values[0].raw)
  const folders = backup.values[1].raw === null ? createEmptyFolderData() : migrateFolderData(folderRaw as unknown as FolderData)
  if (raw.version !== vocabulary.version) notes.push('Vocabulary schema ' + raw.version + ' normalized to ' + vocabulary.version)
  if (folderRaw.version !== folders.version) notes.push('Folder schema ' + folderRaw.version + ' normalized to ' + folders.version)
  vocabulary.words.forEach((w, i) => {
    const old = rawWords[i]
    for (const field of ['furigana','partOfSpeech','lesson'] as const) {
      if (old[field] === w[field]) continue
      if (field === 'lesson' && typeof old.lesson === 'string' && old.lesson.trim()) fail('Invalid academic assignment: ' + w.id)
      notes.push('Word ' + (i + 1) + ': ' + field + ' normalized')
    }
  })
  if (folders.memberships.length !== rawMemberships.length ||
      folders.memberships.some((m, i) => canonicalJson(m) !== canonicalJson(rawMemberships[i]))) fail('Folder normalization would discard memberships; repair legacy source first.')
  folders.folders.forEach((f, i) => {
    const old = rawFolders[i]
    if (f.parentId === old.parentId) return
    if ((old.parentId === null || old.parentId === LEGACY_VOCABULARY_ROOT_ID) && f.parentId === CUSTOM_CONTENT_FOLDER_ID) notes.push('Folder ' + (i + 1) + ': legacy root normalized')
    else fail('Folder normalization would repair an orphan or cycle: ' + f.id)
  })
  const integrity = inspectVocabularyIntegrity(vocabulary, folders)
  if (integrity.failed) fail('Legacy integrity errors: ' + integrity.checks.filter(c => c.issues.length).map(c => c.name + ': ' + c.issues.slice(0,5).join(', ')).join('; '))
  if (raw.dailyLimits !== undefined) {
    fields(row(raw.dailyLimits, 'daily limits'), ['newCards','reviewCards'], 'Daily limits')
    validateDailyLimits(vocabulary.dailyLimits!)
  }
  const days = raw.reviewDays === undefined ? {} : row(raw.reviewDays, 'review days')
  const dailyUsage = Object.entries(days).map(([day, data]) => {
    const usage = row(data, 'daily usage')
    fields(usage, ['newCards','reviewCards'], 'Daily usage')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !integer(usage.newCards) || !integer(usage.reviewCards)) fail('Invalid daily usage: ' + day)
    return { id: day, newCards: usage.newCards, reviewCards: usage.reviewCards }
  })
  const records = projectVocabularyRecords(vocabulary, folders)
  // Raw history and usage were independently validated above.
  if (canonicalJson(records.reviewHistory) !== canonicalJson(history) || canonicalJson(records.dailyUsage) !== canonicalJson(dailyUsage)) fail('Raw review records changed during normalization.')
  const projection = reconstructLegacyVocabulary(records)
  if (canonicalJson(projection.vocabulary) !== canonicalJson(vocabulary) || canonicalJson(projection.folders) !== canonicalJson(folders)) fail('Migration conversion did not preserve normalized legacy data.')
  const counts = Object.fromEntries(Object.entries(records).map(([key, values]) => [key, values.length])) as VocabularyMigrationPlan['counts']
  return { sourceDigest: backup.sha256, records, counts, normalizations: notes }
}

/** One record projection shared by migration and targeted review transactions. */
export function projectVocabularyCard(card: VocabularyCard, position: number): VocabularyStudyCardRecord {
  return { ...omit(card, 'wordId', 'history', 'historySummary'), entryId: card.wordId, position }
}

/** Plain domain projection, shared by migration and live repository commands. */
export function projectVocabularyRecords(vocabulary: VocabularyData, folders: FolderData): VocabularyMigrationRecords {
  if (vocabulary.historySummaryTimeZone !== undefined || vocabulary.cards.some(card => card.historySummary)) throw new Error('Complete history is required for a portable projection.')
  return {
    entries: vocabulary.words.map((w, position) => ({ ...w, position })),
    cards: vocabulary.cards.map(projectVocabularyCard),
    reviewHistory: vocabulary.cards.flatMap(card => card.history.map((event, sequence) => ({ ...event, cardId: card.id, sequence }))),
    folders: folders.folders.map((f, position) => ({ ...f, position })),
    folderMemberships: folders.memberships.map(({ wordId, folderId }, position) => ({ id: membershipRecordId(wordId, folderId), entryId: wordId, folderId, position })),
    dailyUsage: Object.entries(vocabulary.reviewDays ?? {}).map(([id, usage]) => ({ id, ...usage })),
    settings: [{ id: 'study', reviewDaysPresent: vocabulary.reviewDays !== undefined, ...(vocabulary.dailyLimits !== undefined ? { dailyLimits: vocabulary.dailyLimits } : {}) }]
  }
}

/** Reconstruct normalized legacy projection for parity tests and later adapters.
 * A missing scheduler state remains missing; its inference still needs history. */
export function reconstructLegacyVocabulary(records: VocabularyMigrationRecords): { vocabulary: VocabularyData; folders: FolderData } {
  const ordered = orderByPosition
  const events = new Map<string, ReviewHistoryRecord[]>()
  for (const event of records.reviewHistory) {
    const list = events.get(event.cardId) ?? []
    list.push(event); events.set(event.cardId, list)
  }
  const settings = records.settings[0]
  return {
    vocabulary: {
      version: 3,
      words: ordered(records.entries).map(word => omit(word, 'position')),
      cards: ordered(records.cards).map(card => ({
        ...omit(card, 'position', 'entryId'), wordId: card.entryId, history: (events.get(card.id) ?? []).sort((a,b) => a.sequence-b.sequence)
          .map(event => omit(event, 'cardId', 'sequence'))
      })),
      ...(settings?.dailyLimits !== undefined ? { dailyLimits: settings.dailyLimits } : {}),
      ...(settings?.reviewDaysPresent || records.dailyUsage.length ? { reviewDays: Object.fromEntries(records.dailyUsage.map(({ id, ...usage }) => [id, usage])) } : {})
    },
    folders: {
      version: 3,
      folders: ordered(records.folders).map(folder => omit(folder, 'position')),
      memberships: ordered(records.folderMemberships).map(({ entryId, folderId }) => ({ wordId: entryId, folderId }))
    }
  }
}
