import { useState } from 'react'
import { getLibraryPage } from './pagination'

export function useLibraryPagination<Entry>(entries: readonly Entry[], initialPageSize = 50) {
  const [page, setPage] = useState(1)
  const [pageSize, setSize] = useState(initialPageSize)
  const result = getLibraryPage(entries, page, pageSize)
  if (page !== result.page) setPage(result.page)

  function setPageSize(size: number) {
    setSize(size)
    setPage(1)
  }

  return { ...result, pageSize, setPage, setPageSize }
}
