import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, CircleHelp, Plus } from 'lucide-react'
import DataSourcesDialog from '../../../../shared/reference/DataSourcesDialog'
import { KANJI_DATA_SOURCES } from '../../../../shared/reference/dataSources'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import LibraryTable from '../../../../shared/library/components/LibraryTable'
import type { LibraryColumn } from '../../../../shared/library/components/LibraryTable'
import LibraryRowHeight from '../../../../shared/library/components/LibraryRowHeight'
import LibraryImportButton from '../../../../shared/library/components/LibraryImportButton'
import MultiSelectPicker from '../../../../shared/library/components/MultiSelectPicker'
import LibraryFolderTags from '../../../../shared/library/components/LibraryFolderTags'
import LibraryToolbar from '../../../../shared/library/components/LibraryToolbar'
import LibraryResults from '../../../../shared/library/components/LibraryResults'
import LibraryPagination from '../../../../shared/library/components/LibraryPagination'
import LibrarySortControls from '../../../../shared/library/components/LibrarySortControls'
import LibraryContextMenu from '../../../../shared/library/components/LibraryContextMenu'
import { buildLibraryFolderTags } from '../../../../shared/library/folderTags'
import { useLibraryPagination } from '../../../../shared/library/useLibraryPagination'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import { useLibraryContextMenu } from '../../../../shared/library/useLibraryContextMenu'
import { nextLibrarySort } from '../../../../shared/library/view'
import { useLibraryPreferences } from '../../../../shared/library/useLibraryPreferences'
import { standardLibrarySortOptions } from '../../../../shared/library/librarySortOptions'
import { summarizeCardSort } from '../../../../shared/study/metadata/cardSortSummary'
import FolderExplorer from '../../../../shared/folders/components/FolderExplorer'
import FolderSelectionActions from '../../../../shared/folders/components/FolderSelectionActions'
import type { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { sharedFolderExpansion } from '../../../../shared/folders/sharedFolderViewState'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import { JLPT_LEVELS } from '../../../../shared/data/jlptLevels'
import type { KanjiEntry } from '../../types/kanji'
import type { KanjiSnapshot, useKanjiLibrary } from '../hooks/useKanjiLibrary'
import { useKanjiGradeCatalog } from '../hooks/useKanjiGradeCatalog'
import { getKanjiLibraryEntries } from '../utils/kanjiLibraryView'
import type { KanjiSortField, KanjiLevel } from '../utils/kanjiLibraryView'
import KanjiEntryDialog from './KanjiEntryDialog'
import KanjiImportDialog from '../../import/components/KanjiImportDialog'
import KanjiReadings from './KanjiReadings'
import KanjiReferenceDetails from '../../reference/components/KanjiReferenceDetails'
import type { KanjiReferenceProvider } from '../../reference/kanjiReferenceTypes'
import { studyEntryMenuActions } from '../../../../shared/library/studyEntryMenuActions'
import { useLibraryEntryDrag } from '../../../../shared/library/useLibraryEntryDrag'
import { useFolderNotice } from '../../../../shared/folders/useFolderNotice'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import { getFolderPath } from '../../../../shared/folders/tree'
import { planStructuredEntryOrganization, structuredEntryDropEffect } from '../../../../shared/folders/structuredEntryFolderSelection'
import StructuredEntryOrganizeDialog from '../../../../shared/folders/components/StructuredEntryOrganizeDialog'
import SharedFolderDeleteDialog from '../../../../shared/folders/components/SharedFolderDeleteDialog'
import PreparedEntryDeleteDialog from '../../../../shared/library/components/PreparedEntryDeleteDialog'
import StudyProgressDialog from '../../../../shared/study/components/StudyProgressDialog'
import { formatStudyDateAdded, projectProgressCards } from '../../../../shared/study/metadata/studyProgress'

type Dialog={kind:'editor';entry?:KanjiEntry;snapshot:KanjiSnapshot;initialFolders:readonly string[]}
  | {kind:'import';sessionId:string;snapshot:KanjiSnapshot;initialFolders:readonly string[]}
  | {kind:'delete';snapshot:KanjiSnapshot;ids:readonly string[];hidden:number}
  | {kind:'organize';snapshot:KanjiSnapshot;ids:readonly string[]}
  | {kind:'progress';entryId:string}

const sortOptions=standardLibrarySortOptions('grade').map(option=>option.value==='grade'?{...option,label:'Grade-school order'}:option)
const levels:readonly KanjiLevel[]=[...JLPT_LEVELS,'unspecified']
const columnSortable=()=>0
type KanjiColumn=KanjiSortField|'expand'
export default function KanjiLibrary({snapshot,controller,folders,rowHeight,onRowHeightChange,referenceProvider}:{
  snapshot:KanjiSnapshot;controller:ReturnType<typeof useKanjiLibrary>;folders:ReturnType<typeof useFolderSelection>;rowHeight:number;onRowHeightChange:(value:number)=>void;referenceProvider?:KanjiReferenceProvider
}) {
  const {entries,cards,effectiveFolderIds,memberships}=snapshot
  const nodes=useMemo(()=>[...snapshot.nodes],[snapshot.nodes])
  const folderTags=useMemo(()=>buildLibraryFolderTags(nodes,effectiveFolderIds),[nodes,effectiveFolderIds])
  const {preferences,update,reset,hasPreferences}=useLibraryPreferences<KanjiSortField,KanjiLevel>('japanese-study-kanji-library-preferences-v1',
    ['grade','meaning','onyomi','kunyomi','jlpt','createdAt','position','nextReview','interval','folders'],levels,{field:'createdAt',direction:'desc'})
  const {query,categories,sort,flaggedOnly}=preferences
  const grade=useKanjiGradeCatalog(sort.field==='grade'&&entries.length>0,referenceProvider)
  const catalog=grade.kind==='ready'?grade.catalog:undefined
  const summaries=useMemo(()=>summarizeCardSort(cards,c=>c.entryId,c=>c.dueAt,c=>c.scheduling.intervalMinutes),[cards])
  const filtered=useMemo(()=>getKanjiLibraryEntries(entries,effectiveFolderIds,folders.selectedIds,query,categories,sort,{flaggedOnly,summaries,folderTags,catalog}),
    [entries,effectiveFolderIds,folders.selectedIds,query,categories,sort,flaggedOnly,summaries,folderTags,catalog])
  const [linkedId,setLinkedId]=useState<string|null>(null)
  const linkedEntry=linkedId?entries.find(e=>e.id===linkedId):undefined
  const outsideFilters=!!linkedEntry&&!filtered.some(e=>e.id===linkedId)
  const pagination=useLibraryPagination(filtered, 50, 'kanji')
  // A linked entry is an extra preview, not a member of the filtered results.
  const visibleEntries=outsideFilters&&linkedEntry&&pagination.page===1?[linkedEntry,...pagination.pageEntries]:pagination.pageEntries
  const selection=useRowSelection({allIds:entries.map(e=>e.id),visibleIds:visibleEntries.map(e=>e.id)})
  const menu=useLibraryContextMenu(selection)
  const [expanded,setExpanded]=useState<ReadonlySet<string>>(()=>new Set())
  function toggleExpanded(id:string){
    if(expanded.has(id)&&linkedId===id){
      setLinkedId(null)
      if(selection.isSelected(id))selection.clearSelection()
    }
    setExpanded(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next})
  }
  const detailsPrefix=useId()
  const expandedId=(entry:KanjiEntry)=>detailsPrefix+'-details-'+entry.id
  const pendingLink=useRef<string|null>(null)
  useEffect(()=>{
    if(!pendingLink.current)return
    const target=document.getElementById(detailsPrefix+'-details-'+pendingLink.current)
    if(target){pendingLink.current=null;target.scrollIntoView({block:'nearest',behavior:'auto'})}
  })
  const entryByCharacter=useMemo(()=>new Map(entries.map(e=>[e.character,e])),[entries])
  function navigateComponent(character:string){
    const target=entryByCharacter.get(character)
    if(!target)return
    const index=filtered.findIndex(e=>e.id===target.id)
    pendingLink.current=target.id
    setLinkedId(index<0?target.id:null)
    setExpanded(new Set([target.id]))
    pagination.setPage(index<0?1:Math.floor(index/pagination.pageSize)+1)
    selection.clearSelection()
  }
  const [dialog,setDialog]=useState<Dialog|null>(null)
  const [sourcesOpen,setSourcesOpen]=useState(false)
  const [error,setError]=useState('')
  const [notice,publishNotice]=useFolderNotice()
  const locked=controller.pending||controller.blocked
  useEffect(()=>{
    function escape(e:KeyboardEvent){
      if(e.key!=='Escape'||e.isComposing||e.keyCode===229||dialog||document.querySelector('dialog[open], [aria-modal="true"]'))return
      if(selection.selectedCount)selection.clearSelection()
      if(menu.menu)menu.close(false)
    }
    window.addEventListener('keydown',escape,true)
    return ()=>window.removeEventListener('keydown',escape,true)
  },[dialog,selection,menu])
  function resetPage(){setLinkedId(null);pagination.setPage(1);selection.clearSelection()}
  const hasFilters=hasPreferences || !folders.isAllSelected
  function clearFilters(){reset();folders.selectAll();resetPage()}
  function openEditor(entry?:KanjiEntry){
    if(locked)return
    menu.close(false);setError('')
    const current=nodes.find(n=>n.id===folders.currentFolderId)
    setDialog({kind:'editor',entry,snapshot,initialFolders:entry?memberships.filter(m=>m.entryId===entry.id).map(m=>m.folderId):
      current&&allowsExplicitMembership('kanji',current)?[current.id]:[]})
  }
  function openImport(){
    if(locked)return
    menu.close(false);setError('')
    const current=nodes.find(n=>n.id===folders.currentFolderId)
    setDialog({kind:'import',sessionId:crypto.randomUUID(),snapshot,initialFolders:current&&allowsExplicitMembership('kanji',current)?[current.id]:[]})
  }
  function openDeletion(ids:readonly string[]){
    if(locked||!ids.length)return
    const visible=new Set(visibleEntries.map(e=>e.id))
    setError('');menu.close(false)
    setDialog({kind:'delete',snapshot,ids:[...ids],hidden:ids.filter(id=>!visible.has(id)).length})
  }
  async function organize(base:KanjiSnapshot,ids:readonly string[],destinations:readonly string[],mode:'add'|'replace'){
    await controller.organize(base,planStructuredEntryOrganization('kanji',ids,base.effectiveFolderIds,base.nodes,destinations,mode))
    selection.clearSelection()
    publishNotice({text:'Folder assignments saved for '+ids.length+' kanji.',error:false})
  }
  const drag=useLibraryEntryDrag({
    enabled:!locked&&!dialog,selection,mimeType:'application/x-japanese-study-kanji',payload:'kanji',
    previewLabel:count=>count+' kanji',getDropEffect:node=>structuredEntryDropEffect('kanji',node),
    onDrop:(ids,target)=>{
      setError('')
      if(!structuredEntryDropEffect('kanji',nodes.find(n=>n.id===target)))return
      if(target===CUSTOM_CONTENT_FOLDER_ID)setDialog({kind:'organize',snapshot,ids:[...ids]})
      else void organize(snapshot,ids,[target],'add').catch(e=>setError(String(e)))
    }
  })
  const progressEntry=dialog?.kind==='progress'?entries.find(e=>e.id===dialog.entryId):undefined
  const deletionItems=useMemo(()=>{
    if(dialog?.kind!=='delete')return []
    const ids=new Set(dialog.ids)
    return dialog.snapshot.entries.filter(e=>ids.has(e.id)).sort((a,b)=>a.character.localeCompare(b.character,'ja'))
      .map(e=>({id:e.id,primary:<span lang="ja">{e.character}</span>,secondary:e.meaning}))
  },[dialog])
  const editCell={'data-kanji-edit-cell':'true',title:'Edit kanji',style:{cursor:'pointer'}}
  const columns:LibraryColumn<KanjiEntry,KanjiColumn>[]=[
    {id:'grade',label:'Kanji',compare:columnSortable,render:e=><span className="library-entry-japanese kanji-character" lang="ja">{e.character}</span>},
    {id:'meaning',label:'Meaning',compare:columnSortable,cellProps:{className:'kanji-meaning-cell'},render:e=>e.meaning},
    {id:'onyomi',label:"On’yomi",compare:columnSortable,render:e=><KanjiReadings key={e.onyomi.join('|')} readings={e.onyomi} label="On’yomi"/>},
    {id:'kunyomi',label:"Kun’yomi",compare:columnSortable,render:e=><KanjiReadings key={e.kunyomi.join('|')} readings={e.kunyomi} label="Kun’yomi"/>},
    {id:'jlpt',label:'JLPT',compare:columnSortable,cellProps:editCell,render:e=>e.jlpt?<span className={'grammar-jlpt '+e.jlpt.toLowerCase()}>{e.jlpt}</span>:<span className="kanji-muted">—</span>},
    {id:'folders',label:'Folders',compare:columnSortable,cellProps:editCell,render:e=><LibraryFolderTags tags={folderTags.get(e.id)??[]}/>},
    {id:'expand',label:'',cellProps:{className:'kanji-expand-cell'},render:e=><button type="button" className="icon-button kanji-expand" aria-expanded={expanded.has(e.id)} aria-controls={expanded.has(e.id)?expandedId(e):undefined} aria-label={(expanded.has(e.id)?'Collapse ':'Expand ')+e.character} onClick={()=>toggleExpanded(e.id)}>{expanded.has(e.id)?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>}
  ]
  const extras=sort.field==='onyomi'||sort.field==='kunyomi'||sort.field==='jlpt'?[{value:sort.field,label:sort.field==='jlpt'?'JLPT level':sort.field==='onyomi'?"On’yomi":"Kun’yomi"}]:[]
  const first=pagination.pageEntries.length?pagination.firstIndex+1:0
  return <section className="study-library kanji-library">
    <header className="library-section-header"><div><h2>Kanji Library</h2><p>Manage your kanji study materials. <button type="button" className="study-help-button" aria-haspopup="dialog" onClick={()=>setSourcesOpen(true)}><CircleHelp size={15} aria-hidden="true"/> Data sources &amp; licenses</button></p></div><div className="library-actions library-header-actions">
      <LibraryRowHeight id="kanji-row-height" value={rowHeight} onChange={onRowHeightChange}/>
      <LibraryImportButton disabled={locked} onClick={openImport}/>
      <button type="button" className="primary-button" disabled={locked} onClick={()=>openEditor()}><Plus size={17}/> Add kanji</button>
    </div></header>
    {controller.blocked&&<div className="error-notice" role="alert">Changes are blocked until you reload and inspect the current library. <button className="secondary-button" onClick={()=>location.reload()}>Reload</button></div>}
    {notice&&<p role="status" className="folder-notice">{notice.text}</p>}
    {error&&<p role="alert" className="error-notice">{error}</p>}
    <LibraryLayout folderPaneId="kanji-folder-pane" libraryModule="kanji" rowHeight={rowHeight} folderPane={<div className="folder-selection-panel">
      <FolderExplorer nodes={nodes} memberships={memberships} readOnly={controller.blocked} folderDragEnabled={!locked} entryDrop={drag.entryDrop} label="Kanji folders" expansionStorage={sharedFolderExpansion}
        getSelectionState={folders.getSelectionState} onToggleSelection={id=>{folders.toggleFolder(id);resetPage()}}
        onNavigate={id=>{folders.selectOnlyFolder(id);resetPage()}} onSelectSearchResult={id=>{folders.addFolderSelection(id);resetPage()}}
        onCreate={async(name,parent)=>{await controller.createFolder(snapshot.folderRevision,name,parent);return true}}
        onRename={async(id,name)=>{await controller.renameFolder(snapshot.folderRevision,id,name);return true}}
        onMoveFolders={async(ids,target)=>{await controller.moveFolders(snapshot.folderRevision,ids,target);return true}}
        onDeleteFolders={()=>false}
        renderDeleteDialog={(ids,close,deleted)=><SharedFolderDeleteDialog names={ids.map(id=>getFolderPath(nodes,id))} blocked={controller.blocked}
          prepare={()=>controller.previewFolderDeletion(snapshot.folderRevision,ids)} commit={async preview=>{await controller.deleteFolders(preview);selection.clearSelection();deleted()}} onClose={close}/>}/>
      <FolderSelectionActions onSelectAll={()=>{folders.selectAll();resetPage()}} onClear={()=>{folders.clearSelection();resetPage()}}/>
    </div>}>
      <LibraryToolbar query={query} onQueryChange={value=>{update({query:value});resetPage()}} searchLabel="Search kanji" placeholder="Search kanji, meaning, readings…">
        <div className="library-multi-filter"><MultiSelectPicker options={levels} value={categories} onChange={values=>{update({categories:values});resetPage()}}
          placeholder="All JLPT levels" label="Filter by JLPT level" renderOption={level=><span className={'grammar-jlpt '+level.toLowerCase()}>{level==='unspecified'?'Unspecified':level}</span>}/></div>
        <LibrarySortControls<KanjiSortField> sort={sort} options={[...sortOptions,...extras]} flaggedOnly={flaggedOnly} onFlaggedOnly={value=>{update({flaggedOnly:value});resetPage()}}
          onChange={field=>{update({sort:{field,direction:field==='createdAt'?'desc':'asc'}});resetPage()}}
          onReverse={()=>{update({sort:{...sort,direction:sort.direction==='asc'?'desc':'asc'}});resetPage()}}/>
      </LibraryToolbar>
      {sort.field==='grade'&&entries.length>0&&grade.kind!=='ready'&&<p className="kanji-grade-status" role="status">{grade.kind==='error'?'Grade metadata unavailable; using character order. Install the reference assets and reload.':'Loading grade metadata…'}</p>}
      <LibraryResults onClearSelection={selection.clearSelection}
        table={visibleEntries.length?<LibraryTable entries={visibleEntries} columns={columns} sort={sort} onSort={field=>{if(field!=='expand'){update({sort:nextLibrarySort(sort,field)});resetPage()}}}
          selection={selection} getEntryId={e=>e.id} getRowLabel={(e,s)=>e.character+', '+e.meaning+(s?', selected':'')}
          minWidth={720} clearFilters={{column:'expand',active:hasFilters,onClear:clearFilters}} label="Kanji library"
          onEntryActivate={(e,event)=>{if(!locked&&event.target instanceof Element&&event.target.closest('[data-kanji-edit-cell]')){openEditor(e);return true}return false}}
          onEntryMenu={menu.open} getRowDragProps={drag.getRowDragProps} onDeleteSelection={()=>openDeletion([...selection.selectedIds])}
          renderExpandedRow={e=>expanded.has(e.id)?<KanjiReferenceDetails key={e.character} character={e.character} notes={e.notes} rowHeight={rowHeight} provider={referenceProvider} navigation={{canNavigate:character=>character!==e.character&&entryByCharacter.has(character),navigate:navigateComponent}}/>:null} getExpandedRowId={expandedId}/>:null}
        emptyState={<><BookOpen size={36}/><h3>{entries.length?'No matching kanji':'Your kanji library is empty'}</h3><p>{entries.length?'Try adjusting your search or filters.':'Add a kanji to get started.'}</p>
          {hasFilters||entries.length?<button className="secondary-button" onClick={clearFilters}>Clear Filters</button>:<button className="primary-button" disabled={locked} onClick={()=>openEditor()}><Plus size={16}/> Add kanji</button>}</>}
        footer={<><span>Showing {first}–{pagination.firstIndex+pagination.pageEntries.length} of {entries.length} kanji{filtered.length!==entries.length?' ('+filtered.length+' matching)':''}</span>
          <LibraryPagination label="Kanji pagination" pageSizeLabel="Entries per page" page={pagination.page} pageCount={pagination.pageCount} pageSize={pagination.pageSize} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize}/></>}/>
    </LibraryLayout>
    {menu.menu&&!dialog&&<LibraryContextMenu x={menu.menu.x} y={menu.menu.y} heading={menu.menu.ids.length+' selected'} label="Kanji actions" onClose={menu.close} actions={studyEntryMenuActions({
      editLabel:'Edit kanji',count:menu.menu.ids.length,canManage:!locked,
      onEdit:()=>{const entry=entries.find(e=>e.id===menu.menu?.entryId);if(entry)openEditor(entry)},
      onProgress:()=>{if(menu.menu?.ids.length===1)setDialog({kind:'progress',entryId:menu.menu.entryId})},
      onSelectAll:selection.selectAllVisible,onClear:selection.clearSelection,
      onDelete:()=>{if(menu.menu)openDeletion(menu.menu.ids)}
    })}/>}
    {dialog?.kind==='editor'&&<KanjiEntryDialog entry={dialog.entry} entries={dialog.snapshot.entries} nodes={[...dialog.snapshot.nodes]} initialFolders={dialog.initialFolders} pending={controller.pending} blocked={controller.blocked} onClose={()=>setDialog(null)}
      onSave={async(input,folderIds)=>{const row={id:dialog.entry?.id??crypto.randomUUID(),input,folderIds};await (dialog.entry?controller.edit(dialog.snapshot,row):controller.create(dialog.snapshot,row));setDialog(null);selection.clearSelection()}}/>}
    {dialog?.kind==='import'&&<KanjiImportDialog key={dialog.sessionId} entries={dialog.snapshot.entries}
      nodes={[...dialog.snapshot.nodes]} initialFolders={dialog.initialFolders} blocked={locked}
      onClose={()=>setDialog(null)} onImportAnother={openImport}
      onImport={async rows=>{await controller.createBatch(dialog.snapshot,rows);selection.clearSelection()}}/>}
    {dialog?.kind==='organize'&&<StructuredEntryOrganizeDialog module="kanji" count={dialog.ids.length} nodes={[...dialog.snapshot.nodes]} initial={[]} initialMode="replace" blocked={locked}
      onClose={()=>setDialog(null)} onSave={(ids,mode)=>organize(dialog.snapshot,dialog.ids,ids,mode)}/>}
    {dialog?.kind==='delete'&&<PreparedEntryDeleteDialog feature="kanji" countLabel="Kanji entries" items={deletionItems} hidden={dialog.hidden}
      stale={dialog.snapshot.kanjiRevision!==snapshot.kanjiRevision||dialog.snapshot.folderRevision!==snapshot.folderRevision} blocked={controller.blocked}
      preview={()=>controller.previewEntryDeletion(dialog.snapshot,dialog.ids)} commit={controller.commitEntryDeletion} onClose={()=>setDialog(null)}
      onDeleted={()=>{selection.clearSelection();setDialog(null)}}/>}
    {sourcesOpen&&<DataSourcesDialog sources={KANJI_DATA_SOURCES} onClose={()=>setSourcesOpen(false)}/>}
    {progressEntry&&<StudyProgressDialog entry={<><strong lang="ja">{progressEntry.character}</strong><span>{progressEntry.meaning}</span></>}
      dateAdded={formatStudyDateAdded(progressEntry.createdAt)} cards={projectProgressCards(progressEntry.id,cards,c=>c.entryId,c=>c.scheduling.intervalMinutes)}
      disabled={locked} onClose={()=>setDialog(null)} onFlag={async(id,value)=>{await controller.setReviewMetadata(snapshot,id,'flagged',value);return true}}
      onSuspend={async(id,value)=>{await controller.setReviewMetadata(snapshot,id,'suspended',value);return true}}
      onReset={async id=>{await controller.resetReviewProgress(snapshot,id);return true}}/>}
  </section>
}
