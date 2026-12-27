import ModalDialog from '../../components/ModalDialog'

/** Edit these paragraphs and rating descriptions to customize the Review help window. */
export default function SpacedRepetitionInfoDialog({ onClose }: { onClose: () => void }) {
  return <ModalDialog title="What is spaced repetition?" onClose={onClose}
    actions={<button type="button" className="primary-button" onClick={onClose}>Got it</button>}>
    <p>Spaced repetition helps you remember information long-term by reviewing flashcards at gradually adjusted intervals. Rather than studying every flashcard each day, you review the cards that are due.</p>
    <p>Try recalling the answer before revealing it. Rate how well you remembered it to schedule its next review:</p>
    <dl className="study-help-ratings">
      <dt className="study-review-count-again">Again</dt><dd>You forgot the answer.</dd>
      <dt className="study-review-count-hard">Hard</dt><dd>You remembered with difficulty.</dd>
      <dt className="study-review-count-good">Good</dt><dd>You recalled the answer successfully.</dd>
      <dt className="study-review-count-easy">Easy</dt><dd>You recalled it effortlessly.</dd>
    </dl>
    <p>The Review tab saves your ratings and schedules each flashcard using the SM-2 scheduler. Japanese and English recall cards are scheduled independently. Practice does not change your review schedule.</p>
  </ModalDialog>
}
