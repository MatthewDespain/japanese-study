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

/** Strict four-choice presentation for modules that require exactly four options.
 * Priority zero is the preferred pool. Search for three compatible distractors,
 * minimizing out-of-pool choices, rather than abandoning a valid question after
 * an unlucky greedy choice. Existing Vocabulary 2–4-choice behavior is unchanged. */
export function createFourChoiceQuestion(correct: StudyChoice, candidates: readonly RankedStudyChoice[], random: () => number = Math.random): MultipleChoiceQuestion | null {
  if (!correct.label.trim() || !correct.keys.length) return null
  const correctKeys = new Set(correct.keys)
  const valid = candidates.filter(c => c.id !== correct.id && c.label.trim() && c.keys.length && !c.keys.some(key => correctKeys.has(key)))
  const ordered = shuffleStudyItems(valid, random).sort((a, b) => a.priority - b.priority)
  // Identical key sets are interchangeable for compatibility. Keep the
  // highest-priority randomized representative to bound redundant searches.
  const seenKeys = new Set<string>()
  const unique = ordered.filter(c => {
    const key = JSON.stringify([...new Set(c.keys)].sort())
    if (seenKeys.has(key)) return false
    seenKeys.add(key)
    return true
  })
  if (unique.length < 3) return null
  const firstFallback = unique.findIndex(c => c.priority > 0)
  const preferredEnd = firstFallback < 0 ? unique.length : firstFallback
  const chosen: RankedStudyChoice[] = []
  const used = new Set(correct.keys)
  const usedIds = new Set([correct.id])
  function search(start: number, remaining: number, fallbackBudget: number): boolean {
    if (!remaining) return true
    // Avoid exploring quadratic impossible fallback budgets in a large
    // library when only the active entry (or a very small folder) is selected.
    if (unique.length - start < remaining || Math.max(0, preferredEnd - start) + fallbackBudget < remaining) return false
    for (let i = start; i <= unique.length - remaining; i++) {
      const c = unique[i]
      const cost = c.priority > 0 ? 1 : 0
      if (cost > fallbackBudget) {
        if (c.priority > 0 && fallbackBudget === 0) break
        continue
      }
      if (usedIds.has(c.id) || c.keys.some(key => used.has(key))) continue
      chosen.push(c); usedIds.add(c.id); c.keys.forEach(key => used.add(key))
      if (search(i + 1, remaining - 1, fallbackBudget - cost)) return true
      chosen.pop(); usedIds.delete(c.id); c.keys.forEach(key => used.delete(key))
    }
    return false
  }
  for (let budget = 0; budget <= 3; budget++) {
    if (search(0, 3, budget)) return {
      correctId: correct.id,
      choices: shuffleStudyItems([correct, ...chosen.map(({ id, label, keys }) => ({ id, label, keys }))], random),
    }
  }
  return null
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
