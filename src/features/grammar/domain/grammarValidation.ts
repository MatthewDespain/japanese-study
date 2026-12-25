import { isFormationCategory } from '../data/formationCategories'
import { isJLPTLevel } from '../data/jlptLevels'
import type { GrammarEntry, GrammarExample, GrammarFormation, GrammarInput } from '../types/grammar'
import { findDuplicateGrammarName, normalizeGrammarName } from './grammarIdentity'

export type GrammarIssueCode = 'required' | 'invalid-type' | 'invalid-value' | 'duplicate-id' | 'duplicate-name'
export interface GrammarValidationIssue {
  path: string
  code: GrammarIssueCode
  message: string
}
export type GrammarValidationResult<T> = { ok: true; value: T } | { ok: false; issues: GrammarValidationIssue[] }

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const timestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/** Validate without mutating input, generating IDs, or writing to storage.
 * Each nested row is explicit: blank added rows are errors, not silently dropped. */
export function validateGrammarInput(
  input: unknown,
  entries: readonly Pick<GrammarEntry, 'id' | 'grammar'>[] = [],
  excludeId?: string
): GrammarValidationResult<GrammarInput> {
  const issues: GrammarValidationIssue[] = []
  const issue = (path: string, code: GrammarIssueCode, message: string) => issues.push({ path, code, message })
  if (!object(input)) return { ok: false, issues: [{ path: '', code: 'invalid-type', message: 'Expected a grammar entry.' }] }
  function text(value: unknown, path: string, required = false, preserve = false): string | undefined {
    if (value === undefined && !required) return undefined
    if (value === undefined && required) { issue(path, 'required', 'This field is required.'); return undefined }
    if (typeof value !== 'string') { issue(path, 'invalid-type', 'Expected text.'); return undefined }
    if (!value.trim()) {
      if (required) issue(path, 'required', 'This field is required.')
      return undefined
    }
    return preserve ? value : value.trim()
  }
  function rowId(value: unknown, path: string, ids: Set<string>) {
    const id = text(value, path, true, true)
    if (!id) return undefined
    if (id !== id.trim()) { issue(path, 'invalid-value', 'IDs must not contain surrounding whitespace.'); return undefined }
    if (ids.has(id)) issue(path, 'duplicate-id', 'Row identifiers must be unique.')
    ids.add(id)
    return id
  }
  const grammar = text(input.grammar, 'grammar', true)
  const meaning = text(input.meaning, 'meaning', true)
  if (grammar && !normalizeGrammarName(grammar)) issue('grammar', 'required', 'Grammar name is required.')
  if (grammar && findDuplicateGrammarName(grammar, entries, excludeId) !== undefined)
    issue('grammar', 'duplicate-name', 'A grammar entry with this name already exists.')
  const japaneseAnswer = text(input.japaneseAnswer, 'japaneseAnswer')
  const explanation = text(input.explanation, 'explanation', false, true)
  const jlpt = input.jlpt
  if (jlpt !== undefined && !isJLPTLevel(jlpt)) issue('jlpt', 'invalid-value', 'Select N5–N1 or leave unspecified.')

  const formations: GrammarFormation[] = []
  const formationIds = new Set<string>()
  if (!Array.isArray(input.formations)) issue('formations', input.formations === undefined ? 'required' : 'invalid-type', 'At least one formation rule is required.')
  else if (!input.formations.length) issue('formations', 'required', 'At least one formation rule is required.')
  else Array.from(input.formations).forEach((row: unknown, index: number) => {
    const path = 'formations.' + index
    if (!object(row)) { issue(path, 'invalid-type', 'Expected a formation rule.'); return }
    const id = rowId(row.id, path + '.id', formationIds)
    const category = row.category
    if (!isFormationCategory(category)) issue(path + '.category', 'invalid-value', 'Select a valid formation category.')
    const rule = text(row.rule, path + '.rule', true, true)
    const customCategory = text(row.customCategory, path + '.customCategory', category === 'custom')
    if (id && isFormationCategory(category) && rule) formations.push({
      id, category, rule,
      ...(category === 'custom' && customCategory !== undefined ? { customCategory } : {})
    })
  })

  const examples: GrammarExample[] = []
  const exampleIds = new Set<string>()
  if (input.examples !== undefined && !Array.isArray(input.examples)) issue('examples', 'invalid-type', 'Expected a list of examples.')
  else if (Array.isArray(input.examples)) Array.from(input.examples).forEach((row: unknown, index: number) => {
    const path = 'examples.' + index
    if (!object(row)) { issue(path, 'invalid-type', 'Expected an example sentence.'); return }
    const id = rowId(row.id, path + '.id', exampleIds)
    const japanese = text(row.japanese, path + '.japanese', true)
    const english = text(row.english, path + '.english')
    if (id && japanese) examples.push({ id, japanese, ...(english !== undefined ? { english } : {}) })
  })

  if (issues.length || !grammar || !meaning) return { ok: false, issues }
  return { ok: true, value: {
    grammar, meaning, formations, examples,
    ...(japaneseAnswer !== undefined ? { japaneseAnswer } : {}),
    ...(isJLPTLevel(jlpt) ? { jlpt } : {}),
    ...(explanation !== undefined ? { explanation } : {})
  } }
}

/** Validate stored/transported records as well as user input. Repository
 * commands must call validation against their revision-pinned entry set. */
export function validateGrammarEntry(
  entry: unknown,
  entries: readonly Pick<GrammarEntry, 'id' | 'grammar'>[] = []
): GrammarValidationResult<GrammarEntry> {
  if (!object(entry)) return { ok: false, issues: [{ path: '', code: 'invalid-type', message: 'Expected a grammar entry.' }] }
  const id = entry.id
  const createdAt = entry.createdAt
  const updatedAt = entry.updatedAt
  const validId = typeof id === 'string' && !!id.trim() && id === id.trim()
  const normalized = validateGrammarInput(entry, entries, validId ? id : undefined)
  const issues: GrammarValidationIssue[] = normalized.ok ? [] : [...normalized.issues]
  if (!validId) issues.push({ path: 'id', code: 'invalid-value', message: 'A stable entry ID is required.' })
  if (!timestamp(createdAt)) issues.push({ path: 'createdAt', code: 'invalid-value', message: 'Invalid creation timestamp.' })
  if (!timestamp(updatedAt) || (timestamp(createdAt) && updatedAt < createdAt)) issues.push({ path: 'updatedAt', code: 'invalid-value', message: 'Invalid modification timestamp.' })
  if (issues.length || !normalized.ok || !validId || !timestamp(createdAt) || !timestamp(updatedAt)) return { ok: false, issues }
  return { ok: true, value: { ...normalized.value, id, createdAt, updatedAt } }
}
