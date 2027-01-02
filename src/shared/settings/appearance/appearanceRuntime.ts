import type { AppearanceSettings } from '../domain/settingsTypes'
import { resolveMotion } from '../resolution/resolveSettings'

export function appearancePresentation(settings:AppearanceSettings,systemDark:boolean){
  const motion=resolveMotion(settings)
  return {theme:settings.theme==='system'?(systemDark?'dark':'light'):settings.theme,
    interfaceScale:settings.interfaceScale/100,flashcardScale:settings.flashcardScale/100,
    sidebarWidth:settings.sidebarWidth,...motion}
}

/** Apply to the document root so portals and the persistent sidebar inherit
 * the same theme, including when no study route is mounted. */
let stopListening:(()=>void)|undefined
export function applyAppearance(settings:AppearanceSettings){
  if(typeof window==='undefined'||typeof document==='undefined')return
  stopListening?.()
  const dark=window.matchMedia('(prefers-color-scheme: dark)')
  const update=()=>{
    const p=appearancePresentation(settings,dark.matches)
    const root=document.documentElement
    root.dataset.theme=p.theme
    root.dataset.compactScale=p.interfaceScale<1?'true':'false'
    root.dataset.motionReduced=p.reduced?'on':'off'
    root.dataset.motionFlip=p.flipAnimation?'on':'off'
    root.dataset.motionNavigation=p.navigationAnimation?'on':'off'
    root.dataset.motionInterface=p.interfaceAnimation?'on':'off'
    root.style.setProperty('--interface-scale',String(p.interfaceScale))
    root.style.setProperty('--flashcard-scale',String(p.flashcardScale))
    root.style.setProperty('--preferred-sidebar-width',p.sidebarWidth+'px')
  }
  update()
  dark.addEventListener('change',update)
  stopListening=()=>dark.removeEventListener('change',update)
}
export function interfaceScale(){
  if(typeof document==='undefined')return 1
  return Number(document.documentElement.style.getPropertyValue('--interface-scale'))||1
}
export function layoutPixels(screenPixels:number){return screenPixels/interfaceScale()}
export function reducedMotionEnabled(){
  if(typeof document==='undefined')return false
  const value=document.documentElement.dataset.motionReduced
  return value===undefined?window.matchMedia('(prefers-reduced-motion: reduce)').matches:value==='on'
}
export function navigationMotionEnabled(){
  if(typeof document==='undefined')return true
  const value=document.documentElement.dataset.motionNavigation
  return value===undefined?!reducedMotionEnabled():value==='on'
}
