export const FORMATION_CATEGORIES = [
  { id: 'noun', label: 'Noun' },
  { id: 'i-adjective', label: 'い-adjective' },
  { id: 'na-adjective', label: 'な-adjective' },
  { id: 'verb', label: 'Verb' },
  { id: 'phrase', label: 'Phrase' },
  { id: 'exceptions', label: 'Exceptions' },
  { id: 'custom', label: 'Custom' }
] as const

export type FormationCategory = typeof FORMATION_CATEGORIES[number]['id']

export function isFormationCategory(value: unknown): value is FormationCategory {
  return typeof value === 'string' && FORMATION_CATEGORIES.some(category => category.id === value)
}
