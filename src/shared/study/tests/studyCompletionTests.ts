import { getStudyCompletionCounts, recordStudiedCard, resumeStudyCompletion, isLastStudyCard, remapStudyDirections } from '../engine/completion'
import { createStudySession } from '../engine/session'

export function runStudyCompletionTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const entry = (id: string) => id.split(':')[0]
  const session = { queue: ['b:en','a:en','c:en'], currentId: 'a:en', revealed: true }
  const opposite = remapStudyDirections(session, ['a:ja','b:ja','c:ja'], entry)
  check('Opposite direction preserves current term and shuffled order', opposite.queue.join() === 'b:ja,a:ja,c:ja' && opposite.currentId === 'a:ja')
  check('Changed prompt hides answer', !opposite.revealed)
  const mixed = remapStudyDirections(session, ['a:ja','a:en','b:ja','b:en','c:ja','c:en'], entry)
  check('Mixed retains exact active card', mixed.currentId === 'a:en' && mixed.revealed)
  check('Mixed includes each direction once', mixed.queue.length === 6 && new Set(mixed.queue).size === 6)
  check('Collapse mixed preserves term order', remapStudyDirections(mixed, ['a:ja','b:ja','c:ja'], entry).queue.join() === 'b:ja,a:ja,c:ja')
  check('Empty pool clears active', remapStudyDirections(session, [], entry).currentId === null)
  check('Missing term uses bounded position', remapStudyDirections(session, ['b:ja','c:ja'], entry).currentId === 'c:ja')
  check('Original session unchanged', session.queue.join() === 'b:en,a:en,c:en' && session.revealed)
  check('Final card eligible to finish', isLastStudyCard({...session, currentId:'c:en'}))
  check('Earlier card not final', !isLastStudyCard(session))
  check('Empty queue cannot finish', !isLastStudyCard(createStudySession([])))
  check('Single card can finish', isLastStudyCard(createStudySession(['a:en'])))
  const studied = new Set(['a:en','a:ja','b:en'])
  const counts = getStudyCompletionCounts(studied, mixed.queue, studied)
  check('Mixed directions count each revealed card', counts.terms === 3)
  check('Mixed directions count unique cards', counts.cards === 3)
  const oppositeCounts = getStudyCompletionCounts(studied, opposite.queue, studied)
  check('Opposite directions excluded from both counts', oppositeCounts.terms === 1 && oppositeCounts.cards === 1)
  const removed = getStudyCompletionCounts(studied, ['c:ja'], studied)
  check('Removed folders excluded from both counts', removed.terms === 0 && removed.cards === 0)
  check('Empty card history counts zero', getStudyCompletionCounts(new Set(), mixed.queue, new Set()).cards === 0)
  let actual: ReadonlySet<string> = new Set()
  // Folder previews change the queue but do not record any study action.
  check('Initial display does not count', getStudyCompletionCounts(actual, ['a:en'], actual).cards === 0)
  check('Folder preview does not count', getStudyCompletionCounts(actual, ['b:en'], actual).terms === 0)
  actual = recordStudiedCard(actual, 'b:en')
  check('Explicit study action counts', getStudyCompletionCounts(actual, ['b:en'], actual).cards === 1)
  check('Repeated study of same card is deduplicated', recordStudiedCard(actual, 'b:en') === actual)
  check('Empty active card does not count', recordStudiedCard(actual, null) === actual)
  actual = recordStudiedCard(actual, 'c:en')
  check('Single direction totals match after changing folders', (() => { const c = getStudyCompletionCounts(actual, ['c:en','d:en'], actual); return c.terms === 1 && c.cards === 1 })())
  check('Duplicate queue IDs cannot inflate counts', getStudyCompletionCounts(actual, ['c:en','c:en'], actual).cards === 1)
  const finished = { finished: true, motion: 0, direction: 1 as -1 | 1, session, studied: actual }
  const resumed = resumeStudyCompletion(finished)
  check('Go back triggers Previous animation even for one card', !resumed.finished && resumed.direction === -1 && resumed.motion === 1)
  check('Go back preserves card and study history', resumed.session === session && resumed.studied === actual)
  check('Go back is inert outside completion', resumeStudyCompletion(resumed) === resumed)
  const traversed = new Set(['a:en','b:en','c:en','d:en'])
  const revealed = new Set(['a:en','c:en'])
  const partial = getStudyCompletionCounts(traversed, [...traversed], revealed)
  check('Skipping answers counts traversal but not completion', partial.cards === 4 && partial.terms === 2)
  check('No answers revealed means zero completed', getStudyCompletionCounts(traversed, [...traversed], new Set()).terms === 0)
  check('Removed revealed cards cannot inflate completion', getStudyCompletionCounts(traversed, ['b:en','d:en'], revealed).terms === 0)
  check('Repeated reveals do not inflate completion', recordStudiedCard(revealed, 'a:en') === revealed)
  return { passed, failed }
}
