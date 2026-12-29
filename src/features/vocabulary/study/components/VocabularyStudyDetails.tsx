import type { CSSProperties } from 'react'
import NotesPanel from '../../../../shared/library/notes/NotesPanel'
import { DEFAULT_LIBRARY_ROW_HEIGHT, libraryRowMetrics } from '../../../../shared/library/rowDensity'
import type { VocabularyWord } from '../../types/vocab'

export default function VocabularyStudyDetails({word, rowHeight = DEFAULT_LIBRARY_ROW_HEIGHT}: {word: VocabularyWord; rowHeight?: number}) {
  const {detailScale, detailFontScale} = libraryRowMetrics(rowHeight)
  return <div style={{'--library-detail-density': detailScale, '--library-detail-font-scale': detailFontScale} as CSSProperties}>
    <NotesPanel notes={word.notes}/>
  </div>
}
