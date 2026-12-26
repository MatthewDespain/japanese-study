import MultiSelectPicker from '../../../../shared/library/components/MultiSelectPicker'
import { PARTS_OF_SPEECH, PART_OF_SPEECH_CLASSES } from '../../data/partsOfSpeech'
import type { PartOfSpeech } from '../../data/partsOfSpeech'

export default function PartOfSpeechPicker({ value, onChange, placeholder = 'Select parts of speech', label = 'Parts of speech' }: {
  value: PartOfSpeech[]
  onChange: (values: PartOfSpeech[]) => void
  placeholder?: string
  label?: string
}) {
  return <MultiSelectPicker options={PARTS_OF_SPEECH} value={value} onChange={onChange} placeholder={placeholder} label={label} inline
    renderOption={part => <span className={`vocab-pos-tag ${PART_OF_SPEECH_CLASSES[part]}`}>{part}</span>}/>
}
