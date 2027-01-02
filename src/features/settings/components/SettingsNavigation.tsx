import { Link } from 'react-router-dom'
import { SETTINGS_SECTIONS, settingsSectionSearch } from '../settingsSections'
import type { SettingsSectionId } from '../settingsSections'

export default function SettingsNavigation({section}:{section:SettingsSectionId}){
  return <nav className="settings-navigation" aria-label="Settings sections">
    {SETTINGS_SECTIONS.map(({id,label,icon:Icon})=>
      <Link
        key={id}
        to={{pathname:'/settings',search:settingsSectionSearch(id)}}
        className={'settings-nav-link'+(section===id?' is-current':'')}
        aria-current={section===id?'page':undefined}
      >
        <Icon size={18} strokeWidth={1.7} aria-hidden="true"/>
        <span>{label}</span>
      </Link>
    )}
  </nav>
}
