import { readActiveTab, writeActiveTab } from '../tabStorage'

export function runTabStorageTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) { if (condition) passed++; else { failed++; console.error(label) } }
  const values = new Map<string, string>()
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
  const allowed = ['library', 'practice', 'review'] as const
  const read = () => readActiveTab(storage, 'vocab', allowed, 'library')
  check('Missing tab defaults to Library', read() === 'library')
  check('Practice is saved and restored', writeActiveTab(storage, 'vocab', 'practice') && read() === 'practice')
  check('Review is saved and restored', writeActiveTab(storage, 'vocab', 'review') && read() === 'review')
  check('Library is saved and restored', writeActiveTab(storage, 'vocab', 'library') && read() === 'library')
  writeActiveTab(storage, 'grammar', 'review')
  check('Page keys are independent', read() === 'library')
  values.set('vocab', 'obsolete')
  check('Invalid stored tab defaults to Library', read() === 'library')
  check('Read failures default safely', readActiveTab({ getItem: () => { throw new Error('blocked') } }, 'vocab', allowed, 'library') === 'library')
  check('Write failures are reported', !writeActiveTab({ setItem: () => { throw new Error('blocked') } }, 'vocab', 'practice'))
  return { passed, failed }
}
