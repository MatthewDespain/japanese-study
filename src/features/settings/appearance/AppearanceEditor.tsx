import type { AppearanceEditorState } from './useAppearanceEditor'
import type { AppearanceDraft } from '../../../shared/settings/repository/appearanceEdits'
import { SETTINGS_RANGES } from '../../../shared/settings/validation/settingsValidation'
import { folderPanePreferences,useFolderPaneWidth,DEFAULT_FOLDER_WIDTH,MIN_FOLDER_WIDTH,MAX_FOLDER_WIDTH } from '../../../shared/folders/folderPanePreferences'

const scales=[
  {key:'interfaceScale',label:'Interface scale',range:SETTINGS_RANGES.interfaceScale,step:1,unit:'%',description:'Scale interface text and controls while using the available screen width.'},
  {key:'flashcardScale',label:'Flashcard text size',range:SETTINGS_RANGES.flashcardScale,step:1,unit:'%',description:'Scale question, answer and reading text without changing library text size.'},
  {key:'sidebarWidth',label:'Sidebar width',range:SETTINGS_RANGES.sidebarWidth,step:1,unit:'px',description:'Width of the main navigation sidebar.'},
] as const
const animations=[
  {key:'flipAnimation',label:'Flashcard flip animation'},
  {key:'navigationAnimation',label:'Card navigation and smooth scrolling'},
  {key:'interfaceAnimation',label:'Interface transitions and animations'},
] as const
export default function AppearanceEditor({editor}:{editor:AppearanceEditorState}){
  const width=useFolderPaneWidth()
  const {value,blocked,feedback,change,reset,reload,flush}=editor
  if(!value)return null
  const disabled=blocked
  function set<K extends keyof AppearanceDraft>(key:K,next:AppearanceDraft[K]){if(value)change({...value,[key]:next})}
  return <form className="settings-appearance-form settings-profile-form" onSubmit={event=>{event.preventDefault();void flush()}}>
    <fieldset disabled={disabled}>
      <legend>Theme</legend>
      <div className="settings-theme-options">
        {(['light','dark','system'] as const).map(theme=><label className="settings-theme-option" key={theme}>
          <input type="radio" name="appearance-theme" value={theme} checked={value.theme===theme} onChange={()=>set('theme',theme)}/>
          <span className={'settings-theme-preview preview-'+theme} aria-hidden="true"><i/><b/><em/><em/><em/></span>
          <span>{theme==='light'?'Light':theme==='dark'?'Dark':'System'}</span>
        </label>)}
      </div>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Size and layout</legend>
      {scales.map(control=><label className="settings-appearance-slider" key={control.key}>
        <span><strong>{control.label}</strong><output>{value[control.key]}{control.unit}</output></span>
        <input type="range" min={control.range[0]} max={control.range[1]} step={control.step} value={value[control.key]} onChange={event=>set(control.key,Number(event.target.value))} onBlur={()=>void flush()} onPointerUp={()=>void flush()}/>
        <small>{control.description}</small>
      </label>)}
      <label className="settings-appearance-slider">
        <span><strong>Folder pane width</strong><output>{width}px</output></span>
        <input type="range" min={MIN_FOLDER_WIDTH} max={MAX_FOLDER_WIDTH} step={1} value={width} onChange={event=>folderPanePreferences.setWidth(Number(event.target.value))}/>
        <small>Width of the shared folder pane in Library, Practice and Review.</small>
      </label>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Motion and accessibility</legend>
      {animations.map(animation=><label className="settings-appearance-check" key={animation.key}>
        <input type="checkbox" checked={value[animation.key]} onChange={event=>set(animation.key,event.target.checked)}/>{animation.label}
      </label>)}
    </fieldset>
    {(feedback?.kind==='error'||feedback?.kind==='reload')&&<p role="alert" className="error-notice">{feedback.message}</p>}
    <div className="settings-profile-actions">
      {blocked?<button type="button" className="settings-action" onClick={reload}>Reload settings</button>:<>
        <button type="button" className="settings-action" onClick={()=>{reset();folderPanePreferences.setWidth(DEFAULT_FOLDER_WIDTH)}}>Restore appearance defaults</button>
        {feedback?.kind==='error'&&<button type="button" className="settings-action" onClick={()=>void flush()}>Retry</button>}
      </>}
    </div>
  </form>
}
