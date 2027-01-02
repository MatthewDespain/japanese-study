import { appearancePresentation } from '../appearance/appearanceRuntime'
import { createDefaultSettings, DEFAULT_SCHEDULING_PRESET } from '../defaults/settingsDefaults'
import { DEFAULT_SM2_CONFIG } from '../../study/scheduling/configuration'
import { DEFAULT_PRESET_ID, SETTINGS_SCHEMA_VERSION, STUDY_MODULES } from '../domain/settingsTypes'
import { decodeSettingsDocument, normalizeDeviceSettings, normalizeSessionSettings, normalizeUserSettings,
  parseDailyStudyLimits } from '../validation/settingsValidation'
import { resolveSettings, resolveMotion, SETTINGS_SCOPE_POLICY } from '../resolution/resolveSettings'
import { createDefaultProfile, decodeProfile, normalizeTimeZone, validateActiveProfile } from '../../profile/domain/profileValidation'
import { PROFILE_SCHEMA_VERSION } from '../../profile/domain/profileTypes'

export function runSettingsDomainTests() {
  let passed=0,failed=0
  const check=(label:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
  const rejects=(action:()=>unknown)=>{try{action();return false}catch{return true}}
  const defaults=createDefaultSettings()
  check('Schema versions explicit',SETTINGS_SCHEMA_VERSION===1&&PROFILE_SCHEMA_VERSION===1)
  check('Missing preferences preserve existing defaults',eq(normalizeUserSettings(null),defaults))
  check('Malformed root uses defaults',eq(normalizeUserSettings(['bad']),defaults))
  check('Default theme and interface unchanged',defaults.appearance.theme==='light'&&defaults.appearance.interfaceScale===100)
  check('Original sidebar/folder/card sizes retained',defaults.appearance.sidebarWidth===220&&defaults.appearance.folderWidth===280&&defaults.appearance.flashcardScale===100)
  check('Module defaults use descending creation date, 60px and 50 entries',STUDY_MODULES.every(m=>eq(defaults.library[m].sort,{field:'createdAt',direction:'desc'})&&defaults.library[m].textSize===60&&defaults.library[m].pageSize===50))
  check('Practice defaults match existing adapters',STUDY_MODULES.every(m=>defaults.practice[m].format==='flashcards'&&defaults.practice[m].recall==='japanese'&&!defaults.practice[m].autoShuffle&&!defaults.practice[m].alwaysShowReading))
  check('Default persistence flags enabled',Object.values(defaults.libraryMemory).every(Boolean))
  check('Default goals disabled and study-day reset midnight',defaults.goals.dailyCards===null&&defaults.goals.weeklyDays===null&&defaults.studyDay.resetMinutesAfterMidnight===0)
  check('Kanji reference preferences preserve defaults',eq(defaults.kanjiReference,{playbackSpeed:1,showStrokeNumbers:true,autoplay:true,showComponents:true}))
  check('Approved preset uses identical frozen engine config',DEFAULT_SCHEDULING_PRESET.configuration===DEFAULT_SM2_CONFIG&&DEFAULT_SCHEDULING_PRESET.configurationVersion===1&&Object.isFrozen(DEFAULT_SM2_CONFIG))
  check('Approved preset values retained',DEFAULT_SM2_CONFIG.hardMultiplier===.8&&DEFAULT_SM2_CONFIG.lapseMultiplier===.5&&DEFAULT_SM2_CONFIG.maximumDays===730&&DEFAULT_SM2_CONFIG.leechThreshold===6)
  check('All modules select default preset',STUDY_MODULES.every(m=>defaults.schedulingPreset[m]===DEFAULT_PRESET_ID))
  defaults.library.vocabulary.sort.direction='asc'
  defaults.practice.vocabulary.autoShuffle=true
  check('Defaults independent across profiles/modules',createDefaultSettings().library.vocabulary.sort.direction==='desc'&&!defaults.practice.grammar.autoShuffle&&!createDefaultSettings().practice.vocabulary.autoShuffle)

  const user=normalizeUserSettings({
    appearance:{theme:'dark',interfaceScale:120,flashcardScale:145,sidebarWidth:250,folderWidth:500,reducedMotion:'enabled',flipAnimation:false,unknown:true},
    library:{vocabulary:{sort:{field:'japanese',direction:'asc'},textSize:61,pageSize:100,showFurigana:true},
      grammar:{sort:{field:'jlpt',direction:'desc'}},kanji:{sort:{field:'grade',direction:'asc'}}},
    practice:{vocabulary:{format:'typed',recall:'mixed',autoShuffle:true,rememberFormat:false}},
    goals:{dailyCards:40,weeklyDays:5},studyDay:{resetMinutesAfterMidnight:240},
    kanjiReference:{playbackSpeed:2,autoplay:false,showStrokeNumbers:false},schedulingPreset:{kanji:'unknown'},
    dailyLimits:{newCards:0,reviewCards:1},
  })
  check('Valid appearance round trips',user.appearance.theme==='dark'&&user.appearance.folderWidth===500&&user.appearance.flashcardScale===145&&!user.appearance.flipAnimation)
  check('Unknown account properties ignored',!Object.hasOwn(user.appearance,'unknown')&&!Object.hasOwn(user,'dailyLimits'))
  check('Valid vocabulary sort and display',user.library.vocabulary.sort.field==='japanese'&&user.library.vocabulary.textSize===62&&user.library.vocabulary.pageSize===100&&user.library.vocabulary.showFurigana)
  check('Module-specific sort options accepted',user.library.grammar.sort.field==='jlpt'&&user.library.kanji.sort.field==='grade')
  check('Practice keeps saved recall while typed mode selected',user.practice.vocabulary.format==='typed'&&user.practice.vocabulary.recall==='mixed'&&user.practice.vocabulary.autoShuffle&&!user.practice.vocabulary.rememberFormat)
  check('Other module practice preferences isolated',user.practice.grammar.format==='flashcards'&&!user.practice.kanji.autoShuffle)
  check('Card goals and minutes after midnight retained',user.goals.dailyCards===40&&user.goals.weeklyDays===5&&user.studyDay.resetMinutesAfterMidnight===240)
  check('Kanji controls validated independently',user.kanjiReference.playbackSpeed===2&&!user.kanjiReference.autoplay&&!user.kanjiReference.showStrokeNumbers)
  check('Unknown preset never activated',user.schedulingPreset.kanji===DEFAULT_PRESET_ID)
  check('Normalization idempotent',eq(normalizeUserSettings(user),user))
  const invalid=normalizeUserSettings({appearance:{theme:'blue',interfaceScale:Infinity,folderWidth:-4,flipAnimation:'false'},
    library:{vocabulary:{sort:{field:'grade',direction:'asc'},pageSize:1001,textSize:19},
      grammar:{sort:{field:'grammar',direction:'bad'}},kanji:{showFurigana:true}},
    goals:{dailyCards:0,weeklyDays:8},studyDay:{resetMinutesAfterMidnight:1440}})
  check('Malformed appearance values safely fallback',eq(invalid.appearance,createDefaultSettings().appearance))
  check('Cross-module and bad sorts rejected',invalid.library.vocabulary.sort.field==='createdAt'&&invalid.library.grammar.sort.direction==='desc')
  check('Invalid sizing reverts to defaults',invalid.library.vocabulary.pageSize===50&&invalid.library.vocabulary.textSize===60)
  check('Kanji furigana not a setting',!Object.hasOwn(invalid.library.kanji,'showFurigana'))
  check('Invalid goal and reset values fallback',invalid.goals.dailyCards===null&&invalid.goals.weeklyDays===null&&invalid.studyDay.resetMinutesAfterMidnight===0)
  check('Weekly goal requires daily goal',normalizeUserSettings({goals:{weeklyDays:5}}).goals.weeklyDays===null)
  check('Weekly goal bounded by seven days',normalizeUserSettings({goals:{dailyCards:1,weeklyDays:8}}).goals.weeklyDays===null)
  check('Unsafe and fractional card goals rejected',normalizeUserSettings({goals:{dailyCards:1.5}}).goals.dailyCards===null&&normalizeUserSettings({goals:{dailyCards:Number.MAX_SAFE_INTEGER+1}}).goals.dailyCards===null)
  check('Stringified numbers not silently accepted',normalizeUserSettings({goals:{dailyCards:'50'}}).goals.dailyCards===null)

  const device=normalizeDeviceSettings({appearance:{theme:'system',folderWidth:333,interfaceScale:-1,flipAnimation:true},
    library:{vocabulary:{textSize:51,pageSize:25,sort:{field:'meaning',direction:'desc'}}},goals:{dailyCards:1},studyDay:{resetMinutesAfterMidnight:5}})
  check('Device only accepts approved overrides',device.appearance.theme==='system'&&device.appearance.folderWidth===333&&device.appearance.interfaceScale===undefined&&!Object.hasOwn(device.appearance,'flipAnimation')&&!Object.hasOwn(device,'goals'))
  check('Device library override snaps to slider step',device.library.vocabulary.textSize===52&&device.library.vocabulary.pageSize===25&&!Object.hasOwn(device.library.vocabulary,'sort'))
  check('Absent device overrides do not manufacture defaults',normalizeDeviceSettings(null).appearance.folderWidth===undefined&&normalizeDeviceSettings(null).library.grammar.textSize===undefined)
  const session=normalizeSessionSettings({library:{vocabulary:{sort:{field:'meaning',direction:'desc'},page:3,scroll:25,activeTab:'practice'},
    kanji:{sort:{field:'japanese',direction:'asc'},page:0,scroll:-2,activeTab:'nonsense'}},
    practice:{vocabulary:{format:'mcq',recall:'english',alwaysShowReading:false,autoShuffle:false}},
    folders:{selectedIds:['a','a',7,'b',' '],expandedIds:['x','x'],flaggedOnly:true},dailyLimits:{newCards:0,reviewCards:0}})
  check('Valid session view state retained',session.library.vocabulary.page===3&&session.library.vocabulary.scroll===25&&session.library.vocabulary.activeTab==='practice')
  check('Invalid session view state discarded',session.library.kanji.sort===undefined&&session.library.kanji.page===undefined&&session.library.kanji.scroll===undefined&&session.library.kanji.activeTab===undefined)
  check('Session folder IDs deduplicated and invalid values removed',eq(session.folders.selectedIds,['a','b'])&&eq(session.folders.expandedIds,['x'])&&session.folders.flaggedOnly===true)
  check('All selected and none selected distinguished',normalizeSessionSettings({folders:{selectedIds:null}}).folders.selectedIds===null&&eq(normalizeSessionSettings({folders:{selectedIds:[]}}).folders.selectedIds,[]))
  check('Session cannot override scheduling or automatic shuffle',!Object.hasOwn(session,'dailyLimits')&&!Object.hasOwn(session.practice.vocabulary,'autoShuffle'))

  const resolved=resolveSettings(user,device,session)
  check('Account theme is authoritative over reserved device overrides',resolved.effective.appearance.theme==='dark'&&user.appearance.theme==='dark')
  check('Invalid device value falls back to user value',resolved.effective.appearance.interfaceScale===120)
  check('Device overrides user library layout',resolved.effective.library.vocabulary.textSize===52&&resolved.effective.library.vocabulary.pageSize===25)
  check('Session sort wins over user default',resolved.effective.library.vocabulary.sort.field==='meaning'&&user.library.vocabulary.sort.field==='japanese')
  check('Session format/direction apply without altering stored preferences',resolved.effective.practice.vocabulary.format==='mcq'&&resolved.effective.practice.vocabulary.recall==='english'&&user.practice.vocabulary.format==='typed')
  check('Typed answer effective recall is Japanese only',resolveSettings(user).effective.practice.vocabulary.recall==='japanese'&&user.practice.vocabulary.recall==='mixed')
  check('Unremembered modules use built-in library defaults, without mutating backups',resolved.effective.library.grammar.sort.field==='createdAt'&&resolved.effective.library.kanji.sort.field==='createdAt'&&user.library.grammar.sort.field==='jlpt'&&user.library.kanji.sort.field==='grade')
  check('Legacy library memory opt-outs are ignored for effective settings',Object.values(resolveSettings({...user,libraryMemory:{sortingAndFilters:false,scrollPosition:false,entriesPerPage:false,folders:false,activeTab:false,textSize:false}}).effective.libraryMemory).every(Boolean))
  check('Account goals/day boundary preserved despite hostile lower layers',resolved.effective.goals.dailyCards===40&&resolved.effective.studyDay.resetMinutesAfterMidnight===240)
  check('Layer policy expressly protects account limits',eq(SETTINGS_SCOPE_POLICY.dailyLimits,['user'])&&eq(SETTINGS_SCOPE_POLICY.schedulingPreset,['user']))
  check('Legacy reduced motion value cannot override manual switches',resolveMotion(user.appearance).navigationAnimation&&resolveMotion(user.appearance).interfaceAnimation&&!resolveMotion(user.appearance).flipAnimation)
  check('Default manual animation switches are enabled',!resolveMotion(defaults.appearance).reduced&&resolveMotion(defaults.appearance).navigationAnimation)
  check('Disabling interface animation stops automatic stroke playback but preserves independent study switches',resolveMotion({...defaults.appearance,interfaceAnimation:false}).reduced&&!resolveMotion({...defaults.appearance,interfaceAnimation:false}).interfaceAnimation&&resolveMotion({...defaults.appearance,interfaceAnimation:false}).flipAnimation)

  const presentation=appearancePresentation({...createDefaultSettings().appearance,theme:'system',interfaceScale:125,flashcardScale:140,sidebarWidth:250},true)
  check('System dark theme and manual motion resolve independently',presentation.theme==='dark'&&!presentation.reduced&&presentation.flipAnimation&&presentation.navigationAnimation&&presentation.interfaceAnimation)
  check('Appearance scales and width applied independently',presentation.interfaceScale===1.25&&presentation.flashcardScale===1.4&&presentation.sidebarWidth===250)
  check('Explicit light and disabled flip remain independent of legacy motion preference',appearancePresentation({...defaults.appearance,theme:'light',reducedMotion:'enabled',flipAnimation:false},true).theme==='light'&&!appearancePresentation({...defaults.appearance,reducedMotion:'enabled',flipAnimation:false},true).flipAnimation)
  const doc={version:1,userId:'user-a',value:user}
  check('Settings envelope round trips under trusted identity',eq(decodeSettingsDocument(doc,'user-a',normalizeUserSettings),doc))
  check('Foreign owner rejected',rejects(()=>decodeSettingsDocument(doc,'user-b',normalizeUserSettings)))
  check('Unsupported future schema rejected',rejects(()=>decodeSettingsDocument({...doc,version:2},'user-a',normalizeUserSettings)))
  check('Device envelope preserves allowed values',eq(decodeSettingsDocument({version:1,userId:'user-a',value:device},'user-a',normalizeDeviceSettings).value,device))
  check('Session envelope preserves current state',eq(decodeSettingsDocument({version:1,userId:'user-a',value:session},'user-a',normalizeSessionSettings).value,session))
  check('Non-plain payload cannot silently decode',rejects(()=>decodeSettingsDocument({...doc,value:new Date()},'user-a',normalizeUserSettings)))
  check('Missing document payload rejected',rejects(()=>decodeSettingsDocument({version:1,userId:'user-a'},'user-a',normalizeUserSettings)))
  check('Invalid root or blank identity rejected',rejects(()=>decodeSettingsDocument(null,'user-a',normalizeUserSettings))&&rejects(()=>decodeSettingsDocument({...doc,userId:''},'',normalizeUserSettings)))
  check('Daily limits distinguish null and zero',eq(parseDailyStudyLimits({newCards:0,reviewCards:null}),{newCards:0,reviewCards:null}))
  check('Daily limits reject negative or fractional inputs',rejects(()=>parseDailyStudyLimits({newCards:-1,reviewCards:10}))&&rejects(()=>parseDailyStudyLimits({newCards:1.1,reviewCards:10})))
  check('Daily limits reject missing and extra fields',rejects(()=>parseDailyStudyLimits({newCards:10}))&&rejects(()=>parseDailyStudyLimits({newCards:10,reviewCards:null,extra:1})))
  check('Daily limits reject numeric strings',rejects(()=>parseDailyStudyLimits({newCards:'10',reviewCards:null})))

  const profile=createDefaultProfile('user-a',1000,'America/New_York')
  check('Default profile carries identity, timestamps and time zone',profile.id==='user-a'&&profile.createdAt===1000&&profile.updatedAt===1000&&profile.timeZone==='America/New_York'&&profile.language==='en')
  check('Local and authenticated modes recognized without authentication claims',validateActiveProfile({userId:'local-user',collectionId:'local-user',mode:'local'}).mode==='local'&&validateActiveProfile({userId:'a',collectionId:'b',mode:'authenticated'}).collectionId==='b')
  check('Malformed active identity rejected',rejects(()=>validateActiveProfile({userId:' ',collectionId:'c',mode:'local'}))&&rejects(()=>validateActiveProfile({userId:'a',collectionId:'c',mode:'admin'})))
  check('Invalid time zone falls back predictably',normalizeTimeZone('Mars/Olympus','Asia/Tokyo')==='Asia/Tokyo'&&normalizeTimeZone('bad','bad')==='UTC')
  check('Explicit offsets are not named time zones',normalizeTimeZone('+05:00','UTC')==='UTC')
  const profileDoc=decodeProfile({version:1,profile:{...profile,displayName:'  Matt  ',targetJlpt:'N3',proficiency:'intermediate',language:'invalid',password:'not a profile field'}},'user-a',2000)
  check('Profile fields validated and trimmed',profileDoc.profile.displayName==='Matt'&&profileDoc.profile.targetJlpt==='N3'&&profileDoc.profile.proficiency==='intermediate'&&profileDoc.profile.language==='en')
  check('Credentials never copied into profile',!Object.hasOwn(profileDoc.profile,'password'))
  check('Profile owner mismatch rejected',rejects(()=>decodeProfile(profileDoc,'user-b',2000)))
  check('Future profile schema rejected',rejects(()=>decodeProfile({...profileDoc,version:2},'user-a',2000)))
  check('Invalid timestamps and optional data handled',decodeProfile({version:1,profile:{id:'user-a',createdAt:1000,updatedAt:0,targetJlpt:'N6'}},'user-a',2000).profile.updatedAt===1000)
  check('Invalid profile creation refused',rejects(()=>createDefaultProfile('',0))&&rejects(()=>createDefaultProfile('a',Infinity)))
  return {passed,failed}
}
