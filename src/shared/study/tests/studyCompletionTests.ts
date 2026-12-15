import { countStudiedCards, countStudiedTerms, isLastStudyCard, remapStudyDirections } from '../engine/completion'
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
  check('Mixed directions count unique terms', countStudiedTerms(new Set(['a:en','a:ja','b:en']), mixed.queue, entry) === 2)
  check('Prior direction visits still count', countStudiedTerms(new Set(['a:en','b:en']), opposite.queue, entry) === 2)
  check('Removed folders excluded from count', countStudiedTerms(new Set(['a:en','b:en']), ['c:ja'], entry) === 0)
  check('Distinct cards include both directions', countStudiedCards(new Set(['a:en','a:ja','b:en'])) === 3)
  check('Empty card history counts zero', countStudiedCards(new Set()) === 0)
  return { passed, failed }
}
