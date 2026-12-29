import { useEffect, useState } from 'react'
import { libraryViewStorage, normalizeLibraryPagination, normalizeLibraryPageSize, viewportPreferenceKey, viewportPreferenceStore } from './libraryViewportPreferences'
import type { LibraryModule } from './libraryViewportPreferences'
import { getLibraryPage } from './pagination'

export function useLibraryPagination<Entry>(entries: readonly Entry[], initialPageSize = 50, module?: LibraryModule) {
  const key = module ? viewportPreferenceKey(module, 'pagination') : undefined
  const [initial] = useState(() => key
    ? viewportPreferenceStore.read(key, raw => normalizeLibraryPagination(raw, initialPageSize), libraryViewStorage(false))
    : { page: 1, pageSize: initialPageSize })
  const [page, setPage] = useState(initial.page)
  const sizeKey = module ? viewportPreferenceKey(module, 'page-size') : undefined
  // Preserve the earlier session-only size as a fallback on first upgrade.
  const [pageSize, setSize] = useState(() => sizeKey
    ? viewportPreferenceStore.read(sizeKey, raw => normalizeLibraryPageSize(raw, initial.pageSize), libraryViewStorage(true))
    : initial.pageSize)
  const result = getLibraryPage(entries, page, pageSize)
  if (page !== result.page) setPage(result.page)

  useEffect(() => {
    if (key) viewportPreferenceStore.write(key, { page: result.page, pageSize }, libraryViewStorage(false))
    if (sizeKey) viewportPreferenceStore.write(sizeKey, pageSize, libraryViewStorage(true))
  }, [key, sizeKey, pageSize, result.page])

  function setPageSize(size: number) {
    const next = normalizeLibraryPageSize(size, initialPageSize)
    if (sizeKey) viewportPreferenceStore.write(sizeKey, next, libraryViewStorage(true))
    setSize(next)
    setPage(1)
  }

  return { ...result, pageSize, setPage, setPageSize }
}
