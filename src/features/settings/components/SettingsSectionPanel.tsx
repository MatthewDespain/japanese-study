import type { ReactNode } from 'react'
import { SETTINGS_SECTIONS } from '../settingsSections'
import type { SettingsSectionId } from '../settingsSections'

/** Common heading and panel structure for each independently developed editor. */
export default function SettingsSectionPanel({section,children}:{section:SettingsSectionId;children:ReactNode}){
  const info=SETTINGS_SECTIONS.find(item=>item.id===section)!
  return <section className="card settings-section" aria-labelledby={'settings-heading-'+section}>
    <header className="settings-section-header">
      <h2 id={'settings-heading-'+section}>{info.label}</h2>
      <p>{info.description}</p>
    </header>
    <div className="settings-section-body">{children}</div>
  </section>
}
