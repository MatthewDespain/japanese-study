
import PageHeader from '../components/PageHeader'

function Settings() {
  return (
    <div className="page">
      <PageHeader
        title="Settings"
        japanese="設定"
        description="Customize your Japanese study experience."
      />

      <section className="card">
        <h2>Preferences</h2>
        <div className="empty-state">
          <p>Additional settings will be available later.</p>
        </div>
      </section>
    </div>
  )
}

export default Settings
