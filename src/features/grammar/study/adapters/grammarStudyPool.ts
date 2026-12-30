import { createStructuredStudyPool, getStructuredSelectedEntryIds } from '../../../../shared/study/engine/structuredStudyPool'
import type { StructuredStudySource, StructuredPracticePool } from '../../../../shared/study/engine/structuredStudyPool'
import { GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarCardRecord, GrammarEntryRecord } from '../../storage/grammarRecords'
import { grammarStudyAdapter } from './grammarStudyAdapter'

export type GrammarStudySource = StructuredStudySource<GrammarEntryRecord, GrammarCardRecord>
export type GrammarPracticePool = StructuredPracticePool<GrammarEntryRecord, GrammarCardRecord>
export const getGrammarSelectedEntryIds = getStructuredSelectedEntryIds<GrammarEntryRecord>

const pool = createStructuredStudyPool(grammarStudyAdapter, GRAMMAR_RECALL_DIRECTIONS)
export const buildGrammarPracticePool = pool.buildPracticePool
export const getGrammarPracticePool = pool.getPracticePool
export const createGrammarStudyMemo = pool.createMemo
