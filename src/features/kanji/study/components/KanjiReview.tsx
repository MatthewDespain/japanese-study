import StructuredReview from '../../../../shared/study/components/StructuredReview'
import type { StructuredReviewEditorProps } from '../../../../shared/study/components/StructuredReview'
import type { FolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { KanjiSnapshot,useKanjiLibrary } from '../../library/hooks/useKanjiLibrary'
import type { KanjiUndoToken } from '../../storage/kanjiReviewRepository'
import type { KanjiCardRecord,KanjiEntryRecord } from '../../storage/kanjiRecords'
import type { KanjiReviewAvailability } from '../hooks/useKanjiReviewAvailability'
import { previewKanjiReview } from '../review/kanjiReview'
import { canUndoKanjiRating,kanjiRatingPreviewMatches } from '../adapters/kanjiReviewSession'
import KanjiEntryDialog from '../../library/components/KanjiEntryDialog'
import KanjiStudyProgress from '../../library/components/KanjiStudyProgress'
import KanjiReviewCard from './KanjiReviewCard'
import type { KanjiReferenceProvider } from '../../reference/kanjiReferenceTypes'
import '../styles/kanjiStudy.css'

type Library=Pick<ReturnType<typeof useKanjiLibrary>,'pending'|'blocked'|'rateReview'|'undoReview'|'setReviewMetadata'|'resetReviewProgress'|'edit'>

function KanjiReviewEditor({entry,snapshot:base,library,onClose,onSaved}:StructuredReviewEditorProps<KanjiEntryRecord,KanjiSnapshot,Library>) {
  return <KanjiEntryDialog entry={entry} entries={base.entries} nodes={[...base.nodes]}
    initialFolders={base.effectiveFolderIds.get(entry.id)??[]} pending={library.pending} blocked={library.blocked}
    onClose={onClose} onSave={async(input,folderIds)=>{await library.edit(base,{id:entry.id,input,folderIds});onSaved()}}/>
}

export default function KanjiReview({snapshot,library,folders,availability,rowHeight,expansionStorage,referenceProvider}:{
  snapshot:KanjiSnapshot;library:Library;folders:ReturnType<typeof useFolderSelection>
  availability:KanjiReviewAvailability;rowHeight?:number;expansionStorage?:FolderExpansionStorage;referenceProvider?:KanjiReferenceProvider
}) {
  return <StructuredReview<KanjiEntryRecord,KanjiCardRecord,KanjiSnapshot,KanjiUndoToken,Library,KanjiReferenceProvider>
    snapshot={snapshot} library={library} folders={folders} availability={availability} rowHeight={rowHeight} expansionStorage={expansionStorage}
    feature="kanji" label="Kanji" readingLabel="readings"
    previewReview={previewKanjiReview} ratingPreviewMatches={kanjiRatingPreviewMatches} canUndoRating={canUndoKanjiRating}
    Card={KanjiReviewCard} Progress={KanjiStudyProgress} Editor={KanjiReviewEditor} cardContext={referenceProvider}/>
}
