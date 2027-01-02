import { renderToStaticMarkup } from 'react-dom/server'
import PracticeAnswerDirectionSelect from '../components/PracticeAnswerDirectionSelect'
import TypedAnswerCard from '../components/TypedAnswerCard'
import MultipleChoiceCard from '../components/MultipleChoiceCard'
import StudyCompletion from '../components/StudyCompletion'
import StudyCard from '../components/StudyCard'
import StudyProgressDialog from '../components/StudyProgressDialog'
import ShowAnswerButton from '../components/ShowAnswerButton'
import SpacedRepetitionInfoDialog from '../components/SpacedRepetitionInfoDialog'
import StudyWindow from '../components/StudyWindow'
import ModalDialog from '../../components/ModalDialog'
import { shouldReleaseLibrarySpace } from '../../navigation/escapeFocus'
import { blocksStudyKey, shouldHandleFlashcardSpace } from '../hooks/useStudyKeyboard'
import { useStudySession } from '../hooks/useStudySession'

export function runStudyUiTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const noop = () => {}
  check('Flashcards and MCQ allow each saved recall direction',(['flashcards','mcq'] as const).every(format=>([['english-recall'],['japanese-recall'],['english-recall','japanese-recall']] as const).every(directions=>{
    const html=renderToStaticMarkup(<PracticeAnswerDirectionSelect format={format} directions={directions} onChange={noop}/>)
    return !html.includes('<select disabled')&&html.includes('value="'+(directions.length===2?'mixed':directions[0])+'" selected=""')
  })))
  check('Typed Answer is the only restricted selector',renderToStaticMarkup(<PracticeAnswerDirectionSelect format="typed" directions={['english-recall']} onChange={noop}/>).includes('Answer in<select disabled=""><option value="english-recall">English</option><option value="japanese-recall" selected=""'))
  const reveal = renderToStaticMarkup(<ShowAnswerButton revealed={false} onToggle={noop} />)
  check('Review reveal includes the Space hint', reveal.includes('Show Answer') && reveal.includes('>Space</kbd>') && reveal.includes('study-show-answer') && !reveal.includes('study-review-reveal'))
  const hide = renderToStaticMarkup(<ShowAnswerButton revealed onToggle={noop} />)
  check('Practice reveal also supports hiding', hide.includes('Hide Answer') && hide.includes('>Space</kbd>'))
  function NavigationFixture() {
    const controller = useStudySession(['one', 'two'])
    return <StudyWindow controller={controller} content={{ prompt: 'Prompt', answer: 'Answer', questionLabel: 'Recall' }}
      emptyMessage="Empty" canReveal={false} navigationStatus={<span>1 correct / 2 answered</span>} controls={<span>Settings</span>} />
  }
  const navigation = renderToStaticMarkup(<NavigationFixture />)
  const previous = navigation.indexOf(' Previous')
  const score = navigation.indexOf('1 correct / 2 answered')
  const next = navigation.indexOf('>Next')
  check('MCQ score is rendered between navigation buttons', previous >= 0 && score > previous && next > score)
  check('MCQ does not add a flashcard reveal button', !navigation.includes('Show Answer'))
  const help = renderToStaticMarkup(<SpacedRepetitionInfoDialog onClose={noop} />)
  check('Review help is an accessible named dialog', help.includes('role="dialog"') && help.includes('aria-labelledby') && help.includes('What is spaced repetition?'))
  check('Review help includes all four ratings and the Practice distinction', ['Again', 'Hard', 'Good', 'Easy', 'Practice does not change your review schedule.'].every(text => help.includes(text)))
  const confirmation = renderToStaticMarkup(<ModalDialog role="alertdialog" dismissOnEscape={false} title="Discard this import?" onClose={noop}
    actions={<button>Keep editing</button>}><p>Discard confirmation body.</p></ModalDialog>)
  check('Shared confirmation supports a named alert dialog and safe cancellation', confirmation.includes('role="alertdialog"') && confirmation.includes('aria-describedby') && confirmation.includes('Keep editing'))
  const managed = renderToStaticMarkup(<StudyCard prompt="Prompt" answer="Answer" questionLabel="Recall" revealed={false} onToggle={noop} actions={{ editLabel: 'Edit vocabulary', flagged: true, onFlag: noop, onEdit: noop, onProgress: noop }} />)
  check('Flashcard actions are siblings of flip button', managed.indexOf('</button>') < managed.indexOf('aria-label="Flashcard actions"'))
  check('Flag and Edit appear in order with accessible state', managed.includes('aria-pressed="true"') && managed.indexOf('Remove flashcard flag') < managed.indexOf('Edit vocabulary'))
  check('Action order is flag, edit, progress', managed.indexOf('Edit vocabulary') < managed.indexOf('Study progress'))
  check('Both action faces rotate with card and hidden face is inert', managed.includes('study-card-action-rotor') && managed.includes('study-card-action-back') && managed.includes('inert=""'))
  const frontId = managed.match(/id="([^"]+-front)"/)?.[1]
  const backId = managed.match(/id="([^"]+-back)"/)?.[1]
  check('Toggle name references the visible prompt face instead of a generic action', !!frontId && managed.includes('aria-labelledby="' + frontId + '"') && !managed.includes('aria-labelledby="' + backId + '"'))
  const revealedCard = renderToStaticMarkup(<StudyCard prompt="Prompt" answer="Answer" questionLabel="Recall" revealed onToggle={noop} />)
  const revealedId = revealedCard.match(/id="([^"]+-back)"/)?.[1]
  check('Revealed toggle names the answer, and its action is separately described', !!revealedId && revealedCard.includes('aria-labelledby="' + revealedId + '"') && revealedCard.includes('aria-describedby=') && revealedCard.includes('hidden="">Show question'))
  const key = { defaultPrevented: false, repeat: false, isComposing: false, keyCode: 0 }
  check('Open modal blocks global study actions even with body focus', blocksStudyKey(key, true) && !blocksStudyKey(key, false))
  check('Repeated, consumed or IME keys cannot trigger study actions', [{ ...key, repeat: true }, { ...key, defaultPrevented: true }, { ...key, isComposing: true }, { ...key, keyCode: 229 }].every(event => blocksStudyKey(event, false)))
  const space = { ...key, key: ' ', ctrlKey: false, shiftKey: false, altKey: false, metaKey: false }
  check('Active flashcard reserves Space independently of focused buttons', shouldHandleFlashcardSpace(space, true, false, false))
  check('Text entry, modal or inactive flashcard keeps native Space', !shouldHandleFlashcardSpace(space, true, false, true) && !shouldHandleFlashcardSpace(space, true, true, false) && !shouldHandleFlashcardSpace(space, false, false, false))
  check('Space ignores composition and previously consumed keys', !shouldHandleFlashcardSpace({ ...space, isComposing: true }, true, false, false) && !shouldHandleFlashcardSpace({ ...space, defaultPrevented: true }, true, false, false))
  check('Library pointer focus releases on Space', shouldReleaseLibrarySpace(space, true, true, false))
  check('Library Keyboard focus, text input and other pages preserved', !shouldReleaseLibrarySpace(space, false, true, false) && !shouldReleaseLibrarySpace(space, true, true, true) && !shouldReleaseLibrarySpace(space, true, false, false))
  check('Modified Space not consumed by Library', !shouldReleaseLibrarySpace({ ...space, ctrlKey: true }, true, true, false) && !shouldReleaseLibrarySpace({ ...space, shiftKey: true }, true, true, false))
  const generic = renderToStaticMarkup(<StudyCard prompt="Prompt" answer="Answer" questionLabel="Recall" revealed={false} actions={{ flagged: false, onFlag: noop, onEdit: noop, onProgress: noop }} />)
  check('Shared card actions default to an entry-neutral label', generic.includes('aria-label="Edit entry"') && !generic.includes('Edit vocabulary'))
  const kanji = renderToStaticMarkup(<StudyCard prompt="Prompt" answer="Answer" questionLabel="Recall" revealed={false} actions={{ editLabel: 'Edit kanji', flagged: false, onFlag: noop, onEdit: noop, onProgress: noop }} />)
  check('Feature-specific edit label reaches both rotating faces', kanji.split('aria-label="Edit kanji"').length === 3)
  const progress = renderToStaticMarkup(<StudyProgressDialog entry="Example" dateAdded="12/16/26" cards={[{ id: 'a', label: 'Japanese recall', interval: '3 days', suspended: true, flagged: false }]} onClose={noop} onFlag={() => true} onSuspend={() => true} onReset={() => true} />)
  check('Progress dialog shows interval and creation date', ['Study progress', '3 days', '12/16/26'].every(value => progress.includes(value)))
  check('Suspended card has Resume and reset controls', ['Suspended', 'Resume', 'Reset progress', 'Flag Japanese recall'].every(value => progress.includes(value)))
  const typedProps = { prompt: 'Prompt', answer: 'Correct spelling', onChange: noop, onSubmit: noop, onNext: noop, actions: { flagged: false, onFlag: noop, onEdit: noop, onProgress: noop } }
  const draft = renderToStaticMarkup(<TypedAnswerCard {...typedProps} response={{ text: 'draft', result: null }} />)
  const customTyped = renderToStaticMarkup(<TypedAnswerCard {...typedProps} inputLabel="Enter the reading" answerLanguage="ja" questionLabel="Recall the reading" response={{ text: '', result: null }} />)
  check('Typed Answer supports feature-specific input instructions and language', customTyped.includes('Enter the reading') && customTyped.includes('lang="ja"'))
  check('Typed prompt cannot be manually flipped', draft.includes('study-flashcard-passive') && !draft.includes('study-flashcard-revealed') && !draft.includes('aria-pressed="false" aria-label="Recall'))
  check('Check Answer uses secondary button styling', draft.includes('secondary-button study-typed-check'))
  const correct = renderToStaticMarkup(<TypedAnswerCard {...typedProps} response={{ text: 'correct', result: 'correct' }} />)
  check('Correct submission reveals card and highlights input', correct.includes('study-flashcard-revealed') && correct.includes('study-typed-correct') && !correct.includes('study-typed-feedback'))
  const wrong = renderToStaticMarkup(<TypedAnswerCard {...typedProps} response={{ text: 'wrong', result: 'incorrect' }} />)
  check('Incorrect submission reveals card and highlights input', wrong.includes('study-flashcard-revealed') && wrong.includes('study-typed-incorrect') && wrong.toLowerCase().includes('readonly'))
  const mcq = renderToStaticMarkup(<MultipleChoiceCard question={{ correctId: 'a', choices: [{ id: 'a', label: 'A', keys: ['a'] }, { id: 'b', label: 'B', keys: ['b'] }] }} prompt="Prompt" selected={null} onSelect={noop} actions={{ editLabel: 'Edit vocabulary', flagged: true, onFlag: noop, onEdit: noop, onProgress: noop }} />)
  check('MCQ exposes independent flag and edit actions', mcq.includes('Remove flashcard flag') && mcq.includes('Edit vocabulary') && mcq.includes('study-mcq-prompt-with-actions'))
  check('MCQ includes progress action', mcq.includes('Study progress'))
  check('MCQ available choices expose their shortcut', mcq.includes('aria-keyshortcuts="1"') && mcq.includes('aria-keyshortcuts="2"'))
  const resultMarkup = renderToStaticMarkup(<MultipleChoiceCard question={{ correctId: 'a', choices: [{ id: 'a', label: 'A', keys: ['a'] }, { id: 'b', label: 'B', keys: ['b'] }] }} prompt="Prompt" selected="b" onSelect={noop} />)
  check('MCQ result status identifies correct and incorrect choices without relying on color alone', resultMarkup.includes('Correct answer</span>') && resultMarkup.includes('Your incorrect answer</span>') && !resultMarkup.includes('aria-keyshortcuts'))
  check('Typed Answer includes progress action and rotates controls when revealed', correct.includes('Study progress') && correct.includes('study-card-action-rotor-revealed'))
  check('Initial Practice entry animates', navigation.includes('study-enter-next'))
  check('Practice uses shared fixed-height layout', navigation.includes('study-window study-practice-window'))
  const results = renderToStaticMarkup(<StudyCompletion format="mcq" terms={0} cardsStudied={0} correct={2} incorrect={1} unanswered={3} onBack={noop} onRestart={noop} onSwitch={noop} />)
  check('MCQ completion renders unanswered statistic', results.includes('>3</strong><span>Unanswered</span>'))
  const retryProps = { terms: 0, cardsStudied: 0, correct: 2, incorrect: 1, unanswered: 0, onBack: noop, onRestart: noop, onSwitch: noop, onRetry: noop }
  const retryMcq = renderToStaticMarkup(<StudyCompletion {...retryProps} format="mcq" />)
  check('MCQ retry button names incorrect count', retryMcq.replace(/<!--.*?-->/g, '').includes('Retry 1 incorrect answer'))
  const retryTyped = renderToStaticMarkup(<StudyCompletion {...retryProps} format="typed" incorrect={2} retryRound={2} />)
  check('Typed retry completion labels round and full restart', ['Retry 2 complete!', 'Retry 2 incorrect answers', 'Restart full session'].every(text => retryTyped.includes(text) || retryTyped.replace(/<!--.*?-->/g, '').includes(text)))
  const noMisses = renderToStaticMarkup(<StudyCompletion {...retryProps} format="typed" incorrect={0} unanswered={1} retryRound={1} />)
  check('No retry for unanswered-only and no false success', !noMisses.includes('Retry 0 incorrect') && !noMisses.includes('answered correctly!'))
  const allCorrect = renderToStaticMarkup(<StudyCompletion {...retryProps} format="mcq" incorrect={0} retryRound={1} />)
  check('All correct retry message', allCorrect.includes('All cards in this retry round answered correctly!'))
  const flash = renderToStaticMarkup(<StudyCompletion {...retryProps} format="flashcards" />)
  check('Flashcards do not show quiz retry', !flash.replace(/<!--.*?-->/g, '').includes('Retry 1 incorrect answer'))
  return { passed, failed }
}
