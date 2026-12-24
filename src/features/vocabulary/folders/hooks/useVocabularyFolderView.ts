import { useMemo, useState } from 'react'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { createSessionFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { vocabularyExpansionStorage } from '../storage/folderExpansionStorage'
import { buildVocabularyFolderNodes } from '../utils/vocabularyFolderMembership'

/** One view state per mounted Vocabulary page, not per Library/Practice/Review panel. */
export function useVocabularyFolderView() {
  const { snapshot } = useVocabularyRepository()
  const nodes = useMemo(() => buildVocabularyFolderNodes(snapshot.folders.folders), [snapshot.folders.folders])
  const selection = useFolderSelection(nodes)
  const [expansionStorage] = useState(() => createSessionFolderExpansionStorage(vocabularyExpansionStorage))
  return { selection, expansionStorage }
}

export type VocabularyFolderView = ReturnType<typeof useVocabularyFolderView>
