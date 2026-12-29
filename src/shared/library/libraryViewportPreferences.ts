import { createLibraryPreferenceStore } from './libraryPreferences'
import { DEFAULT_LIBRARY_ROW_HEIGHT, MIN_LIBRARY_ROW_HEIGHT, MAX_LIBRARY_ROW_HEIGHT, LIBRARY_ROW_HEIGHT_STEP } from './rowDensity'

export type LibraryModule = 'vocabulary' | 'grammar' | 'kanji'
export const viewportPreferenceStore = createLibraryPreferenceStore()
export const viewportPreferenceKey = (module: LibraryModule, setting: 'row-height' | 'scroll' | 'pagination' | 'page-size') =>
  'japanese-study-' + module + '-library-' + setting + '-v1'

export function libraryViewStorage(persistent: boolean): Storage | undefined {
  try { return persistent ? window.localStorage : window.sessionStorage } catch { return undefined }
}

export function normalizeLibraryRowHeight(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_LIBRARY_ROW_HEIGHT
  const snapped = MIN_LIBRARY_ROW_HEIGHT + Math.round((raw - MIN_LIBRARY_ROW_HEIGHT) / LIBRARY_ROW_HEIGHT_STEP) * LIBRARY_ROW_HEIGHT_STEP
  return Math.max(MIN_LIBRARY_ROW_HEIGHT, Math.min(MAX_LIBRARY_ROW_HEIGHT, snapped))
}

export function normalizeLibraryScroll(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, raw) : 0
}

export function normalizeLibraryPagination(raw: unknown, initialPageSize = 50): { page: number; pageSize: number } {
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const page = typeof value.page === 'number' && Number.isSafeInteger(value.page) && value.page > 0 ? value.page : 1
  const pageSize = normalizeLibraryPageSize(value.pageSize, initialPageSize)
  return { page, pageSize }
}


export function normalizeLibraryPageSize(raw: unknown, fallback = 50): number {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 ? Math.min(1000, raw) : fallback
}
