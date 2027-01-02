/** Ordered row-major for the three-column Add/Edit vocabulary picker. */
export const PARTS_OF_SPEECH = [
  'Noun', 'い-Adjective', 'な-Adjective',
  'Adverb', 'る-Verb', 'う-Verb',
  'Expression', 'Counter', 'Other'
] as const

export type PartOfSpeech = typeof PARTS_OF_SPEECH[number]

const POS_ALIASES: Readonly<Record<string, PartOfSpeech>> = {
  noun: 'Noun', nouns: 'Noun', n: 'Noun', 'n.': 'Noun', '名詞': 'Noun',
  'い-adjective': 'い-Adjective', 'i-adjective': 'い-Adjective', 'i adjective': 'い-Adjective', 'い形容詞': 'い-Adjective', '形容詞': 'い-Adjective',
  'な-adjective': 'な-Adjective', 'na-adjective': 'な-Adjective', 'na adjective': 'な-Adjective', 'な形容詞': 'な-Adjective', '形容動詞': 'な-Adjective',
  'る-verb': 'る-Verb', 'ru-verb': 'る-Verb', 'ru verb': 'る-Verb',
  '1-dan verb': 'る-Verb', '1dan verb': 'る-Verb', '1 dan verb': 'る-Verb',
  'ichidan verb': 'る-Verb', ichidan: 'る-Verb', '一段動詞': 'る-Verb', '一段': 'る-Verb',
  'う-verb': 'う-Verb', 'u-verb': 'う-Verb', 'u verb': 'う-Verb',
  '5-dan verb': 'う-Verb', '5dan verb': 'う-Verb', '5 dan verb': 'う-Verb',
  'godan verb': 'う-Verb', godan: 'う-Verb', '五段動詞': 'う-Verb', '五段': 'う-Verb',
  adverb: 'Adverb', adverbs: 'Adverb', adv: 'Adverb', 'adv.': 'Adverb', '副詞': 'Adverb',
  expression: 'Expression', expressions: 'Expression', expr: 'Expression', phrase: 'Expression', '表現': 'Expression',
  counter: 'Counter', counters: 'Counter', 'counter word': 'Counter', '助数詞': 'Counter',
  other: 'Other', 'その他': 'Other',
}

/** Strict parser for imports; unknown tokens remain distinguishable from Other. */
export function recognizePartOfSpeech(value: string): PartOfSpeech | undefined {
  const key = value.normalize('NFKC').trim().toLowerCase().replace(/[‐‑–—−]/g, '-').replace(/\s+/g, ' ')
  return Object.hasOwn(POS_ALIASES, key) ? POS_ALIASES[key] : undefined
}

export function normalizePartOfSpeech(value: string): PartOfSpeech {
  return recognizePartOfSpeech(value) ?? 'Other'
}

export function parsePartsOfSpeech(value: string): PartOfSpeech[] {
  const selected = new Set(value.split(',').map(part => part.trim()).filter(Boolean).map(normalizePartOfSpeech))
  return PARTS_OF_SPEECH.filter(part => selected.has(part))
}

export function formatPartsOfSpeech(values: readonly PartOfSpeech[]): string {
  return PARTS_OF_SPEECH.filter(part => values.includes(part)).join(', ')
}

export function normalizePartsOfSpeech(value: string): string {
  return formatPartsOfSpeech(parsePartsOfSpeech(value))
}

export const PART_OF_SPEECH_CLASSES: Record<PartOfSpeech, string> = {
  Noun: 'pos-noun',
  'い-Adjective': 'pos-adjective',
  'な-Adjective': 'pos-adjective',
  Adverb: 'pos-adverb',
  'る-Verb': 'pos-verb',
  'う-Verb': 'pos-verb',
  Expression: 'pos-expression',
  Counter: 'pos-counter',
  Other: 'pos-other',
}
