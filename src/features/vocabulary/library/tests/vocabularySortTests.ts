import { compareVocabularyJapanese, compareVocabularyMeaning, createVocabularyJapaneseComparator } from '../utils/vocabularySort'
import { createSortKey } from '../../../../shared/library/sortKeys'
import { sortLibraryEntries } from '../../../../shared/library/view'
import { buildVocabularyFolderDisplay, compareVocabularyFolders } from '../../folders/utils/vocabularyFolderDisplay'
import type { VocabularyFolderTag } from '../../folders/utils/vocabularyFolderDisplay'
import { createVocabularyFixture } from '../../benchmarks/vocabularyFixture'
import type { VocabularyWord } from '../../types/vocab'

export function runVocabularySortTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else { failed++; console.error(label) }
  }
  const oldJapanese = (a: VocabularyWord, b: VocabularyWord) =>
    (a.furigana.trim() || a.japanese).replace(/[[\]]/g, '').localeCompare((b.furigana.trim() || b.japanese).replace(/[[\]]/g, ''), 'ja', { numeric: true, sensitivity: 'base' }) || a.japanese.localeCompare(b.japanese, 'ja', { numeric: true })
  const oldMeaning = (a: VocabularyWord, b: VocabularyWord) => a.meaning.localeCompare(b.meaning, 'en', { numeric: true, sensitivity: 'base' })
  const oldPath = (a: VocabularyFolderTag, b: VocabularyFolderTag) => a.path.localeCompare(b.path, 'en', { numeric: true, sensitivity: 'base' }) || a.path.localeCompare(b.path, 'en') || a.id.localeCompare(b.id)
  const oldFolders = (a: readonly VocabularyFolderTag[], b: readonly VocabularyFolderTag[]) => {
    const rank = (tag?: VocabularyFolderTag) => tag?.kind === 'academic' ? 0 : tag?.kind === 'custom' ? 1 : 2
    const firstA = a[0], firstB = b[0]
    const order = rank(firstA) - rank(firstB)
    if (order) return order
    if (!firstA || !firstB) return Number(!firstA) - Number(!firstB)
    if (firstA.kind === 'academic') return firstA.courseOrder - firstB.courseOrder || firstA.lessonOrder - firstB.lessonOrder
    if (firstA.kind === 'custom') {
      for (let i = 0; i < Math.min(a.length, b.length); i++) { const order = oldPath(a[i], b[i]); if (order) return order }
      return a.length - b.length
    }
    return 0
  }
  const fixture = createVocabularyFixture({ size: 100, seed: 42, history: 0 })
  const base = fixture.data.words[0]
  const words = [...fixture.data.words, ...['か','が','カ','ｶ','今日','きょう','語2','語10',''].map((japanese,i) => ({ ...base, id: `edge-${i}`, japanese, furigana: i === 4 ? '[きょう]' : i === 5 ? '  ' : '', meaning: ['Éclair','eclair','Item 2','item 10','same','same','Ａ','a',''][i] }))]
  const original = JSON.stringify(words)
  const tags = buildVocabularyFolderDisplay(words, fixture.nodes, fixture.folderData.memberships)
  const folderCompare = (a: VocabularyWord, b: VocabularyWord) => compareVocabularyFolders(tags.get(a.id) ?? [], tags.get(b.id) ?? [])
  const folderReference = (a: VocabularyWord, b: VocabularyWord) => oldFolders(tags.get(a.id) ?? [], tags.get(b.id) ?? [])
  for (const direction of ['asc','desc'] as const) {
    for (const [name, actual, reference] of [['Japanese',compareVocabularyJapanese,oldJapanese],['English',compareVocabularyMeaning,oldMeaning],['Folders',folderCompare,folderReference]] as const) {
      const expected = sortLibraryEntries(words,direction,reference)
      check(`${name} ${direction} exact stable order`, sortLibraryEntries(words,direction,actual).every((word,i) => word === expected[i]))
    }
    const expected = sortLibraryEntries(words,direction,oldJapanese)
    check(`Cold Japanese ${direction}`, sortLibraryEntries(words,direction,createVocabularyJapaneseComparator()).every((word,i) => word === expected[i]))
  }
  check('No mutation', JSON.stringify(words) === original)
  const edited = { ...base, japanese: 'あ', furigana: '[あ]' }
  const other = { ...base, japanese: 'ん', furigana: '[ん]' }
  check('Initial reading', compareVocabularyJapanese(edited,other) < 0)
  edited.furigana = '[んん]'
  check('Edited reading invalidates key', Math.sign(compareVocabularyJapanese(edited,other)) === Math.sign(oldJapanese(edited,other)))
  edited.furigana = ''
  edited.japanese = 'んん'
  check('Fallback spelling edit invalidates key', Math.sign(compareVocabularyJapanese(edited,other)) === Math.sign(oldJapanese(edited,other)))
  check('Replacement independent', compareVocabularyJapanese({...edited, japanese:'あ'},other) < 0)
  let builds = 0
  const key = createSortKey((entry: {text:string; metadata:number}) => entry.text, value => { builds++; return value.trim() })
  const item = {text:' ',metadata:0}
  check('Empty derived key cached', key(item) === '' && key(item) === '' && builds === 1)
  item.metadata++
  check('Unrelated field reuses key', key(item) === '' && builds === 1)
  item.text = ' A '
  check('Changed source rebuilds key', key(item) === 'A' && builds === 2)
  check('Replacement builds key independently', key({...item}) === 'A' && builds === 3)
  const custom = (id:string,path:string): VocabularyFolderTag => ({id,path,name:path,kind:'custom',courseOrder:-1,lessonOrder:-1})
  const cases = [[],[custom('a','Folder 2')],[custom('b','Folder 10')],[custom('c','folder 2')],[custom('d','Folder 2')],[custom('a','Folder 2'),custom('e','Other')]]
  check('Folder natural, exact, ID, length and empty ties', cases.every(a => cases.every(b => Math.sign(compareVocabularyFolders(a,b)) === Math.sign(oldFolders(a,b)))))
  return {passed,failed}
}
