import StructuredReview from '../../../../shared/study/components/StructuredReview'
import type { StructuredReviewEditorProps } from '../../../../shared/study/components/StructuredReview'
import type { FolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import type { GrammarSnapshot,useGrammarLibrary } from '../../library/hooks/useGrammarLibrary'
import type { GrammarUndoToken } from '../../storage/grammarReviewRepository'
import type { GrammarCardRecord,GrammarEntryRecord } from '../../storage/grammarRecords'
import type { GrammarReviewAvailability } from '../hooks/useGrammarReviewAvailability'
import { previewGrammarReview } from '../review/grammarReview'
import { canUndoGrammarRating,grammarRatingPreviewMatches } from '../adapters/grammarReviewSession'
import GrammarEntryDialog from '../../library/components/GrammarEntryDialog'
import GrammarStudyProgress from '../../library/components/GrammarStudyProgress'
import GrammarReviewCard from './GrammarReviewCard'
import '../styles/grammarStudy.css'

type Library=Pick<ReturnType<typeof useGrammarLibrary>,'pending'|'blocked'|'rateReview'|'undoReview'|'setReviewMetadata'|'resetReviewProgress'|'edit'>

function GrammarReviewEditor({entry,snapshot:base,library,onClose,onSaved}:StructuredReviewEditorProps<GrammarEntryRecord,GrammarSnapshot,Library>) {
  return <GrammarEntryDialog entry={entry} entries={base.entries} nodes={[...base.nodes]}
    initialFolders={base.effectiveFolderIds.get(entry.id)??[]} pending={library.pending} blocked={library.blocked}
    onClose={onClose} onSave={async(input,folderIds)=>{await library.edit(base,{id:entry.id,input,folderIds});onSaved()}}/>
}

export default function GrammarReview({snapshot,library,folders,availability,rowHeight,expansionStorage}:{
  snapshot:GrammarSnapshot;library:Library;folders:ReturnType<typeof useFolderSelection>
  availability:GrammarReviewAvailability;rowHeight?:number;expansionStorage?:FolderExpansionStorage
}) {
  return <StructuredReview<GrammarEntryRecord,GrammarCardRecord,GrammarSnapshot,GrammarUndoToken,Library>
    snapshot={snapshot} library={library} folders={folders} availability={availability} rowHeight={rowHeight} expansionStorage={expansionStorage}
    feature="grammar" label="Grammar" readingLabel="furigana"
    previewReview={previewGrammarReview} ratingPreviewMatches={grammarRatingPreviewMatches} canUndoRating={canUndoGrammarRating}
    Card={GrammarReviewCard} Progress={GrammarStudyProgress} Editor={GrammarReviewEditor}/>
}
