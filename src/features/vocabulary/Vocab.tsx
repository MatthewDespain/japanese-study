
import { useState } from 'react'
import { usePersistentTab } from '../../shared/navigation/usePersistentTab'

import {
  Languages,
  Layers,
  Clock,
  LibraryBig,
  RotateCcw
} from 'lucide-react'

import VocabularyStorageGate from './storage/live/VocabularyStorageGate'
import { useVocabulary } from './hooks/useVocabulary'
import { useVocabularyFolderView } from './folders/hooks/useVocabularyFolderView'

import PageHeader from '../../shared/components/PageHeader'

import VocabLibrary from './library/components/VocabLibrary'
import VocabularyPractice from './study/components/VocabularyPractice'
import VocabularyReview from './study/components/VocabularyReview'
import VocabularyDueCount from './study/components/VocabularyDueCount'


// ========================================
// Vocabulary tab types
// ========================================

type VocabTab =
  | 'library'
  | 'practice'
  | 'review'


// ========================================
// Vocabulary tab configuration
// ========================================

const tabs = [

  {
    id: 'library' as const,
    label: 'Library',
    icon: LibraryBig
  },

  {
    id: 'practice' as const,
    label: 'Practice',
    icon: Layers
  },

  {
    id: 'review' as const,
    label: 'Review',
    icon: RotateCcw
  }

]


// ========================================
// Vocabulary page
// ========================================

// Keep the recovery lock for the lifetime of this loaded application,
// even if the Vocabulary page is unmounted during navigation.
let bulkManagementRecoveryRequired = false

export default function Vocab() {
  return <VocabularyStorageGate><VocabularyContent /></VocabularyStorageGate>
}

function VocabularyContent() {
  const [bulkManagementBlocked, setBulkManagementBlocked] =
    useState(() => bulkManagementRecoveryRequired)

  function blockBulkManagement() {
    bulkManagementRecoveryRequired = true
    setBulkManagementBlocked(true)
  }


  // ========================================
  // Active tab
  // ========================================

  const [activeTab, setActiveTab] =
    usePersistentTab<VocabTab>('japanese-study-vocabulary-active-tab-v1', tabs.map(tab => tab.id), 'library')


  // ========================================
  // Vocabulary data and operations
  // ========================================

  const {

    pending,
    words,

    cards,

    reviewData,
    previewReview, reviewCard, undoReview, clearReviewUndo, reviewStorageBlocked,

    storageError,

    addWord,

    addWords,

    updateWord,
    setCardFlag, setCardSuspended, resetCardProgress,

    updateAcademicAssignments,

    getCurrentWords,
    getCurrentVocabularySnapshot,
    deleteWords

  } = useVocabulary()
  const folderView = useVocabularyFolderView()


  // ========================================
  // Render vocabulary page
  // ========================================

  return (

    <div className="page vocab-page study-controls">
      {pending && <p role="status">Saving vocabulary…</p>}


      {/* ========================================
          Compact page header
          ======================================== */}

      <div className="vocab-page-heading">
        <div className="vocab-page-title">
          <PageHeader title="Vocabulary" japanese="単語" />
        </div>
        <div className="stats-grid compact-stats-grid">


          {/* Total vocabulary words */}

          <div className="card stat-card compact-stat-card">

            <div className="stat-icon-container">

              <Languages size={20} />

            </div>

            <div className="stat-card-content">

              <h2>
                {words.length}
              </h2>

              <p>
                Vocabulary words
              </p>

            </div>

          </div>


          {/* Total flashcards */}

          <div className="card stat-card compact-stat-card">

            <div className="stat-icon-container">

              <Layers size={20} />

            </div>

            <div className="stat-card-content">

              <h2>
                {cards.length}
              </h2>

              <p>
                Total flashcards
              </p>

            </div>

          </div>


          {/* Flashcards due for review */}

          <div className="card stat-card compact-stat-card">

            <div className="stat-icon-container">

              <Clock size={20} />

            </div>

            <div className="stat-card-content">

              <VocabularyDueCount data={reviewData} storageBlocked={reviewStorageBlocked} />

              <p>
                Due for review
              </p>

            </div>

          </div>

        </div>
      </div>

      {/* ========================================
          Storage errors
          ======================================== */}

      {storageError && (

        <div
          className="error-notice"
          role="alert"
        >

          {storageError}

        </div>

      )}

      {bulkManagementBlocked && (
        <div className="error-notice" role="alert">
          Bulk organization and deletion are blocked because a previous save
          could not be verified. Reload the website and inspect vocabulary,
          flashcards, and folder assignments before retrying.
        </div>
      )}

      {/* ========================================
          Vocabulary navigation tabs
          ======================================== */}

      <nav
        className="vocab-tabs"
        aria-label="Vocabulary sections"
      >

        {tabs.map(tab => {

          const Icon = tab.icon

          const isActive =
            activeTab === tab.id

          return (

            <button

              key={tab.id}

              type="button"

              className={
                `vocab-tab ${isActive ? 'active' : ''}`
              }

              aria-pressed={isActive}

              disabled={pending}
              onClick={() =>
                setActiveTab(tab.id)
              }

            >

              <Icon size={17} />

              <span>
                {tab.label}
              </span>

            </button>

          )

        })}

      </nav>


      {/* ========================================
          Vocabulary library
          ======================================== */}

      {activeTab === 'library' && (

        <VocabLibrary
          folderView={folderView}

          words={words}
          cards={cards}
          getCurrentVocabularySnapshot={getCurrentVocabularySnapshot}
          onDeleteWords={deleteWords}

          onAdd={addWord}

          onAddWords={addWords}

          onUpdate={updateWord}
          onFlag={setCardFlag} onSuspend={setCardSuspended} onReset={resetCardProgress}

          canRepairMemberships={!storageError && !pending}
          getCurrentWords={getCurrentWords}
          onUpdateAcademicAssignments={updateAcademicAssignments}
          bulkManagementBlocked={bulkManagementBlocked}
          onBulkManagementBlocked={blockBulkManagement}

        />

      )}


      {/* ========================================
          Practice
          ======================================== */}

      {activeTab === 'practice' && (

        <VocabularyPractice folderView={folderView} words={words} cards={cards} onFlag={setCardFlag} onSuspend={setCardSuspended} onReset={resetCardProgress} onUpdate={updateWord} storageBlocked={reviewStorageBlocked || bulkManagementBlocked} />

      )}


      {/* ========================================
          Scheduled vocabulary review
          ======================================== */}

      {activeTab === 'review' && (

        <VocabularyReview folderView={folderView} onFlag={setCardFlag} onSuspend={setCardSuspended} onReset={resetCardProgress} onUpdate={updateWord} managementBlocked={bulkManagementBlocked} data={reviewData} storageBlocked={reviewStorageBlocked} previewReview={previewReview} reviewCard={reviewCard} undoReview={undoReview} clearReviewUndo={clearReviewUndo} />

      )}

    </div>

  )

}
