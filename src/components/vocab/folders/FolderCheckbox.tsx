
import { useEffect, useRef } from 'react'

import type {
  FolderSelectionState
} from '../../../types/folder'

interface FolderCheckboxProps {
  state: FolderSelectionState
  label: string
  onChange: () => void
}

function FolderCheckbox({
  state,
  label,
  onChange
}: FolderCheckboxProps) {

  const checkboxRef =
    useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (checkboxRef.current) {
      checkboxRef.current.indeterminate =
        state === 'indeterminate'
    }
  }, [state])

  return (
    <input
      ref={checkboxRef}
      type="checkbox"
      className="folder-checkbox"
      checked={state === 'checked'}
      aria-checked={
        state === 'indeterminate'
          ? 'mixed'
          : state === 'checked'
      }
      aria-label={label}
      onChange={onChange}
    />
  )
}

export default FolderCheckbox
