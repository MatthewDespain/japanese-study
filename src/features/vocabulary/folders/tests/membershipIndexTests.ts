import { buildMembershipIndex } from '../../../../shared/folders/membership'
import { getDescendantIds } from '../../../../shared/folders/tree'
import { createVocabularyFixture } from '../../benchmarks/vocabularyFixture'
import { createWordFolderLookup, getWordFolderIds, getDirectFolderWords, getFolderWords, getSelectedFolderWords } from '../utils/vocabularyFolderMembership'

export function runMembershipIndexTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const rows = [{ entryId: 'a', folderId: 'x' }, { entryId: 'a', folderId: 'x' }, { entryId: 'a', folderId: 'y' }, { entryId: 'b', folderId: 'missing' }]
  const index = buildMembershipIndex(rows, row => row.entryId, id => id !== 'missing')
  check('Deduplication and insertion order', [...index.get('a') ?? []].join() === 'x,y')
  check('Invalid folder excluded', !index.has('b'))
  check('Unknown entry excluded', !index.has('unknown'))
  check('Empty membership index', buildMembershipIndex([], (row: typeof rows[number]) => row.entryId, () => true).size === 0)
  check('Generic input unchanged', rows.length === 4)
  for (const seed of [1, 42, 91]) {
    const { data: { words }, folderData: { memberships }, nodes } = createVocabularyFixture({ size: 100, seed, history: 0 })
    const first = words[0]
    const custom = nodes.find(node => node.type === 'custom')!
    const augmented = [...memberships, { wordId: first.id, folderId: custom.id }, { wordId: first.id, folderId: custom.id }, { wordId: first.id, folderId: 'missing' }, { wordId: first.id, folderId: nodes[0].id }]
    const before = JSON.stringify({ words, nodes, augmented })
    const legacy = (word: typeof first) => getWordFolderIds(word, nodes, augmented)
    const lookup = createWordFolderLookup(nodes, augmented)
    const ids = (entries: typeof words) => entries.map(word => word.id).join(',')
    check(`Exact folder order and fallback seed ${seed}`, words.every(word => JSON.stringify(lookup(word)) === JSON.stringify(legacy(word))))
    check(`Direct selection equivalence seed ${seed}`, nodes.every(node => ids(getDirectFolderWords(node.id, nodes, words, augmented)) === ids(words.filter(word => legacy(word).includes(node.id)))))
    check(`Recursive selection equivalence seed ${seed}`, nodes.every(node => { const descendants = new Set(getDescendantIds(nodes, node.id)); return ids(getFolderWords(node.id, nodes, words, augmented)) === ids(words.filter(word => legacy(word).some(id => descendants.has(id)))) }))
    check(`Selected folders equivalence seed ${seed}`, [[], ['missing'], nodes.map(node => node.id), [custom.id, custom.id, 'missing']].every(selection => { const valid = new Set(selection.filter(id => nodes.some(node => node.id === id))); return ids(getSelectedFolderWords(selection, nodes, words, augmented)) === ids(words.filter(word => legacy(word).some(id => valid.has(id)))) }))
    check(`Rebuild after folder deletion seed ${seed}`, words.every(word => JSON.stringify(createWordFolderLookup(nodes.filter(node => node.id !== custom.id), augmented)(word)) === JSON.stringify(getWordFolderIds(word, nodes.filter(node => node.id !== custom.id), augmented))))
    check(`Rebuild after membership removal seed ${seed}`, words.every(word => JSON.stringify(createWordFolderLookup(nodes, [])(word)) === JSON.stringify(getWordFolderIds(word, nodes, []))))
    check(`No input mutations seed ${seed}`, JSON.stringify({ words, nodes, augmented }) === before)
  }
  return { passed, failed }
}
