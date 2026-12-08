
import PageHeader from '../components/PageHeader'

function Kanji() {
  return (
    <div className="page">
      <PageHeader
        title="Kanji"
        japanese="漢字"
        description="Learn and review Japanese kanji."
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
