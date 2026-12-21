import { useVocabularyRepository } from '../../storage/live/useVocabularyRepository'
import { useState } from 'react'
import type { FolderNotice } from '../../../../shared/folders/useFolderNotice'
import type { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyFolderAssignment } from '../../folders/types/folderAssignment'
import { getDefaultAssignment, getVocabularyAssignment } from '../../folders/utils/folderAssignmentUtils'
import type { ImportValidationResult } from '../../import/types/vocabImport'
import { executeBulkImport } from '../../import/utils/vocabImportBatch'
import type { BulkImportOperations } from '../../import/utils/vocabImportBatch'
import type { VocabularyInput, VocabularyWord } from '../../types/vocab'
import { saveVocabularyEntry } from '../utils/saveVocabularyEntry'
import type { VocabularyEntryWrites } from '../utils/saveVocabularyEntry'

type EntryFolders = Pick<ReturnType<typeof useFolders>,
  'nodes' | 'memberships' | 'setWordFolders' | 'assignImportedWords' | 'removeImportedWordMemberships'>

interface EntryDialogOptions {
  words: VocabularyWord[]
  folders: EntryFolders
  currentFolderId: string | null
  addWord: VocabularyEntryWrites['addWord']
  addWords: BulkImportOperations['addWords']
  updateWord: VocabularyEntryWrites['updateWord']
  onNotice: (notice: FolderNotice) => void
}

type EntryForm = { mode: 'add' } | { mode: 'edit'; word: VocabularyWord }

export function useVocabularyEntryDialogs({
  words, folders, currentFolderId, addWord, addWords, updateWord, onNotice
}: EntryDialogOptions) {
  const { session } = useVocabularyRepository()
  const [form, setForm] = useState<EntryForm | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const existingWord = form?.mode === 'edit' ? form.word : undefined
  const { nodes, memberships } = folders

  async function save(input: VocabularyInput, assignment: VocabularyFolderAssignment) {
    try {
      const result = await session.run(() => saveVocabularyEntry({
        input, assignment, existingWord, nodes, memberships,
        operations: { addWord, updateWord, setWordFolders: folders.setWordFolders }
      }), result => result.error === null)
      if (result.error === null && result.assignmentsChanged) {
        onNotice({ text: 'Updated folder assignments for 1 word(s).', error: false })
      }
      return result.error
    } catch { return 'Unable to confirm vocabulary save. Reload and inspect storage before retrying.' }
  }

  async function importWords(result: ImportValidationResult, assignment: VocabularyFolderAssignment) {
    return session.run(() => executeBulkImport({
      result, assignment, nodes, existingWords: words,
      operations: {
        addWords,
        assignImportedWords: folders.assignImportedWords,
        removeImportedWordMemberships: folders.removeImportedWordMemberships
      }
    }), result => result.success)
  }

  return {
    add: () => setForm({ mode: 'add' }),
    edit: (word: VocabularyWord) => setForm({ mode: 'edit', word }),
    openImport: () => setImportOpen(true),
    form: form ? {
      word: existingWord,
      words,
      nodes,
      initialAssignment: existingWord
        ? getVocabularyAssignment(existingWord, nodes, memberships)
        : getDefaultAssignment(currentFolderId, nodes),
      onSave: save,
      onClose: () => setForm(null)
    } : null,
    importDialog: importOpen ? {
      words,
      nodes,
      initialAssignment: getDefaultAssignment(currentFolderId, nodes),
      onImport: importWords,
      onClose: () => setImportOpen(false)
    } : null
  }
}
