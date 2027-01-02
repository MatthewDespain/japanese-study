import type { AppearanceSettings, DeviceSettings, LibraryDefaults, PracticeDefaults, SessionSettings, StudyModule, UserSettings } from '../domain/settingsTypes'
import { createDefaultSettings, createLibraryDefaults } from '../defaults/settingsDefaults'
import { normalizeDeviceSettings, normalizeSessionSettings, normalizeUserSettings } from '../validation/settingsValidation'

export type PreferenceLayer = 'user' | 'device' | 'session'
/** Scope policy is explicit; account scheduling/goals have no device/session override. */
export const SETTINGS_SCOPE_POLICY = {
  appearance: ['user'],
  displayOverrides: ['user','device'], // device override currently used for the draggable folder width
  libraryDefaults: ['user'], // reserved legacy v1 fields; not live defaults
  libraryLayout: ['user','device'],
  libraryView: ['user','session'],
  libraryMemory: ['user'], // reserved legacy v1 field; live retention is unconditional
  practiceDefaults: ['user'],
  practiceView: ['user','session'],
  kanjiReference: ['user'],
  goals: ['user'],
  studyDay: ['user'],
  schedulingPreset: ['user'],
  folderSelection: ['session'],
  dailyLimits: ['user'], // stored in the study repository, not UserSettings
} as const satisfies Record<string,readonly PreferenceLayer[]>

function appearance(user:AppearanceSettings,device:DeviceSettings['appearance']):AppearanceSettings {
  // Account appearance follows the profile. Folder width is the only
  // live device override; other historical v1 override fields remain decodable.
  return {...user,folderWidth:device.folderWidth??user.folderWidth}
}
function library<M extends StudyModule>(user:LibraryDefaults<M>,device:DeviceSettings['library'][M],view:SessionSettings['library'][M]):LibraryDefaults<M> {
  // Library controls are always remembered. Account-level legacy defaults are
  // retained in the document for compatibility, but do not control the view.
  const defaults=createLibraryDefaults<M>()
  return {...user,sort:view.sort??defaults.sort,textSize:device.textSize??defaults.textSize,pageSize:device.pageSize??defaults.pageSize}
}
function practice(user:PracticeDefaults,view:SessionSettings['practice'][StudyModule]):PracticeDefaults {
  const format=view.format??user.format
  return {...user,format,recall:format==='typed'?'japanese':view.recall??user.recall,alwaysShowReading:view.alwaysShowReading??user.alwaysShowReading}
}
export interface ResolvedSettings {
  /** Effective configuration, separate from the saved account defaults. */
  effective: UserSettings
  session: SessionSettings
}
/** Resolve only allowed fields. Unknown input/unauthorized layer fields cannot
 * change account scheduling, goals, or any other protected configuration. */
export function resolveSettings(userValue?:unknown,deviceValue?:unknown,sessionValue?:unknown):ResolvedSettings {
  const u=normalizeUserSettings(userValue),d=normalizeDeviceSettings(deviceValue),s=normalizeSessionSettings(sessionValue)
  return {
    effective:{...u,libraryMemory:createDefaultSettings().libraryMemory,appearance:appearance(u.appearance,d.appearance),
      library:{
        vocabulary:{...u.library.vocabulary,...library<'vocabulary'>(u.library.vocabulary,d.library.vocabulary,s.library.vocabulary)},
        grammar:{...u.library.grammar,...library<'grammar'>(u.library.grammar,d.library.grammar,s.library.grammar)},
        kanji:library<'kanji'>(u.library.kanji,d.library.kanji,s.library.kanji),
      },
      practice:{vocabulary:practice(u.practice.vocabulary,s.practice.vocabulary),
        grammar:practice(u.practice.grammar,s.practice.grammar),kanji:practice(u.practice.kanji,s.practice.kanji)},
    },
    session:s,
  }
}

/** The individual animation switches are authoritative. Keep the old
 * reducedMotion field readable for backup compatibility, not as a hidden override. */
export function resolveMotion(settings:AppearanceSettings) {
  return {reduced:!settings.interfaceAnimation,flipAnimation:settings.flipAnimation,
    navigationAnimation:settings.navigationAnimation,interfaceAnimation:settings.interfaceAnimation}
}
