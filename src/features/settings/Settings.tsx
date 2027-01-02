import { useSearchParams } from 'react-router-dom'
import PageHeader from '../../shared/components/PageHeader'
import { usePersistedSettings } from '../../shared/settings/repository/usePersistedSettings'
import SettingsNavigation from './components/SettingsNavigation'
import SettingsSectionPanel from './components/SettingsSectionPanel'
import SettingsSectionContent from './components/SettingsSectionContent'
import { useAppearanceEditor } from './appearance/useAppearanceEditor'
import { useProfileEditor } from './profile/useProfileEditor'
import { resolveSettingsSection } from './settingsSections'
import './styles/settingsPage.css'

/** The URL identifies the settings section. Navigation is not an account or
 * device preference write, and there is one settings read for the page. */
function Settings() {
  const [params]=useSearchParams()
  const section=resolveSettingsSection(params.get('section'))
  const persistence=usePersistedSettings()
  const {state,retry}=persistence
  const profileEditor=useProfileEditor(persistence)
  const appearanceEditor=useAppearanceEditor(persistence)
  return (
    <div className="page settings-page">
      <PageHeader title="Settings" japanese="設定" description="Manage your profile and study preferences."/>
      <div className="settings-layout">
        <SettingsNavigation section={section}/>
        <SettingsSectionPanel section={section}>
          <SettingsSectionContent section={section} state={state} retry={retry} profileEditor={profileEditor} appearanceEditor={appearanceEditor} development={import.meta.env.DEV}/>
        </SettingsSectionPanel>
      </div>
    </div>
  )
}

export default Settings
