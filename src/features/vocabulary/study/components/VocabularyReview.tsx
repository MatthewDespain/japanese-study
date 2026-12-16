import { useEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Shuffle, Undo2 } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import StudyCard from '../../../../shared/study/components/StudyCard'
import StudySettingsPanel from '../../../../shared/study/components/StudySettingsPanel'
import { useReviewQueue } from '../../../../shared/study/hooks/useReviewQueue'
import { useStudyPreferences } from '../../../../shared/study/hooks/useStudyPreferences'
import { useStudyKeyboard } from '../../../../shared/study/hooks/useStudyKeyboard'
import { useStudyFullscreen } from '../../../../shared/study/hooks/useStudyFullscreen'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { createFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { ROOT_FOLDER_IDS } from '../../../../shared/folders/types'
import { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import { getVocabularyStudyLocation } from '../adapters/vocabularyStudyLocation'
import { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyData } from '../../types/vocab'
import { directions } from '../adapters/vocabularyStudyPreferences'
import { getVocabularyReviewForecast, getVocabularyReviewPool, normalizeVocabularyReviewPreferences, REVIEW_PREFERENCES_KEY } from '../adapters/vocabularyReviewPool'
import ReviewRatingControls from '../../../../shared/study/components/ReviewRatingControls'
import { REVIEW_RATINGS } from '../../../../shared/study/scheduling'
import type { ReviewRating } from '../../../../shared/study/scheduling'
import { recordReviewEncounter, undoReviewEncounter } from '../../../../shared/study/engine/reviewProgress'
import type { ReviewEncounter } from '../../../../shared/study/engine/reviewProgress'
import { previewVocabularyReview } from '../review/vocabularyReview'
import type { VocabularyReviewPreview } from '../review/vocabularyReview'
import VocabularyStudyFace from './VocabularyStudyFace'
import ReviewCompletion from '../../../../shared/study/components/ReviewCompletion'
import type { ReviewForecast } from '../../../../shared/study/engine/reviewCompletion'

const expansionStorage = createFolderExpansionStorage({ key: 'japanese-study-vocabulary-review-expansion-v1', defaultIds: ROOT_FOLDER_IDS })

interface Props {
  data: VocabularyData
  storageBlocked: boolean
  previewReview: (id: string, now?: number) => VocabularyReviewPreview
  reviewCard: (preview: VocabularyReviewPreview, rating: ReviewRating) => boolean
  undoReview: () => boolean
  clearReviewUndo: () => void
}
export default function VocabularyReview({ data, storageBlocked, previewReview, reviewCard, undoReview, clearReviewUndo }: Props) {
  const folders = useFolders()
  const selection = useFolderSelection(folders.nodes)
  const { preferences, update, storageError } = useStudyPreferences(REVIEW_PREFERENCES_KEY, normalizeVocabularyReviewPreferences)
  const fullscreen = useStudyFullscreen()
  const [history, setHistory] = useState<ReviewEncounter[]>([])
  const [canUndo, setCanUndo] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const busy = useRef(false)
  const clearUndoRef = useRef(clearReviewUndo)
  useEffect(() => {
    const clear = clearUndoRef.current
    clear()
    return clear
  }, [])
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const timer = window.setInterval(refresh, 1000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  const pool = getVocabularyReviewPool(data, { nodes: folders.nodes, memberships: folders.memberships, selectedFolderIds: folders.error || storageBlocked ? [] : selection.selectedIds, settings: preferences, now })
  const controller = useReviewQueue(pool.cards.map(card => card.id))
  const card = pool.cards.find(item => item.id === controller.session.currentId)
  const word = data.words.find(item => item.id === card?.wordId)
  let preview: VocabularyReviewPreview | null = null
  let previewError: string | null = null
  if (card && controller.session.revealed && !storageBlocked && !pool.error) {
    try { preview = previewVocabularyReview(data, card.id, now) }
    catch (error) { previewError = error instanceof Error ? error.message : 'Unable to preview review.' }
  }
  function rate(rating: ReviewRating) {
    if (busy.current || !preview || !card || !controller.session.revealed) return
    busy.current = true
    try {
      const fresh = previewReview(card.id, Date.now())
      if (fresh.revision !== preview.revision || fresh.ratings[rating].state.intervalMinutes !== preview.ratings[rating].state.intervalMinutes) {
        setNotice('The interval changed. Check the updated preview and rate again.')
        setNow(Date.now())
        return
      }
      if (!reviewCard(preview, rating)) { setNotice('Review could not be saved. Your card has not been advanced. Retry or reload if storage changed.'); return }
      setHistory(old => recordReviewEncounter(old, { cardId: card.id, entryId: card.wordId, rating }))
      setCanUndo(true)
      setNotice(null)
      setNow(Date.now())
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Unable to save review.'); setNow(Date.now()) }
    finally { busy.current = false }
  }
  function undo() {
    const last = history[history.length-1]
    if (busy.current || !canUndo || !last) return
    busy.current = true
    try {
      if (!undoReview()) { setNotice('Unable to undo review. No changes were made.'); return }
      setHistory(undoReviewEncounter(history))
      setCanUndo(false)
      setNotice(null)
      controller.restore(last.cardId)
      setNow(Date.now())
    } finally { busy.current = false }
  }
  const modifiers = useStudyKeyboard({ toggle: controller.toggleAnswer, fullscreen: fullscreen.toggle, exitFullscreen: fullscreen.active ? fullscreen.exit : undefined, choose: index => { const rating = REVIEW_RATINGS[index]; if (rating) rate(rating) }, undo })
  const location = word && modifiers.shift ? getVocabularyStudyLocation(buildVocabularyFolderDisplay(data.words, folders.nodes, folders.memberships).get(word.id) ?? []) : ''
  const faceProps = word && card ? { word, direction: card.direction, showReading: modifiers.shift || modifiers.control || preferences.alwaysShowReading, location } : null
  let forecastError: string | null = null
  let forecast: ReviewForecast = { total: 0, eligible: 0, blocked: 0, upcoming: 0, shortly: 0, nextAt: null, resetAt: now }
  if (!card && !folders.error && !pool.error && !storageBlocked) {
    try { forecast = getVocabularyReviewForecast(data, { nodes: folders.nodes, memberships: folders.memberships, selectedFolderIds: selection.selectedIds, settings: preferences, now }) }
    catch (error) { forecastError = error instanceof Error ? error.message : 'Unable to forecast reviews.' }
  }
  const error = forecastError || folders.error || pool.error || (storageBlocked ? 'Vocabulary storage is unavailable. Reload before reviewing.' : null)
  return <section className={`vocab-library study-review${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="vocab-section-header"><div><h2>Vocabulary review</h2><p>Review selected vocabulary that is due for spaced repetition.</p></div><button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button></div>
    {error && <div className="error-notice" role="alert">{error}</div>}
    <LibraryLayout folderPaneId="vocab-review-folder-pane" folderPane={<StudyFolderExplorer nodes={folders.nodes} selection={selection} expansionStorage={expansionStorage} />}>
      <div className="study-fullscreen-target"><div className="study-window">
        <div className="study-progress-header"><h3>Review session</h3><span role="status">{history.length} reviewed · {controller.session.queue.length} eligible cards</span></div>
        {faceProps && !error ? <div className="study-card-stage"><div key={card?.id} className="study-card-entry study-enter-next"><StudyCard prompt={<VocabularyStudyFace {...faceProps} />} answer={<VocabularyStudyFace {...faceProps} answer />} questionLabel={card?.direction === 'english-recall' ? 'What is the English meaning?' : 'What is the Japanese word?'} revealed={controller.session.revealed} onToggle={controller.toggleAnswer} /></div></div> : <ReviewCompletion forecast={forecast} history={history} now={now} hasSelection={selection.selectedIds.length > 0} error={!!error} />}
        {faceProps && !error && (preview ? <ReviewRatingControls previews={preview.ratings} onRate={rate} /> : <button type="button" className="secondary-button study-review-reveal" onClick={controller.toggleAnswer}>{controller.session.revealed ? 'Hide answer' : 'Show answer'}</button>)}
        {(notice || previewError) && <div className="error-notice" role="alert">{notice || previewError}</div>}
        <div className="study-review-foundation"><button type="button" className="secondary-button" disabled={!canUndo || storageBlocked} onClick={undo}><Undo2 size={16} /> Undo review</button><span>{history.length ? `Last rating: ${history[history.length-1].rating}` : ''}</span></div>
        <StudySettingsPanel storageError={storageError}>
          <label>Answer in<select value={preferences.directions.length === 2 ? 'mixed' : preferences.directions[0]} onChange={e => { const value = e.target.value; update({ ...preferences, directions: value === 'mixed' ? directions : directions.filter(d => d === value) }) }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
          <label>Study format<select value="flashcards" disabled aria-label="Review study format"><option value="flashcards">Flashcards</option></select></label>
          <label className="study-setting-check"><input type="checkbox" checked={preferences.alwaysShowReading} onChange={e => update({ ...preferences, alwaysShowReading: e.target.checked })} /> Show furigana <kbd className="study-keycap" title="Hold Ctrl to temporarily show furigana">CTRL</kbd></label>
          <span className="study-review-shuffle"><Shuffle size={16} /> Automatically shuffled</span>
        </StudySettingsPanel>
      </div></div>
    </LibraryLayout>
  </section>
}
