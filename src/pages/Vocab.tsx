import { runFolderTests } from '../utils/folderTests'

import { useState } from 'react'

import {
  Languages,
  Layers,
  Clock,
  LibraryBig,
  RotateCcw
} from 'lucide-react'

import { useVocabulary } from '../hooks/useVocabulary'

import VocabLibrary from '../components/vocab/VocabLibrary'

import '../styles/vocab.css'

type VocabTab = 'library' | 'flashcards' | 'review'

const tabs = [
  {
    id: 'library',
    label: 'Library',
    icon: LibraryBig
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    icon: Layers
  },
  {
    id: 'review',
    label: 'Review',
    icon: RotateCcw
  }
] as const

function Vocab() {
  const [activeTab, setActiveTab] =
    useState<VocabTab>('library')

  const {
    words,
    cards,
    dueCards,
    difficultCards,
    storageError,
    addWord,
    updateWord,
    deleteWord
  } = useVocabulary()

  const statistics = [
    {
      label: 'Vocabulary words',
      value: words.length,
      icon: Languages
    },
    {
      label: 'Total flashcards',
      value: cards.length,
      icon: Layers
    },
    {
      label: 'Due for review',
      value: dueCards.length,
      icon: Clock
    }
  ]

  return (
    <div className="page vocab-page">

      <header className="page-header">
        <span className="page-label">
          Vocabulary
        </span>

        <h1 lang="ja">単語</h1>

        <p>
          Learn, organize, and review Japanese vocabulary.
        </p>
      </header>

      <button
        type="button"
        className="primary-button"
        onClick={() => runFolderTests()}
      >
        Run folder tests
      </button>

      {storageError && (
        <div className="vocab-error" role="alert">
          {storageError}
        </div>
      )}

      <div className="stats-grid">
        {statistics.map(stat => {
          const Icon = stat.icon

          return (
            <div
              key={stat.label}
              className="card stat-card"
            >
              <Icon
                size={22}
                strokeWidth={1.7}
                className="vocab-stat-icon"
              />

              <h2>{stat.value}</h2>

              <p>{stat.label}</p>
            </div>
          )
        })}
      </div>

      <nav
        className="vocab-tabs"
        aria-label="Vocabulary sections"
      >
        {tabs.map(tab => {
          const Icon = tab.icon

          return (
            <button
              key={tab.id}
              className={
                `vocab-tab ${
                  activeTab === tab.id
                    ? 'active'
                    : ''
                }`
              }
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={17} strokeWidth={1.8} />
              {tab.label}
            </button>
          )
        })}
      </nav>

      {activeTab === 'library' && (
        <VocabLibrary
          words={words}
          onAdd={addWord}
          onUpdate={updateWord}
          onDelete={deleteWord}
        />
      )}

      {activeTab === 'flashcards' && (
        <section className="card vocab-placeholder">
          <Layers size={40} strokeWidth={1.4} />

          <h2>Spaced repetition</h2>

          <p>
            Study vocabulary through independent English
            and Japanese recall flashcards.
          </p>

          <span className="vocab-placeholder-count">
            {dueCards.length} cards due for review
          </span>

          <span className="vocab-coming-soon">
            Coming in Milestone 3D
          </span>
        </section>
      )}

      {activeTab === 'review' && (
        <section className="card vocab-placeholder">
          <RotateCcw size={40} strokeWidth={1.4} />

          <h2>Review difficult vocabulary</h2>

          <p>
            Revisit previously incorrect answers and
            vocabulary that requires additional practice.
          </p>

          <span className="vocab-placeholder-count">
            {difficultCards.length} difficult cards
          </span>

          <span className="vocab-coming-soon">
            Coming in Milestone 3E
          </span>
        </section>
      )}
    </div>
  )
}

export default Vocab
