import { incorrectStudyIds } from './retry'

/** Temporary response history, independent of any scheduler or storage adapter. */
export interface TypedResponse { text: string; result: 'correct' | 'incorrect' | null }
export type TypedHistory = ReadonlyMap<string, TypedResponse>
export const emptyTypedResponse: TypedResponse = { text: '', result: null }
export function normalizeTypedAnswer(value: string): string {
  return value.normalize('NFKC').trim()
}
export function matchesTypedAnswer(value: string, accepted: readonly string[]): boolean {
  const normalized = normalizeTypedAnswer(value)
  return normalized.length > 0 && accepted.some(answer => normalizeTypedAnswer(answer) === normalized)
}
export function changeTypedAnswer(history: TypedHistory, id: string, text: string): TypedHistory {
  const current = history.get(id)
  if (current?.result || current?.text === text) return history
  return new Map(history).set(id, { text, result: null })
}
/** Feature-specific matching is supplied by the caller; Vocabulary retains exact normalized matching. */
export type TypedAnswerMatcher = (value: string, accepted: readonly string[]) => boolean
export function submitTypedAnswer(history: TypedHistory, id: string, accepted: readonly string[], matches: TypedAnswerMatcher = matchesTypedAnswer): TypedHistory {
  const current = history.get(id)
  if (!current || current.result || !normalizeTypedAnswer(current.text)) return history
  return new Map(history).set(id, { ...current, result: matches(current.text, accepted) ? 'correct' : 'incorrect' })
}
export function typedAnswerScore(history: TypedHistory, ids: readonly string[]) {
  let correct = 0, incorrect = 0
  for (const id of new Set(ids)) {
    const result = history.get(id)?.result
    if (result === 'correct') correct++
    if (result === 'incorrect') incorrect++
  }
  return { correct, incorrect, attempted: correct + incorrect }
}
export function shouldSubmitTypedKey(event: { key: string; isComposing: boolean; keyCode: number; repeat: boolean }): boolean {
  return event.key === 'Enter' && !event.isComposing && event.keyCode !== 229 && !event.repeat
}

/** Enter submits a nonblank draft first, then advances. ArrowRight remains a caret key until submission. */
export function typedInputAction(event: { key: string; isComposing: boolean; keyCode: number; repeat: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; shiftKey?: boolean }, response: TypedResponse): 'submit' | 'next' | null {
  if (event.isComposing || event.keyCode === 229 || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return null
  if (event.key === 'Enter') return response.result === null && normalizeTypedAnswer(response.text) ? 'submit' : 'next'
  if (event.key === 'ArrowRight' && response.result !== null) return 'next'
  return null
}

export function incorrectTypedIds(history: TypedHistory, ids: readonly string[]): string[] {
  return incorrectStudyIds(ids, id => history.get(id)?.result)
}
