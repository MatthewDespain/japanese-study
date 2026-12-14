import { useId } from 'react'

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
      <label htmlFor={inputId}>Row height</label>
      <input
        id={inputId}
        type="range"
        min={40}
        max={100}
        step={2}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
        aria-valuetext={`${value} pixels target height`}
      />
      <output htmlFor={inputId}>{value}px</output>
    </div>
  )
}
