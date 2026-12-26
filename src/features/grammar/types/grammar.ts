import type { FormationCategory } from '../data/formationCategories'
import type { JLPTLevel } from '../data/jlptLevels'
export type { FormationCategory, JLPTLevel }

export interface GrammarFormation {
  id: string
  category: FormationCategory
  customCategory?: string
  rule: string
}

export interface GrammarExample {
  id: string
  japanese: string
  english?: string
}

/** User-authored content. Formation and example IDs are stable across edits.
 * Folders, study cards and scheduling are deliberately separate. */
export interface GrammarInput {
  grammar: string
  meaning: string
  formations: GrammarFormation[]
  /** @deprecated Accepted when reading older records; ignored for recall and omitted on new writes. */
  japaneseAnswer?: string
  jlpt?: JLPTLevel
  explanation?: string
  examples: GrammarExample[]
}

export interface GrammarEntry extends GrammarInput {
  id: string
  createdAt: number
  updatedAt: number
}
