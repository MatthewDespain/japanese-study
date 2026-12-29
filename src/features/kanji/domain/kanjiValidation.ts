import { isJLPTLevel } from '../../../shared/data/jlptLevels'
import type { KanjiEntry, KanjiInput } from '../types/kanji'
import { findDuplicateKanjiCharacter, isKanjiCharacter, normalizeKanjiCharacter } from './kanjiIdentity'
import { normalizeKanjiReading, splitKanjiReadingText } from './kanjiReadings'
import type { KanjiReadingKind } from './kanjiReadings'

export type KanjiIssueCode = 'required' | 'invalid-type' | 'invalid-value' | 'duplicate-character' | 'noncanonical'
export interface KanjiValidationIssue {
  path: string
  code: KanjiIssueCode
  message: string
}
export type KanjiValidationResult<T> = { ok: true; value: T } | { ok: false; issues: KanjiValidationIssue[] }

type KanjiIdentity = Pick<KanjiEntry, 'id' | 'character'>
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const timestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/** Normalize form/import input without assigning IDs, writing data or mutating
 * the input. Repository commands must repeat uniqueness checks against the
 * revision-pinned collection before committing. */
export function validateKanjiInput(
  input: unknown,
  entries: readonly KanjiIdentity[] = [],
  excludeId?: string
): KanjiValidationResult<KanjiInput> {
  const issues: KanjiValidationIssue[] = []
  const issue = (path: string, code: KanjiIssueCode, message: string) => issues.push({ path, code, message })
  if (!object(input)) return { ok: false, issues: [{ path: '', code: 'invalid-type', message: 'Expected a kanji entry.' }] }

  function requiredText(value: unknown, path: string, label: string): string {
    if (value === undefined || (typeof value === 'string' && !value.trim())) {
      issue(path, 'required', label + ' is required.')
      return ''
    }
    if (typeof value !== 'string') {
      issue(path, 'invalid-type', 'Expected text.')
      return ''
    }
    return value.trim()
  }

  const character = normalizeKanjiCharacter(requiredText(input.character, 'character', 'Kanji'))
  const meaning = requiredText(input.meaning, 'meaning', 'English meaning')
  if (character) {
    if (!isKanjiCharacter(character)) issue('character', 'invalid-value', 'Enter exactly one kanji character without furigana.')
    else if (findDuplicateKanjiCharacter(character, entries, excludeId) !== undefined)
      issue('character', 'duplicate-character', 'A kanji entry with this character already exists.')
  }

  function readings(kind: KanjiReadingKind, value: unknown): string[] {
    if (value === undefined) return []
    if (typeof value !== 'string' && !Array.isArray(value)) {
      issue(kind, 'invalid-type', 'Expected kana text or a list of readings.')
      return []
    }
    const items: unknown[] = typeof value === 'string' ? splitKanjiReadingText(value) : Array.from(value)
    const unique = new Set<string>()
    items.forEach((item, index) => {
      const path = kind + '.' + index
      if (typeof item !== 'string') { issue(path, 'invalid-type', 'Expected a reading.'); return }
      const reading = normalizeKanjiReading(item, kind)
      if (!reading) {
        issue(path, 'invalid-value', 'Enter kana only, without okurigana notation or furigana.')
        return
      }
      unique.add(reading)
    })
    return [...unique]
  }

  const notes = typeof input.notes === 'string' && input.notes.trim() ? input.notes : undefined
  if (input.notes !== undefined && typeof input.notes !== 'string') issue('notes', 'invalid-type', 'Expected text.')
  const onyomi = readings('onyomi', input.onyomi)
  const kunyomi = readings('kunyomi', input.kunyomi)
  const jlpt = typeof input.jlpt === 'string' ? input.jlpt.trim() || undefined : input.jlpt
  if (jlpt !== undefined && !isJLPTLevel(jlpt)) issue('jlpt', 'invalid-value', 'Select N5–N1 or leave unspecified.')

  if (issues.length) return { ok: false, issues }
  return { ok: true, value: { character, meaning, onyomi, kunyomi, ...(notes !== undefined ? { notes } : {}), ...(isJLPTLevel(jlpt) ? { jlpt } : {}) } }
}

/** Stored/transported domain fields must already be canonical. Unlike the
 * input boundary, do not silently normalize malformed persisted data.
 * Repository-specific fields and unknown-key checks belong to record codecs. */
export function validateKanjiEntry(
  entry: unknown,
  entries: readonly KanjiIdentity[] = []
): KanjiValidationResult<KanjiEntry> {
  if (!object(entry)) return { ok: false, issues: [{ path: '', code: 'invalid-type', message: 'Expected a kanji entry.' }] }
  const { id, createdAt, updatedAt } = entry
  const validId = typeof id === 'string' && !!id.trim() && id === id.trim()
  const normalized = validateKanjiInput(entry, entries, validId ? id : undefined)
  const issues: KanjiValidationIssue[] = normalized.ok ? [] : [...normalized.issues]
  if (!validId) issues.push({ path: 'id', code: 'invalid-value', message: 'A stable entry ID is required.' })
  if (!timestamp(createdAt)) issues.push({ path: 'createdAt', code: 'invalid-value', message: 'Invalid creation timestamp.' })
  if (!timestamp(updatedAt) || (timestamp(createdAt) && updatedAt < createdAt))
    issues.push({ path: 'updatedAt', code: 'invalid-value', message: 'Invalid modification timestamp.' })

  if (normalized.ok) {
    const value = normalized.value
    function canonical(path: keyof KanjiInput, matches: boolean) {
      if (!matches) issues.push({ path, code: 'noncanonical', message: 'Stored kanji fields must already be normalized.' })
    }
    canonical('character', entry.character === value.character)
    canonical('meaning', entry.meaning === value.meaning)
    canonical('notes', entry.notes === value.notes)
    canonical('jlpt', entry.jlpt === value.jlpt)
    for (const kind of ['onyomi', 'kunyomi'] as const) {
      const readings = entry[kind]
      canonical(kind, Array.isArray(readings) && readings.length === value[kind].length &&
        readings.every((reading, index) => reading === value[kind][index]))
    }
  }
  if (issues.length || !normalized.ok || !validId || !timestamp(createdAt) || !timestamp(updatedAt)) return { ok: false, issues }
  return { ok: true, value: { ...normalized.value, id, createdAt, updatedAt } }
}
