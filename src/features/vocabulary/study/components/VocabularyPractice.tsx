import { useFlaggedOnly } from '../../../../shared/folders/folderPanePreferences'
import type { ReactNode } from 'react'
import { vocabularyAnswerDetails } from '../adapters/vocabularyAnswerDetails'
import { usePersistentLibraryRowHeight } from '../../../../shared/library/useLibraryViewport'
import { useMemo, useRef, useState } from 'react'
import TypedAnswerCard from '../../../../shared/study/components/TypedAnswerCard'
import { useTypedAnswer } from '../../../../shared/study/hooks/useTypedAnswer'
import { vocabularyAcceptedAnswers } from '../adapters/vocabularyTypedAnswer'
import type { StudyFormat } from '../../../../shared/study/types/study'
import VocabularyStudyEdit from './VocabularyStudyEdit'
import VocabularyStudyProgress from '../../library/components/VocabularyStudyProgress'
import type { CardManagementActions } from '../../../../shared/study/components/StudyProgressDialog'
import type { StudyEdit } from './VocabularyStudyEdit'
import { isCardFlagged } from '../../../../shared/study/metadata/cardMetadata'
import { Maximize, Minimize, Shuffle, RotateCcw } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import StudyFolderExplorer from '../../../../shared/study/components/StudyFolderExplorer'
import MultipleChoiceCard from '../../../../shared/study/components/MultipleChoiceCard'
import { unansweredStudyCount } from '../../../../shared/study/engine/quizHistory'
import { useMultipleChoice } from '../../../../shared/study/hooks/useMultipleChoice'
import { buildVocabularyQuestion } from '../adapters/vocabularyMultipleChoice'
import StudyCard from '../../../../shared/study/components/StudyCard'
import StudyCompletion from '../../../../shared/study/components/StudyCompletion'
import { getStudyCompletionCounts } from '../../../../shared/study/engine/completion'
import StudyWindow from '../../../../shared/study/components/StudyWindow'
import StudySettingsPanel from '../../../../shared/study/components/StudySettingsPanel'
import { useStudySession } from '../../../../shared/study/hooks/useStudySession'
import { useStudyPreferences } from '../../../../shared/study/hooks/useStudyPreferences'
import { useStudyKeyboard } from '../../../../shared/study/hooks/useStudyKeyboard'
import { useStudyFullscreen } from '../../../../shared/study/hooks/useStudyFullscreen'
import type { VocabularyFolderView } from '../../folders/hooks/useVocabularyFolderView'
import VocabularyStudyFace from './VocabularyStudyFace'
import FuriganaText from '../../../../shared/japanese/FuriganaText'
import { getVocabularyStudyLocation } from '../adapters/vocabularyStudyLocation'
import { useFolders } from '../../folders/hooks/useFolders'
import type { VocabularyWord, VocabularyCard } from '../../types/vocab'
import { createVocabularyStudyMemo } from '../adapters/vocabularyStudyMemo'
import { directions, normalizeVocabularyPreferences, vocabularyPracticeDirections } from '../adapters/vocabularyStudyPreferences'

