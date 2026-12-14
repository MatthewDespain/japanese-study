
import PageHeader from '../../shared/components/PageHeader'

function Grammar() {
  return (
    <div className="page">
      <PageHeader
        title="Grammar"
        japanese="文法"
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
