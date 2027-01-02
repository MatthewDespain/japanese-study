import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import Settings from '../Settings'
import SettingsSectionContent from '../components/SettingsSectionContent'
import SettingsNavigation from '../components/SettingsNavigation'
import { SETTINGS_SECTIONS, DEFAULT_SETTINGS_SECTION, resolveSettingsSection, settingsSectionSearch } from '../settingsSections'
import type { SettingsSectionId } from '../settingsSections'
import LocalProfileProvider from '../../../shared/profile/context/LocalProfileProvider'
import { createDefaultProfile } from '../../../shared/profile/domain/profileValidation'
import { createDefaultSettings } from '../../../shared/settings/defaults/settingsDefaults'
import { LOCAL_USER_ID } from '../../../shared/profile/domain/localProfile'
import { useAppearanceEditor } from '../appearance/useAppearanceEditor'
import { useProfileEditor } from '../profile/useProfileEditor'
import type { usePersistedSettings } from '../../../shared/settings/repository/usePersistedSettings'

type State=ReturnType<typeof usePersistedSettings>['state']
export function runSettingsNavigationTests(){
  let passed=0,failed=0
  function check(name:string,valid:boolean){if(valid)passed++;else{failed++;console.error(name)}}
  const page=(path:string)=>renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><LocalProfileProvider><Settings/></LocalProfileProvider></MemoryRouter>)
  const nav=(section:SettingsSectionId)=>renderToStaticMarkup(<MemoryRouter><SettingsNavigation section={section}/></MemoryRouter>)
  const profile={...createDefaultProfile(LOCAL_USER_ID,100,'America/New_York'),displayName:'Test learner',proficiency:'intermediate' as const,targetJlpt:'N3' as const}
  const ready:State={status:'ready',data:{
    profile:{revision:'profile-rev',document:{version:1,profile}},
    user:{revision:'user-rev',document:{version:1,userId:LOCAL_USER_ID,value:createDefaultSettings()}},
    device:{revision:null,document:null},session:{revision:null,document:null},
  }}
  function TestContent({section,state,development}:{section:SettingsSectionId;state:State;development:boolean}){
    const retry=()=>{}
    const persistence={state,retry,saveProfile:async()=>{throw new Error('Not mounted')},saveAppearance:async()=>{throw new Error('Not mounted')}}
    const editor=useProfileEditor(persistence)
    const appearance=useAppearanceEditor(persistence)
    return <SettingsSectionContent section={section} state={state} retry={retry} development={development} profileEditor={editor} appearanceEditor={appearance}/>
  }
  const render=(section:SettingsSectionId,state:State=ready,development=false)=>renderToStaticMarkup(
    <TestContent section={section} state={state} development={development}/>)
  check('Exactly seven renamed sections in order',SETTINGS_SECTIONS.map(item=>item.label).join('|')==='Profile|General|Appearance|Study Preferences|Spaced Repetition|Data Management|Data Sources & Licenses'&&new Set(SETTINGS_SECTIONS.map(item=>item.id)).size===7)
  check('Default route selects profile',resolveSettingsSection(null)===DEFAULT_SETTINGS_SECTION&&DEFAULT_SETTINGS_SECTION==='profile')
  check('Invalid URL falls back safely',resolveSettingsSection('unknown')==='profile'&&resolveSettingsSection('')==='profile')
  check('All registered section IDs round trip through URL',SETTINGS_SECTIONS.every(item=>resolveSettingsSection(new URLSearchParams(settingsSectionSearch(item.id)).get('section'))===item.id))
  const first=page('/settings')
  check('Existing page title and Japanese title are present',first.includes('<h1>Settings</h1>')&&first.includes('設定'))
  check('Settings navigation has its own accessible landmark',first.includes('aria-label="Settings sections"'))
  check('Each section has a deep-link target',SETTINGS_SECTIONS.every(item=>first.includes('href="/settings?section='+item.id+'"')))
  check('Default heading is labelled',first.includes('aria-labelledby="settings-heading-profile"')&&first.includes('id="settings-heading-profile"'))
  check('Default route has exactly one active link',(first.match(/aria-current="page"/g)||[]).length===1&&nav('profile').includes('is-current'))
  check('Unknown section renders default panel',page('/settings?section=invalid').includes('id="settings-heading-profile"'))
  check('Each URL renders only its corresponding section panel',SETTINGS_SECTIONS.every(item=>{
    const html=page('/settings'+settingsSectionSearch(item.id))
    return html.includes('id="settings-heading-'+item.id+'"')&&(html.match(/id="settings-heading-/g)||[]).length===1
  }))
  check('Every selection has exactly one current link',SETTINGS_SECTIONS.every(item=>{
    const html=nav(item.id)
    return (html.match(/aria-current="page"/g)||[]).length===1&&html.includes('href="/settings?section='+item.id+'"')
  }))
  check('Current link is the requested section',SETTINGS_SECTIONS.every(item=>{
    const html=nav(item.id)
    const link=html.match(/<a[^>]*aria-current="page"[^>]*>/)?.[0]??''
    return link.includes('href="/settings?section='+item.id+'"')
  }))
  const summary=render('profile')
  check('Profile uses actual persisted display name',summary.includes('Test learner'))
  check('Profile contains the saved time zone without proficiency or target JLPT fields',summary.includes('value="America/New_York"')&&!summary.includes('Japanese proficiency')&&!summary.includes('Target JLPT')&&!summary.includes('N3')&&!summary.includes('intermediate'))
  check('Profile has editable fields and truthful local account message',summary.includes('Online accounts are not available yet')&&summary.includes('id="profile-display-name"')&&summary.includes('id="profile-time-zone"')&&!summary.includes('Changes are saved automatically.')&&!summary.includes('Save changes')&&!summary.includes('>Cancel<'))
  const unnamed:State={...ready,data:{...ready.data,profile:{revision:'profile-rev',document:{version:1,profile:createDefaultProfile(LOCAL_USER_ID,100,'UTC')}}}}
  check('Unnamed profile has a truthful fallback',render('profile',unnamed).includes('Local profile')&&render('profile',unnamed).includes('Your name (optional)'))
  check('Loading status is accessible',render('profile',{status:'loading'}).includes('role="status"'))
  const error:State={status:'error',message:'Synthetic storage error'}
  check('Persistence error keeps retry action and accessible alert',render('profile',error).includes('role="alert"')&&render('profile',error).includes('Retry'))
  check('All future sections are previews without fake form controls',(['study','review'] as const).every(id=>{
    const html=render(id);return html.includes('later checkpoint')&&!/<(?:input|select|button|textarea)\b/.test(html)
  }))
  check('General remains available without duplicate library settings',render('general').includes('No general settings are needed at this time.')&&!/<(?:input|select|button|textarea)\b/.test(render('general'))&&!render('general').includes('Library defaults')&&!render('general').includes('Remembered preferences'))
  check('Appearance has working editor controls and independent folder width',render('appearance').includes('Flashcard text size')&&!render('appearance').includes('Follow system preference')&&!render('appearance').includes('Reduced motion')&&(render('appearance').match(/type="range"/g)||[]).length===4&&(render('appearance').match(/type="radio"/g)||[]).length===3)
  check('Appearance autosaves silently without manual save or cancel controls',!render('appearance').includes('Changes are saved automatically.')&&!render('appearance').includes('Save changes')&&!render('appearance').includes('>Cancel<'))
  check('Folder width is in Size and layout immediately after Sidebar width and before Motion',render('appearance').indexOf('Sidebar width')<render('appearance').indexOf('Folder pane width')&&render('appearance').indexOf('Folder pane width')<render('appearance').indexOf('Motion and accessibility')&&!render('appearance').includes('Reset folder width'))
  check('Goal preview specifies card-based goals',render('study').includes('distinct cards rated in Review')&&render('study').includes('Study Goals')&&resolveSettingsSection('goals')==='study')
  check('Review preview does not claim a new scheduler is active',render('review').includes('Approved default SM-2')&&render('review').includes('later checkpoint'))
  check('Data management retains same-origin development recovery link',render('data',ready,true).includes('href="/scripts/collection-backup.html"'))
  check('Production does not advertise a broken developer-only link',!render('data').includes('href="/scripts/collection-backup.html"'))
  check('Licenses remain visible even when settings load fails',render('licenses',error).includes('KANJIDIC2')&&render('licenses',error).includes('KanjiVG'))
  check('Recovery remains available on the dev site even when profile load fails',render('data',error,true).includes('href="/scripts/collection-backup.html"'))
  return {passed,failed}
}
