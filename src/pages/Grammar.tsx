
import PageHeader from '../components/PageHeader'

function Grammar() {
  return (
    <div className="page">
      <PageHeader
        title="Grammar"
        japanese="文法"
        description="Learn, understand, and practice Japanese grammar."
      />

      <section className="card">
        <h2>Grammar library</h2>
        <div className="empty-state">
          <p>No grammar points added yet.</p>
        </div>
      </section>
    </div>
  )
}

export default Grammar
