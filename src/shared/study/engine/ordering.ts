import { shuffleStudyItems } from './queue'
export function seededStudyOrder(ids: readonly string[], seed: number): string[] {
  let state = seed >>> 0
  return shuffleStudyItems([...new Set(ids)].sort(), () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  })
}
