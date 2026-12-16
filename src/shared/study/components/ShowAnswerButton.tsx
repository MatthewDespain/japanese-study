interface Props {
  revealed: boolean
  onToggle: () => void
  disabled?: boolean
}

export default function ShowAnswerButton({ revealed, onToggle, disabled }: Props) {
  return <button type="button" className="secondary-button study-show-answer"
    disabled={disabled} onClick={onToggle}>
    {revealed ? 'Hide Answer' : 'Show Answer'} <kbd className="study-keycap">Space</kbd>
  </button>
}
