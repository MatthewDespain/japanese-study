import { isCardFlagged } from '../../../../shared/study/metadata/cardMetadata'
import { getEligibleCards, effectiveStudySettings } from '../../../../shared/study/engine/eligibility'
import type { StudyMode, StudySettings } from '../../../../shared/study/types/study'
import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../../folders/types/folder'
import type { VocabularyWord, VocabularyCard, CardDirection } from '../../types/vocab'
import { getSelectedFolderWords } from '../../folders/utils/vocabularyFolderMembership'
import { vocabularyPracticeDirections } from './vocabularyStudyPreferences'
import { vocabularyStudyAdapter } from './vocabularyStudyAdapter'

export function getVocabularyStudyPool(options: {
  words: VocabularyWord[]
  cards: readonly VocabularyCard[]
  nodes: FolderNode[]
  memberships: FolderMembership[]
  selectedFolderIds: string[]
  mode: StudyMode
  settings: StudySettings<CardDirection>
  now: number
  flaggedOnly?: boolean
}) {
  const { words, cards, nodes, memberships, selectedFolderIds, mode, settings, now, flaggedOnly } = options
  const effective = effectiveStudySettings(mode, mode === 'practice' ? { ...settings, directions: vocabularyPracticeDirections(settings, flaggedOnly) } : settings)
  const selectedEntryIds = new Set(getSelectedFolderWords(selectedFolderIds, nodes, words, memberships).map(word => word.id))
  return { settings: effective, cards: getEligibleCards({ entries: words,
    cards: flaggedOnly ? cards.filter(isCardFlagged) : cards,
    selectedEntryIds,
    directions: effective.directions, mode, now, adapter: vocabularyStudyAdapter }) }
}
