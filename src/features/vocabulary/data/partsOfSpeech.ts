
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


// ========================================
// Normalize a single part of speech
// ========================================

export function normalizePartOfSpeech(
  value: string
): PartOfSpeech {

  const normalized = value
    .normalize('NFKC')
    .trim()
    .toLowerCase()

  switch (normalized) {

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


// ========================================
// Parse multiple parts of speech
// ========================================

export function parsePartsOfSpeech(
  value: string
): PartOfSpeech[] {

  const selected = new Set(
    value
      .split(',')
      .map(part => part.trim())
      .filter(Boolean)
      .map(normalizePartOfSpeech)
  )

  // Return categories in a consistent order.

  return PARTS_OF_SPEECH.filter(
    part => selected.has(part)
  )
}


// ========================================
// Format multiple parts of speech
// ========================================

export function formatPartsOfSpeech(
  values: readonly PartOfSpeech[]
): string {

  return PARTS_OF_SPEECH
    .filter(part => values.includes(part))
    .join(', ')
}


// ========================================
// Normalize a complete selection
// ========================================

export function normalizePartsOfSpeech(
  value: string
): string {

  return formatPartsOfSpeech(
    parsePartsOfSpeech(value)
  )
}


// ========================================
// Part-of-speech color classes
// ========================================

export const PART_OF_SPEECH_CLASSES:
  Record<PartOfSpeech, string> = {

    Noun: 'pos-noun',

    Adjective: 'pos-adjective',

    Verb: 'pos-verb',

    Adverb: 'pos-adverb',

    Expression: 'pos-expression',

    Other: 'pos-other'

  }
