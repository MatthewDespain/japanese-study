import { createStructuredStudyPool, getStructuredSelectedEntryIds } from '../../../../shared/study/engine/structuredStudyPool'
import type { StructuredStudySource, StructuredPracticePool } from '../../../../shared/study/engine/structuredStudyPool'
import { KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import type { KanjiCardRecord, KanjiEntryRecord } from '../../storage/kanjiRecords'
import { kanjiStudyAdapter } from './kanjiStudyAdapter'

export type KanjiStudySource = StructuredStudySource<KanjiEntryRecord, KanjiCardRecord>
export type KanjiPracticePool = StructuredPracticePool<KanjiEntryRecord, KanjiCardRecord>
export const getKanjiSelectedEntryIds = getStructuredSelectedEntryIds<KanjiEntryRecord>

const pool = createStructuredStudyPool(kanjiStudyAdapter, KANJI_RECALL_DIRECTIONS)
export const buildKanjiPracticePool = pool.buildPracticePool
export const getKanjiPracticePool = pool.getPracticePool
export const createKanjiStudyMemo = pool.createMemo
