import FuriganaText from '../../../../shared/japanese/FuriganaText'
import { compareVocabularyJapanese, compareVocabularyMeaning } from '../utils/vocabularySort'
import type { LibraryColumn } from '../../../../shared/library/components/LibraryTable'
import { normalizePartsOfSpeech } from '../../data/partsOfSpeech'
import { compareVocabularyFolders } from '../../folders/utils/vocabularyFolderDisplay'
import type { buildVocabularyFolderDisplay } from '../../folders/utils/vocabularyFolderDisplay'
import type { VocabularyWord } from '../../types/vocab'
import PartOfSpeechTags from './PartOfSpeechTags'
import VocabularyFolderTags from './VocabularyFolderTags'

export type VocabularySortField = 'japanese' | 'meaning' | 'partOfSpeech' | 'folders' | 'createdAt' | 'nextReview' | 'interval' | 'flagged'

const editCellProps = {
  'data-vocab-edit-cell': 'true',
  title: 'Edit vocabulary',
  style: { cursor: 'pointer' }
}

export function getVocabularyColumns(
  folderDisplay: ReturnType<typeof buildVocabularyFolderDisplay>
): LibraryColumn<VocabularyWord, VocabularySortField>[] {
  return [
    {
      id: 'japanese',
      label: 'Japanese',
      compare: compareVocabularyJapanese,
      cellProps: { className: 'vocab-japanese library-entry-japanese' },
      render: word => (
        <div className="vocab-japanese-centered">
          <FuriganaText japanese={word.japanese} furigana={word.furigana} />
        </div>
      )
    },
    {
      id: 'meaning',
      label: 'Meaning',
      compare: compareVocabularyMeaning,
      cellProps: { className: 'vocab-meaning' },
      render: word => word.meaning
    },
    {
      id: 'partOfSpeech',
      label: 'Part of speech',
      compare: (first, second) => normalizePartsOfSpeech(first.partOfSpeech)
        .localeCompare(normalizePartsOfSpeech(second.partOfSpeech), 'en', { sensitivity: 'base' }),
      cellProps: editCellProps,
      render: word => <PartOfSpeechTags value={word.partOfSpeech} />
    },
    {
      id: 'folders',
      label: 'Folders',
      compare: (first, second) => compareVocabularyFolders(folderDisplay.get(first.id) ?? [], folderDisplay.get(second.id) ?? []),
      cellProps: { ...editCellProps, className: 'vocab-folders-cell' },
      render: word => <VocabularyFolderTags tags={folderDisplay.get(word.id) ?? []} />
    }
  ]
}
