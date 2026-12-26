
import { Fragment, useEffect, useId, useRef, useState } from 'react'

import {
  ChevronDown
} from 'lucide-react'

import type { ReactNode } from 'react'

interface MultiSelectPickerProps<T extends string> {
  options: readonly T[]
  value: T[]
  onChange: (values: T[]) => void
  placeholder: string
  label: string
  renderOption: (option: T) => ReactNode
  inline?: boolean
}

export default function MultiSelectPicker<T extends string>({
  options, value, onChange, placeholder, label, renderOption, inline = false
}: MultiSelectPickerProps<T>) {
  const id = useId()
  const [open, setOpen] = useState(false)

  const pickerRef =
    useRef<HTMLDivElement>(null)

  const triggerRef =
    useRef<HTMLButtonElement>(null)


  // ========================================
  // Close dropdown when clicking outside
  // ========================================

  useEffect(() => {

    if (!open) {
      return
    }

    function handleOutsideClick(
      event: PointerEvent
    ) {

      if (
        event.target instanceof Node &&
        !pickerRef.current?.contains(
          event.target
        )
      ) {
        setOpen(false)
      }
    }

    document.addEventListener(
      'pointerdown',
      handleOutsideClick
    )

    return () => {

      document.removeEventListener(
        'pointerdown',
        handleOutsideClick
      )
    }

  }, [open])


  // ========================================
  // Toggle a part of speech
  // ========================================

  function togglePart(
    part: T
  ) {

    const updated = value.includes(part)

      ? value.filter(
          item => item !== part
        )

      : [...value, part]

    onChange(
      options.filter(
        item => updated.includes(item)
      )
    )
  }


  // ========================================
  // Render dropdown
  // ========================================

  return (

    <div
      ref={pickerRef}
      className="pos-picker"

      onKeyDown={event => {

        if (
          event.key === 'Escape' &&
          open
        ) {

          event.preventDefault()
          event.stopPropagation()

          setOpen(false)

          triggerRef.current?.focus()
        }
      }}

      onBlur={event => {

        if (
          !event.currentTarget.contains(
            event.relatedTarget
          )
        ) {
          setOpen(false)
        }
      }}
    >

      {inline && <div className="pos-picker-inline" role="group" aria-label={label}>
        {options.map(part => (
          <label key={part} className="pos-picker-option" htmlFor={`${id}-inline-${part}`}>
            <input
              type="checkbox"
              id={`${id}-inline-${part}`}
              checked={value.includes(part)}
              onChange={() => togglePart(part)}
            />
            {renderOption(part)}
          </label>
        ))}
      </div>}

      <button
        ref={triggerRef}
        type="button"
        className="pos-picker-trigger"

        aria-label={label}
        aria-expanded={open}

        onClick={() =>
          setOpen(previous => !previous)
        }
      >

        <div className="pos-picker-values">

          {value.length === 0 ? (

            <span className="pos-picker-placeholder">
              {placeholder}
            </span>

          ) : (

            value.map(part => (

              <Fragment key={part}>{renderOption(part)}</Fragment>

            ))

          )}

        </div>

        <ChevronDown
          size={16}
          className="pos-picker-chevron"
        />

      </button>


      {open && (

        <div
          className="pos-picker-dropdown"
          role="group"
          aria-label={label}
        >

          {options.map(part => (

            <label
              key={part}
              className="pos-picker-option"
              htmlFor={`${id}-dropdown-${part}`}
              onMouseDown={event => {
                // Keep focus inside the picker until the option click is handled.
                if (!(event.target instanceof HTMLInputElement)) event.preventDefault()
              }}
              onClick={event => {
                if (event.target instanceof HTMLInputElement) return
                event.preventDefault()
                togglePart(part)
              }}
            >

              <input
                type="checkbox"
                id={`${id}-dropdown-${part}`}

                checked={
                  value.includes(part)
                }

                onChange={() =>
                  togglePart(part)
                }
              />

              {renderOption(part)}

            </label>

          ))}

          <div className="pos-picker-footer">

            <button
              type="button"
              className="pos-picker-clear"
              disabled={value.length === 0}
              onClick={() => onChange([])}
            >
              Clear all
            </button>

            <button
              type="button"
              className="pos-picker-done"

              onClick={() => {

                setOpen(false)

                triggerRef.current?.focus()
              }}
            >
              Done
            </button>

          </div>

        </div>

      )}

    </div>

  )
}
