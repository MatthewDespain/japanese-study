import { folderPanePreferences, useFlaggedOnly } from '../../../../shared/folders/folderPanePreferences'
import { useEffect, useId, useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { BookOpen, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import LibraryImportButton from '../../../../shared/library/components/LibraryImportButton'
import { standardLibrarySortOptions } from '../../../../shared/library/librarySortOptions'
import { summarizeCardSort } from '../../../../shared/study/metadata/cardSortSummary'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import LibraryTable from '../../../../shared/library/components/LibraryTable'
import type { LibraryColumn } from '../../../../shared/library/components/LibraryTable'
import LibraryRowHeight from '../../../../shared/library/components/LibraryRowHeight'
import MultiSelectPicker from '../../../../shared/library/components/MultiSelectPicker'
import LibraryFolderTags from '../../../../shared/library/components/LibraryFolderTags'
import { buildLibraryFolderTags } from '../../../../shared/library/folderTags'
import LibraryToolbar from '../../../../shared/library/components/LibraryToolbar'
import LibraryResults from '../../../../shared/library/components/LibraryResults'
import LibraryPagination from '../../../../shared/library/components/LibraryPagination'
import LibrarySortControls from '../../../../shared/library/components/LibrarySortControls'
import { useLibraryPagination } from '../../../../shared/library/useLibraryPagination'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import { nextLibrarySort } from '../../../../shared/library/view'
import { useLibraryPreferences } from '../../../../shared/library/useLibraryPreferences'
import FolderExplorer from '../../../../shared/folders/components/FolderExplorer'
import FolderSelectionActions from '../../../../shared/folders/components/FolderSelectionActions'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { sharedFolderExpansion } from '../../../../shared/folders/sharedFolderViewState'
import { getFolderPath } from '../../../../shared/folders/tree'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import { getInlineFuriganaPlainText } from '../../../../shared/japanese/inlineFurigana'
import GrammarBulkDeleteDialog from './GrammarBulkDeleteDialog'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import type { GrammarEntry, JLPTLevel } from '../../types/grammar'
import type { GrammarSnapshot, useGrammarLibrary } from '../hooks/useGrammarLibrary'
import { compareGrammar, getGrammarLibraryEntries } from '../utils/grammarLibraryView'
import type { GrammarSortField } from '../utils/grammarLibraryView'
import GrammarEntryDialog from './GrammarEntryDialog'
import { studyEntryMenuActions } from '../../../../shared/library/studyEntryMenuActions'
import GrammarStudyProgress from './GrammarStudyProgress'
import LibraryContextMenu from '../../../../shared/library/components/LibraryContextMenu'
import { useFolderNotice } from '../../../../shared/folders/useFolderNotice'
import { useLibraryContextMenu } from '../../../../shared/library/useLibraryContextMenu'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { planGrammarOrganization,grammarDropEffect } from '../utils/grammarOrganization'
import GrammarOrganizeDialog from './GrammarOrganizeDialog'
import GrammarFolderDeleteDialog from './GrammarFolderDeleteDialog'
import { useGrammarDrag } from '../hooks/useGrammarDrag'
import GrammarEntryDetails from './GrammarEntryDetails'
import GrammarImportDialog from '../../import/components/GrammarImportDialog'

const sortOptions: readonly {value:GrammarSortField;label:string}[] = standardLibrarySortOptions('grammar')
type Level = JLPTLevel | 'unspecified'
const levelOptions: readonly Level[] = [...JLPT_LEVELS, 'unspecified']
type Column = GrammarSortField | 'expand'
type Dialog = {kind:'import';sessionId:string;snapshot:GrammarSnapshot;initialFolders:readonly string[]} | {kind:'add'} | {kind:'edit';entry:GrammarEntry} | {kind:'progress';entryId:string} | {kind:'delete';ids:readonly string[];snapshot:GrammarSnapshot;hidden:number} | {kind:'organize';ids:readonly string[];initial:readonly string[];mode:'add'|'replace'} | null
export default function GrammarLibrary({ snapshot, controller, folders, rowHeight, onRowHeightChange }: { snapshot:GrammarSnapshot; controller:ReturnType<typeof useGrammarLibrary>; folders:ReturnType<typeof useFolderSelection>; rowHeight:number; onRowHeightChange:(value:number)=>void }) {
  const {entries,cards,effectiveFolderIds,memberships} = snapshot
  const nodes = useMemo(()=>[...snapshot.nodes],[snapshot.nodes])
  const folderTags = useMemo(()=>buildLibraryFolderTags(nodes,effectiveFolderIds),[nodes,effectiveFolderIds])
  const {preferences,update,reset,hasPreferences} = useLibraryPreferences<GrammarSortField,Level>(
    'japanese-study-grammar-library-preferences-v1',
    ['grammar','meaning','formation','jlpt','createdAt','position','nextReview','interval','folders'],
    levelOptions,{field:'createdAt',direction:'desc'})
  const {query,categories:levels,sort} = preferences
  const flaggedOnly=useFlaggedOnly()
  const [expanded,setExpanded] = useState<ReadonlySet<string>>(()=>new Set())
  const [dialog,setDialog] = useState<Dialog>(null)
  const [error,setError] = useState('')
  const [notice,publishNotice]=useFolderNotice()
  const summaries = useMemo(()=>summarizeCardSort(cards,card=>card.entryId,card=>card.dueAt,card=>card.scheduling.intervalMinutes),[cards])
  const idPrefix = useId()
  const locked = controller.pending || controller.blocked
  const matching = useMemo(()=>getGrammarLibraryEntries(entries,effectiveFolderIds,folders.selectedIds,query,levels,sort,{flaggedOnly,summaries,folderTags}),[entries,effectiveFolderIds,folders.selectedIds,query,levels,sort,flaggedOnly,summaries,folderTags])
  const pagination = useLibraryPagination(matching, 50, 'grammar')
  const selection = useRowSelection({allIds:entries.map(e=>e.id),visibleIds:pagination.pageEntries.map(e=>e.id)})
  const menu = useLibraryContextMenu(selection)
  useEffect(()=>{
    function escape(event:KeyboardEvent) {
      if(event.key!=='Escape'||event.isComposing||event.keyCode===229||dialog||
        document.querySelector('dialog[open], [aria-modal="true"]'))return
      if(selection.selectedCount)selection.clearSelection()
      if(menu.menu)menu.close(false)
    }
    window.addEventListener('keydown',escape,true)
    return ()=>window.removeEventListener('keydown',escape,true)
  },[dialog,selection,menu])
  const selected = entries.filter(e=>selection.isSelected(e.id))
  const expandedId = (entry:GrammarEntry) => idPrefix+'-details-'+entry.id
  function resetPage() { pagination.setPage(1);selection.clearSelection() }
  function changeSort(field:GrammarSortField) {update({sort:nextLibrarySort(sort,field)});resetPage()}
  const hasFilters = hasPreferences || flaggedOnly || !folders.isAllSelected
  function clearFilters() {reset();folderPanePreferences.setFlaggedOnly(false);folders.selectAll();resetPage()}
  function openImport() {setError('');setDialog({kind:'import',sessionId:crypto.randomUUID(),snapshot,initialFolders})}
  function openEdit(entry:GrammarEntry) {if(!locked){setError('');setDialog({kind:'edit',entry})}}
  function editFromTableCell(entry:GrammarEntry,event:MouseEvent<HTMLTableRowElement>) {
    if(locked||!(event.target instanceof Element)||!event.target.closest('[data-grammar-edit-cell]'))return false
    menu.close(false)
    openEdit(entry)
    return true
  }
  function openDeletion(ids:readonly string[]) {
    if(locked||!ids.length)return
    const visible=new Set(pagination.pageEntries.map(e=>e.id))
    setError('');setDialog({kind:'delete',ids:[...ids],snapshot,hidden:ids.filter(id=>!visible.has(id)).length})
  }
  function openDelete(){openDeletion(selected.map(e=>e.id))}
  function openOrganize(ids:readonly string[],initial:readonly string[]=[],mode:'add'|'replace'='add') {
    if(!locked&&ids.length){setError('');setDialog({kind:'organize',ids,initial,mode})}
  }
  async function organize(ids:readonly string[],destinations:readonly string[],mode:'add'|'replace') {
    await controller.organize(snapshot,planGrammarOrganization(ids,effectiveFolderIds,nodes,destinations,mode))
    selection.clearSelection()
    publishNotice({text:'Folder assignments saved for '+ids.length+' grammar point(s).',error:false})
  }
  const drag=useGrammarDrag(selection,!locked&&!dialog,(ids,target)=>{
    const node=nodes.find(n=>n.id===target)
    setError('')
    if(!grammarDropEffect(node))return
    if(target===CUSTOM_CONTENT_FOLDER_ID)openOrganize(ids,[],'replace')
    else void organize(ids,[target],'add').catch(e=>setError(String(e)))
  })
  const editCellProps = {'data-grammar-edit-cell':'true',title:'Edit grammar',style:{cursor:'pointer'}}
  const columns: LibraryColumn<GrammarEntry,Column>[] = [
    {id:'grammar',label:'Grammar',compare:(a,b)=>compareGrammar(a,b,'grammar'),render:e=><div className="grammar-name-cell">

      <span className="library-entry-japanese" lang="ja"><InlineFuriganaText text={e.grammar}/></span></div>},
    {id:'meaning',label:'Meaning',cellProps:{className:'grammar-meaning-cell'},compare:(a,b)=>compareGrammar(a,b,'meaning'),render:e=><InlineFuriganaText text={e.meaning}/>},
    {id:'jlpt',label:'JLPT',cellProps:editCellProps,compare:(a,b)=>compareGrammar(a,b,'jlpt'),render:e=>e.jlpt?<span className={'grammar-jlpt '+e.jlpt.toLowerCase()}>{e.jlpt}</span>:<span className="grammar-muted">—</span>},
    {id:'folders',label:'Folders',compare:()=>0,cellProps:{...editCellProps,className:"grammar-folders-cell"},render:e=><LibraryFolderTags tags={folderTags.get(e.id)??[]}/>},
    {id:'expand',label:'',cellProps:{className:'grammar-expand-cell'},render:e=><button type="button" className="icon-button grammar-expand" aria-expanded={expanded.has(e.id)} aria-controls={expanded.has(e.id)?expandedId(e):undefined} aria-label={(expanded.has(e.id)?'Collapse ':'Expand ')+getInlineFuriganaPlainText(e.grammar)}
        onClick={()=>setExpanded(old=>{const next=new Set(old);if(next.has(e.id))next.delete(e.id);else next.add(e.id);return next})}>{expanded.has(e.id)?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>}
  ]
  const first = pagination.pageEntries.length ? pagination.firstIndex+1 : 0
  const last = pagination.firstIndex+pagination.pageEntries.length
  const progressEntry = dialog?.kind==='progress'?entries.find(entry=>entry.id===dialog.entryId):undefined
  const edit = dialog?.kind === 'edit' ? dialog.entry : undefined
  const currentFolder = nodes.find(n=>n.id===folders.currentFolderId)
  const initialFolders = edit ? memberships.filter(m=>m.entryId===edit.id).map(m=>m.folderId) : currentFolder && allowsExplicitMembership('grammar',currentFolder) ? [currentFolder.id] : []
  return <section className="study-library grammar-library">
    <header className="library-section-header"><div><h2>Grammar Library</h2><p>Manage your grammar study materials.</p></div><div className="library-actions library-header-actions">
      <LibraryRowHeight id="grammar-row-height" value={rowHeight} onChange={onRowHeightChange}/>
      <LibraryImportButton disabled={locked} onClick={openImport}/>
      <button type="button" className="primary-button" disabled={locked} onClick={()=>{setError('');setDialog({kind:'add'})}}><Plus size={17}/> Add grammar</button>
    </div></header>
    {controller.blocked && <div className="error-notice" role="alert">Changes are blocked until you reload and inspect the current library. <button className="secondary-button" onClick={()=>location.reload()}>Reload</button></div>}
    {notice&&<p role="status" className="folder-notice">{notice.text}</p>}
    {error && dialog?.kind!=='delete' && <p className="error-notice" role="alert">{error}</p>}
    <LibraryLayout folderPaneId="grammar-folder-pane" libraryModule="grammar" rowHeight={rowHeight} folderPane={<div className="folder-selection-panel">
      <FolderExplorer showFlaggedFilter onFlaggedChange={resetPage} nodes={nodes} memberships={memberships} readOnly={controller.blocked} folderDragEnabled={!locked} entryDrop={drag.entryDrop} label="Grammar folders"
        expansionStorage={sharedFolderExpansion} getSelectionState={folders.getSelectionState}
        onToggleSelection={id=>{folders.toggleFolder(id);resetPage()}} onNavigate={id=>{folders.selectOnlyFolder(id);resetPage()}}
        onSelectSearchResult={id=>{folders.addFolderSelection(id);resetPage()}} onCreate={async(name,parent)=>{await controller.createFolder(snapshot.folderRevision,name,parent);return true}}
        onRename={async(id,name)=>{await controller.renameFolder(snapshot.folderRevision,id,name);return true}}
        onMoveFolders={async(ids,target)=>{await controller.moveFolders(snapshot.folderRevision,ids,target);return true}}
        onDeleteFolders={()=>false}
        renderDeleteDialog={(ids,close,deleted)=><GrammarFolderDeleteDialog names={ids.map(id=>getFolderPath(nodes,id))} blocked={controller.blocked}
          prepare={()=>controller.previewFolderDeletion(snapshot.folderRevision,ids)} commit={async preview=>{await controller.deleteFolders(preview);selection.clearSelection();deleted()}} onClose={close}/>}/>
      <FolderSelectionActions onSelectAll={()=>{folders.selectAll();resetPage()}} onClear={()=>{folders.clearSelection();resetPage()}}/>
    </div>}>
      <LibraryToolbar query={query} onQueryChange={value=>{update({query:value});resetPage()}} searchLabel="Search grammar" placeholder="Search grammar, meaning, formation…">
        <div className="library-multi-filter">
          <MultiSelectPicker options={levelOptions} value={levels} onChange={values=>{update({categories:values});resetPage()}}
            placeholder="All JLPT levels" label="Filter by JLPT level"
            renderOption={level=><span className={level==='unspecified'?'grammar-jlpt unspecified':'grammar-jlpt '+level.toLowerCase()}>{level==='unspecified'?'Unspecified':level}</span>}/>
        </div>
        <LibrarySortControls sort={sort} options={sort.field==='formation'||sort.field==='jlpt'?[...sortOptions,{value:sort.field,label:sort.field==='formation'?'Formation':'JLPT level'}]:sortOptions}
          onChange={field=>{update({sort:{field,direction:field==='createdAt'?'desc':'asc'}});resetPage()}} onReverse={()=>{update({sort:{...sort,direction:sort.direction==='asc'?'desc':'asc'}});resetPage()}}/>
      </LibraryToolbar>
      <LibraryResults onClearSelection={selection.clearSelection} table={matching.length?<LibraryTable entries={pagination.pageEntries} columns={columns}
        sort={sort} onSort={field=>{if(field!=='expand')changeSort(field)}} selection={selection}
        getEntryId={e=>e.id} getRowLabel={(e,s)=>getInlineFuriganaPlainText(e.grammar)+', '+getInlineFuriganaPlainText(e.meaning)+(s?', selected':'')}
        minWidth={680} clearFilters={{column:'expand',active:hasFilters,onClear:clearFilters}} label="Grammar library. Click a row to select, Control or Shift for multiple selection."
        onEntryActivate={editFromTableCell} onEntryMenu={menu.open} getRowDragProps={drag.getRowDragProps} onDeleteSelection={openDelete} renderExpandedRow={e=>expanded.has(e.id)?<GrammarEntryDetails entry={e} rowHeight={rowHeight}/>:null} getExpandedRowId={expandedId}/>:null}
        emptyState={<><BookOpen size={36}/><h3>{entries.length?'No matching grammar':'Your grammar library is empty'}</h3><p>{entries.length?'Try adjusting your search or filters.':'Add a grammar point to get started.'}</p>
          {hasFilters || entries.length ? <button type="button" className="secondary-button" onClick={clearFilters}>Clear Filters</button> :
            <div className="library-actions"><LibraryImportButton disabled={locked} label="Import grammar" onClick={openImport}/><button type="button" className="primary-button" disabled={locked} onClick={()=>setDialog({kind:'add'})}><Plus size={16}/> Add grammar</button></div>}</>}
        footer={<><span>Showing {first}–{last} of {entries.length} grammar points{matching.length!==entries.length?' ('+matching.length+' matching)':''}</span>
          <LibraryPagination label="Grammar pagination" pageSizeLabel="Entries per page" page={pagination.page} pageCount={pagination.pageCount} pageSize={pagination.pageSize} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize}/></>}/>
    </LibraryLayout>
    {menu.menu&&!dialog&&<LibraryContextMenu x={menu.menu.x} y={menu.menu.y} heading={menu.menu.ids.length+' selected'} label="Grammar actions" onClose={menu.close} actions={studyEntryMenuActions({
      editLabel:'Edit grammar',count:menu.menu.ids.length,canManage:!locked,
      onEdit:()=>{const entry=entries.find(e=>e.id===menu.menu?.entryId);if(entry)openEdit(entry)},
      onProgress:()=>{if(menu.menu?.ids.length===1)setDialog({kind:'progress',entryId:menu.menu.entryId})},
      onSelectAll:selection.selectAllVisible,onClear:selection.clearSelection,
      onDelete:()=>{if(menu.menu)openDeletion(menu.menu.ids)}
    })}/>}
    {progressEntry&&<GrammarStudyProgress entry={progressEntry} cards={cards} disabled={locked} management={{
      onFlag:async(id,value)=>{await controller.setReviewMetadata(snapshot,id,'flagged',value);return true},
      onSuspend:async(id,value)=>{await controller.setReviewMetadata(snapshot,id,'suspended',value);return true},
      onReset:async(id)=>{await controller.resetReviewProgress(snapshot,id);return true},
    }} onClose={()=>setDialog(null)}/>}
    {dialog?.kind==='import'&&<GrammarImportDialog key={dialog.sessionId} onImportAnother={openImport} entries={dialog.snapshot.entries} nodes={[...dialog.snapshot.nodes]} initialFolders={dialog.initialFolders} blocked={locked} onClose={()=>setDialog(null)}
      onImport={async rows=>{await controller.createBatch(dialog.snapshot,rows);selection.clearSelection()}}/>}
    {dialog?.kind==='organize'&&<GrammarOrganizeDialog count={dialog.ids.length} nodes={nodes} initial={dialog.initial} initialMode={dialog.mode} blocked={locked}
       onClose={()=>setDialog(null)} onSave={(destinations,mode)=>organize(dialog.ids,destinations,mode)}/>}
    {(dialog?.kind==='add' ||dialog?.kind==='edit') && <GrammarEntryDialog entry={edit} entries={entries} nodes={nodes} initialFolders={initialFolders} pending={controller.pending} blocked={controller.blocked} onClose={()=>setDialog(null)}
      onSave={async (input,folderIds)=>{const row={id:edit?.id??crypto.randomUUID(),input,folderIds};await (edit?controller.edit(snapshot,row):controller.create(snapshot,row));setDialog(null);selection.clearSelection()}}/>}
    {dialog?.kind==='delete' && <GrammarBulkDeleteDialog snapshot={dialog.snapshot} selectedIds={dialog.ids} hidden={dialog.hidden}
      stale={dialog.snapshot.grammarRevision!==snapshot.grammarRevision||dialog.snapshot.folderRevision!==snapshot.folderRevision}
      blocked={controller.blocked} preview={controller.previewEntryDeletion} commit={controller.commitEntryDeletion}
      onClose={()=>setDialog(null)} onDeleted={()=>{selection.clearSelection();setDialog(null)}}/>}
  </section>
}
