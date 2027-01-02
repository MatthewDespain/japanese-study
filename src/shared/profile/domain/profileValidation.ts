import { JLPT_LEVELS } from '../../data/jlptLevels'
import { isIdentifier, record } from '../../settings/validation/valueValidation'
import { PROFILE_SCHEMA_VERSION } from './profileTypes'
import type { ActiveProfile, ProfileDocument, UserProfile } from './profileTypes'

export function normalizeTimeZone(value: unknown, fallback = 'UTC'): string {
  for (const candidate of [value, fallback, 'UTC']) {
    if (typeof candidate !== 'string' || !candidate.trim() || /^[+-]/.test(candidate)) continue
    try { return new Intl.DateTimeFormat('en', {timeZone: candidate}).resolvedOptions().timeZone }
    catch { /* Try the explicit fallback. */ }
  }
  return 'UTC'
}
export function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && Number.isFinite(new Date(value).getTime())
}
export function validateActiveProfile(value: unknown): ActiveProfile {
  const raw = record(value)
  if (!isIdentifier(raw.userId) || !isIdentifier(raw.collectionId) ||
    (raw.mode !== 'local' && raw.mode !== 'authenticated')) throw new Error('Invalid profile identity.')
  return { userId: raw.userId, collectionId: raw.collectionId, mode: raw.mode }
}
function optionalText(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit ? value.trim() : null
}
export function createDefaultProfile(userId: string, now: number, timeZone = 'UTC'): UserProfile {
  if (!isIdentifier(userId) || !isTimestamp(now)) throw new Error('Invalid profile identity or timestamp.')
  return { id: userId, displayName: null, avatarReference: null, language: 'en', timeZone: normalizeTimeZone(timeZone),
    proficiency: null, targetJlpt: null, createdAt: now, updatedAt: now }
}
/** Ownership and version mismatches fail closed. Invalid editable preferences fall back.
 * Callers supply the trusted expected identity and a clock; no storage or browser access. */
export function decodeProfile(value: unknown, expectedUserId: string, now: number, timeZone = 'UTC'): ProfileDocument {
  const doc = record(value)
  const raw = record(doc.profile)
  if (doc.version !== PROFILE_SCHEMA_VERSION || raw.id !== expectedUserId) throw new Error('Unsupported profile version or owner.')
  const fallback = createDefaultProfile(expectedUserId, now, timeZone)
  const createdAt = isTimestamp(raw.createdAt) ? raw.createdAt : fallback.createdAt
  const updatedAt = isTimestamp(raw.updatedAt) && raw.updatedAt >= createdAt ? raw.updatedAt : createdAt
  return { version: PROFILE_SCHEMA_VERSION, profile: {
    ...fallback, createdAt, updatedAt,
    displayName: optionalText(raw.displayName, 100), avatarReference: optionalText(raw.avatarReference, 512),
    timeZone: normalizeTimeZone(raw.timeZone, fallback.timeZone),
    proficiency: raw.proficiency === 'beginner' || raw.proficiency === 'intermediate' || raw.proficiency === 'advanced' ? raw.proficiency : null,
    targetJlpt: JLPT_LEVELS.find(level => level === raw.targetJlpt) ?? null,
  } }
}
