import { useState } from 'react'
import { Folder } from 'lucide-react'
import type { VocabularyFolderTag } from '../../utils/vocabularyFolderDisplay'
import '../../styles/vocabularyFolderTags.css'

function FolderTag({ tag }: { tag: VocabularyFolderTag }) {
  return (
    <span className={`vocab-folder-tag vocab-folder-tag-${tag.kind}`} title={tag.path}>
      <Folder size={12} aria-hidden="true" />
      <span className="vocab-folder-tag-name" aria-label={tag.path}>{tag.name}</span>
    </span>
  )
}

export default function VocabularyFolderTags({ tags }: { tags: readonly VocabularyFolderTag[] }) {
  const [expanded, setExpanded] = useState(false)
  const remaining = Math.max(0, tags.length - 2)
  const visibleTags = expanded ? tags : tags.slice(0, 2)

  return (
    <div className="vocab-folder-tags">
      {visibleTags.map(tag => <FolderTag key={tag.id} tag={tag} />)}
      {remaining > 0 && (
        <button
          type="button"
          className="vocab-folder-overflow-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? 'Hide additional folder assignments' : `Show ${remaining} additional folder assignments`}
          onClick={() => setExpanded(previous => !previous)}
        >
          {expanded ? `−${remaining}` : `+${remaining}`}
        </button>
      )}
    </div>
  )
}
