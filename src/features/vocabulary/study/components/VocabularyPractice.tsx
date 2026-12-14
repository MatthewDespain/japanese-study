import { useMemo } from 'react'
import { Maximize, Minimize, Shuffle } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import StudySettingsPanel from '../../../../shared/study/components/StudySettingsPanel'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import { useStudyPreferences } from '../../../../shared/study/hooks/useStudyPreferences'
import { useStudyKeyboard } from '../../../../shared/study/hooks/useStudyKeyboard'
import { useStudyFullscreen } from '../../../../shared/study/hooks/useStudyFullscreen'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { createFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { ROOT_FOLDER_IDS } from '../../../../shared/folders/types'
import PartOfSpeechTags from '../../library/components/PartOfSpeechTags'
import FuriganaText from '../../../../shared/japanese/FuriganaText'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import { getVocabularyStudyLocation } from '../adapters/vocabularyStudyLocation'
import { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyWord, VocabularyCard } from '../../types/vocab'
import { getVocabularyStudyPool } from '../adapters/vocabularyStudyPool'
import { directions, normalizeVocabularyPreferences } from '../adapters/vocabularyStudyPreferences'

const expansionStorage = createFolderExpansionStorage({ key: 'japanese-study-vocabulary-practice-expansion-v1', defaultIds: ROOT_FOLDER_IDS })
export default function VocabularyPractice({ words, cards }: { words: VocabularyWord[]; cards: VocabularyCard[] }) {
  const folders = useFolders()
  const selection = useFolderSelection(folders.nodes)
  const { preferences, update, storageError } = useStudyPreferences('japanese-study-vocabulary-practice-settings-v1', normalizeVocabularyPreferences)
  const fullscreen = useStudyFullscreen()
  const wordsById = useMemo(() => new Map(words.map(word => [word.id,word])), [words])
  const pool = getVocabularyStudyPool({ words, cards, nodes: folders.nodes, memberships: folders.memberships,
    selectedFolderIds: folders.error ? [] : selection.selectedIds, mode: 'practice', settings: preferences, now: 0 }).cards
  // Follow the original entry order, even if saved cards have a different order.
  const entryOrder = new Map(words.map((entry, index) => [entry.id, index]))
  const orderedIds = [...pool].sort((a, b) => (entryOrder.get(a.wordId) ?? 0) - (entryOrder.get(b.wordId) ?? 0)).map(c => c.id)
  const controller = useStudySession(orderedIds)
  const card = pool.find(item => item.id === controller.session.currentId)
  const word = card && wordsById.get(card.wordId)
  const modifiers = useStudyKeyboard({ toggle:controller.toggleAnswer, previous:controller.previous, next:controller.next, shuffle:() => { if (controller.canShuffle) controller.shuffle() }, fullscreen:fullscreen.toggle, exitFullscreen:fullscreen.active ? fullscreen.exit : undefined })
  const english = card?.direction === 'english-recall'
  const folderDisplay = useMemo(() => buildVocabularyFolderDisplay(words, folders.nodes, folders.memberships), [words, folders.nodes, folders.memberships])
  const location = word ? getVocabularyStudyLocation(folderDisplay.get(word.id) ?? []) : ''
  const showReading = modifiers.shift || modifiers.control || preferences.alwaysShowReading
  const locationContent = <span className="study-card-location">{modifiers.shift ? location : ''}</span>
  const content = word && card ? {
    questionLabel: english ? 'What is the English meaning?' : 'What is the Japanese word?',
    prompt: <>{locationContent}<span className={english ? 'study-japanese' : 'study-answer-main'}>{english ? <FuriganaText japanese={word.japanese} furigana={word.furigana} showFurigana={showReading} /> : word.meaning}</span><span className="study-card-details"><PartOfSpeechTags value={word.partOfSpeech} /></span></>,
    answer: <>{locationContent}<span className={english ? 'study-answer-main' : 'study-japanese'}>{english ? word.meaning : <FuriganaText japanese={word.japanese} furigana={word.furigana} />}</span><span className="study-card-details"><span className={english ? 'study-answer-japanese' : 'study-answer-secondary'}>{english ? <FuriganaText japanese={word.japanese} furigana={word.furigana} /> : word.meaning}</span><PartOfSpeechTags value={word.partOfSpeech} /></span></>
  } : null
  const settings = <StudySettingsPanel storageError={storageError}>
    <label>Answer in<select value={preferences.directions.length === 2 ? 'mixed' : preferences.directions[0]} onChange={e => { const value = e.target.value; update({...preferences,directions:value === 'mixed' ? directions : directions.filter(d => d === value)}) }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
    <label>Study format<select value="flashcards" disabled><option value="flashcards">Flashcards</option><option value="mcq" disabled>Multiple choice (F.4)</option></select></label>
    <label className="study-setting-check"><input type="checkbox" checked={preferences.alwaysShowReading} onChange={e => update({...preferences,alwaysShowReading:e.target.checked})} /> Show furigana <kbd className="study-keycap" title="Hold Ctrl to temporarily show furigana">CTRL</kbd></label>
    <button type="button" className="secondary-button study-shuffle-button" disabled={!controller.canShuffle} onClick={controller.shuffle}><Shuffle size={16} /> Shuffle</button>
  </StudySettingsPanel>
  return <section className={`vocab-library study-practice${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="vocab-section-header"><div><h2>Vocabulary practice</h2><p>Study selected vocabulary regardless of its review schedule.</p></div><button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button></div>
    {folders.error && <div className="error-notice" role="alert">{folders.error}</div>}
    <LibraryLayout folderPaneId="vocab-practice-folder-pane" folderPane={<StudyFolderExplorer nodes={folders.nodes} selection={selection} expansionStorage={expansionStorage} />}>
      <div className="study-fullscreen-target">
        <StudyWindow controller={controller} content={content} controls={settings} emptyMessage={folders.error ? 'Unable to load study folders.' : !selection.selectedIds.length ? 'Select folders to start practicing.' : 'No vocabulary cards match the selected folders.'} />
      </div>
    </LibraryLayout>
  </section>
}
