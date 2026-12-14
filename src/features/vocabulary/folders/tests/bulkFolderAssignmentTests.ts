import type {
  VocabularyWord
} from '../../types/vocab'

import type { FolderNode } from '../../../../shared/folders/types'
import type { FolderMembership } from '../types/folder'

import type {
  BulkAssignmentMode,
  AcademicConflictPolicy
} from '../types/bulkFolderAssignment'

import {
  planBulkAssignment
} from '../utils/bulkFolderAssignment'


export function runBulkFolderAssignmentTests() {

  let passed = 0
  let failed = 0

  function check(
    label: string,
    condition: boolean
  ) {
    if (condition) {
      passed++
      console.log(`PASS: ${label}`)
    } else {
      failed++
      console.error(`FAIL: ${label}`)
    }
  }


  // ========================================
  // Test folder hierarchy
  // ========================================

  const nodes: FolderNode[] = [

    {
      id: 'root:usf',
      name: 'USF Modern Japanese',
      type: 'root',
      parentId: null
    },

    {
      id: 'root:custom',
      name: 'Custom Content',
      type: 'root',
      parentId: null
    },

    {
      id: 'course:Japanese III',
      name: 'Japanese III',
      type: 'course',
      parentId: 'root:usf',
      courseId: 'Japanese III'
    },

    {
      id: 'l11',
      name: 'Lesson 11',
      type: 'lesson',
      parentId: 'course:Japanese III',
      courseId: 'Japanese III',
      lessonId: 'Lesson 11'
    },

    {
      id: 'l12',
      name: 'Lesson 12',
      type: 'lesson',
      parentId: 'course:Japanese III',
      courseId: 'Japanese III',
      lessonId: 'Lesson 12'
    },

    {
      id: 'geo',
      name: 'Geography',
      type: 'custom',
      parentId: 'root:custom'
    },

    {
      id: 'review',
      name: 'Exam Review',
      type: 'custom',
      parentId: 'root:custom'
    }
  ]


  // ========================================
  // Test vocabulary
  // ========================================

  const words: VocabularyWord[] = [

    {
      id: 'w0',
      japanese: '地理',
      furigana: '[ちり]',
      meaning: 'Geography',
      partOfSpeech: 'Noun',
      course: 'Japanese III',
      lesson: 'Lesson 11',
      createdAt: 1,
      updatedAt: 1
    },

    {
      id: 'w1',
      japanese: '島',
      furigana: '[しま]',
      meaning: 'Island',
      partOfSpeech: 'Noun',
      course: 'Japanese III',
      lesson: 'Lesson 12',
      createdAt: 1,
      updatedAt: 1
    },

    {
      id: 'w2',
      japanese: '旅行',
      furigana: '[りょこう]',
      meaning: 'Travel',
      partOfSpeech: 'Noun',
      course: '',
      lesson: '',
      createdAt: 1,
      updatedAt: 1
    }
  ]


  const memberships: FolderMembership[] = [

    {
      wordId: 'w0',
      folderId: 'geo'
    },

    {
      wordId: 'w1',
      folderId: 'review'
    }
  ]


  // Preserve original data to detect mutation.

  const snapshot = JSON.stringify({
    words,
    nodes,
    memberships
  })


  // ========================================
  // Test helpers
  // ========================================

  function plan(
    mode: BulkAssignmentMode,
    academicFolderId: string | null,
    customFolderIds: string[],
    conflictPolicy: AcademicConflictPolicy = 'keep',
    selectedIds = ['w0', 'w1', 'w2']
  ) {
    return planBulkAssignment({

      words,
      nodes,
      memberships,
      selectedIds,

      request: {
        mode,
        conflictPolicy,

        destinations: {
          academicFolderId,
          customFolderIds
        }
      }
    })
  }

  function rejects(fn: () => unknown) {
    try {
      fn()
      return false
    } catch {
      return true
    }
  }


  console.group('Bulk folder assignment tests')


  // ========================================
  // ADD — Keep existing academic lesson
  // ========================================

  const add = plan(
    'add',
    'l12',
    ['review']
  )

  check(
    'Three words selected',
    add.summary.selected === 3
  )

  check(
    'Two words changed',
    add.summary.changed === 2
  )

  check(
    'One word unchanged',
    add.summary.unchanged === 1
  )

  check(
    'Preserve existing academic lesson',
    add.changes.find(
      c => c.wordId === 'w0'
    )?.after.academicFolderId === 'l11'
  )

  check(
    'Preserve existing custom folder',
    add.changes.find(
      c => c.wordId === 'w0'
    )?.after.customFolderIds.includes('geo')
      === true
  )

  check(
    'Add new custom folder',
    add.changes.find(
      c => c.wordId === 'w0'
    )?.after.customFolderIds.includes('review')
      === true
  )

  check(
    'Assign previously unassigned vocabulary',
    add.changes.find(
      c => c.wordId === 'w2'
    )?.lesson === 'Lesson 12'
  )

  check(
    'Two custom memberships added',
    add.summary.customAdded === 2
  )

  check(
    'No custom memberships removed',
    add.summary.customRemoved === 0
  )

  check(
    'One academic assignment changed',
    add.summary.academicChanged === 1
  )

  check(
    'One academic conflict detected',
    add.summary.academicConflicts === 1
  )

  check(
    'One academic conflict preserved',
    add.summary.academicConflictsPreserved === 1
  )


  // ========================================
  // ADD — Replace conflicting lesson
  // ========================================

  const move = plan(
    'add',
    'l12',
    [],
    'replace'
  )

  check(
    'Replace conflicting lesson',
    move.changes.find(
      c => c.wordId === 'w0'
    )?.lesson === 'Lesson 12'
  )

  check(
    'Two academic assignments changed',
    move.summary.academicChanged === 2
  )

  check(
    'No preserved conflicts',
    move.summary.academicConflictsPreserved === 0
  )

  check(
    'Replacing lesson preserves custom folders',
    move.changes.find(
      c => c.wordId === 'w0'
    )?.after.customFolderIds.includes('geo')
      === true
  )


  // ========================================
  // REPLACE — Replace all assignments
  // ========================================

  const replace = plan(
    'replace',
    null,
    ['review']
  )

  check(
    'Replace clears academic assignment',
    replace.changes.find(
      c => c.wordId === 'w0'
    )?.course === ''
  )

  check(
    'Replace removes previous custom folder',
    replace.changes.find(
      c => c.wordId === 'w0'
    )?.after.customFolderIds.join() === 'review'
  )

  check(
    'Replace affects all three words',
    replace.summary.changed === 3
  )

  check(
    'Replace counts custom removal',
    replace.summary.customRemoved === 1
  )


  // ========================================
  // REPLACE — Reset assignments
  // ========================================

  const reset = plan(
    'replace',
    null,
    []
  )

  check(
    'Reset clears all explicit assignments',
    reset.changes.every(change =>
      change.after.academicFolderId === null &&
      change.after.customFolderIds.length === 0
    )
  )

  check(
    'Already unassigned word remains unchanged',
    reset.summary.changed === 2
  )


  // ========================================
  // REMOVE — Remove matching assignments
  // ========================================

  const remove = plan(
    'remove',
    'l11',
    ['review']
  )

  check(
    'Remove matching academic lesson',
    remove.changes.find(
      c => c.wordId === 'w0'
    )?.lesson === ''
  )

  check(
    'Remove preserves unrelated custom folder',
    remove.changes.find(
      c => c.wordId === 'w0'
    )?.after.customFolderIds.join() === 'geo'
  )

  check(
    'Remove preserves unrelated academic lesson',
    remove.changes.find(
      c => c.wordId === 'w1'
    )?.lesson === 'Lesson 12'
  )

  check(
    'Remove matching custom folder',
    remove.changes.find(
      c => c.wordId === 'w1'
    )?.after.customFolderIds.length === 0
  )

  check(
    'Correct custom removal count',
    remove.summary.customRemoved === 1
  )


  // ========================================
  // Empty requests and duplicates
  // ========================================

  check(
    'Add with no destinations changes nothing',
    plan('add', null, []).summary.changed === 0
  )

  check(
    'Remove with no destinations changes nothing',
    plan('remove', null, []).summary.changed === 0
  )

  check(
    'Duplicate destination IDs are deduplicated',
    plan(
      'add',
      null,
      ['review', 'review']
    ).summary.customAdded === 2
  )

  check(
    'Duplicate selected IDs are deduplicated',
    plan(
      'add',
      null,
      ['review'],
      'keep',
      ['w0', 'w0']
    ).summary.selected === 1
  )

  check(
    'Only selected vocabulary is changed',
    plan(
      'replace',
      null,
      [],
      'keep',
      ['w0']
    ).changes.every(
      change => change.wordId === 'w0'
    )
  )

  check(
    'Empty selection changes nothing',
    plan(
      'add',
      null,
      ['review'],
      'keep',
      []
    ).summary.changed === 0
  )


  // ========================================
  // Invalid requests
  // ========================================

  check(
    'Missing vocabulary ID is rejected',
    rejects(() =>
      plan(
        'add',
        null,
        ['review'],
        'keep',
        ['missing']
      )
    )
  )

  check(
    'Missing academic lesson is rejected',
    rejects(() =>
      plan('add', 'missing', [])
    )
  )

  check(
    'Missing custom folder is rejected',
    rejects(() =>
      plan('add', null, ['missing'])
    )
  )

  check(
    'Root folder cannot be assigned explicitly',
    rejects(() =>
      plan('add', null, ['root:custom'])
    )
  )

  check(
    'Academic course cannot replace a lesson',
    rejects(() =>
      plan('add', 'course:Japanese III', [])
    )
  )


  // ========================================
  // Verify input data was not modified
  // ========================================

  check(
    'Original input data remains unchanged',
    JSON.stringify({
      words,
      nodes,
      memberships
    }) === snapshot
  )


  // ========================================
  // Test summary
  // ========================================

  console.log(
    `${passed} passed, ${failed} failed`
  )

  console.groupEnd()

  return {
    passed,
    failed,
    total: passed + failed
  }
}