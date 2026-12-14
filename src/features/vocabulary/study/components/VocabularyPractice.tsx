import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { createFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { ROOT_FOLDER_IDS } from '../../../../shared/folders/types'
import FuriganaText from '../../../../shared/japanese/FuriganaText'
import { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyWord, VocabularyCard, CardDirection } from '../../types/vocab'
import type { StudySettings } from '../../../../shared/study/types/study'
import { getVocabularyStudyPool } from '../adapters/vocabularyStudyPool'

const expansionStorage = createFolderExpansionStorage({
  key: 'japanese-study-vocabulary-practice-expansion-v1', defaultIds: ROOT_FOLDER_IDS
})
const settings: StudySettings<CardDirection> = { format: 'flashcards', directions: ['english-recall'], shuffle: false }

export default function VocabularyPractice({ words, cards }: { words: VocabularyWord[]; cards: VocabularyCard[] }) {
  const folders = useFolders()
  const selection = useFolderSelection(folders.nodes)
  const pool = getVocabularyStudyPool({ words, cards, nodes: folders.nodes, memberships: folders.memberships,
    selectedFolderIds: folders.error ? [] : selection.selectedIds, mode: 'practice', settings, now: 0 }).cards
  const controller = useStudySession(pool.map(card => card.id))
  const card = pool.find(item => item.id === controller.session.currentId)
  const word = card && words.find(item => item.id === card.wordId)
  const content = word && card ? {
    questionLabel: 'What is the English meaning?',
    prompt: <span className="study-japanese"><FuriganaText japanese={word.japanese} furigana={word.furigana} showFurigana={false} /></span>,
    answer: <><span className="study-answer-main">{word.meaning}</span><span className="study-answer-japanese"><FuriganaText japanese={word.japanese} furigana={word.furigana} /></span><span className="study-card-label">{[word.partOfSpeech, word.course, word.lesson].filter(Boolean).join(' · ')}</span></>
  } : null
  return (
    <section className="vocab-library">
      <div className="vocab-section-header"><div><h2>Vocabulary practice</h2><p>Study selected vocabulary, regardless of its review schedule.</p></div></div>
      {folders.error && <div className="error-notice" role="alert">{folders.error}</div>}
      <LibraryLayout folderPaneId="vocab-practice-folder-pane" folderPane={<StudyFolderExplorer nodes={folders.nodes} selection={selection} expansionStorage={expansionStorage} />}>
        <StudyWindow controller={controller} content={content} emptyMessage={folders.error ? 'Unable to load study folders.' : !selection.selectedIds.length ? 'Select folders to start practicing.' : 'No vocabulary cards match the selected folders.'} />
      </LibraryLayout>
    </section>
  )
}
