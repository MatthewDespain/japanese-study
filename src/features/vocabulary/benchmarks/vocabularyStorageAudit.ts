import { DEFAULT_DAILY_LIMITS } from '../../../shared/study/scheduling'
import { dailyBucket, localReviewDay } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import type { DailyUsage } from '../../../shared/study/scheduling/eligibility/dailyLimits'
import { visitVocabularyFixtureCards } from './vocabularyFixture'

interface Size { utf8Bytes: number; utf16CodeUnits: number }
const encoder = new TextEncoder()
const empty = (): Size => ({ utf8Bytes: 0, utf16CodeUnits: 0 })
const measure = (text: string): Size => ({ utf8Bytes: encoder.encode(text).length, utf16CodeUnits: text.length })
function add(target: Size, value: Size) {
  target.utf8Bytes += value.utf8Bytes
  target.utf16CodeUnits += value.utf16CodeUnits
}
function subtract(a: Size, b: Size): Size {
  return { utf8Bytes: a.utf8Bytes - b.utf8Bytes, utf16CodeUnits: a.utf16CodeUnits - b.utf16CodeUnits }
}
function sum(values: Size[]): Size {
  const result = empty()
  for (const value of values) add(result, value)
  return result
}
const reportSize = (value: Size) => ({ ...value, utf16BytesEstimate: value.utf16CodeUnits * 2 })

/** Exact compact JSON value sizes, without retaining all review records or touching storage. */
export function measureVocabularyStorage(size: number, history: number, seed = 42, historyDistribution: 'uniform' | 'exact' = 'exact') {
  const cardMetadata = empty(), reviewHistory = empty()
  const reviewDays: Record<string, DailyUsage> = {}
  let cards = 0, historyRecords = 0
  const { words, folderData } = visitVocabularyFixtureCards({ size, history, seed, historyDistribution }, card => {
    // Include history property and empty array brackets in metadata; record contents and commas in history.
    const metadata = measure(JSON.stringify({ ...card, history: [] }))
    if (cards++) add(cardMetadata, measure(','))
    add(cardMetadata, metadata)
    add(reviewHistory, subtract(measure(JSON.stringify(card)), metadata))
    historyRecords += card.history.length
    for (const record of card.history) {
      if (!record.stageBefore || record.mode !== 'scheduled') continue
      const bucket = dailyBucket(record.stageBefore)
      if (!bucket) continue
      const day = localReviewDay(record.timestamp)
      const usage = reviewDays[day] ??= { newCards: 0, reviewCards: 0 }
      usage[bucket]++
    }
  })
  const components = {
    words: measure(JSON.stringify(words).slice(1, -1)),
    cardMetadata,
    reviewHistory,
    vocabularyEnvelope: measure('{"version":3,"words":[],"cards":[]}'),
    folders: measure(JSON.stringify(folderData.folders).slice(1, -1)),
    memberships: measure(JSON.stringify(folderData.memberships).slice(1, -1)),
    folderEnvelope: measure('{"version":3,"folders":[],"memberships":[]}'),
    // Existing fixtures omit these optional fields; model the extra bytes separately.
    dailyLimits: measure(',' + JSON.stringify({ dailyLimits: DEFAULT_DAILY_LIMITS }).slice(1, -1)),
    reviewDays: measure(',' + JSON.stringify({ reviewDays }).slice(1, -1)),
  }
  const { dailyLimits, reviewDays: dailyUsage, ...base } = components
  const vocabulary = sum([base.words, cardMetadata, reviewHistory, base.vocabularyEnvelope])
  const folders = sum([base.folders, base.memberships, base.folderEnvelope])
  const total = sum([vocabulary, folders])
  return {
    size, cards, history, historyDistribution, historyRecords, averageHistory: historyRecords / cards,
    modeledReviewDays: Object.keys(reviewDays).length,
    components: Object.fromEntries(Object.entries(components).map(([key, value]) => [key, reportSize(value)])),
    vocabulary: reportSize(vocabulary), folders: reportSize(folders), total: reportSize(total),
    totalWithDailyMetadata: reportSize(sum([total, dailyLimits, dailyUsage])),
  }
}
