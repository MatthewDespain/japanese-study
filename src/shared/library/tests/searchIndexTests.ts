import { createSearchIndex } from '../searchIndex'

export function runSearchIndexTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  let builds = 0
  const index = createSearchIndex((entry: { text: string; metadata: string }) => [entry.text], fields => { builds++; return fields.join(' ').toLowerCase() })
  const entry = { text: 'Alpha', metadata: 'a' }
  check('Cold entry builds once', index(entry) === 'alpha' && builds === 1)
  check('Repeated lookup reuses prepared text', index(entry) === 'alpha' && builds === 1)
  entry.metadata = 'b'
  check('Metadata change does not invalidate text', index(entry) === 'alpha' && builds === 1)
  entry.text = 'Beta'
  check('In-place textual change invalidates cache', index(entry) === 'beta' && builds === 2)
  const replacement = { ...entry, text: 'Gamma' }
  check('Replacement has independent cache entry', index(replacement) === 'gamma' && builds === 3)
  check('Original entry remains independent', index(entry) === 'beta' && builds === 3)
  check('Empty text is cached', index({ text: '', metadata: '' }) === '' && builds === 4)
  const fields = ['a']
  const mutable = createSearchIndex(() => fields, values => values.join(' '))
  const key = {}
  const original = mutable(key)
  fields[0] = 'b'
  check('Field arrays are snapshotted', original === 'a' && mutable(key) === 'b')
  fields.push('c')
  check('Field count changes invalidate cache', mutable(key) === 'b c')
  const empty = { text: '', metadata: '' }
  index(empty)
  const before = builds
  check('Empty derived string is reused', index(empty) === '' && builds === before)
  return { passed, failed }
}
