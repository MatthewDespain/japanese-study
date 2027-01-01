
import { USF_FOLDER_ID, CUSTOM_CONTENT_FOLDER_ID, ROOT_FOLDER_IDS } from '../../../../shared/folders/types'

import type {
  VocabularyFolder,
  FolderMembership
} from '../types/folder'

import type {
  VocabularyWord
} from '../../types/vocab'

import {
  createBuiltInFolders,
  getCourseFolderId,
  getLessonFolderId,
  getChildFolders,
  getDescendantIds,
  getAncestorIds,
  getFolderPath,
  canMoveFolder,
  getFolderSelectionState,
  toggleFolderSelection
} from '../../../../shared/folders/tree'
import {
  buildVocabularyFolderNodes as buildFolderNodes,
  getWordFolderIds,
  getDirectFolderWords,
  getFolderWords,
  getSelectedFolderWords
} from '../utils/vocabularyFolderMembership'

import {
  migrateFolderData
} from '../storage/folderStorage'


// ========================================
// Folder foundation test suite
// ========================================

export function runFolderTests() {

  let passed = 0
  let failed = 0

  console.group(
    'Vocabulary Folder Foundation Tests'
  )


  // ========================================
  // Test helper
  // ========================================

  function test(
    name: string,
    condition: boolean
  ) {

    if (condition) {

      passed++

      console.log(`PASS: ${name}`)

    } else {

      failed++

      console.error(`FAIL: ${name}`)
    }
  }


  // ========================================
  // Sample academic folder IDs
  // ========================================

  const japaneseI =
    getCourseFolderId('Japanese I')

  const japaneseIII =
    getCourseFolderId('Japanese III')

  const lesson3 =
    getLessonFolderId(
      'Japanese I',
      'Lesson 3'
    )

  const lesson11 =
    getLessonFolderId(
      'Japanese III',
      'Lesson 11'
    )

  const lesson12 =
    getLessonFolderId(
      'Japanese III',
      'Lesson 12'
    )

  const now = Date.now()


  // ========================================
  // Sample custom folders
  // ========================================

  const folders: VocabularyFolder[] = [

    {
      id: 'travel',
      name: 'Travel',
      parentId: CUSTOM_CONTENT_FOLDER_ID,
      createdAt: now,
      updatedAt: now
    },

    {
      id: 'restaurants',
      name: 'Restaurants',
      parentId: 'travel',
      createdAt: now,
      updatedAt: now
    },

    {
      id: 'ordering',
      name: 'Ordering food',
      parentId: 'restaurants',
      createdAt: now,
      updatedAt: now
    },

    {
      id: 'difficult',
      name: 'Difficult vocabulary',
      parentId: lesson11,
      createdAt: now,
      updatedAt: now
    }

  ]


  // ========================================
  // Sample vocabulary
  // ========================================

  const words: VocabularyWord[] = [

    {
      id: 'word-1',
      japanese: '地理',
      furigana: '[ちり]',
      meaning: 'Geography',
      partOfSpeech: 'Noun',
      course: 'Japanese III',
      lesson: 'Lesson 11',
      createdAt: now,
      updatedAt: now
    },

    {
      id: 'word-2',
      japanese: '食べる',
      furigana: '[た]べる',
      meaning: 'To eat',
      partOfSpeech: 'う-Verb',
      course: 'Japanese I',
      lesson: 'Lesson 3',
      createdAt: now,
      updatedAt: now
    },

    {
      id: 'word-3',
      japanese: 'こんにちは',
      furigana: 'こんにちは',
      meaning: 'Hello',
      partOfSpeech: 'Expression',
      course: '',
      lesson: '',
      createdAt: now,
      updatedAt: now
    },

    {
      id: 'word-4',
      japanese: '予約',
      furigana: '[よやく]',
      meaning: 'Reservation',
      partOfSpeech: 'Noun',
      course: '',
      lesson: '',
      createdAt: now,
      updatedAt: now
    }

  ]


  // ========================================
  // Sample folder memberships
  // ========================================

  const memberships: FolderMembership[] = [

    {
      folderId: 'difficult',
      wordId: 'word-1'
    },

    {
      folderId: 'restaurants',
      wordId: 'word-2'
    },

    {
      folderId: 'ordering',
      wordId: 'word-2'
    },

    {
      folderId: 'restaurants',
      wordId: 'word-4'
    }

  ]


  // ========================================
  // Generate unified folder nodes
  // ========================================

  const builtInFolders =
    createBuiltInFolders()

  const nodes =
    buildFolderNodes(folders)


  // ========================================
  // GROUP 1: Dual-root hierarchy
  // ========================================

  console.group('1. Dual-root hierarchy')

  test(
    'Both root folders exist',

    ROOT_FOLDER_IDS.every(id =>
      nodes.some(node =>
        node.id === id &&
        node.type === 'root' &&
        node.parentId === null
      )
    )
  )

  test(
    'Exactly two root folders exist',

    nodes.filter(
      node => node.parentId === null
    ).length === 2
  )

  test(
    'USF Modern Japanese has the correct name',

    nodes.find(
      node => node.id === USF_FOLDER_ID
    )?.name === 'USF Modern Japanese'
  )

  test(
    'Custom Content has the correct name',

    nodes.find(
      node => node.id === CUSTOM_CONTENT_FOLDER_ID
    )?.name === 'Custom Content'
  )

  test(
    'Legacy Main folder no longer exists',

    !nodes.some(
      node => node.id === 'main'
    )
  )

  test(
    'All six academic courses are generated',

    builtInFolders.filter(
      node => node.type === 'course'
    ).length === 6
  )

  test(
    'All 23 academic lessons are generated',

    builtInFolders.filter(
      node => node.type === 'lesson'
    ).length === 23
  )

  test(
    'All courses belong to USF Modern Japanese',

    builtInFolders
      .filter(node => node.type === 'course')
      .every(
        node => node.parentId === USF_FOLDER_ID
      )
  )

  test(
    'Japanese III belongs to the USF root',

    nodes.find(
      node => node.id === japaneseIII
    )?.parentId === USF_FOLDER_ID
  )

  test(
    'Lesson 11 belongs to Japanese III',

    nodes.find(
      node => node.id === lesson11
    )?.parentId === japaneseIII
  )

  test(
    'Travel belongs to Custom Content',

    nodes.find(
      node => node.id === 'travel'
    )?.parentId === CUSTOM_CONTENT_FOLDER_ID
  )

  test(
    'Academic custom folder retains its lesson parent',

    nodes.find(
      node => node.id === 'difficult'
    )?.parentId === lesson11
  )

  console.groupEnd()


  // ========================================
  // GROUP 2: Recursive folder traversal
  // ========================================

  console.group('2. Recursive folder traversal')

  test(
    'USF root contains six direct course folders',

    getChildFolders(
      nodes,
      USF_FOLDER_ID
    ).length === 6
  )

  test(
    'Custom Content contains Travel',

    getChildFolders(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID
    ).some(
      node => node.id === 'travel'
    )
  )

  test(
    'Travel contains Restaurants',

    getChildFolders(
      nodes,
      'travel'
    ).some(
      node => node.id === 'restaurants'
    )
  )

  test(
    'Recursive descendants include the folder itself',

    getDescendantIds(
      nodes,
      'travel'
    ).includes('travel')
  )

  test(
    'Recursive descendants include nested folders',

    getDescendantIds(
      nodes,
      'travel'
    ).includes('ordering')
  )

  test(
    'Travel has three recursive folder IDs',

    getDescendantIds(
      nodes,
      'travel'
    ).length === 3
  )

  test(
    'USF descendants exclude Custom Content',

    !getDescendantIds(
      nodes,
      USF_FOLDER_ID
    ).includes(CUSTOM_CONTENT_FOLDER_ID)
  )

  test(
    'Custom Content descendants exclude USF',

    !getDescendantIds(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID
    ).includes(USF_FOLDER_ID)
  )

  test(
    'Nested custom folder ancestors are correct',

    JSON.stringify(
      getAncestorIds(nodes, 'ordering')
    ) === JSON.stringify([
      CUSTOM_CONTENT_FOLDER_ID,
      'travel',
      'restaurants'
    ])
  )

  test(
    'Academic folder ancestors are correct',

    JSON.stringify(
      getAncestorIds(nodes, 'difficult')
    ) === JSON.stringify([
      USF_FOLDER_ID,
      japaneseIII,
      lesson11
    ])
  )

  test(
    'Full custom folder path is correct',

    getFolderPath(
      nodes,
      'ordering'
    ) ===
      'Custom Content / Travel / Restaurants / Ordering food'
  )

  test(
    'Full academic folder path is correct',

    getFolderPath(
      nodes,
      'difficult'
    ) ===
      'USF Modern Japanese / Japanese III / Lesson 11 / Difficult vocabulary'
  )

  console.groupEnd()


  // ========================================
  // GROUP 3: Folder movement and protection
  // ========================================

  console.group('3. Folder movement and protection')

  test(
    'USF root cannot be moved',

    !canMoveFolder(
      nodes,
      USF_FOLDER_ID,
      'travel'
    )
  )

  test(
    'Custom Content root cannot be moved',

    !canMoveFolder(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID,
      japaneseIII
    )
  )

  test(
    'Academic courses cannot be moved',

    !canMoveFolder(
      nodes,
      japaneseIII,
      CUSTOM_CONTENT_FOLDER_ID
    )
  )

  test(
    'Academic lessons cannot be moved',

    !canMoveFolder(
      nodes,
      lesson11,
      japaneseI
    )
  )

  test(
    'Custom folders can move between roots',

    canMoveFolder(
      nodes,
      'travel',
      USF_FOLDER_ID
    )
  )

  test(
    'Academic custom folders can move to Custom Content',

    canMoveFolder(
      nodes,
      'difficult',
      CUSTOM_CONTENT_FOLDER_ID
    )
  )

  test(
    'Custom folders can move into academic lessons',

    canMoveFolder(
      nodes,
      'restaurants',
      lesson12
    )
  )

  test(
    'Custom folders cannot move into themselves',

    !canMoveFolder(
      nodes,
      'travel',
      'travel'
    )
  )

  test(
    'Custom folders cannot move into descendants',

    !canMoveFolder(
      nodes,
      'travel',
      'ordering'
    )
  )

  test(
    'Folders cannot move to nonexistent destinations',

    !canMoveFolder(
      nodes,
      'travel',
      'missing-folder'
    )
  )

  console.groupEnd()


  // ========================================
  // GROUP 4: Vocabulary folder assignments
  // ========================================

  console.group('4. Vocabulary folder assignments')

  const geographyLocations =
    getWordFolderIds(
      words[0],
      nodes,
      memberships
    )

  const eatLocations =
    getWordFolderIds(
      words[1],
      nodes,
      memberships
    )

  const helloLocations =
    getWordFolderIds(
      words[2],
      nodes,
      memberships
    )

  const reservationLocations =
    getWordFolderIds(
      words[3],
      nodes,
      memberships
    )

  test(
    'Academic vocabulary belongs to its lesson',

    geographyLocations.includes(lesson11)
  )

  test(
    'Academic vocabulary can also belong to custom folders',

    geographyLocations.includes('difficult')
  )

  test(
    'Vocabulary can belong to multiple custom folders',

    eatLocations.includes('restaurants') &&
    eatLocations.includes('ordering')
  )

  test(
    'Academic and custom memberships coexist',

    eatLocations.includes(lesson3) &&
    eatLocations.length === 3
  )

  test(
    'Unassigned vocabulary defaults to Custom Content',

    helloLocations.length === 1 &&
    helloLocations.includes(
      CUSTOM_CONTENT_FOLDER_ID
    )
  )

  test(
    'Custom-only vocabulary belongs to its assigned folder',

    reservationLocations.includes('restaurants')
  )

  test(
    'Custom-only vocabulary is not directly in the root',

    !reservationLocations.includes(
      CUSTOM_CONTENT_FOLDER_ID
    )
  )

  test(
    'Academic vocabulary is not automatically assigned to Custom Content',

    !geographyLocations.includes(
      CUSTOM_CONTENT_FOLDER_ID
    )
  )

  test(
    'Removing the last membership returns vocabulary to Custom Content',

    getWordFolderIds(
      words[3],
      nodes,

      memberships.filter(
        membership =>
          membership.wordId !== 'word-4'
      )

    ).includes(CUSTOM_CONTENT_FOLDER_ID)
  )

  test(
    'Removing custom memberships preserves academic assignment',

    JSON.stringify(
      getWordFolderIds(
        words[0],
        nodes,

        memberships.filter(
          membership =>
            membership.wordId !== 'word-1'
        )
      )
    ) === JSON.stringify([lesson11])
  )

  test(
    'Invalid custom memberships are ignored',

    getWordFolderIds(
      words[2],
      nodes,
      [
        ...memberships,
        {
          folderId: 'missing-folder',
          wordId: 'word-3'
        }
      ]
    ).includes(CUSTOM_CONTENT_FOLDER_ID)
  )

  test(
    'Duplicate memberships do not duplicate folder locations',

    getWordFolderIds(
      words[3],
      nodes,
      [
        ...memberships,
        {
          folderId: 'restaurants',
          wordId: 'word-4'
        }
      ]
    ).length === 1
  )

  console.groupEnd()


  // ========================================
  // GROUP 5: Vocabulary retrieval
  // ========================================

  console.group('5. Vocabulary retrieval')

  test(
    'USF root contains no directly assigned vocabulary',

    getDirectFolderWords(
      USF_FOLDER_ID,
      nodes,
      words,
      memberships
    ).length === 0
  )

  test(
    'Custom Content contains one directly assigned word',

    getDirectFolderWords(
      CUSTOM_CONTENT_FOLDER_ID,
      nodes,
      words,
      memberships
    ).length === 1
  )

  test(
    'Lesson 11 contains Geography',

    getDirectFolderWords(
      lesson11,
      nodes,
      words,
      memberships
    ).some(
      word => word.id === 'word-1'
    )
  )

  test(
    'USF root contains two recursive vocabulary entries',

    getFolderWords(
      USF_FOLDER_ID,
      nodes,
      words,
      memberships
    ).length === 2
  )

  test(
    'Custom Content contains three recursive vocabulary entries',

    getFolderWords(
      CUSTOM_CONTENT_FOLDER_ID,
      nodes,
      words,
      memberships
    ).length === 3
  )

  test(
    'Travel contains two recursive vocabulary entries',

    getFolderWords(
      'travel',
      nodes,
      words,
      memberships
    ).length === 2
  )

  test(
    'Recursive retrieval does not duplicate vocabulary',

    getFolderWords(
      'travel',
      nodes,
      words,
      memberships
    ).filter(
      word => word.id === 'word-2'
    ).length === 1
  )

  test(
    'Empty folders return no vocabulary',

    getFolderWords(
      lesson12,
      nodes,
      words,
      memberships
    ).length === 0
  )

  test(
    'Nonexistent folders return no vocabulary',

    getFolderWords(
      'missing-folder',
      nodes,
      words,
      memberships
    ).length === 0
  )

  console.groupEnd()


  // ========================================
  // GROUP 6: Folder selection
  // ========================================

  console.group('6. Folder selection')

  const usfSelection =
    toggleFolderSelection(
      nodes,
      USF_FOLDER_ID,
      []
    )

  const customSelection =
    toggleFolderSelection(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID,
      []
    )

  const bothRootsSelected = [
    ...new Set([
      ...usfSelection,
      ...customSelection
    ])
  ]

  test(
    'Unselected roots have unchecked state',

    getFolderSelectionState(
      nodes,
      USF_FOLDER_ID,
      []
    ) === 'unchecked'
  )

  test(
    'Selecting USF includes all its descendants',

    getDescendantIds(
      nodes,
      USF_FOLDER_ID
    ).every(
      id => usfSelection.includes(id)
    )
  )

  test(
    'Selecting USF does not select Custom Content',

    !usfSelection.includes(
      CUSTOM_CONTENT_FOLDER_ID
    )
  )

  test(
    'Selecting Custom Content does not select USF',

    !customSelection.includes(
      USF_FOLDER_ID
    )
  )

  test(
    'Fully selected USF root is checked',

    getFolderSelectionState(
      nodes,
      USF_FOLDER_ID,
      usfSelection
    ) === 'checked'
  )

  test(
    'Selecting only one lesson produces an indeterminate root',

    getFolderSelectionState(
      nodes,
      USF_FOLDER_ID,
      [lesson11]
    ) === 'indeterminate'
  )

  test(
    'Selecting a nested custom folder produces an indeterminate root',

    getFolderSelectionState(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID,
      ['ordering']
    ) === 'indeterminate'
  )

  test(
    'Selecting both roots selects every folder',

    bothRootsSelected.length === nodes.length
  )

  test(
    'Selecting USF returns two vocabulary entries',

    getSelectedFolderWords(
      usfSelection,
      nodes,
      words,
      memberships
    ).length === 2
  )

  test(
    'Selecting Custom Content returns three vocabulary entries',

    getSelectedFolderWords(
      customSelection,
      nodes,
      words,
      memberships
    ).length === 3
  )

  test(
    'Selecting both roots returns all vocabulary without duplicates',

    getSelectedFolderWords(
      bothRootsSelected,
      nodes,
      words,
      memberships
    ).length === 4
  )

  test(
    'Selecting no folders returns no vocabulary',

    getSelectedFolderWords(
      [],
      nodes,
      words,
      memberships
    ).length === 0
  )

  const customOnly =
    toggleFolderSelection(
      nodes,
      USF_FOLDER_ID,
      bothRootsSelected
    )

  test(
    'Deselecting USF preserves Custom Content selection',

    customOnly.includes(
      CUSTOM_CONTENT_FOLDER_ID
    ) &&
    !customOnly.includes(USF_FOLDER_ID)
  )

  test(
    'Custom Content remains fully checked',

    getFolderSelectionState(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID,
      customOnly
    ) === 'checked'
  )

  test(
    'USF becomes unchecked after deselection',

    getFolderSelectionState(
      nodes,
      USF_FOLDER_ID,
      customOnly
    ) === 'unchecked'
  )

  const partialSelection = ['ordering']

  const completedSelection =
    toggleFolderSelection(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID,
      partialSelection
    )

  test(
    'Toggling an indeterminate root selects its entire branch',

    getFolderSelectionState(
      nodes,
      CUSTOM_CONTENT_FOLDER_ID,
      completedSelection
    ) === 'checked'
  )

  console.groupEnd()


  // ========================================
  // GROUP 7: Legacy storage migration
  // ========================================

  console.group('7. Legacy storage migration')

  const legacyFolders = folders.map(folder => ({
    ...folder,

    parentId:
      folder.parentId === CUSTOM_CONTENT_FOLDER_ID
        ? 'main'
        : folder.parentId
  }))

  const migrated = migrateFolderData({
    version: 2,
    folders: legacyFolders,
    memberships
  })

  test(
    'Version 2 migrates to version 3',

    migrated.version === 3
  )

  test(
    'Legacy root folders move to Custom Content',

    migrated.folders.find(
      folder => folder.id === 'travel'
    )?.parentId === CUSTOM_CONTENT_FOLDER_ID
  )

  test(
    'Nested custom folder hierarchy is preserved',

    migrated.folders.find(
      folder => folder.id === 'restaurants'
    )?.parentId === 'travel'
  )

  test(
    'Deeply nested custom folder hierarchy is preserved',

    migrated.folders.find(
      folder => folder.id === 'ordering'
    )?.parentId === 'restaurants'
  )

  test(
    'Academic custom folder location is preserved',

    migrated.folders.find(
      folder => folder.id === 'difficult'
    )?.parentId === lesson11
  )

  test(
    'All custom folder IDs are preserved',

    folders.every(folder =>
      migrated.folders.some(
        item => item.id === folder.id
      )
    )
  )

  test(
    'All custom folder names are preserved',

    folders.every(folder =>
      migrated.folders.some(
        item =>
          item.id === folder.id &&
          item.name === folder.name
      )
    )
  )

  test(
    'All valid memberships are preserved',

    JSON.stringify(migrated.memberships) ===
    JSON.stringify(memberships)
  )

  test(
    'No legacy Main parent remains',

    migrated.folders.every(
      folder => folder.parentId !== 'main'
    )
  )

  test(
    'Migration preserves the number of custom folders',

    migrated.folders.length === folders.length
  )

  test(
    'Migration does not mutate the original folder records',

    legacyFolders.find(
      folder => folder.id === 'travel'
    )?.parentId === 'main'
  )

  const migratedV1 = migrateFolderData({
    version: 1,

    folders: legacyFolders.map(folder => ({
      ...folder,

      parentId:
        folder.parentId === 'main'
          ? null
          : folder.parentId
    })),

    memberships
  })

  test(
    'Version 1 migrates to version 3',

    migratedV1.version === 3
  )

  test(
    'Version 1 root-level custom folders move to Custom Content',

    migratedV1.folders.find(
      folder => folder.id === 'travel'
    )?.parentId === CUSTOM_CONTENT_FOLDER_ID
  )

  const migratedAgain =
    migrateFolderData(migrated)

  test(
    'Migration is idempotent',

    JSON.stringify(migratedAgain) ===
    JSON.stringify(migrated)
  )

  const migratedNodes =
    buildFolderNodes(migrated.folders)

  test(
    'All vocabulary remains accessible after migration',

    getSelectedFolderWords(
      migratedNodes.map(node => node.id),
      migratedNodes,
      words,
      migrated.memberships
    ).length === words.length
  )

  console.groupEnd()


  // ========================================
  // GROUP 8: Invalid storage recovery
  // ========================================

  console.group('8. Invalid storage recovery')

  const recoveredOrphan = migrateFolderData({
    version: 2,

    folders: [
      {
        id: 'orphan',
        name: 'Orphaned folder',
        parentId: 'missing-parent',
        createdAt: now,
        updatedAt: now
      }
    ],

    memberships: []
  })

  test(
    'Orphaned folders recover to Custom Content',

    recoveredOrphan.folders[0]?.parentId ===
      CUSTOM_CONTENT_FOLDER_ID
  )

  const recoveredCycle = migrateFolderData({
    version: 2,

    folders: [
      {
        id: 'cycle-a',
        name: 'Cycle A',
        parentId: 'cycle-b',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'cycle-b',
        name: 'Cycle B',
        parentId: 'cycle-a',
        createdAt: now,
        updatedAt: now
      }
    ],

    memberships: []
  })

  test(
    'Circular folders recover to Custom Content',

    recoveredCycle.folders.every(
      folder =>
        folder.parentId ===
        CUSTOM_CONTENT_FOLDER_ID
    )
  )

  const recoveredSelfReference =
    migrateFolderData({
      version: 2,

      folders: [
        {
          id: 'self-reference',
          name: 'Self-referencing folder',
          parentId: 'self-reference',
          createdAt: now,
          updatedAt: now
        }
      ],

      memberships: []
    })

  test(
    'Self-referencing folders recover to Custom Content',

    recoveredSelfReference.folders[0]?.parentId ===
      CUSTOM_CONTENT_FOLDER_ID
  )

  const cleanedMemberships =
    migrateFolderData({
      version: 2,
      folders: legacyFolders,

      memberships: [
        ...memberships,

        // Duplicate membership.
        {
          folderId: 'restaurants',
          wordId: 'word-4'
        },

        // Nonexistent folder.
        {
          folderId: 'missing-folder',
          wordId: 'word-3'
        },

        // Invalid vocabulary ID.
        {
          folderId: 'travel',
          wordId: ''
        }
      ]
    })

  test(
    'Duplicate and invalid memberships are removed',

    cleanedMemberships.memberships.length ===
      memberships.length
  )

  test(
    'Valid memberships survive cleanup',

    JSON.stringify(
      cleanedMemberships.memberships
    ) === JSON.stringify(memberships)
  )

  const emptyMigration = migrateFolderData({
    version: 2,
    folders: [],
    memberships: []
  })

  test(
    'Empty legacy storage migrates successfully',

    emptyMigration.version === 3 &&
    emptyMigration.folders.length === 0 &&
    emptyMigration.memberships.length === 0
  )

  console.groupEnd()


  // ========================================
  // Final test results
  // ========================================

  const total = passed + failed

  console.log('----------------------------------------')

  console.log(`Total tests: ${total}`)
  console.log(`Passed: ${passed}`)
  console.log(`Failed: ${failed}`)

  if (failed === 0) {

    console.log(
      'All folder foundation tests passed!'
    )

  } else {

    console.error(
      `${failed} folder foundation test(s) failed.`
    )
  }

  console.groupEnd()

  return {
    total,
    passed,
    failed
  }
}
