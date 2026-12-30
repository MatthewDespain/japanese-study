
import DataSourcesList from '../../shared/reference/DataSourcesList'
import { DATA_SOURCES } from '../../shared/reference/dataSources'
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
      <section className="card">
        <h2>Data Sources &amp; Licenses</h2>
        <DataSourcesList sources={DATA_SOURCES}/>
      </section>
      {import.meta.env.DEV && <section className="card">
        <h2>Data management</h2>
        <p>Back up, verify and restore study materials and shared folders with Collection Backup V2.</p>
        <a className="secondary-button" href="/scripts/collection-backup.html">Collection Backup &amp; Recovery</a>
      </section>}
    </div>
  )
}

export default Settings
