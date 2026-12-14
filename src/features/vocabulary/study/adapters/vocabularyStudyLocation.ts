import type { VocabularyFolderTag } from '../../folders/utils/vocabularyFolderDisplay'

/** Prefer curriculum locations, then the deepest assigned folder. */
export function getVocabularyStudyLocation(tags: readonly VocabularyFolderTag[]): string {
  const depth = (tag: VocabularyFolderTag) => tag.path.split(' / ').length
  return [...tags].sort((a, b) =>
    Number(b.kind === 'academic') - Number(a.kind === 'academic') ||
    depth(b) - depth(a) ||
    a.path.localeCompare(b.path) || a.id.localeCompare(b.id)
  )[0]?.path ?? ''
}
