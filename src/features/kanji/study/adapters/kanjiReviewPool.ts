import { createStructuredReviewPool } from '../../../../shared/study/engine/structuredReviewPool'
import { KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import type { KanjiEntryRecord, KanjiCardRecord } from '../../storage/kanjiRecords'

const pool = createStructuredReviewPool<KanjiEntryRecord, KanjiCardRecord>(KANJI_RECALL_DIRECTIONS, 'Kanji')
export const getKanjiReviewPool = pool.getReviewPool
export const createKanjiReviewPoolCache = pool.createReviewPoolCache
