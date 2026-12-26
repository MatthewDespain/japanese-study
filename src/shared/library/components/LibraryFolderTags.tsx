import { useState } from 'react'
import { Folder } from 'lucide-react'
import type { LibraryFolderTag } from '../folderTags'

function FolderTag({ tag }: { tag: LibraryFolderTag }) {
  return (
    <span className={`library-folder-tag library-folder-tag-${tag.kind}`} title={tag.path}>
      <Folder size={12} aria-hidden="true" />
      <span className="library-folder-tag-name" aria-label={tag.path}>{tag.name}</span>
    </span>
  )
}

export default function LibraryFolderTags({ tags }: { tags: readonly LibraryFolderTag[] }) {
  const [expanded, setExpanded] = useState(false)
  const remaining = Math.max(0, tags.length - 2)
  const visibleTags = expanded ? tags : tags.slice(0, 2)

  return (
    <div className="library-folder-tags">
      {visibleTags.map(tag => <FolderTag key={tag.id} tag={tag} />)}
      {remaining > 0 && (
        <button
          type="button"
          className="library-folder-overflow-toggle"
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
