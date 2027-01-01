import { useFlaggedOnly } from '../../../../shared/folders/folderPanePreferences'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStudyClock } from '../../../../shared/study/hooks/useStudyClock'
import VocabularyStudyEdit from './VocabularyStudyEdit'
import VocabularyStudyProgress from '../../library/components/VocabularyStudyProgress'
import type { CardManagementActions } from '../../../../shared/study/components/StudyProgressDialog'
import type { StudyEdit } from './VocabularyStudyEdit'
import { isCardFlagged } from '../../../../shared/study/metadata/cardMetadata'
import { Maximize, Minimize, Undo2, CircleHelp } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import VocabularyReviewCard from './VocabularyReviewCard'
import { usePersistentLibraryRowHeight } from '../../../../shared/library/useLibraryViewport'
import ShowAnswerButton from '../../../../shared/study/components/ShowAnswerButton'
import SpacedRepetitionInfoDialog from '../../../../shared/study/components/SpacedRepetitionInfoDialog'
import { useReviewQueue } from '../../../../shared/study/hooks/useReviewQueue'
import { useStudyKeyboard } from '../../../../shared/study/hooks/useStudyKeyboard'
import { useStudyFullscreen } from '../../../../shared/study/hooks/useStudyFullscreen'
import type { VocabularyFolderView } from '../../folders/hooks/useVocabularyFolderView'
import { getVocabularyStudyLocation } from '../adapters/vocabularyStudyLocation'
import { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyData } from '../../types/vocab'
import { normalizeVocabularyReviewPreferences } from '../adapters/vocabularyReviewPool'
import ReviewRatingControls from '../../../../shared/study/components/ReviewRatingControls'
import { REVIEW_RATINGS } from '../../../../shared/study/scheduling'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import { recordReviewActivity, undoReviewActivity, getReviewProgress } from '../../../../shared/study/engine/reviewProgress'
import type { ReviewSessionActivity } from '../../../../shared/study/engine/reviewProgress'
import { previewEligibleVocabularyReview } from '../review/vocabularyReview'
import { createVocabularyStudyMemo } from '../adapters/vocabularyStudyMemo'
import type { VocabularyCard } from '../../types/vocab'
import type { VocabularyReviewPreview } from '../review/vocabularyReview'
import ReviewCompletion from '../../../../shared/study/components/ReviewCompletion'
import type { ReviewForecast } from '../../../../shared/study/engine/reviewCompletion'

const emptyCards: readonly VocabularyCard[] = []
const emptyIds: string[] = []
const preferences = normalizeVocabularyReviewPreferences(null)


