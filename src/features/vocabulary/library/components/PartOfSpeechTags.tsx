import {
  parsePartsOfSpeech,
  PART_OF_SPEECH_CLASSES
} from '../../data/partsOfSpeech'

interface PartOfSpeechTagsProps {

  value: string

}

export default function PartOfSpeechTags({
  value
}: PartOfSpeechTagsProps) {

  const parts = parsePartsOfSpeech(value)

  if (parts.length === 0) {

    return (
      <span className="vocab-pos-empty">
        —
      </span>
    )
  }

  return (

    <span className="vocab-pos-tags">

      {parts.map(part => (

        <span
          key={part}
          className={
            `vocab-pos-tag ${PART_OF_SPEECH_CLASSES[part]}`
          }
        >
          {part}
        </span>

      ))}

    </span>

  )
}