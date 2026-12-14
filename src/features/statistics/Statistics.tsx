
import PageHeader from '../../shared/components/PageHeader'

function Statistics() {
  return (
    <div className="page">
      <PageHeader
        title="Statistics"
        japanese="統計"
      />

      <section className="card">
        <h2>Study statistics</h2>
        <div className="empty-state">
          <p>No study statistics available yet.</p>
        </div>
      </section>
    </div>
  )
}

export default Statistics
