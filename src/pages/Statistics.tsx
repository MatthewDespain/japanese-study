
import PageHeader from '../components/PageHeader'

function Statistics() {
  return (
    <div className="page">
      <PageHeader
        title="Statistics"
        japanese="統計"
        description="Track your study habits and progress."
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
