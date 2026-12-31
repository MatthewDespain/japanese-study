import type { GrammarSnapshot, useGrammarLibrary } from '../../library/hooks/useGrammarLibrary'
import { structuredReviewDayKey, resolveStructuredReviewAvailability, useStructuredReviewAvailability } from '../../../../shared/study/hooks/useStructuredReviewAvailability'
import type { StructuredReviewAvailability, StructuredDayRead } from '../../../../shared/study/hooks/useStructuredReviewAvailability'
import { createGrammarReviewPoolCache } from '../adapters/grammarReviewPool'
import type { getGrammarReviewPool } from '../adapters/grammarReviewPool'

type ReadDay=ReturnType<typeof useGrammarLibrary>['readReviewDay']
export type GrammarReviewAvailability=StructuredReviewAvailability<ReturnType<typeof getGrammarReviewPool>>
export type DayRead=StructuredDayRead<GrammarSnapshot>
export const grammarReviewDayKey=structuredReviewDayKey
export function resolveGrammarReviewAvailability(snapshot:GrammarSnapshot|undefined,selection:readonly string[],now:number,key:string|null,read:DayRead|null,blocked:boolean,cache:ReturnType<typeof createGrammarReviewPoolCache>):GrammarReviewAvailability {
  return resolveStructuredReviewAvailability(snapshot,selection,now,key,read,blocked,cache,'Grammar')
}
export function useGrammarReviewAvailability(snapshot:GrammarSnapshot|undefined,selection:readonly string[],readDay:ReadDay,blocked:boolean,pending:boolean):GrammarReviewAvailability {
  return useStructuredReviewAvailability(snapshot,selection,readDay,blocked,pending,'grammarRevision','Grammar',createGrammarReviewPoolCache)
}
