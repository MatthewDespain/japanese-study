
import { useVocabulary } from '../hooks/useVocabulary'

function Vocab() {
  const {
    words,
    cards,
    dueCards,
    difficultCards,
    storageError,
    addWord,
    deleteWord
  } = useVocabulary()

  function addTestWord() {
    addWord({
      japanese: '地理',
      furigana: 'ちり',
      meaning: 'Geography',
      partOfSpeech: 'Noun',
      course: 'Japanese III',
      chapter: 'Test'
    })
  }

  return (
    <div className="page">
      <header className="page-header">
        <span className="page-label">Vocabulary</span>
        <h1 lang="ja">単語</h1>
        <p>Vocabulary system development test.</p>
      </header>

      {storageError && (
        <p role="alert">{storageError}</p>
      )}

      <div className="stats-grid">
        <div className="card stat-card">
          <h2>{words.length}</h2>
          <p>Vocabulary words</p>
        </div>

        <div className="card stat-card">
          <h2>{cards.length}</h2>
          <p>Total flashcards</p>
        </div>

        <div className="card stat-card">
          <h2>{dueCards.length}</h2>
          <p>Due for review</p>
        </div>
      </div>

      <section className="card">
        <h2>Storage test</h2>

        <p style={{ margin: '16px 0' }}>
          Difficult cards: {difficultCards.length}
        </p>

        <button
          className="primary-button"
          onClick={addTestWord}
          disabled={Boolean(storageError)}
        >
          Add test word
        </button>

        {words.map(word => (
          <div
            key={word.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '16px',
              padding: '16px',
              border: '1px solid var(--color-border)',
              borderRadius: '8px'
            }}
          >
            <div>
              <h2 lang="ja">{word.japanese}</h2>
              <p>{word.furigana}</p>
              <p>{word.meaning}</p>
              <p>
                {
                  cards.filter(
                    card => card.wordId === word.id
                  ).length
                } flashcards
              </p>
            </div>

            <button
              className="primary-button"
              style={{
                backgroundColor:
                  'var(--color-secondary)'
              }}
              onClick={() => deleteWord(word.id)}
            >
              Delete
            </button>
          </div>
        ))}
      </section>
    </div>
  )
}

export default Vocab
