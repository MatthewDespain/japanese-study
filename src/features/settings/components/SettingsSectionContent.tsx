import { Archive } from 'lucide-react'
import AppearanceEditor from '../appearance/AppearanceEditor'
import type { AppearanceEditorState } from '../appearance/useAppearanceEditor'
import ProfileEditor from '../profile/ProfileEditor'
import type { ProfileEditorState } from '../profile/useProfileEditor'
import DataSourcesList from '../../../shared/reference/DataSourcesList'
import { DATA_SOURCES } from '../../../shared/reference/dataSources'
import type { usePersistedSettings } from '../../../shared/settings/repository/usePersistedSettings'
import type { SettingsSectionId } from '../settingsSections'

type PersistenceState=ReturnType<typeof usePersistedSettings>['state']
type PlannedSection=Exclude<SettingsSectionId,'profile'|'general'|'appearance'|'data'|'licenses'>

/** Brief scope of each upcoming editor, not interactive controls. Do not
 * expose persisted values as functional settings until wired to consumers. */
const planned:Record<PlannedSection,readonly {label:string;description:string}[]>={
  study:[
    {label:'Practice defaults',description:'Study format, recall direction, reading visibility and shuffle.'},
    {label:'Kanji reference',description:'Stroke order playback and component display.'},
  ],
  review:[
    {label:'Daily limits',description:'New cards and review limits for Vocabulary, Grammar and Kanji.'},
    {label:'Study day',description:'Time zone and daily reset boundaries.'},
    {label:'Scheduling presets',description:'Approved default SM-2 and future configurable presets.'},
  ],
}

function LoadNotice({state,retry}:{state:PersistenceState;retry:()=>void}){
  if(state.status==='error')return <div className="settings-load-error">
    <p className="error-notice" role="alert">Could not load your settings. {state.message}</p>
    <button type="button" className="settings-action" onClick={retry}>Retry</button>
  </div>
  if(state.status==='loading')return <p role="status" className="settings-muted-note">Loading your settings…</p>
  return null
}

export default function SettingsSectionContent({section,state,retry,development,profileEditor,appearanceEditor}:{section:SettingsSectionId;state:PersistenceState;retry:()=>void;development:boolean;profileEditor:ProfileEditorState;appearanceEditor:AppearanceEditorState}){
  if(section==='licenses')return <DataSourcesList sources={DATA_SOURCES}/>
  if(section==='data')return <div className="settings-feature-row">
    <div className="settings-feature-icon"><Archive size={20} strokeWidth={1.7} aria-hidden="true"/></div>
    <div className="settings-feature-text">
      <h3>Collection Backup &amp; Recovery</h3>
      <p>{development?'Back up, verify and restore study materials, shared folders, your profile and settings with Collection Backup V3.':'Collection backup and recovery will be available here when the production data management interface is implemented.'}</p>
      {development&&<a className="settings-action" href="/scripts/collection-backup.html">Collection Backup &amp; Recovery</a>}
    </div>
  </div>
  if(section==='general')return <p className="settings-muted-note">No general settings are needed at this time.</p>
  if(section==='appearance')return appearanceEditor.value?<AppearanceEditor editor={appearanceEditor}/>:<LoadNotice state={state} retry={retry}/>
  if(section==='profile'){
    return profileEditor.profile?<ProfileEditor editor={profileEditor}/>:<LoadNotice state={state} retry={retry}/>
  }
  return <>
    <LoadNotice state={state} retry={retry}/>
    <div className="settings-planned-list">
      {planned[section].map(item=><div className="settings-planned-row" key={item.label}>
        <h3>{item.label}</h3><p>{item.description}</p>
      </div>)}
    </div>
    {section==='study'&&<section className="settings-study-goals" aria-labelledby="settings-study-goals-heading">
      <h3 id="settings-study-goals-heading">Study Goals</h3>
      <div className="settings-planned-list">
        <div className="settings-planned-row"><h4>Daily card goal</h4><p>Number of distinct cards rated in Review each day.</p></div>
        <div className="settings-planned-row"><h4>Weekly goal</h4><p>Number of days per week meeting your daily card goal.</p></div>
      </div>
    </section>}
    <p className="settings-muted-note">These controls will be implemented in a later checkpoint.</p>
  </>
}
