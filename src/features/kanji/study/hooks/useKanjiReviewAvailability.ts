import type { KanjiSnapshot, useKanjiLibrary } from '../../library/hooks/useKanjiLibrary'
import { structuredReviewDayKey, resolveStructuredReviewAvailability, useStructuredReviewAvailability } from '../../../../shared/study/hooks/useStructuredReviewAvailability'
import type { StructuredReviewAvailability, StructuredDayRead } from '../../../../shared/study/hooks/useStructuredReviewAvailability'
import { createKanjiReviewPoolCache } from '../adapters/kanjiReviewPool'
import type { getKanjiReviewPool } from '../adapters/kanjiReviewPool'

type ReadDay=ReturnType<typeof useKanjiLibrary>['readReviewDay']
export type KanjiReviewAvailability=StructuredReviewAvailability<ReturnType<typeof getKanjiReviewPool>>
export type DayRead=StructuredDayRead<KanjiSnapshot>
export const kanjiReviewDayKey=structuredReviewDayKey
export function resolveKanjiReviewAvailability(snapshot:KanjiSnapshot|undefined,selection:readonly string[],now:number,key:string|null,read:DayRead|null,blocked:boolean,cache:ReturnType<typeof createKanjiReviewPoolCache>):KanjiReviewAvailability {
  return resolveStructuredReviewAvailability(snapshot,selection,now,key,read,blocked,cache,'Kanji')
}
export function useKanjiReviewAvailability(snapshot:KanjiSnapshot|undefined,selection:readonly string[],readDay:ReadDay,blocked:boolean,pending:boolean):KanjiReviewAvailability {
  return useStructuredReviewAvailability(snapshot,selection,readDay,blocked,pending,'kanjiRevision','Kanji',createKanjiReviewPoolCache)
}
