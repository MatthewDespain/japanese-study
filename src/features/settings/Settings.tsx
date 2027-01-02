
import DataSourcesList from '../../shared/reference/DataSourcesList'
import { DATA_SOURCES } from '../../shared/reference/dataSources'
import PageHeader from '../../shared/components/PageHeader'
import { usePersistedSettings } from '../../shared/settings/repository/usePersistedSettings'

function Settings() {
  const {state,retry}=usePersistedSettings()
  return (
    <div className="page">
      <PageHeader
        title="Settings"
        japanese="設定"
      />

      <section className="card">
        <h2>Preferences</h2>
        <div className="empty-state">
          {state.status==='error' ? <div role="alert">
            <p>Could not load your settings. {state.message}</p>
            <button type="button" className="secondary-button" onClick={retry}>Retry</button>
          </div> : <p>Additional settings will be available later.</p>}
        </div>
      </section>
      <section className="card">
        <h2>Data Sources &amp; Licenses</h2>
        <DataSourcesList sources={DATA_SOURCES}/>
      </section>
      {import.meta.env.DEV && <section className="card">
        <h2>Data management</h2>
        <p>Back up, verify and restore study materials, shared folders, your profile and settings with Collection Backup V3.</p>
        <a className="secondary-button" href="/scripts/collection-backup.html">Collection Backup &amp; Recovery</a>
      </section>}
    </div>
  )
}

export default Settings
