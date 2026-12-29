import type { JLPTLevel } from '../../../shared/data/jlptLevels'
export type { JLPTLevel }

/** Normalized user-authored content. Readings are ordered, unique kana strings.
 * Reference data, memberships, cards and scheduling are separate concerns. */
export interface KanjiInput {
  character: string
  meaning: string
  notes?: string
  onyomi: string[]
  kunyomi: string[]
  jlpt?: JLPTLevel
}

export interface KanjiEntry extends KanjiInput {
  id: string
  createdAt: number
  updatedAt: number
}
