import type { VocabularyCard } from '../../types/vocab'
import { isCardFlagged, isCardSuspended } from '../../../../shared/study/metadata/cardMetadata'

export function formatProgressInterval(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return 'Unavailable'
  if (minutes === 0) return 'Not yet scheduled'
  const [value, unit] = minutes >= 1440 ? [minutes / 1440, 'day'] as const : minutes >= 60 ? [minutes / 60, 'hour'] as const : [minutes, 'minute'] as const
  const rounded = Number(value.toFixed(2))
  return `${rounded} ${unit}${rounded === 1 ? '' : 's'}`
}
export function formatStudyDateAdded(timestamp: number): string {
  return Number.isFinite(timestamp) && !Number.isNaN(new Date(timestamp).getTime()) ? new Date(timestamp).toLocaleDateString(undefined, { year: '2-digit', month: 'numeric', day: 'numeric' }) : 'Unknown'
}
export function getVocabularyProgressCards(wordId: string, cards: readonly VocabularyCard[]) {
  return cards.filter(card => card.wordId === wordId).sort((a, b) => Number(a.direction === 'english-recall') - Number(b.direction === 'english-recall')).map(card => ({ id: card.id, label: card.direction === 'japanese-recall' ? 'Japanese recall' : 'English recall', interval: formatProgressInterval(card.interval), flagged: isCardFlagged(card), suspended: isCardSuspended(card) }))
}
