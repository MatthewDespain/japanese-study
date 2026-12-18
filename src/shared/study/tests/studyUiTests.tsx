import { renderToStaticMarkup } from 'react-dom/server'
import StudyCard from '../components/StudyCard'
import StudyProgressDialog from '../components/StudyProgressDialog'
import ShowAnswerButton from '../components/ShowAnswerButton'
import SpacedRepetitionInfoDialog from '../components/SpacedRepetitionInfoDialog'
import StudyWindow from '../components/StudyWindow'
import ModalDialog from '../../components/ModalDialog'
import { useStudySession } from '../hooks/useStudySession'

export function runStudyUiTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const noop = () => {}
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
  const managed = renderToStaticMarkup(<StudyCard prompt="Prompt" answer="Answer" questionLabel="Recall" revealed={false} onToggle={noop} actions={{ flagged: true, onFlag: noop, onEdit: noop }} />)
  check('Flashcard actions are siblings of flip button', managed.indexOf('</button>') < managed.indexOf('aria-label="Flashcard actions"'))
  check('Flag and Edit appear in order with accessible state', managed.includes('aria-pressed="true"') && managed.indexOf('Remove flashcard flag') < managed.indexOf('Edit vocabulary'))
  const progress = renderToStaticMarkup(<StudyProgressDialog entry="Example" dateAdded="12/16/26" cards={[{ id: 'a', label: 'Japanese recall', interval: '3 days', suspended: true, flagged: false }]} onClose={noop} onFlag={() => true} onSuspend={() => true} onReset={() => true} />)
  check('Progress dialog shows interval and creation date', ['Study Progress', '3 days', '12/16/26'].every(value => progress.includes(value)))
  check('Suspended card has Resume and reset controls', ['Suspended', 'Resume', 'Reset progress'].every(value => progress.includes(value)))
  return { passed, failed }
}
