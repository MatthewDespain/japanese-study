export const PARTS_OF_SPEECH = [
  'Noun',
  'Adjective',
  'Verb',
  'Adverb',
  'Expression',
  'Other'
] as const

export type PartOfSpeech =
  typeof PARTS_OF_SPEECH[number]

export function normalizePartOfSpeech(
  value: string
): PartOfSpeech {
  switch (value.trim().toLowerCase()) {
    case 'noun':
      return 'Noun'

    case 'adjective':
    case 'い-adjective':
    case 'な-adjective':
    case 'i-adjective':
    case 'na-adjective':
      return 'Adjective'

    case 'verb':
    case 'godan verb':
    case 'ichidan verb':
    case 'irregular verb':
      return 'Verb'

    case 'adverb':
      return 'Adverb'

    case 'expression':
      return 'Expression'

    default:
      return 'Other'
  }
}