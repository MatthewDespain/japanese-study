import { useMemo, useState } from 'react'
import { Maximize, Minimize, Shuffle, RotateCcw } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import StudySettingsPanel from '../../../../shared/study/components/StudySettingsPanel'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import { useStudyPreferences } from '../../../../shared/study/hooks/useStudyPreferences'
import { useStudyKeyboard } from '../../../../shared/study/hooks/useStudyKeyboard'
import { useStudyFullscreen } from '../../../../shared/study/hooks/useStudyFullscreen'
import { getStudyCompletionCounts } from '../../../../shared/study/engine/completion'
import { isCardFlagged } from '../../../../shared/study/metadata/cardMetadata'
import { sharedFolderExpansion } from '../../../../shared/folders/sharedFolderViewState'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { GrammarSnapshot, useGrammarLibrary } from '../../library/hooks/useGrammarLibrary'
import GrammarEntryDialog from '../../library/components/GrammarEntryDialog'
import GrammarStudyProgress from '../../library/components/GrammarStudyProgress'
import { GRAMMAR_RECALL_DIRECTIONS } from '../../storage/grammarRecords'
import { GRAMMAR_PRACTICE_PREFERENCES_KEY, normalizeGrammarFlashcardPreferences } from '../adapters/grammarStudyPreferences'
import { createGrammarStudyMemo } from '../adapters/grammarStudyMemo'
import GrammarStudyFace from './GrammarStudyFace'
import GrammarStudyDetails from './GrammarStudyDetails'
import '../styles/grammarStudy.css'

type LibraryController = Pick<ReturnType<typeof useGrammarLibrary>, 'pending' | 'blocked' | 'edit'>

