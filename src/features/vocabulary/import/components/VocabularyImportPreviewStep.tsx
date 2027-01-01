import ImportPreviewStep from '../../../../shared/import/components/ImportPreviewStep'
import type { ImportPreviewColumn } from '../../../../shared/import/components/ImportPreviewStep'
import NotesText from '../../../../shared/library/notes/NotesText'
import FuriganaText from '../../../../shared/japanese/FuriganaText'
import PartOfSpeechTags from '../../library/components/PartOfSpeechTags'
import type { VocabularyInput } from '../../types/vocab'
import type { ImportIssue, ImportValidationResult } from '../types/vocabImport'

const columns: readonly ImportPreviewColumn<VocabularyInput, ImportIssue['code']>[] = [
  {
    key: 'japanese',
    label: 'Japanese',
    className: 'import-japanese',
    render: ({ input, issues }) => {
      if (!input.japanese) return '—'
      if (issues.some(issue => issue.code === 'invalid-furigana')) {
        return (
          <div className="import-invalid-reading">
            <span>{input.japanese}</span>
            {input.furigana && <small>{input.furigana}</small>}
          </div>
        )
      }
      return <FuriganaText japanese={input.japanese} furigana={input.furigana} />
    }
  },
  { key: 'meaning', label: 'Meaning', render: ({ input }) => input.meaning || '—' },
  { key: 'partOfSpeech', label: 'Part of speech', render: ({ input }) => <PartOfSpeechTags value={input.partOfSpeech} /> },
  { key: 'notes', label: 'Notes', render: ({ input }) => input.notes ? <NotesText text={input.notes} /> : '—' }
]

export default function VocabularyImportPreviewStep({ result, onEditSourceRow }: { result: ImportValidationResult; onEditSourceRow?: (rowNumber: number) => void }) {
  const { valid } = result.summary
  return (
    <ImportPreviewStep
      result={result}
      onEditSourceRow={onEditSourceRow}
      columns={columns}
      title="Review vocabulary"
      description="Review your vocabulary before importing. Duplicate and invalid entries will be skipped."
      emptyMessage="No vocabulary rows match this filter."
    >
      {valid === 0 ? (
        <div className="error-notice" role="alert">
          There are no valid vocabulary entries to import. Return to the Source or Mapping step to make corrections.
        </div>
      ) : (
        <div className="import-information">
          <strong>{valid.toLocaleString()} {valid === 1 ? 'word is' : 'words are'} ready to import.</strong>
          <p>Duplicate and invalid entries will not be added to your vocabulary library.</p>
        </div>
      )}
    </ImportPreviewStep>
  )
}
