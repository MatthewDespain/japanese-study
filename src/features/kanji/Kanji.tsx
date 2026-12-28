import StudyPageHeader from '../../shared/navigation/StudyPageHeader'

function Kanji() {
  return (
    <div className="page study-page kanji-page study-controls">
      <StudyPageHeader
        title="Kanji"
        japanese="漢字"
      />

      <section className="card">
        <h2 className="study-module-heading">Kanji library</h2>
        <div className="empty-state">
          <p>No kanji added yet.</p>
        </div>
      </section>
    </div>
  )
}

export default Kanji
