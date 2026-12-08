import { useState } from 'react'

import {
  CheckCircle2,
  Copy,
  AlertCircle,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'

import type {
  ImportRowStatus,
  ImportValidationResult
} from '../../../types/vocabImport'

import FuriganaText from '../FuriganaText'
import PartOfSpeechTags from '../PartOfSpeechTags'

interface ImportPreviewStepProps {
  result: ImportValidationResult
}

type PreviewFilter = 'all' | ImportRowStatus

const PAGE_SIZE = 25

export default function ImportPreviewStep({
  result
}: ImportPreviewStepProps) {

  const [filter, setFilter] =
    useState<PreviewFilter>('all')

  const [page, setPage] = useState(0)

  const { summary } = result

  const filteredRows = result.rows.filter(
    row => filter === 'all' || row.status === filter
  )

  const pageCount = Math.max(
    1,
    Math.ceil(filteredRows.length / PAGE_SIZE)
  )

  const currentPage = Math.min(page, pageCount - 1)

  const visibleRows = filteredRows.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE
  )

  const filters: {
    id: PreviewFilter
    label: string
    count: number
  }[] = [
    {
      id: 'all',
      label: 'All',
      count: summary.total
    },
    {
      id: 'valid',
      label: 'Ready',
      count: summary.valid
    },
    {
      id: 'duplicate',
      label: 'Duplicates',
      count: summary.duplicate
    },
    {
      id: 'invalid',
      label: 'Invalid',
      count: summary.invalid
    }
  ]

  return (
    <section className="import-step-content">

      <div className="import-step-heading">
        <h3>Review vocabulary</h3>
        <p>
          Review the import results before choosing folder assignments.
        </p>
      </div>

      {/* Validation summary */}

      <div className="import-summary-grid">

        <div className="import-summary-card">
          <strong>{summary.total}</strong>
          <span>Total rows</span>
        </div>

        <div className="import-summary-card import-valid">
          <strong>{summary.valid}</strong>
          <span>Ready to import</span>
        </div>

        <div className="import-summary-card import-duplicate">
          <strong>{summary.duplicate}</strong>
          <span>Duplicates</span>
        </div>

        <div className="import-summary-card import-invalid">
          <strong>{summary.invalid}</strong>
          <span>Invalid rows</span>
        </div>

      </div>

      {/* Preview filters */}

      <div className="import-preview-filters">

        {filters.map(item => (
          <button
            key={item.id}
            type="button"
            className={`import-filter-button ${
              filter === item.id ? 'active' : ''
            }`}
            aria-pressed={filter === item.id}
            onClick={() => {
              setFilter(item.id)
              setPage(0)
            }}
          >
            {item.label}
            <span>{item.count}</span>
          </button>
        ))}

      </div>

      {/* Validation table */}

      <div className="import-table-container">

        <table className="import-table import-preview-table">

          <thead>
            <tr>
              <th>Row</th>
              <th>Japanese</th>
              <th>Meaning</th>
              <th>Part of speech</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>

            {visibleRows.map(row => {

              const StatusIcon =
                row.status === 'valid'
                  ? CheckCircle2
                  : row.status === 'duplicate'
                    ? Copy
                    : AlertCircle

              const invalidReading = row.issues.some(
                issue => issue.code === 'invalid-furigana'
              )

              return (
                <tr key={row.rowNumber}>

                  <td className="import-row-number">
                    {row.rowNumber}
                  </td>

                  <td className="import-japanese">

                    {row.input.japanese ? (

                      invalidReading ? (

                        <>
                          <span lang="ja">
                            {row.input.japanese}
                          </span>

                          <small className="import-invalid-reading">
                            {row.input.furigana}
                          </small>
                        </>

                      ) : (

                        <FuriganaText
                          japanese={row.input.japanese}
                          furigana={row.input.furigana}
                        />

                      )

                    ) : '—'}

                  </td>

                  <td>
                    {row.input.meaning || '—'}
                  </td>

                  <td>
                    <PartOfSpeechTags
                      value={row.input.partOfSpeech}
                    />
                  </td>

                  <td className="import-status-cell">

                    <div className={`import-row-status ${row.status}`}>
                      <StatusIcon size={15} />

                      {
                        row.status === 'valid'
                          ? 'Ready'
                          : row.status === 'duplicate'
                            ? 'Duplicate'
                            : 'Invalid'
                      }
                    </div>

                    {row.issues.map((issue, index) => (

                      <small
                        key={`${issue.code}-${index}`}
                        className="import-row-issue"
                      >
                        {issue.message}
                      </small>

                    ))}

                  </td>

                </tr>
              )
            })}

          </tbody>

        </table>

        {visibleRows.length === 0 && (
          <div className="import-empty-preview">
            No rows match this filter.
          </div>
        )}

      </div>

      {/* Pagination */}

      <div className="import-pagination">

        <small>
          Showing {
            filteredRows.length === 0
              ? 0
              : currentPage * PAGE_SIZE + 1
          }–{
            Math.min(
              (currentPage + 1) * PAGE_SIZE,
              filteredRows.length
            )
          } of {filteredRows.length}
        </small>

        <div className="import-pagination-actions">

          <button
            type="button"
            className="icon-button"
            aria-label="Previous page"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            <ChevronLeft size={17} />
          </button>

          <small>
            {currentPage + 1} / {pageCount}
          </small>

          <button
            type="button"
            className="icon-button"
            aria-label="Next page"
            disabled={currentPage >= pageCount - 1}
            onClick={() => setPage(currentPage + 1)}
          >
            <ChevronRight size={17} />
          </button>

        </div>

      </div>

      {/* Import explanation */}

      <div className="import-information">
        <strong>
          {summary.valid} words ready to import
        </strong>

        <p>
          Duplicate and invalid entries will be skipped.
          Existing vocabulary and flashcard history will not be modified.
        </p>

        {summary.invalid > 0 && (
          <p>
            Return to the Source step to correct invalid entries.
          </p>
        )}
      </div>

    </section>
  )
}