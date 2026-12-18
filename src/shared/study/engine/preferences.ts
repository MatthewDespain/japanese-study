import type { StudySettings } from '../types/study'

export interface StudyPreferences<D extends string, S extends string> extends StudySettings<D> {
  sort: S
  alwaysShowReading: boolean
}
export function normalizeStudyPreferences<D extends string, S extends string>(raw: unknown, defaults: StudyPreferences<D,S>, directions: readonly D[], sorts: readonly S[]): StudyPreferences<D,S> {
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const selected = Array.isArray(value.directions) ? directions.filter(d => (value.directions as unknown[]).includes(d)) : []
  return { format: value.format === 'mcq' || value.format === 'flashcards' || value.format === 'typed' ? value.format : defaults.format,
    directions: selected.length ? selected : defaults.directions,
    shuffle: typeof value.shuffle === 'boolean' ? value.shuffle : defaults.shuffle,
    sort: sorts.find(s => s === value.sort) ?? defaults.sort,
    alwaysShowReading: typeof value.alwaysShowReading === 'boolean' ? value.alwaysShowReading : defaults.alwaysShowReading }
}
export function readStudyPreferences<T>(storage: Pick<Storage,'getItem'>, key: string, normalize: (raw: unknown) => T): T {
  try { return normalize(JSON.parse(storage.getItem(key) ?? 'null')) } catch { return normalize(null) }
}
export function writeStudyPreferences<T>(storage: Pick<Storage,'setItem'>, key: string, value: T): boolean {
  try { storage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}
