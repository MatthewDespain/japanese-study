import { createStructuredReviewPool } from '../../../../shared/study/engine/structuredReviewPool'
import { GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import type { GrammarEntryRecord, GrammarCardRecord } from '../../storage/grammarRecords'

const pool = createStructuredReviewPool<GrammarEntryRecord, GrammarCardRecord>(GRAMMAR_RECALL_DIRECTIONS, 'Grammar')
export const getGrammarReviewPool = pool.getReviewPool
export const createGrammarReviewPoolCache = pool.createReviewPoolCache