export default function GrammarPractice({ snapshot, library, folders, rowHeight }: {
  rowHeight?: number
  snapshot: GrammarSnapshot
  library: LibraryController
  folders: ReturnType<typeof useFolderSelection>
}) {
  const [memo] = useState(createGrammarStudyMemo)
  const [editing, setEditing] = useState<{ id: string; snapshot: GrammarSnapshot } | null>(null)
  const [progressId, setProgressId] = useState<string | null>(null)
  const nodes = useMemo(() => [...snapshot.nodes], [snapshot.nodes])
  const { preferences, update, storageError } = useStudyPreferences(GRAMMAR_PRACTICE_PREFERENCES_KEY, normalizeGrammarFlashcardPreferences)
  const fullscreen = useStudyFullscreen()
  const pool = memo.practice(snapshot, folders.selectedIds, preferences.directions)
  const directionKey = preferences.directions.join(',')
  const controller = useStudySession(pool.orderedIds, directionKey, id => pool.cardEntries.get(id) ?? id)
  const card = controller.session.currentId === null ? undefined : pool.byId.get(controller.session.currentId)
  const entry = card && pool.entriesById.get(card.entryId)
  const editingEntry = editing?.snapshot.entries.find(row => row.id === editing.id)
  const progressEntry = progressId === null ? undefined : pool.entriesById.get(progressId)
  const modifiers = useStudyKeyboard({
    toggle: entry && !controller.finished ? controller.toggleAnswer : undefined, previous: controller.previous, next: controller.next,
    shuffle: () => { if (controller.canShuffle) controller.shuffle() },
    fullscreen: fullscreen.toggle, exitFullscreen: fullscreen.active ? fullscreen.exit : undefined,
  })
  const location = modifiers.shift && entry ? memo.locations(snapshot.nodes, snapshot.effectiveFolderIds).get(entry.id) ?? '' : ''
  const showReading = modifiers.shift || modifiers.control || preferences.alwaysShowReading
  const faceProps = entry && card ? { entry, direction: card.direction, showReading, location } : null
  const content = faceProps ? {
    questionLabel: card?.direction === 'english-recall' ? 'What is the English meaning?' : 'What is the Japanese grammar point?',
    prompt: <GrammarStudyFace {...faceProps} />,
    answer: <GrammarStudyFace {...faceProps} answer />,
  } : null
  const cardActions = entry && card ? {
    editLabel: 'Edit grammar',
    flagged: isCardFlagged(card),
    disabled: library.pending || library.blocked,
    onEdit: () => setEditing({ id: entry.id, snapshot }),
    onProgress: () => setProgressId(entry.id),
  } : undefined
  const settings = <StudySettingsPanel storageError={storageError}>
    <label>Answer in<select value={preferences.directions.length === 2 ? 'mixed' : preferences.directions[0]} onChange={event => {
      const value = event.target.value
      update({ ...preferences, directions: value === 'mixed' ? GRAMMAR_RECALL_DIRECTIONS : GRAMMAR_RECALL_DIRECTIONS.filter(direction => direction === value) })
    }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
    <label>Study format<select defaultValue="flashcards"><option value="flashcards">Flashcards</option></select></label>
    <label className="study-setting-check"><input type="checkbox" checked={preferences.alwaysShowReading} onChange={event => update({ ...preferences, alwaysShowReading: event.target.checked })} /> Show furigana <kbd className="study-keycap" title="Hold Ctrl to temporarily show furigana">CTRL</kbd></label>
    <button type="button" className="secondary-button study-shuffle-button" disabled={!controller.canShuffle} onClick={controller.shuffle}><Shuffle size={16} /> Shuffle</button>
  </StudySettingsPanel>
  const counts = getStudyCompletionCounts(controller.studied, controller.session.queue, controller.completed)
  const completion = <StudyCompletion format="flashcards" terms={counts.terms} cardsStudied={counts.cards} onBack={controller.goBack} correct={0} incorrect={0} onRestart={controller.restart} />
  return <section className={`grammar-practice study-practice${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="library-section-header"><div><h2>Grammar Practice</h2><p>Study selected grammar regardless of its review schedule.</p></div><div className="study-header-actions">
      <button type="button" className="secondary-button" disabled={!pool.orderedIds.length} onClick={controller.restart}><RotateCcw size={15} /> Restart</button>
      <button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button>
    </div></div>
    {library.blocked && <div className="error-notice" role="alert">Changes are blocked until you reload and inspect the current library. <button className="secondary-button" onClick={() => window.location.reload()}>Reload</button></div>}
    <LibraryLayout folderPaneId="grammar-practice-folder-pane" folderPane={<StudyFolderExplorer nodes={nodes} selection={folders} expansionStorage={sharedFolderExpansion} />}>
      <div className="study-fullscreen-target">
        <StudyWindow cardActions={cardActions} controller={controller} content={content}
          answerDetails={entry && (entry.formations.length || entry.explanation || entry.examples.length) ? { key: JSON.stringify([card?.id, controller.motion, directionKey, controller.restartCount]), label: 'Grammar details', content: <GrammarStudyDetails entry={entry} rowHeight={rowHeight} /> } : undefined}
          completion={completion} controls={settings}
          emptyMessage={!folders.selectedIds.length ? 'Select folders to start practicing.' : 'No grammar cards match the selected folders.'} />
      </div>
    </LibraryLayout>
    {progressEntry && <GrammarStudyProgress entry={progressEntry} cards={snapshot.cards} onClose={() => setProgressId(null)} />}
    {editing && editingEntry && <GrammarEntryDialog entry={editingEntry} entries={editing.snapshot.entries} nodes={[...editing.snapshot.nodes]}
      initialFolders={editing.snapshot.effectiveFolderIds.get(editingEntry.id) ?? []} pending={library.pending} blocked={library.blocked}
      onClose={() => setEditing(null)} onSave={async (input, folderIds) => {
        await library.edit(editing.snapshot, { id: editingEntry.id, input, folderIds })
        setEditing(null)
        if (controller.session.revealed) controller.toggleAnswer()
      }} />}
  </section>
}
