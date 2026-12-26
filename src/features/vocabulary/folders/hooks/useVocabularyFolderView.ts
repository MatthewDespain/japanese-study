import { useMemo } from 'react'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { sharedFolderSelection, sharedFolderExpansion } from '../../../../shared/folders/sharedFolderViewState'
import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { buildVocabularyFolderNodes } from '../utils/vocabularyFolderMembership'

/** The common hierarchy view survives route and Library/Practice/Review changes. */
export function useVocabularyFolderView() {
  const { snapshot } = useVocabularyRepository()
  const nodes = useMemo(() => buildVocabularyFolderNodes(snapshot.folders.folders), [snapshot.folders.folders])
  const selection = useFolderSelection(nodes, sharedFolderSelection)
  return { selection, expansionStorage: sharedFolderExpansion }
}

export type VocabularyFolderView = ReturnType<typeof useVocabularyFolderView>
