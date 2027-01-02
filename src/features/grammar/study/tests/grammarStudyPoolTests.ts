import { createFolderSelectionStore, selectedFolderIds } from '../../../../shared/folders/folderSelectionStore'
import { CUSTOM_CONTENT_FOLDER_ID, USF_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import { getEligibleCards } from '../../../../shared/study/engine/eligibility'
import { createStudySession, reconcileStudySession } from '../../../../shared/study/engine/session'
import { remapStudyDirections } from '../../../../shared/study/engine/completion'
import { readStudyPreferences, writeStudyPreferences } from '../../../../shared/study/engine/preferences'
import { createMemoryRepository } from '../../../../shared/storage/repository/tests/memoryRepository'
import { createGrammarRepository } from '../../storage/grammarRepository'
import { seedGrammarFolderFixture } from '../../storage/tests/grammarRepositoryTests'
import { GRAMMAR_RECALL_DIRECTIONS, grammarCardId } from '../../storage/grammarRecords'
import type { GrammarRepositoryRecords } from '../../storage/grammarRecords'
import { grammarStudyAdapter } from '../adapters/grammarStudyAdapter'
import { getGrammarPracticePool } from '../adapters/grammarStudyPool'
import { createGrammarStudyMemo } from '../adapters/grammarStudyMemo'
import { buildGrammarStudyLocations } from '../adapters/grammarStudyLocation'
import { GRAMMAR_PRACTICE_PREFERENCES_KEY, normalizeGrammarPracticePreferences, grammarPracticeDirections } from '../adapters/grammarStudyPreferences'

export async function runGrammarStudyPoolTests() {
  let passed = 0, failed = 0
  function check(label: string, ok: boolean) { if (ok) passed++; else { failed++; console.error('FAIL: ' + label) } }
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const now = 1798000000000
  const repo = createMemoryRepository<GrammarRepositoryRecords>()
  await seedGrammarFolderFixture(repo)
  const service = createGrammarRepository(repo)
  const empty = await service.read()
  const lessons = empty.nodes.filter(n => n.type === 'lesson')
  const lesson = lessons[0], secondLesson = lessons[1]
  const ids = (nodes: readonly FolderNode[]) => nodes.map(node => node.id)
  const mixed = GRAMMAR_RECALL_DIRECTIONS
  const japanese = ['japanese-recall'] as const
  const english = ['english-recall'] as const
  const cardId = grammarCardId
  const emptyPool = getGrammarPracticePool(empty, ids(empty.nodes), mixed)
  check('Empty repository produces no cards', emptyPool.cards.length === 0 && emptyPool.selectedEntryIds.size === 0)
  check('Empty repository remains uninitialized', (await service.read()).grammarRevision === null)
  const row = (id: string, grammar: string, folderIds: string[]) => ({
    id, input: { grammar, meaning: 'Meaning ' + id, formations: [], examples: [] }, folderIds,
  })
  const plan = await service.prepareCreate('study-fixture', empty, [
    row('z', '〜ながら', [lesson.id, 'shared-custom']),
    row('a', '〜てから', [secondLesson.id]),
    row('fallback', '〜前に', []),
  ], now)
  await service.commit(plan)
  const source = await service.read()
  const snapshotKey = JSON.stringify({ entries: source.entries, cards: source.cards, nodes: source.nodes, memberships: source.memberships, effective: [...source.effectiveFolderIds] })
  const all = ids(source.nodes)
  const pool = getGrammarPracticePool(source, all, mixed)
  const allCards = ['z', 'a', 'fallback'].flatMap(id => mixed.map(dir => cardId(id, dir)))
  check('Read existing six independent card IDs', equal(pool.orderedIds, allCards))
  check('Adapter returns IDs, direction and timestamp from records', pool.cards.every(c =>
    grammarStudyAdapter.getCardId(c) === c.id && grammarStudyAdapter.getCardEntryId(c) === c.entryId &&
    grammarStudyAdapter.getDirection(c) === c.direction && grammarStudyAdapter.getDueAt(c) === c.dueAt))
  check('Entry identity and default active metadata', source.entries.every(e => grammarStudyAdapter.getEntryId(e) === e.id) && pool.cards.every(c => !grammarStudyAdapter.isSuspended?.(c)))
  check('No new records or copies of cards', pool.cards.every(c => source.cards.includes(c)))
  check('All entry lookup references preserved', source.entries.every(e => pool.entriesById.get(e.id) === e))
  check('All card-to-entry references available even across directions', pool.cardEntries.size === 6 && pool.cards.every(c => pool.cardEntries.get(c.id) === c.entryId))
  check('Selected card lookup exact', pool.byId.size === 6 && pool.cards.every(c => pool.byId.get(c.id) === c))
  check('Japanese-only excludes English cards', equal(getGrammarPracticePool(source, all, japanese).orderedIds, allCards.filter(id => id.includes('japanese-recall'))))
  check('English-only excludes Japanese cards', equal(getGrammarPracticePool(source, all, english).orderedIds, allCards.filter(id => id.includes('english-recall'))))
  check('Empty directions produce no cards', getGrammarPracticePool(source, all, []).cards.length === 0)
  check('Multiple selected assignments deduplicate entry/cards', getGrammarPracticePool(source, [lesson.id, 'shared-custom', lesson.id], mixed).cards.length === 2)
  check('Fallback root selection includes unassigned point only', equal(getGrammarPracticePool(source, [CUSTOM_CONTENT_FOLDER_ID], mixed).orderedIds, allCards.slice(4)))
  check('Checked custom folder selects matching entries', equal(getGrammarPracticePool(source, ['shared-custom'], mixed).orderedIds, allCards.slice(0, 2)))
  check('Empty selection yields no pool', getGrammarPracticePool(source, [], mixed).cards.length === 0)
  check('Unknown selection ignored', getGrammarPracticePool(source, ['missing'], mixed).cards.length === 0)
  check('Unexpanded root is not re-expanded by pool', getGrammarPracticePool(source, [USF_FOLDER_ID], mixed).cards.length === 0)
  const selection = createFolderSelectionStore()
  selection.selectOnly([...source.nodes], USF_FOLDER_ID)
  check('Shared selection resolves descendants', equal(getGrammarPracticePool(source, selectedFolderIds(source.nodes, selection.getSnapshot()), mixed).orderedIds, allCards.slice(0, 4)))
  selection.toggle([...source.nodes], lesson.id)
  check('Partially deselected descendant stays excluded', equal(getGrammarPracticePool(source, selectedFolderIds(source.nodes, selection.getSnapshot()), mixed).orderedIds, allCards.slice(2, 4)))
  selection.selectAll()
  check('Shared select all includes fallback', getGrammarPracticePool(source, selectedFolderIds(source.nodes, selection.getSnapshot()), mixed).cards.length === 6)
  selection.clear()
  check('Shared clear empties pool', getGrammarPracticePool(source, selectedFolderIds(source.nodes, selection.getSnapshot()), mixed).cards.length === 0)
  const reordered = { ...source, entries: [...source.entries].reverse(), cards: [...source.cards].reverse() }
  check('Stable persisted order, not array order', equal(getGrammarPracticePool(reordered, all, mixed).orderedIds, allCards))
  const futureCards = source.cards.map((c, i) => i === 0 ? { ...c, dueAt: now + 999999, suspended: true } : c)
  check('Practice includes future/suspended cards', getGrammarPracticePool({ ...source, cards: futureCards }, all, mixed).cards.length === 6)
  check('Adapter independently recognizes suspension', grammarStudyAdapter.isSuspended?.(futureCards[0]) === true)
  const rawReview = getEligibleCards({ entries: source.entries, cards: futureCards, selectedEntryIds: pool.selectedEntryIds, directions: mixed, mode: 'review', now, adapter: grammarStudyAdapter })
  check('Shared basic Review filter recognizes due/suspension (not daily eligibility)', rawReview.length === 5 && !rawReview.includes(futureCards[0]))
  check('Orphan cards excluded and duplicate IDs deduplicated', equal(getGrammarPracticePool({ ...source, cards: [...source.cards, source.cards[0], { ...source.cards[0], id: 'orphan', entryId: 'missing' }] }, all, mixed).orderedIds, allCards))

  const memo = createGrammarStudyMemo()
  const flaggedSource={...source,cards:source.cards.map((card,i)=>({...card,flagged:i===0}))}
  const flagged=memo.practice(flaggedSource,all,mixed,true)
  check('Flagged Practice includes only flagged card',flagged.cards.length===1&&flagged.cards[0].id===source.cards[0].id)
  check('Flagged Flashcards and MCQ intersect selected recall and never include unflagged siblings',
    (['flashcards','mcq'] as const).every(format=>mixed.every(direction=>{
      const result=memo.practice(flaggedSource,all,grammarPracticeDirections({format,directions:[direction]}),true).cards
      return result.length===(source.cards[0].direction===direction?1:0)&&result.every(card=>card.flagged&&card.direction===direction)
    })))
  check('Typed flagged Practice accepts only flagged Japanese recall',getGrammarPracticePool(flaggedSource,all,grammarPracticeDirections({format:'typed',directions:mixed}),true).cards.length===(source.cards[0].direction==='japanese-recall'?1:0))
  check('Flagged Practice still intersects selected folders',getGrammarPracticePool(flaggedSource,[],mixed,true).cards.length===0)
  check('Flag filter invalidates memo and restores unfiltered pool',memo.practice(flaggedSource,all,mixed,false).cards.length===source.cards.length&&memo.practice(flaggedSource,all,mixed,true).cards.length===1)
  const bothFlagged={...source,cards:source.cards.map(card=>({...card,flagged:card.entryId===source.cards[0].entryId}))}
  check('Flagging second recall immediately adds its distinct card',memo.practice(bothFlagged,all,mixed,true).cards.length===2)
  check('Unflagging second recall removes its card',memo.practice(flaggedSource,all,mixed,true).cards.length===1)
  const cached = memo.practice(source, all, mixed)
  check('Memo reuses results across identical snapshot inputs', memo.practice({ ...source }, all, [...mixed].reverse()) === cached)
  check('Cache instances independent', createGrammarStudyMemo().practice(source, all, mixed) !== cached)
  const narrow = memo.practice(source, [lesson.id], mixed)
  check('Selection invalidates pool but preserves lookup identities', narrow.cards.length === 2 && narrow.entriesById === cached.entriesById && narrow.cardEntries === cached.cardEntries)
  const narrowedDirections = memo.practice(source, all, japanese)
  check('Direction invalidates pool', narrowedDirections.cards.length === 3 && narrowedDirections.byId.size === 3 && narrowedDirections.cardEntries.size === 6)
  const current = createStudySession(cached.orderedIds)
  const remapped = remapStudyDirections(current, narrowedDirections.orderedIds, id => narrowedDirections.cardEntries.get(id) ?? id)
  check('Shared direction remap preserves active entry', remapped.currentId === cardId('z', 'japanese-recall'))
  check('Shared reconciliation selects remaining card when active excluded', reconcileStudySession(current, allCards.slice(2,4), false).currentId === allCards[2])
  const edited = { ...source, entries: source.entries.map(e => e.id === 'z' ? { ...e, meaning: 'Edited' } : e) }
  const newPool = memo.practice(edited, all, mixed)
  check('Entry content replacement invalidates lookup', newPool.entriesById.get('z')?.meaning === 'Edited' && newPool.entriesById !== cached.entriesById)
  check('Card replacement invalidates lookup', memo.practice({ ...source, cards: futureCards }, all, mixed).byId.get(futureCards[0].id) === futureCards[0])
  check('Entry deletion excludes its cards', memo.practice({ ...source, entries: source.entries.slice(1) }, all, mixed).cards.length === 4)
  check('Membership replacement updates eligibility', memo.practice({ ...source, effectiveFolderIds: new Map([['z', [secondLesson.id]]]) }, [lesson.id], mixed).cards.length === 0)
  check('Node removal invalidates checked IDs', memo.practice({ ...source, nodes: source.nodes.filter(n => n.id !== lesson.id) }, [lesson.id], mixed).cards.length === 0)

  const location = memo.locations(source.nodes, source.effectiveFolderIds)
  check('Academic assignment takes precedence', location.get('z')?.startsWith('USF Modern Japanese / ') === true)
  check('Unassigned fallback path shown', location.get('fallback') === 'Custom Content')
  check('Location cache independent of study pool', memo.locations(source.nodes, source.effectiveFolderIds) === location)
  const custom = (id: string, name: string, parentId: string): FolderNode => ({ id, name, parentId, type:'custom' })
  const nodes = [...source.nodes,
    custom('long', 'A remarkably long folder name', CUSTOM_CONTENT_FOLDER_ID),
    custom('short', 'Z', CUSTOM_CONTENT_FOLDER_ID),
    custom('depth', 'B', 'short'),
    custom('alpha', 'A', 'short'),
    custom('slash', 'A / B / C', CUSTOM_CONTENT_FOLDER_ID),
    custom('deepest', 'Deepest', 'depth'),
  ]
  const locations = buildGrammarStudyLocations(nodes, new Map([
    ['depth', ['long', 'depth', 'slash']],
    ['tie', ['depth', 'alpha']],
    ['academic', ['deepest', lesson.id]],
    ['absent', ['missing']],
  ]))
  check('Deeper folder beats longer label and separator-like text', locations.get('depth') === 'Custom Content / Z / B')
  check('Equal depth resolves alphabetically', locations.get('tie') === 'Custom Content / Z / A')
  check('Academic lesson beats deeper custom folder', locations.get('academic')?.startsWith('USF Modern Japanese / ') === true)
  check('Missing assignment does not invent a location', locations.get('absent') === '')
  check('Node replacement invalidates path cache', memo.locations(source.nodes.map(n => n.id === CUSTOM_CONTENT_FOLDER_ID ? { ...n, name: 'Custom renamed' } : n), source.effectiveFolderIds).get('fallback') === 'Custom renamed')
  check('Membership replacement invalidates path cache', memo.locations(source.nodes, new Map([['fallback', ['shared-custom']]])).get('fallback') === 'Custom Content / Shared custom')

  const defaults = normalizeGrammarPracticePreferences(null)
  check('Default Japanese flashcards, stable order, manual shuffle, reading hidden', defaults.format === 'flashcards' && equal(defaults.directions, japanese) && defaults.sort === 'default' && !defaults.shuffle && !defaults.alwaysShowReading)
  check('Malformed settings safe default', equal(normalizeGrammarPracticePreferences({ format: 'unknown', directions: ['kanji'], sort: 'due', shuffle: true, alwaysShowReading: 'yes' }), defaults))
  const preferences = normalizeGrammarPracticePreferences({ format: 'mcq', directions: ['japanese-recall', 'english-recall', 'japanese-recall'], sort: 'due', shuffle: true, alwaysShowReading: true })
  check('Valid format and unique canonical mixed directions', preferences.format === 'mcq' && equal(preferences.directions, mixed) && preferences.alwaysShowReading && !preferences.shuffle && preferences.sort === 'default')
  check('Stored direction preference preserved independently of effective typed direction', equal(normalizeGrammarPracticePreferences({ format: 'typed', directions: mixed }).directions, mixed))
  const saved = new Map<string, string>([['japanese-study-vocabulary-practice-settings-v1', 'untouched']])
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key,value) } }
  check('Grammar preferences round trip in separate key', writeStudyPreferences(storage, GRAMMAR_PRACTICE_PREFERENCES_KEY, preferences) && equal(readStudyPreferences(storage, GRAMMAR_PRACTICE_PREFERENCES_KEY, normalizeGrammarPracticePreferences), preferences) && saved.get('japanese-study-vocabulary-practice-settings-v1') === 'untouched')
  saved.set(GRAMMAR_PRACTICE_PREFERENCES_KEY, '{broken')
  check('Corrupt storage value falls back safely', equal(readStudyPreferences(storage, GRAMMAR_PRACTICE_PREFERENCES_KEY, normalizeGrammarPracticePreferences), defaults))
  check('Read failure falls back safely', equal(readStudyPreferences({getItem:()=>{throw Error('blocked')}}, GRAMMAR_PRACTICE_PREFERENCES_KEY, normalizeGrammarPracticePreferences), defaults))

  const after = await service.read()
  check('Practice calculations never mutate input snapshot', snapshotKey === JSON.stringify({ entries: source.entries, cards: source.cards, nodes: source.nodes, memberships: source.memberships, effective: [...source.effectiveFolderIds] }))
  check('Repository revisions unchanged after study calculations', after.grammarRevision === source.grammarRevision && after.folderRevision === source.folderRevision)
  check('Stored entry and card content unchanged', equal(after.cards, source.cards) && equal(after.entries, source.entries) && equal(after.settings, source.settings))
  const query = {kind:'page',filter:{kind:'all'},limit:100} as const
  const scope = {collectionId:'local-user',feature:'grammar'}
  const history = await repo.read(scope,'reviewHistory',query,after.grammarRevision)
  const usage = await repo.read(scope,'dailyUsage',query,after.grammarRevision)
  check('No review event or daily usage records written', history.records.length === 0 && usage.records.length === 0)
  return { passed, failed }
}
