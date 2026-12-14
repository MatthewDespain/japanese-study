import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../../folders/types/folder'
import type { VocabularyFolderAssignment } from '../../folders/types/folderAssignment'
import { applyFolderAssignment, getVocabularyAssignment, normalizeAssignment } from '../../folders/utils/folderAssignmentUtils'
import type { VocabularyInput, VocabularyWord } from '../../types/vocab'

export interface VocabularyEntryWrites {
  addWord: (input: VocabularyInput, id: string) => boolean
  updateWord: (id: string, input: VocabularyInput) => boolean
  setWordFolders: (id: string, folderIds: string[]) => boolean
}

interface SaveOptions {
  input: VocabularyInput
  assignment: VocabularyFolderAssignment
  existingWord?: VocabularyWord
  nodes: FolderNode[]
  memberships: FolderMembership[]
  operations: VocabularyEntryWrites
}

function sameMemberships(previous: string[], next: string[]) {
  return previous.length === next.length && previous.every(id => next.includes(id))
}

export function saveVocabularyEntry({ input, assignment, existingWord, nodes, memberships, operations }: SaveOptions) {
  const nextAssignment = normalizeAssignment(assignment, nodes)
  const previousAssignment = existingWord && getVocabularyAssignment(existingWord, nodes, memberships)
  const assignmentsChanged = Boolean(previousAssignment && (
    previousAssignment.academicFolderId !== nextAssignment.academicFolderId ||
    !sameMemberships(previousAssignment.customFolderIds, nextAssignment.customFolderIds)
  ))
  const finalInput = applyFolderAssignment(input, nextAssignment, nodes)
  const wordId = existingWord?.id ?? crypto.randomUUID()
  const previousCustomIds = memberships.filter(membership => membership.wordId === wordId).map(membership => membership.folderId)
  const nextCustomIds = nextAssignment.customFolderIds
  const membershipsChanged = !sameMemberships(previousCustomIds, nextCustomIds)

  // Save memberships first so a failed entry write can restore the previous assignments.
  if (membershipsChanged && !operations.setWordFolders(wordId, nextCustomIds)) {
    return { error: 'Unable to save folder assignments. No vocabulary changes were saved.', assignmentsChanged: false }
  }

  const saved = existingWord ? operations.updateWord(wordId, finalInput) : operations.addWord(finalInput, wordId)
  if (saved) return { error: null, assignmentsChanged }

  if (membershipsChanged && !operations.setWordFolders(wordId, previousCustomIds)) {
    return {
      error: 'Vocabulary could not be saved, and the previous folder assignments could not be restored. Folder assignments may have changed. Check browser storage before retrying.',
      assignmentsChanged: false
    }
  }
  return {
    error: 'Unable to save vocabulary. Previous folder assignments were preserved.',
    assignmentsChanged: false
  }
}
