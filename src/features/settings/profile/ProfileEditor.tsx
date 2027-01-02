import { UserRound } from 'lucide-react'
import type { ProfileEditorState } from './useProfileEditor'

/** Named time zones use the browser's IANA list; users can type a valid alias
 * or a region absent from an older browser's list. No fixed UTC offsets. */
function timeZones(current:string){
  let names:string[]=[]
  try{names=Intl.supportedValuesOf('timeZone')}catch{/* free-text validation remains supported */}
  return [...new Set(['UTC',current,...names])].filter(Boolean)
}

export default function ProfileEditor({editor}:{editor:ProfileEditorState}){
  const {profile,value,errors,feedback,blocked,change,reload,flush}=editor
  if(!profile)return null
  return <>
    <div className="settings-profile-summary">
      <div className="settings-profile-icon"><UserRound size={24} strokeWidth={1.6} aria-hidden="true"/></div>
      <div>
        <h3>{profile.displayName??'Local profile'}</h3>
        <p>Stored on this device. Online accounts are not available yet.</p>
      </div>
    </div>
    <form className="settings-profile-form" onSubmit={event=>{event.preventDefault();void flush()}}>
      <div className="settings-profile-field">
        <label htmlFor="profile-display-name">Display name</label>
        <input id="profile-display-name" type="text" autoComplete="nickname" maxLength={100} placeholder="Your name (optional)"
          value={value.displayName} disabled={blocked} aria-invalid={!!errors.displayName}
          aria-describedby={errors.displayName?'profile-display-name-error':undefined}
          onBlur={()=>void flush()} onChange={event=>change('displayName',event.target.value)}/>
        {errors.displayName&&<p id="profile-display-name-error" className="settings-field-error">{errors.displayName}</p>}
      </div>
      <div className="settings-profile-field">
        <label htmlFor="profile-time-zone">Time zone</label>
        <input id="profile-time-zone" type="text" list="profile-time-zone-options" autoComplete="off" autoCapitalize="none" spellCheck={false}
          value={value.timeZone} disabled={blocked} aria-invalid={!!errors.timeZone}
          aria-describedby={'profile-time-zone-help'+(errors.timeZone?' profile-time-zone-error':'')}
          onBlur={()=>void flush()} onChange={event=>change('timeZone',event.target.value)}/>
        <datalist id="profile-time-zone-options">
          {timeZones(profile.timeZone).map(zone=><option key={zone} value={zone}/>)}
        </datalist>
        <p id="profile-time-zone-help" className="settings-muted-note">Saved to your profile. Review-day timing will be connected to this preference in a later checkpoint.</p>
        {errors.timeZone&&<p id="profile-time-zone-error" className="settings-field-error">{errors.timeZone}</p>}
      </div>
      {(feedback?.kind==='error'||feedback?.kind==='reload')&&<p role="alert" className="error-notice">{feedback.message}</p>}
      {blocked?<button type="button" className="settings-action" onClick={reload}>Reload profile</button>:feedback?.kind==='error'&&<button type="button" className="settings-action" onClick={()=>void flush()}>Retry</button>}
    </form>
  </>
}
