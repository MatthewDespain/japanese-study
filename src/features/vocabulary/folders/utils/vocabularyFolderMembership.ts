import { buildMembershipIndex, getEntriesInFolders, getMembershipFolderIds } from '../../../../shared/folders/membership'
import { buildFolderNodes, getDescendantIds, getLessonFolderId } from '../../../../shared/folders/tree'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import { LEGACY_VOCABULARY_ROOT_ID } from '../types/folder'
import type { VocabularyFolder, FolderMembership } from '../types/folder'
import type { VocabularyWord } from '../../types/vocab'

export function buildVocabularyFolderNodes(folders: VocabularyFolder[]): FolderNode[] {
  return buildFolderNodes(folders, LEGACY_VOCABULARY_ROOT_ID)
}

export function getWordFolderIds(
  word: VocabularyWord,
  nodes: FolderNode[],
  memberships: FolderMembership[]
): string[] {
  const lessonId = word.course && word.lesson ? getLessonFolderId(word.course, word.lesson) : null
  const academicFolders = lessonId && nodes.some(node => node.id === lessonId) ? [lessonId] : []
  const customFolders = getMembershipFolderIds(
    word.id,
    memberships,
    membership => membership.wordId,
    folderId => nodes.some(node => node.id === folderId && node.type === 'custom')
  )
  const assignedFolders = [...new Set([...academicFolders, ...customFolders])]
  return assignedFolders.length ? assignedFolders : [CUSTOM_CONTENT_FOLDER_ID]
}

/** Build once for a collection operation; academic assignments remain entry-specific. */
export function createWordFolderLookup(nodes: readonly FolderNode[], memberships: readonly FolderMembership[]) {
  const validIds = new Set(nodes.map(node => node.id))
  const customIds = new Set(nodes.filter(node => node.type === 'custom').map(node => node.id))
  const index = buildMembershipIndex(memberships, membership => membership.wordId, id => customIds.has(id))
  return (word: VocabularyWord): string[] => {
    const lessonId = word.course && word.lesson ? getLessonFolderId(word.course, word.lesson) : null
    const assigned = new Set<string>()
    if (lessonId && validIds.has(lessonId)) assigned.add(lessonId)
    for (const id of index.get(word.id) ?? []) assigned.add(id)
    return assigned.size ? [...assigned] : [CUSTOM_CONTENT_FOLDER_ID]
  }
}

export function getDirectFolderWords(
  folderId: string,
  nodes: FolderNode[],
  words: VocabularyWord[],
  memberships: FolderMembership[]
): VocabularyWord[] {
  return getEntriesInFolders(words, new Set([folderId]), createWordFolderLookup(nodes, memberships))
}

export function getFolderWords(
  folderId: string,
  nodes: FolderNode[],
  words: VocabularyWord[],
  memberships: FolderMembership[]
): VocabularyWord[] {
  const included = new Set(getDescendantIds(nodes, folderId))
  return getEntriesInFolders(words, included, createWordFolderLookup(nodes, memberships))
}

export function getSelectedFolderWords(
  selectedIds: string[],
  nodes: FolderNode[],
  words: VocabularyWord[],
  memberships: FolderMembership[]
): VocabularyWord[] {
  const validIds = new Set(nodes.map(node => node.id))
  const selected = new Set(selectedIds.filter(id => validIds.has(id)))
  return getEntriesInFolders(words, selected, createWordFolderLookup(nodes, memberships))
}