export default function VocabularyPractice({ folderView, words, cards, onFlag, onSuspend, onReset, onUpdate, storageBlocked }: CardManagementActions & { folderView: VocabularyFolderView; words: VocabularyWord[]; cards: VocabularyCard[]; onUpdate: StudyEdit; storageBlocked: boolean }) {
  const folders = useFolders()
  const flaggedOnly = useFlaggedOnly()
  const [rowHeight] = usePersistentLibraryRowHeight('vocabulary')
  const [editId, setEditId] = useState<string | null>(null)
  const [progressId, setProgressId] = useState<string | null>(null)
  const [editRevision, setEditRevision] = useState(0)
  const [actionError, setActionError] = useState('')
  const flagBusy = useRef(false)
  const editingWord = words.find(word => word.id === editId)
  const progressWord = words.find(word => word.id === progressId)
  const { selection, expansionStorage } = folderView
  const { preferences, update, storageError } = useStudyPreferences('japanese-study-vocabulary-practice-settings-v1', normalizeVocabularyPreferences)
  const fullscreen = useStudyFullscreen()
  const wordsById = useMemo(() => new Map(words.map(word => [word.id,word])), [words])
  const [memo] = useState(createVocabularyStudyMemo)
  const scope = useMemo(() => ({ nodes: folders.nodes, memberships: folders.memberships,
    selectedFolderIds: folders.error ? [] : selection.selectedIds, settings: preferences, flaggedOnly }), [folders.nodes, folders.memberships, folders.error, selection.selectedIds, preferences, flaggedOnly])
  const { orderedIds, byId, selectedWordIds } = memo.practice(words, cards, scope)
  const cardEntries = useMemo(() => new Map(cards.map(item => [item.id, item.wordId])), [cards])
  const entryId = (id: string) => cardEntries.get(id) ?? id
  const typed = preferences.format === 'typed'
  const controller = useStudySession(orderedIds, vocabularyPracticeDirections(preferences, flaggedOnly).join(','), entryId)
  const card = controller.session.currentId === null ? undefined : byId.get(controller.session.currentId)
  const word = card && wordsById.get(card.wordId)
  const acceptedAnswers = useMemo(() => typed && word ? vocabularyAcceptedAnswers(word) : [], [typed, word])
  const scoreKeys = useMemo(() => controller.session.queue.map(id => `${id}:mcq`), [controller.session.queue])
  const typedQuiz = useTypedAnswer(typed ? card?.id ?? null : null, `${controller.restartCount}:${editRevision}:${preferences.format}`, controller.session.queue, acceptedAnswers)
  const quizKey = `${card?.id ?? ''}:${preferences.format}`
  const quiz = useMultipleChoice(quizKey, `${controller.restartCount}:${editRevision}`, random => preferences.format === 'mcq' && word && card
    ? buildVocabularyQuestion(word, card.direction, words, selectedWordIds, random) : null, scoreKeys)
  const { question, selected } = quiz
  function choose(id: string) {
    if (question && selected === null && question.choices.some(option => option.id === id)) {
      quiz.choose(id)
      controller.markStudied()
    }
  }
  const modifiers = useStudyKeyboard({ toggle:typed || question || controller.finished || !word || !card ? undefined : controller.toggleAnswer, choose:question && !controller.finished ? index => { const option = question.choices[index]; if (option) choose(option.id) } : undefined, previous:controller.previous, next:controller.next, shuffle:() => { if (controller.canShuffle) controller.shuffle() }, fullscreen:fullscreen.toggle, exitFullscreen:fullscreen.active ? fullscreen.exit : undefined })
  const english = card?.direction === 'english-recall'
  const folderDisplay = memo.display(words, folders.nodes, folders.memberships)
  const location = word ? getVocabularyStudyLocation(folderDisplay.get(word.id) ?? []) : ''
  const showReading = modifiers.shift || modifiers.control || preferences.alwaysShowReading
  const faceProps = word && card ? { word, direction: card.direction, showReading, location: modifiers.shift ? location : '' } : null
  const content = faceProps ? {
    questionLabel: english ? 'What is the English meaning?' : 'What is the Japanese word?',
    prompt: <VocabularyStudyFace {...faceProps} />,
    answer: <VocabularyStudyFace {...faceProps} answer />
  } : null
  const cardActions = card && word ? {
    editLabel: 'Edit vocabulary',
    flagged: isCardFlagged(card), disabled: storageBlocked || !!folders.error,
    onFlag: async () => {
      if (flagBusy.current) return
      flagBusy.current = true
      try { setActionError(await onFlag(card.id, !isCardFlagged(card)) ? '' : 'Unable to save flashcard flag.') }
      finally { flagBusy.current = false }
    },
    onEdit: () => { setActionError(''); setEditId(word.id) },
    onProgress: () => { setActionError(''); setProgressId(word.id) }
  } : undefined
  const presentation = typed && content ? (footer: ReactNode) => <TypedAnswerCard answerFooter={footer} inputLabel="Type your answer in Japanese" answerLanguage="ja" questionLabel="Recall the Japanese word" prompt={content.prompt} answer={content.answer} response={typedQuiz.response} onChange={typedQuiz.change} onSubmit={() => { typedQuiz.submit(); controller.markStudied() }} onNext={controller.next} actions={cardActions} /> : question && content ? (footer: ReactNode) => <MultipleChoiceCard answerFooter={footer} actions={cardActions} question={question} prompt={content.prompt} selected={selected} onSelect={choose} answerLanguage={english ? 'en' : 'ja'} renderChoice={choice => {
    const entry = wordsById.get(choice.id)
    return !english && entry ? <FuriganaText japanese={choice.label} furigana={entry.furigana} showFurigana={showReading} /> : choice.label
  }} /> : preferences.format === 'mcq' && content ? (footer: ReactNode) => <div className="study-mcq-fallback"><p role="status">Not enough distinct answer choices. Use this flashcard instead.</p><StudyCard {...content} answerFooter={footer} actions={cardActions} revealed={controller.session.revealed} onToggle={controller.toggleAnswer} /></div> : undefined
  function changeFormat(format: StudyFormat) {
    if (format === preferences.format) return
    update({ ...preferences, format })
    controller.animateEntry()
    if (typed || format === 'typed' || controller.finished || controller.retryRound > 0) controller.restart()
    else if (controller.session.revealed) controller.toggleAnswer()
  }
  const settings = <StudySettingsPanel storageError={storageError}>
    <label>Answer in<select disabled={typed || flaggedOnly} title={flaggedOnly && !typed ? 'Flagged only studies both recall directions' : undefined} value={typed ? 'japanese-recall' : flaggedOnly || preferences.directions.length === 2 ? 'mixed' : preferences.directions[0]} onChange={e => { const value = e.target.value; update({...preferences,directions:value === 'mixed' ? directions : directions.filter(d => d === value)}) }}><option value="english-recall">English</option><option value="japanese-recall">Japanese</option><option value="mixed">Mixed</option></select></label>
    <label>Study format<select value={preferences.format} onChange={e => changeFormat(e.target.value === 'typed' ? 'typed' : e.target.value === 'mcq' ? 'mcq' : 'flashcards')}><option value="flashcards">Flashcards</option><option value="mcq">Multiple choice</option><option value="typed">Typed answer</option></select></label>
    <label className="study-setting-check"><input type="checkbox" checked={preferences.alwaysShowReading} onChange={e => update({...preferences,alwaysShowReading:e.target.checked})} /> Show furigana <kbd className="study-keycap" title="Hold Ctrl to temporarily show furigana">CTRL</kbd></label>
    <button type="button" className="secondary-button study-shuffle-button" disabled={!controller.canShuffle} onClick={controller.shuffle}><Shuffle size={16} /> Shuffle</button>
  </StudySettingsPanel>
  const counts = getStudyCompletionCounts(controller.studied, controller.session.queue, controller.completed)
  const missedIds = typed ? typedQuiz.incorrectIds : quiz.incorrectIds(controller.session.queue, id => `${id}:mcq`)
  const completion = <StudyCompletion retryRound={controller.retryRound} onRetry={preferences.format !== 'flashcards' && missedIds.length ? () => controller.retry(missedIds) : undefined} format={preferences.format} terms={counts.terms} cardsStudied={counts.cards} onBack={controller.goBack} correct={typed ? typedQuiz.correct : quiz.correct} incorrect={typed ? typedQuiz.incorrect : quiz.attempted - quiz.correct} unanswered={preferences.format === 'flashcards' ? undefined : unansweredStudyCount(controller.session.queue, typed ? typedQuiz.attempted : quiz.attempted)} onRestart={controller.restart} onSwitch={() => changeFormat(preferences.format === 'flashcards' ? 'mcq' : 'flashcards')} />
  return <section className={`vocab-library study-practice${fullscreen.active ? ' study-expanded' : ''}`}>
    <div className="vocab-section-header"><div><h2>Vocabulary Practice</h2><p>Study selected vocabulary regardless of its review schedule.</p></div><div className="study-header-actions"><button type="button" className="secondary-button" disabled={!orderedIds.length} onClick={controller.restart}><RotateCcw size={15} /> {controller.retryRound ? 'Restart full session' : 'Restart'}</button><button type="button" className="secondary-button study-expand-button" aria-pressed={fullscreen.active} onClick={fullscreen.toggle}>{fullscreen.active ? <Minimize size={17} /> : <Maximize size={17} />}{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button></div></div>
    {actionError && <div className="error-notice" role="alert">{actionError}</div>}
    {folders.error && <div className="error-notice" role="alert">{folders.error}</div>}
    <LibraryLayout folderPaneId="vocab-practice-folder-pane" folderPane={<StudyFolderExplorer nodes={folders.nodes} selection={selection} expansionStorage={expansionStorage} />}>
      <div className="study-fullscreen-target">
        <StudyWindow title={controller.retryRound ? `Retry ${controller.retryRound}` : undefined} cardActions={cardActions} canReveal={!typed && !question} controller={controller} content={content} presentation={presentation}
          presentationRevealed={typed ? typedQuiz.response.result !== null : question ? selected !== null : controller.session.revealed}
          answerDetails={vocabularyAnswerDetails(word, JSON.stringify([card?.id, controller.motion, controller.restartCount, preferences.format, editRevision, word?.updatedAt]), rowHeight)}
          completion={completion} navigationStatus={(typed || preferences.format === 'mcq') && <span className="study-mcq-score" role="status">{typed ? typedQuiz.correct : quiz.correct} correct / {typed ? typedQuiz.attempted : quiz.attempted} answered</span>} controls={settings} emptyMessage={folders.error ? 'Unable to load study folders.' : !selection.selectedIds.length ? 'Select folders to start practicing.' : controller.retryRound ? 'No retry cards match the selected folders. Select their folders or restart the full session.' : 'No vocabulary cards match the selected folders.'} />
      </div>
    </LibraryLayout>
    {progressWord && <VocabularyStudyProgress word={progressWord} cards={cards} onFlag={onFlag} onSuspend={onSuspend} onReset={onReset} onClose={() => setProgressId(null)} />}
    {editingWord && <VocabularyStudyEdit word={editingWord} words={words} folders={folders} onUpdate={onUpdate} onClose={() => setEditId(null)} onSaved={() => { setEditRevision(value => value + 1); if (controller.session.revealed) controller.toggleAnswer() }} />}
  </section>
}
