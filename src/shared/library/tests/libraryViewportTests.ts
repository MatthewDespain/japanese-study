import { createLibraryPreferenceStore } from '../libraryPreferences'
import { normalizeLibraryRowHeight, normalizeLibraryScroll, normalizeLibraryPagination, normalizeLibraryPageSize, viewportPreferenceKey } from '../libraryViewportPreferences'
import { getLibraryPage } from '../pagination'
import { canDismissModalByEscape, DISCARD_ESCAPE_DELAY_MS } from '../../components/discardEscape'

export function runLibraryViewportTests() {
  let passed=0,failed=0
  function check(label:string,ok:boolean){if(ok)passed++;else{failed++;console.error(label)}}
  check('Default row density remains 70px', normalizeLibraryRowHeight(undefined)===70)
  check('Restored row height is bounded and snapped to slider steps',normalizeLibraryRowHeight(43)===44&&normalizeLibraryRowHeight(1)===20&&normalizeLibraryRowHeight(300)===100)
  check('Corrupt dimensions do not break layout',normalizeLibraryRowHeight('42')===70&&normalizeLibraryRowHeight(NaN)===70)
  check('Scroll values are finite and nonnegative',normalizeLibraryScroll(-10)===0&&normalizeLibraryScroll(Infinity)===0&&normalizeLibraryScroll(1234.5)===1234.5)
  check('New libraries start at first page and default page size',normalizeLibraryPagination(null).page===1&&normalizeLibraryPagination(null).pageSize===50)
  check('Invalid persisted page and page size cannot produce invalid ranges',normalizeLibraryPagination({page:-3,pageSize:0}).page===1&&normalizeLibraryPagination({page:1.1,pageSize:Infinity}).pageSize===50&&normalizeLibraryPagination({page:3,pageSize:2000}).pageSize===1000)
  const memory=new Map<string,string>()
  const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>{memory.set(k,v)}}
  const store=createLibraryPreferenceStore()
  const modules=['vocabulary','grammar','kanji'] as const
  for (const [i,module] of modules.entries()) {
    store.write(viewportPreferenceKey(module,'row-height'),40+i*20,storage)
    store.write(viewportPreferenceKey(module,'scroll'),1000+i*500,storage)
    store.write(viewportPreferenceKey(module,'pagination'),{page:i+1,pageSize:25+i*25},storage)
  }
  const reload=createLibraryPreferenceStore()
  check('Each module restores its own row height',modules.every((module,i)=>reload.read(viewportPreferenceKey(module,'row-height'),normalizeLibraryRowHeight,storage)===40+i*20))
  check('Each module restores its own scroll position',modules.every((module,i)=>reload.read(viewportPreferenceKey(module,'scroll'),normalizeLibraryScroll,storage)===1000+i*500))
  check('Page and page sizes survive independently across modules',modules.every((module,i)=>{const p=reload.read(viewportPreferenceKey(module,'pagination'),normalizeLibraryPagination,storage);return p.page===i+1&&p.pageSize===25+i*25}))
  const persistent=new Map<string,string>()
  const local={getItem:(k:string)=>persistent.get(k)??null,setItem:(k:string,v:string)=>{persistent.set(k,v)}}
  for (const [i,module] of modules.entries()) store.write(viewportPreferenceKey(module,'page-size'),20+i*15,local)
  const newSession=createLibraryPreferenceStore()
  check('Each page size survives a new session independently of pagination',modules.every((module,i)=>newSession.read(viewportPreferenceKey(module,'page-size'),normalizeLibraryPageSize,local)===20+i*15))
  check('Invalid page size restores prior session fallback',normalizeLibraryPageSize(undefined,75)===75&&normalizeLibraryPageSize(-1,75)===75)
  check('Page size is bounded even for invalid direct values',normalizeLibraryPageSize(4000)===1000&&normalizeLibraryPageSize(3.5)===50)
  const restored=reload.read(viewportPreferenceKey('kanji','pagination'),normalizeLibraryPagination,storage)
  const page=getLibraryPage(Array.from({length:200},(_,i)=>i),restored.page,restored.pageSize)
  check('Restored pagination returns same entries before scroll restoration',page.page===3&&page.firstIndex===150&&page.pageEntries[0]===150)
  check('Removed entries clamp a previously saved page',getLibraryPage([1],restored.page,restored.pageSize).page===1)
  const blocked=createLibraryPreferenceStore()
  blocked.write(viewportPreferenceKey('grammar','row-height'),48,{setItem:()=>{throw new Error('blocked')}})
  check('In-memory row height survives when browser storage is blocked',blocked.read(viewportPreferenceKey('grammar','row-height'),normalizeLibraryRowHeight)===48)
  check('Discard Escape cooldown defaults to half a second',DISCARD_ESCAPE_DELAY_MS===500)
  check('Escape before the delay expires does not dismiss warning',!canDismissModalByEscape(499,500,false)&&!canDismissModalByEscape(0,500,false))
  check('New Escape at or after the delay can dismiss warning',canDismissModalByEscape(500,500,false)&&canDismissModalByEscape(950,500,false))
  check('Repeating Escape remains blocked even after delay',!canDismissModalByEscape(2000,500,true))
  check('Ordinary dialogs still dismiss immediately with non-repeating Escape',canDismissModalByEscape(0,0,false)&&!canDismissModalByEscape(0,0,true))
  return {passed,failed}
}
