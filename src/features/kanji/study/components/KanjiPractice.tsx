import { useFlaggedOnly } from '../../../../shared/folders/folderPanePreferences'
import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { StudyFormat } from '../../../../shared/study/types/study'
import TypedAnswerCard from '../../../../shared/study/components/TypedAnswerCard'
import { useTypedAnswer } from '../../../../shared/study/hooks/useTypedAnswer'
import { kanjiAcceptedAnswers, matchesKanjiTypedAnswer } from '../adapters/kanjiTypedAnswer'
import MultipleChoiceCard from '../../../../shared/study/components/MultipleChoiceCard'
import StudyCard from '../../../../shared/study/components/StudyCard'
import { unansweredStudyCount } from '../../../../shared/study/engine/quizHistory'
import { useMultipleChoice } from '../../../../shared/study/hooks/useMultipleChoice'
import { buildKanjiQuestion, kanjiQuestionContentKey } from '../adapters/kanjiMultipleChoice'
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
import KanjiStudyFace, { KanjiStudyCharacter } from './KanjiStudyFace'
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
  const flaggedOnly=useFlaggedOnly()
  const directions = kanjiPracticeDirections(preferences, flaggedOnly)
  const pool = memo.practice(snapshot, folders.selectedIds, directions, flaggedOnly)
  const directionKey = directions.join(',')
  const controller = useStudySession(pool.orderedIds, directionKey, id => pool.cardEntries.get(id) ?? id)
  const card = controller.session.currentId === null ? undefined : pool.byId.get(controller.session.currentId)
  const entry = card && pool.entriesById.get(card.entryId)
  const editingEntry = editing?.snapshot.entries.find(row => row.id === editing.id)
  const progressEntry = progressId === null ? undefined : pool.entriesById.get(progressId)
  const mcq = preferences.format === 'mcq'
  const typed = preferences.format === 'typed'
  const english = card?.direction === 'english-recall'
  const contentKey = useMemo(() => kanjiQuestionContentKey(snapshot.entries), [snapshot.entries])
  const [quizContent, setQuizContent] = useState(() => ({ key: contentKey, revision: 0 }))
  const revision = quizContent.key === contentKey ? quizContent.revision : quizContent.revision + 1
  if (quizContent.key !== contentKey) setQuizContent({ key: contentKey, revision })
  const scoreKeys = useMemo(() => controller.session.queue.map(id => `${id}:mcq`), [controller.session.queue])
  const quiz = useMultipleChoice(`${card?.id ?? ''}:${preferences.format}`, `${controller.restartCount}:${revision}`, random =>
    mcq && entry && card ? buildKanjiQuestion(entry, card.direction, snapshot.entries, pool.selectedEntryIds, random) : null,
    scoreKeys,
  )
  const acceptedAnswers = useMemo(() => typed && entry ? kanjiAcceptedAnswers(entry) : [], [typed, entry])
  const typedQuiz = useTypedAnswer(typed ? card?.id ?? null : null, `${controller.restartCount}:${revision}`, controller.session.queue, acceptedAnswers, matchesKanjiTypedAnswer)
  const { question, selected } = quiz
  function choose(id: string) {
    if (!controller.finished && question && selected === null && question.choices.some(choice => choice.id === id)) {
      quiz.choose(id)
      controller.markStudied()
    }
  }
  const modifiers = useStudyKeyboard({
    toggle: entry && !typed && !question && !controller.finished ? controller.toggleAnswer : undefined,
    choose: question && !controller.finished ? index => { const choice = question.choices[index]; if (choice) choose(choice.id) } : undefined, previous: controller.previous, next: controller.next,
    shuffle: () => { if (controller.canShuffle) controller.shuffle() },
    fullscreen: fullscreen.toggle, exitFullscreen: fullscreen.active ? fullscreen.exit : undefined,
  })
  const location = modifiers.shift && entry ? memo.locations(snapshot.nodes, snapshot.effectiveFolderIds).get(entry.id) ?? '' : ''
  const showReading = modifiers.shift || modifiers.control || preferences.alwaysShowReading
  // English-recall MCQ has no flip, so reveal the prompt's readings once
  // graded. Japanese-recall MCQ reveals only the correct choice automatically.
  const faceProps = entry && card ? {
    entry, direction: card.direction,
    showReading: showReading || (mcq && !!question && selected !== null && english),
    showEmptyReadings: mcq, location,
  } : null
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
  const presentation = typed && content ? (footer: ReactNode) => <TypedAnswerCard
    key={`${controller.restartCount}:${revision}`} inputLabel="Type your answer in Japanese"
    answerLanguage="ja" questionLabel={content.questionLabel}
    prompt={content.prompt} answer={content.answer} response={typedQuiz.response}
    onChange={typedQuiz.change} onSubmit={() => { if (!controller.finished && typedQuiz.response.result === null) { typedQuiz.submit(); controller.markStudied() } }}
    onNext={controller.next} actions={cardActions} answerFooter={footer} />
    : question && content ? (footer: ReactNode) => <MultipleChoiceCard actions={cardActions} answerFooter={footer} question={question}
    prompt={content.prompt} selected={selected} onSelect={choose} answerLanguage={english ? 'en' : 'ja'} renderChoice={choice => {
      const option = pool.entriesById.get(choice.id)
      return option ? english ? option.meaning : <KanjiStudyCharacter entry={option} showReading={showReading || (selected !== null && choice.id === question.correctId)} showEmptyReadings /> : choice.label
    }} /> : mcq && content ? (footer: ReactNode) => <div className="study-mcq-fallback">
      <p role="status">Not enough distinct answer choices. Use this flashcard instead.</p>
      <StudyCard {...content} actions={cardActions} answerFooter={footer} revealed={controller.session.revealed} onToggle={controller.toggleAnswer} />
    </div> : undefined
  function changeFormat(format: StudyFormat) {
    if (format === preferences.format) return
    update({ ...preferences, format })
    controller.animateEntry()
    if (controller.finished || controller.retryRound > 0) controller.restart()
    else if (controller.session.revealed) controller.toggleAnswer()
  }
  const settings = <StudySettingsPanel storageError={storageError}>
    <label>Answer in<select disabled={typed || flaggedOnly} title={flaggedOnly && !typed ? 'Flagged only studies both recall directions' : undefined} value={typed ? 'japanese-recall' : flaggedOnly || preferences.directions.length === 2 ? 'mixed' : preferences.directions[0]} onChange={event => {
      if (typed || flaggedOnly) return
      const value = event.target.value
      update({ ...preferences, directions: value === 'mixed' ? KANJI_RECALL_DIRECTIONS : KANJI_RECALL_DIRECTIONS.filter(direction => direction === value) })
    }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
    <label>Study format<select value={preferences.format} onChange={event => changeFormat(event.target.value === 'typed' ? 'typed' : event.target.value === 'mcq' ? 'mcq' : 'flashcards')}><option value="flashcards">Flashcards</option><option value="mcq">Multiple choice</option><option value="typed">Typed answer</option></select></label>
    <label className="study-setting-check"><input type="checkbox" checked={preferences.alwaysShowReading} onChange={event => update({ ...preferences, alwaysShowReading: event.target.checked })} /> Show readings <kbd className="study-keycap" title="Hold Ctrl to temporarily show readings">CTRL</kbd></label>
    <button type="button" className="secondary-button study-shuffle-button" disabled={!controller.canShuffle} onClick={controller.shuffle}><Shuffle size={16} /> Shuffle</button>
  </StudySettingsPanel>
  const counts = getStudyCompletionCounts(controller.studied, controller.session.queue, controller.completed)
  const missedIds = typed ? typedQuiz.incorrectIds : quiz.incorrectIds(controller.session.queue, id => `${id}:mcq`)
  const correct = typed ? typedQuiz.correct : quiz.correct
  const attempted = typed ? typedQuiz.attempted : quiz.attempted
  const completion = <StudyCompletion format={preferences.format} terms={counts.terms} cardsStudied={counts.cards}
    onBack={controller.goBack} correct={correct} incorrect={attempted - correct}
    unanswered={mcq || typed ? unansweredStudyCount(controller.session.queue, attempted) : undefined}
    retryRound={controller.retryRound} onRetry={(mcq || typed) && missedIds.length ? () => controller.retry(missedIds) : undefined}
    onRestart={controller.restart} onSwitch={() => changeFormat(preferences.format === 'flashcards' ? 'mcq' : 'flashcards')} />
  return <section className={`kanji-practice study-practice${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="library-section-header"><div><h2>Kanji Practice</h2><p>Study selected kanji regardless of its review schedule.</p></div><div className="study-header-actions">
      <button type="button" className="secondary-button" disabled={!pool.orderedIds.length} onClick={controller.restart}><RotateCcw size={15} /> {controller.retryRound ? 'Restart full session' : 'Restart'}</button>
      <button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button>
    </div></div>
    {library.blocked && <div className="error-notice" role="alert">Changes are blocked until you reload and inspect the current library. <button className="secondary-button" onClick={() => window.location.reload()}>Reload</button></div>}
    <LibraryLayout folderPaneId="kanji-practice-folder-pane" folderPane={<StudyFolderExplorer nodes={nodes} selection={folders} expansionStorage={sharedFolderExpansion} />}>
      <div className="study-fullscreen-target">
        {actionError && <div className="error-notice" role="alert">{actionError}</div>}
        <StudyWindow title={controller.retryRound ? `Retry ${controller.retryRound}` : undefined}
          cardActions={cardActions} controller={controller} content={content} canReveal={!typed && !question} presentation={presentation}
          presentationRevealed={typed ? typedQuiz.response.result !== null : question ? selected !== null : controller.session.revealed}
          navigationStatus={(mcq || typed) && <span className="study-mcq-score" role="status">{correct} correct / {attempted} answered</span>}
          answerDetails={entry ? { key: JSON.stringify([card?.id, controller.motion, directionKey, controller.restartCount, preferences.format, revision, entry.character]), label: 'Kanji details', content: <KanjiStudyDetails entry={entry} rowHeight={rowHeight} provider={referenceProvider} /> } : undefined}
          completion={completion} controls={settings}
          emptyMessage={!folders.selectedIds.length ? 'Select folders to start practicing.' : controller.retryRound ? 'No retry cards match the selected folders. Select their folders or restart the full session.' : 'No kanji cards match the selected folders.'} />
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
