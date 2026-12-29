import { isValidCourseLesson } from '../../../shared/data/courses'
import { createBuiltInFolders } from '../../../shared/folders/tree'

export interface IntegrityCheck {
  name: string
  issues: string[]
}

export interface IntegrityReport {
  counts: { words: number; cards: number; folders: number; memberships: number }
  checks: IntegrityCheck[]
  passed: number
  failed: number
}

type RecordData = Record<string, unknown>
const isRecord = (value: unknown): value is RecordData =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0
const idOf = (row: RecordData, index: number) => validId(row.id) ? row.id : `row ${index + 1}`

// Accept unknown data so corrupt raw JSON cannot masquerade as valid typed data.
export function inspectVocabularyIntegrity(vocabulary: unknown, folderData: unknown): IntegrityReport {
  const checks: IntegrityCheck[] = []
  const check = (name: string, issues: string[]) => checks.push({ name, issues })
  const shapeIssues: string[] = []
  function records(data: unknown, field: string): RecordData[] {
    if (!isRecord(data) || !Array.isArray(data[field])) {
      shapeIssues.push(`${field}: missing or invalid array`)
      return []
    }
    return data[field].filter((row: unknown, i: number): row is RecordData => {
      if (isRecord(row)) return true
      shapeIssues.push(`${field}[${i}]: invalid record`)
      return false
    })
  }
  const words = records(vocabulary, 'words')
  const cards = records(vocabulary, 'cards')
  const folders = records(folderData, 'folders')
  const memberships = records(folderData, 'memberships')
  for (const [label, data] of [['Vocabulary', vocabulary], ['Folder', folderData]] as const) {
    if (!isRecord(data) || ![1, 2, 3].includes(data.version as number)) shapeIssues.push(`${label}: unsupported storage version`)
  }
  words.forEach((word,i)=>{if(word.notes!==undefined&&typeof word.notes!=='string')shapeIssues.push('words['+i+']: invalid notes')})
  check('Valid storage structure and supported versions', shapeIssues)
  function uniqueIds(rows: RecordData[], reserved: readonly string[] = []) {
    const seen = new Set(reserved)
    const issues: string[] = []
    rows.forEach((row, i) => {
      if (!validId(row.id)) issues.push(`row ${i + 1}: invalid ID`)
      else if (seen.has(row.id)) issues.push(`${row.id}: duplicate or reserved ID`)
      else seen.add(row.id)
    })
    return issues
  }
  const builtIn = createBuiltInFolders().map(node => node.id)
  const wordIds = new Set(words.map(w => w.id).filter(validId))
  const folderIds = new Set(folders.map(f => f.id).filter(validId))
  check('Unique vocabulary IDs', uniqueIds(words))
  check('Unique flashcard IDs', uniqueIds(cards))
  check('Unique folder IDs', uniqueIds(folders, [...builtIn, 'main']))
  const seenMemberships = new Set<string>()
  const duplicateMemberships: string[] = []
  memberships.forEach((m, i) => {
    const key = JSON.stringify([m.wordId, m.folderId])
    if (seenMemberships.has(key)) duplicateMemberships.push(`row ${i + 1}: ${key}`)
    seenMemberships.add(key)
  })
  check('Unique memberships', duplicateMemberships)
  check('No orphaned flashcards', cards.flatMap((c, i) => wordIds.has(c.wordId as string) ? [] : [idOf(c, i)]))
  check('No orphaned memberships', memberships.flatMap((m, i) => wordIds.has(m.wordId as string) ? [] : [`row ${i + 1}: ${String(m.wordId)}`]))
  check('Valid folder memberships', memberships.flatMap((m, i) => folderIds.has(m.folderId as string) && !builtIn.includes(m.folderId as string) && m.folderId !== 'main' ? [] : [`row ${i + 1}: ${String(m.folderId)}`]))
  check('Valid academic assignments', words.flatMap((w, i) => {
    const valid = (w.course === '' && w.lesson === '') || (typeof w.course === 'string' && typeof w.lesson === 'string' && isValidCourseLesson(w.course, w.lesson))
    return valid ? [] : [`${idOf(w, i)}: ${String(w.course)} / ${String(w.lesson)}`]
  }))
  const validParents = new Set([...builtIn, ...folderIds])
  check('Valid folder parent references', folders.flatMap((f, i) => validParents.has(f.parentId as string) ? [] : [`${idOf(f, i)}: ${String(f.parentId)}`]))
  const parentById = new Map(folders.filter(f => validId(f.id)).map(f => [f.id as string, f.parentId]))
  const cycles = new Set<string>()
  const visited = new Set<string>()
  for (const start of parentById.keys()) {
    const path = new Set<string>()
    let current: unknown = start
    while (typeof current === 'string' && parentById.has(current) && !visited.has(current)) {
      if (path.has(current)) {
        let inCycle = false
        for (const id of path) {
          if (id === current) inCycle = true
          if (inCycle) cycles.add(id)
        }
        break
      }
      path.add(current)
      current = parentById.get(current)
    }
    for (const id of path) visited.add(id)
  }
  check('No circular folder hierarchies', [...cycles])
  const cardsByWord = new Map<string, RecordData[]>()
  for (const card of cards) {
    if (!validId(card.wordId)) continue
    const list = cardsByWord.get(card.wordId) ?? []
    list.push(card)
    cardsByWord.set(card.wordId, list)
  }
  check('No missing flashcards', [...wordIds].filter(id => (cardsByWord.get(id)?.length ?? 0) < 2))
  check('No excess flashcards', [...wordIds].filter(id => (cardsByWord.get(id)?.length ?? 0) > 2))
  const directionIssues = cards.flatMap((c, i) => c.direction === 'english-recall' || c.direction === 'japanese-recall' ? [] : [`${idOf(c, i)}: invalid direction`])
  for (const id of wordIds) {
    const list = cardsByWord.get(id) ?? []
    if (list.filter(c => c.direction === 'english-recall').length !== 1 || list.filter(c => c.direction === 'japanese-recall').length !== 1) directionIssues.push(`${id}: expected one card per direction`)
  }
  check('Correct flashcard directions', directionIssues)
  const failed = checks.filter(c => c.issues.length > 0).length
  return { counts: { words: words.length, cards: cards.length, folders: folders.length, memberships: memberships.length }, checks, passed: checks.length - failed, failed }
}