interface Props extends CardManagementActions {
  folderView: VocabularyFolderView
  data: VocabularyData
  storageBlocked: boolean
  managementBlocked: boolean
  onUpdate: StudyEdit
  previewReview: (id: string, now?: number) => VocabularyReviewPreview
  reviewCard: (preview: VocabularyReviewPreview, rating: ReviewRating) => boolean | Promise<boolean>
  undoReview: () => boolean | Promise<boolean>
  clearReviewUndo: () => void
}
export default function VocabularyReview({ folderView, data, storageBlocked, managementBlocked, onFlag, onSuspend, onReset, onUpdate, previewReview, reviewCard, undoReview, clearReviewUndo }: Props) {
  const folders = useFolders()
  const [rowHeight] = usePersistentLibraryRowHeight('vocabulary')
  const { selection, expansionStorage } = folderView
  const [memo] = useState(createVocabularyStudyMemo)
  const wordsById = useMemo(() => {
    const map = new Map<string, VocabularyData['words'][number]>()
    for (const word of data.words) if (!map.has(word.id)) map.set(word.id, word)
    return map
  }, [data.words])
  const fullscreen = useStudyFullscreen()
  const [editId, setEditId] = useState<string | null>(null)
  const [progressId, setProgressId] = useState<string | null>(null)
  const editingWord = editId === null ? undefined : wordsById.get(editId)
  const progressWord = progressId === null ? undefined : wordsById.get(progressId)
  const [activity, setActivity] = useState<ReviewSessionActivity>({ history: [], lastRating: null })
  const { history, lastRating } = activity
  const [canUndo, setCanUndo] = useState(false)
  const [showFurigana, setShowFurigana] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [now, setNow] = useStudyClock()
  const busy = useRef(false)
  const clearUndoRef = useRef(clearReviewUndo)
  useEffect(() => {
    const clear = clearUndoRef.current
    clear()
    return clear
  }, [])
  const flaggedOnly = useFlaggedOnly()
  const selectedFolderIds = folders.error || storageBlocked ? emptyIds : selection.selectedIds
  const input = useMemo(() => ({ data, nodes: folders.nodes, memberships: folders.memberships, selectedFolderIds, settings: preferences, flaggedOnly }), [data, folders.nodes, folders.memberships, selectedFolderIds, flaggedOnly])
  let poolError: string | null = null
  let eligible = emptyCards
  let pool: ReturnType<typeof memo.pool> | undefined
  try {
    const snapshot = memo.eligible(data, now)
    eligible = snapshot.cards
    pool = memo.pool(input, snapshot)
  } catch (error) { poolError = error instanceof Error ? error.message : 'Unable to load review cards.' }
  const controller = useReviewQueue(pool?.ids ?? emptyIds)
  const progress = useMemo(() => getReviewProgress(history, controller.session.queue), [history, controller.session.queue])
  const card = controller.session.currentId === null ? undefined : pool?.byId.get(controller.session.currentId)
  const word = card ? wordsById.get(card.wordId) : undefined
  async function manageProgress(id: string, action: () => boolean | Promise<boolean>) {
    const saved = await action()
    if (saved) {
      if (history[history.length - 1]?.cardId === id) setCanUndo(false)
      setNow(Date.now())
    }
    return saved
  }
  const cardActions = card && word ? {
    editLabel: 'Edit vocabulary', flagged: isCardFlagged(card), disabled: storageBlocked || managementBlocked || !!folders.error,
    onFlag: async () => {
      if (busy.current) return
      busy.current = true
      try {
        if (!await onFlag(card.id, !isCardFlagged(card))) { setNotice('Unable to save flashcard flag.'); return }
        if (history[history.length - 1]?.cardId === card.id) setCanUndo(false)
        setNotice(null)
      } finally { busy.current = false }
    },
    onEdit: () => { setNotice(null); setEditId(word.id) },
    onProgress: () => { setNotice(null); setProgressId(word.id) }
  } : undefined
  let preview: VocabularyReviewPreview | null = null
  let previewError: string | null = null
  if (card && controller.session.revealed && !storageBlocked && !poolError) {
    try { preview = previewEligibleVocabularyReview(data, card.id, now, eligible) }
    catch (error) { previewError = error instanceof Error ? error.message : 'Unable to preview review.' }
  }
  async function rate(rating: ReviewRating, at: number) {
    if (busy.current || !preview || !card || !controller.session.revealed) return
    busy.current = true
    try {
      const fresh = previewReview(card.id, at)
      if (fresh.revision !== preview.revision || fresh.ratings[rating].state.intervalMinutes !== preview.ratings[rating].state.intervalMinutes) {
        setNotice('The interval changed. Check the updated preview and rate again.')
        setNow(at)
        return
      }
      if (!await reviewCard(preview, rating)) { setNotice('Review could not be saved. Your card has not been advanced. Retry or reload if storage changed.'); return }
      setActivity(old => recordReviewActivity(old, { cardId: card.id, entryId: card.wordId, rating }))
      setCanUndo(true)
      setNotice(null)
      setNow(at)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Unable to save review.'); setNow(at) }
    finally { busy.current = false }
  }
  async function undo() {
    const last = history[history.length-1]
    if (busy.current || !canUndo || !last) return
    busy.current = true
    try {
      if (!await undoReview()) { setNotice('Unable to undo review. No changes were made.'); return }
      setActivity(undoReviewActivity)
      setCanUndo(false)
      setNotice(null)
      controller.restore(last.cardId)
      setNow(Date.now())
    } finally { busy.current = false }
  }
  const modifiers = useStudyKeyboard({ toggle: word && card && !storageBlocked && !folders.error && !poolError ? controller.toggleAnswer : undefined, fullscreen: fullscreen.toggle, exitFullscreen: fullscreen.active ? fullscreen.exit : undefined, choose: (index, at) => { const rating = REVIEW_RATINGS[index]; if (rating) rate(rating, at) }, undo })
  const location = word && modifiers.shift ? getVocabularyStudyLocation(memo.display(data.words, folders.nodes, folders.memberships).get(word.id) ?? []) : ''
  const faceProps = word && card ? { word, direction: card.direction, showReading: modifiers.shift || modifiers.control || showFurigana, location } : null
  let forecastError: string | null = null
  let forecast: ReviewForecast = { total: 0, eligible: 0, blocked: 0, upcoming: 0, shortly: 0, nextAt: null, resetAt: now }
  if (!card && !folders.error && !poolError && !storageBlocked) {
    try { forecast = memo.forecast(input, now) }
    catch (error) { forecastError = error instanceof Error ? error.message : 'Unable to forecast reviews.' }
  }
  let folderCounts: ReadonlyMap<string, number> | undefined
  if (!folders.error && !storageBlocked && !poolError) {
    try { folderCounts = memo.counts(data.words, folders.nodes, folders.memberships, eligible, flaggedOnly) }
    catch (error) { forecastError = error instanceof Error ? error.message : 'Unable to count eligible reviews.' }
  }
  const error = forecastError || folders.error || poolError || (storageBlocked ? 'Vocabulary storage is unavailable. Reload before reviewing.' : null)
  return <section className={`vocab-library study-review${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="vocab-section-header"><div><h2>Vocabulary Review</h2><p>Review vocabulary due for spaced repetition. <button type="button" className="study-help-button" aria-haspopup="dialog" onClick={() => setHelpOpen(true)}><CircleHelp size={15} aria-hidden="true" /> What is spaced repetition?</button></p></div><button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button></div>
    {error && <div className="error-notice" role="alert">{error}</div>}
    <LibraryLayout folderPaneId="vocab-review-folder-pane" folderPane={<StudyFolderExplorer itemCounts={folderCounts} nodes={folders.nodes} selection={selection} expansionStorage={expansionStorage} />}>
      <div className="study-fullscreen-target"><div className="study-window">
        <div className="study-progress-header"><h3>Review session</h3><span role="status">{history.length} reviewed · {controller.session.queue.length} eligible cards</span></div>
        <progress className="study-progress" aria-label="Review encounter progress" value={progress.reviewed} max={Math.max(1, progress.total)} />
        {faceProps && card && !error ? <VocabularyReviewCard key={JSON.stringify([card.id, card.totalReviews, faceProps.word.updatedAt])}
          {...faceProps} card={card} rowHeight={rowHeight} actions={cardActions} revealed={controller.session.revealed} onToggle={controller.toggleAnswer}/> : <ReviewCompletion forecast={forecast} history={history} now={now} hasSelection={selection.selectedIds.length > 0} error={!!error} />}
        {faceProps && !error && preview && <ReviewRatingControls previews={preview.ratings} onRate={rate} />}
        {(notice || previewError) && <div className="error-notice" role="alert">{notice || previewError}</div>}
        <div className="study-review-controls">
          <div className="study-review-foundation">
            <div className="study-review-undo">
              <button type="button" className="secondary-button" disabled={!canUndo || storageBlocked} onClick={undo}><Undo2 size={16} /> Undo review</button>
              <span>{lastRating !== null ? `Last rating: ${lastRating}` : ''}</span>
            </div>
            <div className="study-review-answer">{faceProps && !error && !preview && <ShowAnswerButton revealed={controller.session.revealed} onToggle={controller.toggleAnswer} />}</div>
            <label className="study-setting-check study-review-furigana"><input type="checkbox" checked={showFurigana} onChange={event => setShowFurigana(event.target.checked)} /> Show furigana <kbd className="study-keycap" title="Hold Ctrl to temporarily show furigana">CTRL</kbd></label>
          </div>
        </div>

      </div></div>
    </LibraryLayout>
    {progressWord && <VocabularyStudyProgress word={progressWord} cards={data.cards}
      onFlag={(id, flagged) => manageProgress(id, () => onFlag(id, flagged))}
      onSuspend={(id, suspended) => manageProgress(id, () => onSuspend(id, suspended))}
      onReset={id => manageProgress(id, () => onReset(id))} onClose={() => setProgressId(null)} />}
    {editingWord && <VocabularyStudyEdit word={editingWord} words={data.words} folders={folders} onUpdate={onUpdate} onClose={() => setEditId(null)} onSaved={() => { if (controller.session.revealed) controller.toggleAnswer(); setNow(Date.now()) }} />}
    {helpOpen && <SpacedRepetitionInfoDialog onClose={() => setHelpOpen(false)} />}
  </section>
}
