import { useMemo, useRef, useState } from 'react'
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
import type { KanjiSnapshot, useKanjiLibrary } from '../../library/hooks/useKanjiLibrary'
import KanjiEntryDialog from '../../library/components/KanjiEntryDialog'
import KanjiStudyProgress from '../../library/components/KanjiStudyProgress'
import { KANJI_RECALL_DIRECTIONS } from '../../storage/kanjiRecords'
import { KANJI_PRACTICE_PREFERENCES_KEY, normalizeKanjiAvailablePracticePreferences, kanjiPracticeDirections } from '../adapters/kanjiStudyPreferences'
import { createKanjiStudyMemo } from '../adapters/kanjiStudyMemo'
import KanjiStudyFace from './KanjiStudyFace'
import KanjiStudyDetails from './KanjiStudyDetails'
import type { KanjiReferenceProvider } from '../../reference/kanjiReferenceTypes'
import '../styles/kanjiStudy.css'

type LibraryController = Pick<ReturnType<typeof useKanjiLibrary>, 'pending' | 'blocked' | 'edit' | 'setReviewMetadata' | 'resetReviewProgress'>

export default function KanjiPractice({ snapshot, library, folders, rowHeight, referenceProvider }: {
  rowHeight?: number
  referenceProvider?: KanjiReferenceProvider
  snapshot: KanjiSnapshot
  library: LibraryController
  folders: ReturnType<typeof useFolderSelection>
}) {
  const [memo] = useState(createKanjiStudyMemo)
  const flagBusy = useRef(false)
  const [actionError, setActionError] = useState('')
  const [editing, setEditing] = useState<{ id: string; snapshot: KanjiSnapshot } | null>(null)
  const [progressId, setProgressId] = useState<string | null>(null)
  const nodes = useMemo(() => [...snapshot.nodes], [snapshot.nodes])
  const { preferences, update, storageError } = useStudyPreferences(KANJI_PRACTICE_PREFERENCES_KEY, normalizeKanjiAvailablePracticePreferences)
  const fullscreen = useStudyFullscreen()
  const directions = kanjiPracticeDirections(preferences)
  const pool = memo.practice(snapshot, folders.selectedIds, directions)
  const directionKey = directions.join(',')
  const controller = useStudySession(pool.orderedIds, directionKey, id => pool.cardEntries.get(id) ?? id)
  const card = controller.session.currentId === null ? undefined : pool.byId.get(controller.session.currentId)
  const entry = card && pool.entriesById.get(card.entryId)
  const editingEntry = editing?.snapshot.entries.find(row => row.id === editing.id)
  const progressEntry = progressId === null ? undefined : pool.entriesById.get(progressId)
  const modifiers = useStudyKeyboard({
    toggle: entry && !controller.finished ? controller.toggleAnswer : undefined,
    previous: controller.previous, next: controller.next,
    shuffle: () => { if (controller.canShuffle) controller.shuffle() },
    fullscreen: fullscreen.toggle, exitFullscreen: fullscreen.active ? fullscreen.exit : undefined,
  })
  const location = modifiers.shift && entry ? memo.locations(snapshot.nodes, snapshot.effectiveFolderIds).get(entry.id) ?? '' : ''
  const showReading = modifiers.shift || modifiers.control || preferences.alwaysShowReading
  const faceProps = entry && card ? { entry, direction: card.direction, showReading, location } : null
  const content = faceProps ? {
    questionLabel: card?.direction === 'english-recall' ? 'What is the English meaning?' : 'What is the Japanese kanji?',
    prompt: <KanjiStudyFace {...faceProps} />,
    answer: <KanjiStudyFace {...faceProps} answer />,
  } : null
  const cardActions = entry && card ? {
    editLabel: 'Edit kanji',
    flagged: isCardFlagged(card),
    disabled: library.pending || library.blocked,
    onFlag: async () => {
      if (flagBusy.current || library.pending || library.blocked) return
      flagBusy.current = true
      setActionError('')
      try { await library.setReviewMetadata(snapshot, card.id, 'flagged', !isCardFlagged(card)) }
      catch (error) { setActionError(error instanceof Error ? error.message : String(error)) }
      finally { flagBusy.current = false }
    },
    onEdit: () => setEditing({ id: entry.id, snapshot }),
    onProgress: () => setProgressId(entry.id),
  } : undefined
  const settings = <StudySettingsPanel storageError={storageError}>
    <label>Answer in<select value={preferences.directions.length === 2 ? 'mixed' : preferences.directions[0]} onChange={event => {
      const value = event.target.value
      update({ ...preferences, directions: value === 'mixed' ? KANJI_RECALL_DIRECTIONS : KANJI_RECALL_DIRECTIONS.filter(direction => direction === value) })
    }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
    <label>Study format<select defaultValue="flashcards"><option value="flashcards">Flashcards</option></select></label>
    <label className="study-setting-check"><input type="checkbox" checked={preferences.alwaysShowReading} onChange={event => update({ ...preferences, alwaysShowReading: event.target.checked })} /> Show readings <kbd className="study-keycap" title="Hold Ctrl to temporarily show readings">CTRL</kbd></label>
    <button type="button" className="secondary-button study-shuffle-button" disabled={!controller.canShuffle} onClick={controller.shuffle}><Shuffle size={16} /> Shuffle</button>
  </StudySettingsPanel>
  const counts = getStudyCompletionCounts(controller.studied, controller.session.queue, controller.completed)
  const completion = <StudyCompletion format="flashcards" terms={counts.terms} cardsStudied={counts.cards}
    onBack={controller.goBack} correct={0} incorrect={0} onRestart={controller.restart} />
  return <section className={`kanji-practice study-practice${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="library-section-header"><div><h2>Kanji Practice</h2><p>Study selected kanji regardless of its review schedule.</p></div><div className="study-header-actions">
      <button type="button" className="secondary-button" disabled={!pool.orderedIds.length} onClick={controller.restart}><RotateCcw size={15} /> Restart</button>
      <button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button>
    </div></div>
    {library.blocked && <div className="error-notice" role="alert">Changes are blocked until you reload and inspect the current library. <button className="secondary-button" onClick={() => window.location.reload()}>Reload</button></div>}
    <LibraryLayout folderPaneId="kanji-practice-folder-pane" folderPane={<StudyFolderExplorer nodes={nodes} selection={folders} expansionStorage={sharedFolderExpansion} />}>
      <div className="study-fullscreen-target">
        {actionError && <div className="error-notice" role="alert">{actionError}</div>}
        <StudyWindow
          cardActions={cardActions} controller={controller} content={content}
          answerDetails={entry ? { key: JSON.stringify([card?.id, controller.motion, directionKey, controller.restartCount, entry.character]), label: 'Kanji details', content: <KanjiStudyDetails entry={entry} rowHeight={rowHeight} provider={referenceProvider} /> } : undefined}
          completion={completion} controls={settings}
          emptyMessage={!folders.selectedIds.length ? 'Select folders to start practicing.' : 'No kanji cards match the selected folders.'} />
      </div>
    </LibraryLayout>
    {progressEntry && <KanjiStudyProgress entry={progressEntry} cards={snapshot.cards} disabled={library.pending||library.blocked} management={{
      onFlag:async(id,value)=>{await library.setReviewMetadata(snapshot,id,'flagged',value);return true},
      onSuspend:async(id,value)=>{await library.setReviewMetadata(snapshot,id,'suspended',value);return true},
      onReset:async(id)=>{await library.resetReviewProgress(snapshot,id);return true},
    }} onClose={() => setProgressId(null)} />}
    {editing && editingEntry && <KanjiEntryDialog entry={editingEntry} entries={editing.snapshot.entries} nodes={[...editing.snapshot.nodes]}
      initialFolders={editing.snapshot.effectiveFolderIds.get(editingEntry.id) ?? []} pending={library.pending} blocked={library.blocked}
      onClose={() => setEditing(null)} onSave={async (input, folderIds) => {
        await library.edit(editing.snapshot, { id: editingEntry.id, input, folderIds })
        setEditing(null)
        if (controller.session.revealed) controller.toggleAnswer()
      }} />}
  </section>
}
