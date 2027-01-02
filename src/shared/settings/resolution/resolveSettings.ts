import type { AppearanceSettings, DeviceSettings, LibraryDefaults, PracticeDefaults, SessionSettings, StudyModule, UserSettings } from '../domain/settingsTypes'
import { normalizeDeviceSettings, normalizeSessionSettings, normalizeUserSettings } from '../validation/settingsValidation'

export type PreferenceLayer = 'user' | 'device' | 'session'
/** Scope policy is explicit; account scheduling/goals have no device/session override. */
export const SETTINGS_SCOPE_POLICY = {
  appearance: ['user'],
  displayOverrides: ['user','device'],
  libraryDefaults: ['user'],
  libraryLayout: ['user','device'],
  libraryView: ['user','session'],
  libraryMemory: ['user'],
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
  return {...user, theme:device.theme??user.theme,interfaceScale:device.interfaceScale??user.interfaceScale,
    flashcardScale:device.flashcardScale??user.flashcardScale,sidebarWidth:device.sidebarWidth??user.sidebarWidth,
    folderWidth:device.folderWidth??user.folderWidth,reducedMotion:device.reducedMotion??user.reducedMotion}
}
function library<M extends StudyModule>(user:LibraryDefaults<M>,device:DeviceSettings['library'][M],view:SessionSettings['library'][M]):LibraryDefaults<M> {
  // Session overrides are current interactions; remember toggles control future
  // hydration/persistence, not whether a person can change controls right now.
  return {...user,sort:view.sort??user.sort,textSize:device.textSize??user.textSize,pageSize:device.pageSize??user.pageSize}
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
    effective:{...u,appearance:appearance(u.appearance,d.appearance),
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

/** Reduced motion affects decorative transitions, not manual stroke navigation. */
export function resolveMotion(settings:AppearanceSettings,systemReduced:boolean) {
  const reduced=settings.reducedMotion==='enabled'||(settings.reducedMotion==='system'&&systemReduced)
  return {reduced,flipAnimation:!reduced&&settings.flipAnimation,navigationAnimation:!reduced&&settings.navigationAnimation,
    interfaceAnimation:!reduced&&settings.interfaceAnimation}
}
