export const JLPT_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
export type JLPTLevel = typeof JLPT_LEVELS[number]

export function isJLPTLevel(value: unknown): value is JLPTLevel {
  return typeof value === 'string' && JLPT_LEVELS.some(level => level === value)
}
