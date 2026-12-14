import type {
  VocabularyWord
} from '../../types/vocab'

import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../types/folder'

import type {
  BulkAssignmentRequest,
  BulkAssignmentPlan
} from '../types/bulkFolderAssignment'

interface PlanOptions {
  selectedIds: readonly string[]
  words: readonly VocabularyWord[]
  nodes: readonly FolderNode[]
  memberships: readonly FolderMembership[]
  request: BulkAssignmentRequest
}


// ========================================
// Calculate bulk folder assignment changes
// ========================================

export function planBulkAssignment({
  selectedIds,
  words,
  nodes,
  memberships,
  request
}: PlanOptions): BulkAssignmentPlan {

  // ========================================
  // Create lookup tables
  // ========================================

  const nodeById = new Map(
    nodes.map(node => [node.id, node])
  )

  const wordById = new Map(
    words.map(word => [word.id, word])
  )

  const ids = [...new Set(selectedIds)]

  const {
    mode,
    conflictPolicy,
    destinations
  } = request

  const targetAcademic =
    destinations.academicFolderId

  const targetCustom = [
    ...new Set(destinations.customFolderIds)
  ]


  // ========================================
  // Validate destination folders
  // ========================================

  if (targetAcademic !== null) {
    const node = nodeById.get(targetAcademic)

    if (
      node?.type !== 'lesson' ||
      !node.courseId ||
      !node.lessonId
    ) {
      throw new Error(
        'The selected academic lesson is no longer available.'
      )
    }
  }

  if (
    targetCustom.some(
      id => nodeById.get(id)?.type !== 'custom'
    )
  ) {
    throw new Error(
      'One or more selected custom folders are no longer available.'
    )
  }


  // ========================================
  // Validate selected vocabulary
  // ========================================

  if (ids.some(id => !wordById.has(id))) {
    throw new Error(
      'One or more selected words are no longer available.'
    )
  }


  // ========================================
  // Index existing custom memberships
  // ========================================

  const selectedSet = new Set(ids)

  const customByWord =
    new Map<string, Set<string>>()

  for (const membership of memberships) {

    if (!selectedSet.has(membership.wordId)) {
      continue
    }

    if (
      nodeById.get(membership.folderId)?.type
        !== 'custom'
    ) {
      throw new Error(
        'A selected word has an invalid folder membership.'
      )
    }

    let folders =
      customByWord.get(membership.wordId)

    if (!folders) {
      folders = new Set<string>()

      customByWord.set(
        membership.wordId,
        folders
      )
    }

    folders.add(membership.folderId)
  }


  // ========================================
  // Index academic lessons
  // ========================================

  const lessons = new Map(
    nodes
      .filter(node => node.type === 'lesson')
      .map(node => [
        JSON.stringify([
          node.courseId,
          node.lessonId
        ]),
        node.id
      ])
  )


  // ========================================
  // Initialize assignment plan
  // ========================================

  const plan: BulkAssignmentPlan = {
    changes: [],

    summary: {
      selected: ids.length,
      changed: 0,
      unchanged: 0,

      customAdded: 0,
      customRemoved: 0,

      academicChanged: 0,
      academicConflicts: 0,
      academicConflictsPreserved: 0
    }
  }

  const summary = plan.summary


  // ========================================
  // Calculate each word's assignments
  // ========================================

  for (const wordId of ids) {

    const word = wordById.get(wordId)

    if (!word) {
      throw new Error(
        'A selected vocabulary word is unavailable.'
      )
    }


    // Retrieve current academic assignment.

    const oldAcademic =
      lessons.get(
        JSON.stringify([
          word.course,
          word.lesson
        ])
      ) ?? null

    if (
      (word.course || word.lesson) &&
      oldAcademic === null
    ) {
      throw new Error(
        'A selected word has an invalid academic assignment.'
      )
    }


    // Retrieve current custom assignments.

    const oldCustom =
      customByWord.get(wordId) ??
      new Set<string>()


    // Initialize resulting assignments.

    let nextAcademic = oldAcademic

    let nextCustom = new Set(oldCustom)


    // ========================================
    // Apply assignment mode
    // ========================================

    switch (mode) {

      // ========================================
      // ADD
      // ========================================

      case 'add': {

        for (const id of targetCustom) {
          nextCustom.add(id)
        }

        if (targetAcademic !== null) {

          const hasConflict =
            oldAcademic !== null &&
            oldAcademic !== targetAcademic

          if (hasConflict) {

            summary.academicConflicts++

            if (conflictPolicy === 'keep') {

              summary.academicConflictsPreserved++

            } else {

              nextAcademic = targetAcademic

            }

          } else {

            nextAcademic = targetAcademic

          }
        }

        break
      }


      // ========================================
      // REPLACE
      // ========================================

      case 'replace': {

        nextAcademic = targetAcademic

        nextCustom = new Set(targetCustom)

        break
      }


      // ========================================
      // REMOVE
      // ========================================

      case 'remove': {

        if (
          targetAcademic !== null &&
          oldAcademic === targetAcademic
        ) {
          nextAcademic = null
        }

        for (const id of targetCustom) {
          nextCustom.delete(id)
        }

        break
      }
    }


    // ========================================
    // Determine actual changes
    // ========================================

    const added = [...nextCustom].filter(
      id => !oldCustom.has(id)
    ).length

    const removed = [...oldCustom].filter(
      id => !nextCustom.has(id)
    ).length

    const academicChanged =
      oldAcademic !== nextAcademic


    // Skip words whose assignments are unchanged.

    if (
      !academicChanged &&
      added === 0 &&
      removed === 0
    ) {
      continue
    }


    // ========================================
    // Determine resulting course and lesson
    // ========================================

    const lesson = nextAcademic === null
      ? undefined
      : nodeById.get(nextAcademic)


    // ========================================
    // Record proposed change
    // ========================================

    plan.changes.push({

      wordId,

      before: {
        academicFolderId: oldAcademic,
        customFolderIds: [...oldCustom]
      },

      after: {
        academicFolderId: nextAcademic,
        customFolderIds: [...nextCustom]
      },

      course: lesson?.courseId ?? '',
      lesson: lesson?.lessonId ?? '',

      academicChanged
    })


    // Update summary statistics.

    summary.customAdded += added

    summary.customRemoved += removed

    if (academicChanged) {
      summary.academicChanged++
    }
  }


  // ========================================
  // Finalize summary
  // ========================================

  summary.changed = plan.changes.length

  summary.unchanged =
    summary.selected - summary.changed

  return plan
}