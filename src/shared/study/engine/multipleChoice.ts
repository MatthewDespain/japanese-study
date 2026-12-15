import { shuffleStudyItems } from './queue'

export interface StudyChoice {
  id: string
  label: string
  /** Canonical answer variants used to reject ambiguous choices. */
  keys: readonly string[]
}
export interface MultipleChoiceQuestion {
  correctId: string
  choices: readonly StudyChoice[]
}
export interface RankedStudyChoice extends StudyChoice { priority: number }

/** Select unique, non-overlapping answers in priority order; randomize within tiers. */
export function createMultipleChoice(correct: StudyChoice, candidates: readonly RankedStudyChoice[], random: () => number = Math.random): MultipleChoiceQuestion | null {
  if (!correct.label.trim() || !correct.keys.length) return null
  const choices: StudyChoice[] = [correct]
  const usedIds = new Set([correct.id])
  const usedKeys = new Set(correct.keys)
  const tiers = [...new Set(candidates.map(c => c.priority))].sort((a,b) => a-b)
  for (const tier of tiers) {
    for (const candidate of shuffleStudyItems(candidates.filter(c => c.priority === tier), random)) {
      if (usedIds.has(candidate.id) || !candidate.label.trim() || !candidate.keys.length || candidate.keys.some(k => usedKeys.has(k))) continue
      choices.push(candidate)
      usedIds.add(candidate.id)
      candidate.keys.forEach(k => usedKeys.add(k))
      if (choices.length === 4) break
    }
    if (choices.length === 4) break
  }
  return choices.length < 2 ? null : { correctId: correct.id, choices: shuffleStudyItems(choices, random) }
}

/** Ignore invalid or repeated submissions. */
export function submitStudyChoice(question: MultipleChoiceQuestion, previous: string | null, choiceId: string): string | null {
  return previous ?? (question.choices.some(c => c.id === choiceId) ? choiceId : null)
}

export function studyChoiceResult(question: MultipleChoiceQuestion, selected: string | null): 'correct' | 'incorrect' | null {
  return selected === null || !question.choices.some(c => c.id === selected) ? null : selected === question.correctId ? 'correct' : 'incorrect'
}

/** Deterministic per-presentation randomness avoids moving options on rerender. */
export function createStudyRandom(key: string): () => number {
  let seed = 2166136261
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
}
