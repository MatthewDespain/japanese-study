import { useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'

interface VocabularySelectionCheckboxProps {
  checked: boolean
  indeterminate?: boolean
  disabled?: boolean
  label: string
  onToggle: (shiftKey: boolean) => void
}

export default function VocabularySelectionCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  label,
  onToggle
}: VocabularySelectionCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  // ========================================
  // Synchronize the indeterminate state
  // ========================================

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate
    }
  }, [indeterminate, checked])

  // ========================================
  // Handle checkbox activation
  // ========================================

  function handleClick(
    event: MouseEvent<HTMLInputElement>
  ) {
    event.stopPropagation()

    onToggle(event.shiftKey)
  }

  // ========================================
  // Render checkbox
  // ========================================

  return (
    <input
      ref={inputRef}
      type="checkbox"
      className="vocab-selection-checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={label}
      aria-checked={
        indeterminate ? 'mixed' : checked
      }
      onClick={handleClick}
      onChange={() => {}}
    />
  )
}