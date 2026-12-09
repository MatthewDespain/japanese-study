import { useMemo, useState } from 'react'

import {
  CheckCircle2,
  AlertCircle,
  Copy,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'

import type {
  ImportValidationResult
} from '../../../types/vocabImport'

import FuriganaText from '../FuriganaText'
import PartOfSpeechTags from '../PartOfSpeechTags'

// ========================================
// Component properties
// ========================================

interface ImportPreviewStepProps {
  result: ImportValidationResult
}

type PreviewFilter =
  | 'all'
  | 'valid'
  | 'duplicate'
  | 'invalid'

const PAGE_SIZE = 25

const FILTER_OPTIONS: {
  value: PreviewFilter
  label: string
}[] = [
  { value: 'all', label: 'All rows' },
  { value: 'valid', label: 'Valid' },
  { value: 'duplicate', label: 'Duplicates' },
  { value: 'invalid', label: 'Invalid' }
]

// ========================================
// Import preview component
// ========================================

export default function ImportPreviewStep({
  result
}: ImportPreviewStepProps) {

  const [filter, setFilter] =
    useState<PreviewFilter>('all')

  const [page, setPage] = useState(1)

  const { rows, summary } = result

  // ========================================
  // Sequential row numbering
  // ========================================

  // Assign each vocabulary row a sequential
  // display number starting at 1.
  //
  // The original rowNumber is retained internally
  // for validation and React keys.

  const rowNumbers = useMemo(() => {
    return new Map(
      rows.map((row, index) => [
        row.rowNumber,
        index + 1
      ])
    )
  }, [rows])

  // ========================================
  // Filter vocabulary rows
  // ========================================

  const filteredRows = useMemo(() => {
    if (filter === 'all') {
      return rows
    }

    return rows.filter(
      row => row.status === filter
    )
  }, [rows, filter])

  // ========================================
  // Pagination
  // ========================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRows.length / PAGE_SIZE)
  )

  const currentPage = Math.min(
    page,
    totalPages
  )

  const startIndex =
    (currentPage - 1) * PAGE_SIZE

  const endIndex = Math.min(
    startIndex + PAGE_SIZE,
    filteredRows.length
  )

  const visibleRows = filteredRows.slice(
    startIndex,
    endIndex
  )

  // ========================================
  // Update filter
  // ========================================

  function handleFilterChange(
    nextFilter: PreviewFilter
  ) {
    setFilter(nextFilter)
    setPage(1)
  }

  // ========================================
  // Retrieve filter count
  // ========================================

  function getFilterCount(
    value: PreviewFilter
  ): number {
    switch (value) {
      case 'all':
        return summary.total

      case 'valid':
        return summary.valid

      case 'duplicate':
        return summary.duplicate

      case 'invalid':
        return summary.invalid
    }
  }

  // ========================================
  // Render row status
  // ========================================

  function renderStatus(
    status: 'valid' | 'duplicate' | 'invalid'
  ) {
    switch (status) {
      case 'valid':
        return (
          <span className="import-row-status valid">
            <CheckCircle2 size={13} />
            Valid
          </span>
        )

      case 'duplicate':
        return (
          <span className="import-row-status duplicate">
            <Copy size={13} />
            Duplicate
          </span>
        )

      case 'invalid':
        return (
          <span className="import-row-status invalid">
            <AlertCircle size={13} />
            Invalid
          </span>
        )
    }
  }

  // ========================================
  // Render import preview
  // ========================================

  return (
    <section className="import-step-content">

      {/* Step heading */}

      <div className="import-step-heading">
        <h3>Review vocabulary</h3>

        <p>
          Review your vocabulary before importing.
          Duplicate and invalid entries will be skipped.
        </p>
      </div>

      {/* ========================================
          Validation summary
          ======================================== */}

      <div className="import-summary-grid">

        <div className="import-summary-card">
          <strong>
            {summary.total.toLocaleString()}
          </strong>

          <span>Total rows</span>
        </div>

        <div className="import-summary-card import-valid">
          <strong>
            {summary.valid.toLocaleString()}
          </strong>

          <span>Valid</span>
        </div>

        <div className="import-summary-card import-duplicate">
          <strong>
            {summary.duplicate.toLocaleString()}
          </strong>

          <span>Duplicates</span>
        </div>

        <div className="import-summary-card import-invalid">
          <strong>
            {summary.invalid.toLocaleString()}
          </strong>

          <span>Invalid</span>
        </div>

      </div>

      {/* ========================================
          Validation filters
          ======================================== */}

      <div
        className="import-preview-filters"
        aria-label="Filter import preview"
      >
        {FILTER_OPTIONS.map(option => (
          <button
            key={option.value}
            type="button"
            className={`import-filter-button ${
              filter === option.value
                ? 'active'
                : ''
            }`}
            aria-pressed={filter === option.value}
            onClick={() =>
              handleFilterChange(option.value)
            }
          >
            {option.label}

            <span>
              {getFilterCount(
                option.value
              ).toLocaleString()}
            </span>
          </button>
        ))}
      </div>

      {/* ========================================
          Vocabulary preview table
          ======================================== */}

      <div className="import-table-container">

        <table className="import-table import-preview-table">

          <thead>
            <tr>
              <th scope="col">Row</th>
              <th scope="col">Japanese</th>
              <th scope="col">Meaning</th>
              <th scope="col">Part of speech</th>
              <th scope="col">Status</th>
              <th scope="col">Issues</th>
            </tr>
          </thead>

          <tbody>
            {visibleRows.map(row => {

              const invalidFurigana =
                row.issues.some(
                  issue =>
                    issue.code === 'invalid-furigana'
                )

              return (
                <tr
                  key={row.rowNumber}
                  className={`import-preview-row ${row.status}`}
                >

                  {/* Sequential row number */}

                  <td className="import-row-number">
                    {rowNumbers.get(row.rowNumber)}
                  </td>

                  {/* Japanese vocabulary */}

                  <td className="import-japanese">
                    {row.input.japanese ? (
                      invalidFurigana ? (
                        <div className="import-invalid-reading">
                          <span>
                            {row.input.japanese}
                          </span>

                          {row.input.furigana && (
                            <small>
                              {row.input.furigana}
                            </small>
                          )}
                        </div>
                      ) : (
                        <FuriganaText
                          japanese={row.input.japanese}
                          furigana={row.input.furigana}
                        />
                      )
                    ) : (
                      '—'
                    )}
                  </td>

                  {/* English meaning */}

                  <td>
                    {row.input.meaning || '—'}
                  </td>

                  {/* Part of speech */}

                  <td>
                    <PartOfSpeechTags
                      value={row.input.partOfSpeech}
                    />
                  </td>

                  {/* Validation status */}

                  <td>
                    {renderStatus(row.status)}
                  </td>

                  {/* Validation issues */}

                  <td className="import-row-issues">
                    {row.issues.length > 0 ? (
                      <div className="import-issue-list">
                        {row.issues.map((issue, index) => (
                          <span
                            key={`${issue.code}-${index}`}
                            className={`import-row-issue ${issue.severity}`}
                          >
                            {issue.message}
                          </span>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>

                </tr>
              )
            })}

            {/* Empty filtered results */}

            {visibleRows.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="import-empty-preview"
                >
                  No vocabulary rows match this filter.
                </td>
              </tr>
            )}

          </tbody>
        </table>
      </div>

      {/* ========================================
          Pagination controls
          ======================================== */}

      <div className="import-pagination">

        <span className="import-pagination-info">
          Showing{' '}
          {filteredRows.length > 0
            ? (startIndex + 1).toLocaleString()
            : '0'}
          {'–'}
          {endIndex.toLocaleString()}
          {' of '}
          {filteredRows.length.toLocaleString()}
          {' rows'}
        </span>

        <div className="import-pagination-actions">

          <button
            type="button"
            className="icon-button"
            aria-label="Previous page"
            disabled={currentPage <= 1}
            onClick={() =>
              setPage(currentPage - 1)
            }
          >
            <ChevronLeft size={17} />
          </button>

          <span>
            Page {currentPage} of {totalPages}
          </span>

          <button
            type="button"
            className="icon-button"
            aria-label="Next page"
            disabled={currentPage >= totalPages}
            onClick={() =>
              setPage(currentPage + 1)
            }
          >
            <ChevronRight size={17} />
          </button>

        </div>
      </div>

      {/* ========================================
          Import availability notice
          ======================================== */}

      {summary.valid === 0 ? (
        <div
          className="vocab-error"
          role="alert"
        >
          There are no valid vocabulary entries to import.
          Return to the Source or Mapping step to make corrections.
        </div>
      ) : (
        <div className="import-information">
          <strong>
            {summary.valid.toLocaleString()}
            {' '}
            {summary.valid === 1
              ? 'word is'
              : 'words are'}
            {' ready to import.'}
          </strong>

          <p>
            Duplicate and invalid entries will not be
            added to your vocabulary library.
          </p>
        </div>
      )}

    </section>
  )
}