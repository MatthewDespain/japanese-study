
function Kanji() {
  return (
    <div className="page">
      <header className="page-header">
        <span className="page-label">Kanji</span>
        <h1 lang="ja">漢字</h1>
        <p>Practice kanji meanings, readings, and recognition.</p>
      </header>

      <section className="card">
        <h2>Kanji library</h2>
        <div className="empty-state">
          <p>No kanji added yet.</p>
        </div>
      </section>
    </div>
  )
}

export default Kanji
