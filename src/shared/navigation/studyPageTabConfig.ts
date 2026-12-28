export const STUDY_PAGE_TABS = ['library', 'practice', 'review'] as const
export type StudyPageTab = typeof STUDY_PAGE_TABS[number]

/** Plain Ctrl+Left/Right changes tabs, never wrapping at the ends. */
export function studyTabShortcut(active: StudyPageTab, event: Pick<KeyboardEvent,'key'|'ctrlKey'|'shiftKey'|'altKey'|'metaKey'|'defaultPrevented'|'repeat'|'isComposing'|'keyCode'>, blocked: boolean): StudyPageTab | null {
  if (blocked || !event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode===229) return null
  const delta = event.key==='ArrowLeft' ? -1 : event.key==='ArrowRight' ? 1 : 0
  return delta ? STUDY_PAGE_TABS[STUDY_PAGE_TABS.indexOf(active)+delta] ?? null : null
}
