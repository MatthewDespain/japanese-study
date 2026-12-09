
import { useState } from 'react'

import {
  Languages,
  Layers,
  Clock,
  LibraryBig,
  RotateCcw
} from 'lucide-react'

import { useVocabulary } from '../hooks/useVocabulary'

import PageHeader from '../components/PageHeader'

import VocabLibrary from '../components/vocab/VocabLibrary'

import '../styles/vocab.css'

// ========================================
// Vocabulary tab types
// ========================================

type VocabTab =
  | 'library'
  | 'flashcards'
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
    id: 'flashcards' as const,
    label: 'Flashcards',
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

export default function Vocab() {


  // ========================================
  // Active tab
  // ========================================

  const [activeTab, setActiveTab] =
    useState<VocabTab>('library')


  // ========================================
  // Vocabulary data and operations
  // ========================================

  const {

    words,

    cards,

    dueCards,

    difficultCards,

    storageError,

    addWord,

    addWords,

    updateWord,

    deleteWord

  } = useVocabulary()


  // ========================================
  // Render vocabulary page
  // ========================================

  return (

    <div className="page vocab-page">


      {/* ========================================
          Compact page header
          ======================================== */}

      <PageHeader

        title="Vocabulary"

        japanese="単語"

        description="Learn, organize, and review Japanese vocabulary."

      />


      {/* ========================================
          Storage errors
          ======================================== */}

      {storageError && (

        <div
          className="vocab-error"
          role="alert"
        >

          {storageError}

        </div>

      )}


      {/* ========================================
          Compact vocabulary statistics
          ======================================== */}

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

            <h2>
              {dueCards.length}
            </h2>

            <p>
              Due for review
            </p>

          </div>

        </div>

      </div>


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

          words={words}

          onAdd={addWord}

          onAddWords={addWords}

          onUpdate={updateWord}

          onDelete={deleteWord}

          canRepairMemberships={!storageError}

        />

      )}


      {/* ========================================
          Flashcards
          ======================================== */}

      {activeTab === 'flashcards' && (

        <section className="card vocab-placeholder">

          <Layers
            size={40}
            className="vocab-stat-icon"
          />

          <h2>
            Flashcards
          </h2>

          <p>
            Practice vocabulary using spaced repetition.
          </p>

          <div className="vocab-placeholder-count">

            {dueCards.length}

          </div>

          <p>
            Flashcards due for review
          </p>

          <span className="vocab-coming-soon">

            Coming in Milestone 3D

          </span>

        </section>

      )}


      {/* ========================================
          Difficult vocabulary review
          ======================================== */}

      {activeTab === 'review' && (

        <section className="card vocab-placeholder">

          <RotateCcw
            size={40}
            className="vocab-stat-icon"
          />

          <h2>
            Review
          </h2>

          <p>
            Focus on difficult vocabulary and previous mistakes.
          </p>

          <div className="vocab-placeholder-count">

            {difficultCards.length}

          </div>

          <p>
            Difficult flashcards
          </p>

          <span className="vocab-coming-soon">

            Coming in Milestone 3E

          </span>

        </section>

      )}

    </div>

  )

}
