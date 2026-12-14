
import PageHeader from '../../shared/components/PageHeader'

function Settings() {
  return (
    <div className="page">
      <PageHeader
        title="Settings"
        japanese="設定"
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
