
import { useEffect, useId, useRef, useState } from 'react'

import {
  ChevronDown
} from 'lucide-react'

import {
  PARTS_OF_SPEECH,
  PART_OF_SPEECH_CLASSES
} from '../../data/partsOfSpeech'

import type {
  PartOfSpeech
} from '../../data/partsOfSpeech'


interface PartOfSpeechPickerProps {

  value: PartOfSpeech[]

  onChange: (
    values: PartOfSpeech[]
  ) => void

  placeholder?: string

  label?: string

}


export default function PartOfSpeechPicker({

  value,
  onChange,
  placeholder = 'Select parts of speech',
  label = 'Parts of speech'

}: PartOfSpeechPickerProps) {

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
    part: PartOfSpeech
  ) {

    const updated = value.includes(part)

      ? value.filter(
          item => item !== part
        )

      : [...value, part]

    onChange(
      PARTS_OF_SPEECH.filter(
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

      <div className="pos-picker-inline" role="group" aria-label={label}>
        {PARTS_OF_SPEECH.map(part => (
          <label key={part} className="pos-picker-option" htmlFor={`${id}-inline-${part}`}>
            <input
              type="checkbox"
              id={`${id}-inline-${part}`}
              checked={value.includes(part)}
              onChange={() => togglePart(part)}
            />
            <span className={`vocab-pos-tag ${PART_OF_SPEECH_CLASSES[part]}`}>
              {part}
            </span>
          </label>
        ))}
      </div>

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

              <span
                key={part}

                className={
                  `vocab-pos-tag ${PART_OF_SPEECH_CLASSES[part]}`
                }
              >
                {part}
              </span>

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

          {PARTS_OF_SPEECH.map(part => (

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

              <span
                className={
                  `vocab-pos-tag ${PART_OF_SPEECH_CLASSES[part]}`
                }
              >
                {part}
              </span>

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
