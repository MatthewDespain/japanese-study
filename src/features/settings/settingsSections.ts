import { UserRound, SlidersHorizontal, Palette, BookOpen, CalendarClock, Database, Scale } from 'lucide-react'

/** One registry drives navigation, URL validation and section headings.
 * IDs remain stable as individual settings editors are added. */
export const SETTINGS_SECTIONS = [
  {id:'profile',label:'Profile',icon:UserRound,description:'Manage your personal profile and account preferences.'},
  {id:'general',label:'General',icon:SlidersHorizontal,description:'Manage application-wide preferences.'},
  {id:'appearance',label:'Appearance',icon:Palette,description:'Customize the way the website looks and responds.'},
  {id:'study',label:'Study Preferences',icon:BookOpen,description:'Choose your practice defaults, reference preferences and study goals.'},
  {id:'review',label:'Spaced Repetition',icon:CalendarClock,description:'Manage daily review limits, study-day boundaries and scheduling presets.'},
  {id:'data',label:'Data Management',icon:Database,description:'Back up and recover your personal collection and settings.'},
  {id:'licenses',label:'Data Sources & Licenses',icon:Scale,description:'Reference datasets, attribution and license information.'},
] as const

export type SettingsSectionId = typeof SETTINGS_SECTIONS[number]['id']
export const DEFAULT_SETTINGS_SECTION:SettingsSectionId='profile'

export function resolveSettingsSection(value:string|null):SettingsSectionId {
  if(value==='goals')return 'study' // Preserve old bookmarks after merging the sections.
  return SETTINGS_SECTIONS.find(item=>item.id===value)?.id??DEFAULT_SETTINGS_SECTION
}

export function settingsSectionSearch(id:SettingsSectionId):string {
  return '?section='+id
}
