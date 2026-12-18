import VocabForm from '../../library/components/VocabForm'
import { getVocabularyAssignment } from '../../folders/utils/folderAssignmentUtils'
import { saveVocabularyEntry } from '../../library/utils/saveVocabularyEntry'
import type { VocabularyEntryWrites } from '../../library/utils/saveVocabularyEntry'
import type { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyWord } from '../../types/vocab'

export type StudyEdit = VocabularyEntryWrites['updateWord']

/** Reuse the Library editor and its folder-assignment transaction. */
export default function VocabularyStudyEdit({ word, words, folders, onUpdate, onSaved, onClose }: { word: VocabularyWord; words: VocabularyWord[]; folders: ReturnType<typeof useFolders>; onUpdate: StudyEdit; onSaved: () => void; onClose: () => void }) {
  return <VocabForm word={word} words={words} nodes={folders.nodes} initialAssignment={getVocabularyAssignment(word, folders.nodes, folders.memberships)} onClose={onClose} onSave={(input, assignment) => {
    if (folders.error) return 'Folder storage is unavailable. Reload before editing.'
    const result = saveVocabularyEntry({ input, assignment, existingWord: word, nodes: folders.nodes, memberships: folders.memberships, operations: { addWord: () => false, updateWord: onUpdate, setWordFolders: folders.setWordFolders } })
    if (result.error === null) onSaved()
    return result.error
  }} />
}
