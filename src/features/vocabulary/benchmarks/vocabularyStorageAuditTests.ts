import { createVocabularyFixture, visitVocabularyFixtureCards } from './vocabularyFixture'
import { measureVocabularyStorage } from './vocabularyStorageAudit'
import { DEFAULT_DAILY_LIMITS } from '../../../shared/study/scheduling'
import { dailyBucket, localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { VocabularyCard } from '../types/vocab'

export function runVocabularyStorageAuditTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error('FAIL: ' + label) }
  }
  const options = { size: 100, seed: 42, history: 5 }
  const fixture = createVocabularyFixture(options)
  const cards: VocabularyCard[] = []
  const streamed = visitVocabularyFixtureCards(options, card => cards.push(card))
  check('Stream preserves cards exactly', JSON.stringify(cards) === JSON.stringify(fixture.data.cards))
  check('Stream preserves words and folders exactly', JSON.stringify(streamed.words) === JSON.stringify(fixture.data.words) && JSON.stringify(streamed.folderData) === JSON.stringify(fixture.folderData))
  const measured = measureVocabularyStorage(100, 5, 42, 'uniform')
  const vocab = JSON.stringify(fixture.data), folders = JSON.stringify(fixture.folderData)
  const bytes = (s: string) => new TextEncoder().encode(s).length
  check('Vocabulary UTF-8 exact', measured.vocabulary.utf8Bytes === bytes(vocab))
  check('Vocabulary UTF-16 exact', measured.vocabulary.utf16CodeUnits === vocab.length)
  check('Folder UTF-8 exact', measured.folders.utf8Bytes === bytes(folders))
  check('Folder UTF-16 exact', measured.folders.utf16CodeUnits === folders.length)
  check('Combined UTF-8 exact', measured.total.utf8Bytes === bytes(vocab) + bytes(folders))
  check('Combined UTF-16 estimate exact', measured.total.utf16BytesEstimate === 2 * (vocab.length + folders.length))
  const withoutHistory = JSON.stringify({ ...fixture.data, cards: cards.map(card => ({ ...card, history: [] })) })
  check('History bytes exact', measured.components.reviewHistory.utf8Bytes === bytes(vocab) - bytes(withoutHistory))
  check('History code units exact', measured.components.reviewHistory.utf16CodeUnits === vocab.length - withoutHistory.length)
  const usage: Record<string, DailyUsage> = {}
  for (const card of cards) for (const record of card.history) {
    if (!record.stageBefore || record.mode !== 'scheduled') continue
    const bucket = dailyBucket(record.stageBefore)
    if (bucket) (usage[localReviewDay(record.timestamp)] ??= { newCards: 0, reviewCards: 0 })[bucket]++
  }
  const extended = JSON.stringify({ ...fixture.data, dailyLimits: DEFAULT_DAILY_LIMITS, reviewDays: usage })
  check('Daily metadata UTF-8 exact', measured.totalWithDailyMetadata.utf8Bytes === bytes(extended) + bytes(folders))
  check('Daily metadata UTF-16 exact', measured.totalWithDailyMetadata.utf16CodeUnits === extended.length + folders.length)
  check('Control count exact', measured.historyRecords === 483)
  check('Control matches historical size', measured.total.utf8Bytes === 250025 && measured.total.utf16CodeUnits === 247513)
  const zero = measureVocabularyStorage(10, 0)
  check('Zero history has no record bytes', zero.historyRecords === 0 && zero.components.reviewHistory.utf8Bytes === 0)
  const exact = measureVocabularyStorage(10, 100)
  check('Exact distribution count', exact.historyRecords === 2000 && exact.averageHistory === 100)
  check('History grows storage', exact.total.utf8Bytes > zero.total.utf8Bytes)
  check('Deterministic audit', JSON.stringify(exact) === JSON.stringify(measureVocabularyStorage(10, 100)))
  let rejected = false
  try { measureVocabularyStorage(50000, 100) } catch { rejected = true }
  check('Oversized configuration rejected', rejected)
  const exactCards: VocabularyCard[] = []
  const exactFixture = visitVocabularyFixtureCards({ size: 10, seed: 42, history: 100, historyDistribution: 'exact' }, card => exactCards.push(card))
  const exactJson = JSON.stringify({ version: 3, words: exactFixture.words, cards: exactCards })
  check('Exact-history serialized size matches direct measurement', exact.total.utf8Bytes === bytes(exactJson) + bytes(JSON.stringify(exactFixture.folderData)))
  return { passed, failed }
}
