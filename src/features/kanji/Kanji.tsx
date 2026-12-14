
import PageHeader from '../../shared/components/PageHeader'

function Kanji() {
  return (
    <div className="page">
      <PageHeader
        title="Kanji"
        japanese="漢字"
      />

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
