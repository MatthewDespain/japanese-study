import { useMemo, useState } from 'react'

interface UseVocabularySelectionOptions {
  allWordIds: string[]
  visibleWordIds: string[]
}

export function useVocabularySelection({
  allWordIds,
  visibleWordIds
}: UseVocabularySelectionOptions) {
  const [selection, setSelection] = useState<Set<string>>(
    () => new Set()
  )

  const [anchorId, setAnchorId] = useState<string | null>(
    null
  )

  // ========================================
  // Derive valid selections
  // ========================================

  const validWordIds = useMemo(
    () => new Set(allWordIds),
    [allWordIds]
  )

  const visibleIdSet = useMemo(
    () => new Set(visibleWordIds),
    [visibleWordIds]
  )

  const selectedIds = useMemo(() => {
    return new Set(
      [...selection].filter(id => validWordIds.has(id))
    )
  }, [selection, validWordIds])

  // ========================================
  // Selection statistics
  // ========================================

  const selectedCount = selectedIds.size

  const visibleSelectedCount = useMemo(() => {
    let count = 0

    for (const id of selectedIds) {
      if (visibleIdSet.has(id)) {
        count++
      }
    }

    return count
  }, [selectedIds, visibleIdSet])

  const hiddenSelectedCount =
    selectedCount - visibleSelectedCount

  const isAllVisibleSelected =
    visibleWordIds.length > 0 &&
    visibleSelectedCount === visibleWordIds.length

  const isSomeVisibleSelected =
    visibleSelectedCount > 0 &&
    !isAllVisibleSelected

  // ========================================
  // Check individual selection
  // ========================================

  function isSelected(wordId: string): boolean {
    return selectedIds.has(wordId)
  }

  // ========================================
  // Toggle an individual word
  // ========================================

  function toggleWord(wordId: string) {
    if (!validWordIds.has(wordId)) {
      return
    }

    setSelection(previous => {
      const next = new Set(
        [...previous].filter(id => validWordIds.has(id))
      )

      if (next.has(wordId)) {
        next.delete(wordId)
      } else {
        next.add(wordId)
      }

      return next
    })

    setAnchorId(wordId)
  }

  // ========================================
  // Select or deselect a consecutive range
  // ========================================

  function selectRange(wordId: string) {
    if (
      !validWordIds.has(wordId) ||
      !visibleIdSet.has(wordId)
    ) {
      return
    }

    const anchorIndex = anchorId
      ? visibleWordIds.indexOf(anchorId)
      : -1

    const targetIndex =
      visibleWordIds.indexOf(wordId)

    // If the previous anchor is unavailable,
    // fall back to individual selection.

    if (anchorIndex === -1 || targetIndex === -1) {
      toggleWord(wordId)
      return
    }

    const startIndex = Math.min(
      anchorIndex,
      targetIndex
    )

    const endIndex = Math.max(
      anchorIndex,
      targetIndex
    )

    const rangeIds = visibleWordIds.slice(
      startIndex,
      endIndex + 1
    )

    setSelection(previous => {
      const next = new Set(
        [...previous].filter(id => validWordIds.has(id))
      )

      // Match the action of the clicked checkbox.
      // Selecting an unchecked target selects the range.
      // Clicking a checked target deselects the range.

      const shouldSelect = !next.has(wordId)

      for (const id of rangeIds) {
        if (shouldSelect) {
          next.add(id)
        } else {
          next.delete(id)
        }
      }

      return next
    })
  }

  // ========================================
  // Select all currently visible words
  // ========================================

  function selectAllVisible() {
    setSelection(previous => {
      const next = new Set(
        [...previous].filter(id => validWordIds.has(id))
      )

      for (const id of visibleWordIds) {
        next.add(id)
      }

      return next
    })

    setAnchorId(null)
  }

  // ========================================
  // Deselect all currently visible words
  // ========================================

  function deselectAllVisible() {
    setSelection(previous => {
      const next = new Set(
        [...previous].filter(id => validWordIds.has(id))
      )

      for (const id of visibleWordIds) {
        next.delete(id)
      }

      return next
    })

    setAnchorId(null)
  }

  // ========================================
  // Toggle the header checkbox
  // ========================================

  function toggleAllVisible() {
    if (visibleWordIds.length === 0) {
      return
    }

    if (isAllVisibleSelected) {
      deselectAllVisible()
    } else {
      selectAllVisible()
    }
  }

  // ========================================
  // Clear all selections
  // ========================================

  function clearSelection() {
    setSelection(new Set())
    setAnchorId(null)
  }

  // ========================================
  // Public hook interface
  // ========================================

  return {
    selectedIds,
    selectedCount,
    visibleSelectedCount,
    hiddenSelectedCount,

    isSelected,
    isAllVisibleSelected,
    isSomeVisibleSelected,

    toggleWord,
    selectRange,
    selectAllVisible,
    deselectAllVisible,
    toggleAllVisible,
    clearSelection
  }
}