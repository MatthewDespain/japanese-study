import { useId } from 'react'
import { MIN_LIBRARY_ROW_HEIGHT, MAX_LIBRARY_ROW_HEIGHT, LIBRARY_ROW_HEIGHT_STEP } from '../rowDensity'

interface LibraryRowHeightProps {
  id?: string
  value: number
  onChange: (value: number) => void
}

export default function LibraryRowHeight({ id, value, onChange }: LibraryRowHeightProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <div className="library-row-height">
      <label htmlFor={inputId}>Text Size</label>
      <input
        id={inputId}
        type="range"
        min={MIN_LIBRARY_ROW_HEIGHT}
        max={MAX_LIBRARY_ROW_HEIGHT}
        step={LIBRARY_ROW_HEIGHT_STEP}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
        aria-valuetext={`${value} pixels text size setting`}
      />
      <output htmlFor={inputId}>{value}px</output>
    </div>
  )
}
