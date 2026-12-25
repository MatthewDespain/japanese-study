import { useId, useMemo, useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, Download, Plus, Trash2, Pencil, FolderInput, CheckSquare, X, Upload } from 'lucide-react'
import LibraryLayout from '../../../../shared/library/components/LibraryLayout'
import LibraryTable from '../../../../shared/library/components/LibraryTable'
import type { LibraryColumn } from '../../../../shared/library/components/LibraryTable'
import LibraryToolbar from '../../../../shared/library/components/LibraryToolbar'
import LibraryResults from '../../../../shared/library/components/LibraryResults'
import LibraryPagination from '../../../../shared/library/components/LibraryPagination'
import LibrarySortControls from '../../../../shared/library/components/LibrarySortControls'
import { useLibraryPagination } from '../../../../shared/library/useLibraryPagination'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import { nextLibrarySort } from '../../../../shared/library/view'
import type { LibrarySort } from '../../../../shared/library/view'
import FolderExplorer from '../../../../shared/folders/components/FolderExplorer'
import FolderSelectionActions from '../../../../shared/folders/components/FolderSelectionActions'
import { useFolderSelection } from '../../../../shared/folders/useFolderSelection'
import { createFolderExpansionStorage } from '../../../../shared/folders/useFolderExpansion'
import { ROOT_FOLDER_IDS } from '../../../../shared/folders/types'
import { getFolderPath } from '../../../../shared/folders/tree'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import InlineFuriganaText from '../../../../shared/japanese/InlineFuriganaText'
import { getInlineFuriganaPlainText } from '../../../../shared/japanese/inlineFurigana'
import ModalDialog from '../../../../shared/components/ModalDialog'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import type { GrammarEntry, JLPTLevel } from '../../types/grammar'
import type { GrammarSnapshot, useGrammarLibrary } from '../hooks/useGrammarLibrary'
import { compareGrammar, getGrammarLibraryEntries, formationLabel } from '../utils/grammarLibraryView'
import type { GrammarSortField } from '../utils/grammarLibraryView'
import GrammarEntryDialog from './GrammarEntryDialog'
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

const expansionStorage = createFolderExpansionStorage({key:'japanese-study-grammar-folder-expansion-v1',defaultIds:ROOT_FOLDER_IDS})
const sortOptions: {value:GrammarSortField;label:string}[] = [
  {value:'position',label:'Entry order'},{value:'grammar',label:'Grammar'},{value:'meaning',label:'Meaning'},
  {value:'formation',label:'Formation'},{value:'jlpt',label:'JLPT level'},{value:'createdAt',label:'Date added'}
]
type Level = JLPTLevel | 'unspecified'
type Column = GrammarSortField | 'folders'
type Dialog = {kind:'import';snapshot:GrammarSnapshot;initialFolders:readonly string[]} | {kind:'add'} | {kind:'edit';entry:GrammarEntry} | {kind:'delete';ids:string[]} | {kind:'organize';ids:readonly string[];initial:readonly string[];mode:'add'|'replace'} | null
export default function GrammarLibrary({ snapshot, controller }: { snapshot:GrammarSnapshot; controller:ReturnType<typeof useGrammarLibrary> }) {
  const {entries,cards,effectiveFolderIds,counts,memberships} = snapshot
  const nodes = useMemo(()=>[...snapshot.nodes],[snapshot.nodes])
  const folders = useFolderSelection(nodes)
  const [query,setQuery] = useState('')
  const [levels,setLevels] = useState<Level[]>([])
  const [sort,setSort] = useState<LibrarySort<GrammarSortField>>({field:'position',direction:'asc'})
  const [expanded,setExpanded] = useState<ReadonlySet<string>>(()=>new Set())
  const [dialog,setDialog] = useState<Dialog>(null)
  const [error,setError] = useState('')
  const [notice,publishNotice]=useFolderNotice()
  const [deleting,setDeleting] = useState(false)
  const [exporting,setExporting] = useState(false)
  const idPrefix = useId()
  const locked = controller.pending || controller.blocked
  const matching = useMemo(()=>getGrammarLibraryEntries(entries,effectiveFolderIds,folders.selectedIds,query,levels,sort),[entries,effectiveFolderIds,folders.selectedIds,query,levels,sort])
  const pagination = useLibraryPagination(matching)
  const selection = useRowSelection({allIds:entries.map(e=>e.id),visibleIds:pagination.pageEntries.map(e=>e.id)})
  const menu = useLibraryContextMenu(selection)
  const selected = entries.filter(e=>selection.isSelected(e.id))
  const expandedId = (entry:GrammarEntry) => idPrefix+'-details-'+entry.id
  function resetPage() { pagination.setPage(1);selection.clearSelection() }
  function changeSort(field:GrammarSortField) {setSort(old=>nextLibrarySort(old,field));resetPage()}
  function clearFilters() {setQuery('');setLevels([]);folders.selectAll();resetPage()}
  function openEdit(entry:GrammarEntry) {if(!locked){setError('');setDialog({kind:'edit',entry})}}
  function openDelete() {if(!locked && selected.length){setError('');setDialog({kind:'delete',ids:selected.map(e=>e.id)})}}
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
  const columns: LibraryColumn<GrammarEntry,Column>[] = [
    {id:'grammar',label:'Grammar',compare:(a,b)=>compareGrammar(a,b,'grammar'),render:e=><div className="grammar-name-cell">
      <button type="button" className="icon-button grammar-expand" aria-expanded={expanded.has(e.id)} aria-controls={expanded.has(e.id)?expandedId(e):undefined} aria-label={(expanded.has(e.id)?'Collapse ':'Expand ')+getInlineFuriganaPlainText(e.grammar)}
        onClick={()=>setExpanded(old=>{const next=new Set(old);if(next.has(e.id))next.delete(e.id);else next.add(e.id);return next})}>{expanded.has(e.id)?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>
      <span lang="ja"><InlineFuriganaText text={e.grammar}/></span></div>},
    {id:'meaning',label:'Meaning',compare:(a,b)=>compareGrammar(a,b,'meaning'),render:e=><InlineFuriganaText text={e.meaning}/>},
    {id:'formation',label:'Formation',compare:(a,b)=>compareGrammar(a,b,'formation'),render:e=><div className="grammar-formation-summary">{e.formations.slice(0,2).map(f=><div key={f.id}><small><InlineFuriganaText text={formationLabel(f)}/></small> <InlineFuriganaText text={f.rule}/></div>)}{e.formations.length>2 && <small>+{e.formations.length-2} more</small>}</div>},
    {id:'jlpt',label:'JLPT',compare:(a,b)=>compareGrammar(a,b,'jlpt'),render:e=>e.jlpt?<span className={'grammar-jlpt '+e.jlpt.toLowerCase()}>{e.jlpt}</span>:<span className="grammar-muted">—</span>},
    {id:'folders',label:'Folders',render:e=><div className="grammar-folder-tags">{effectiveFolderIds.get(e.id)?.map(id=><span key={id} title={getFolderPath(nodes,id)}>{nodes.find(n=>n.id===id)?.name ?? id}</span>)}</div>}
  ]
  const first = pagination.pageEntries.length ? pagination.firstIndex+1 : 0
  const last = pagination.firstIndex+pagination.pageEntries.length
  const edit = dialog?.kind === 'edit' ? dialog.entry : undefined
  const currentFolder = nodes.find(n=>n.id===folders.currentFolderId)
  const initialFolders = edit ? memberships.filter(m=>m.entryId===edit.id).map(m=>m.folderId) : currentFolder && allowsExplicitMembership('grammar',currentFolder) ? [currentFolder.id] : []
  async function remove() {
    if(dialog?.kind!=='delete'||locked||deleting)return
    setDeleting(true);setError('')
    try {await controller.remove(snapshot,dialog.ids);selection.clearSelection();setDialog(null)}
    catch(e){setError(e instanceof Error?e.message:String(e))}
    finally{setDeleting(false)}
  }
  async function exportLibrary() {
    setExporting(true);setError('')
    try {await controller.exportLibrary()}catch(e){setError(String(e))}finally{setExporting(false)}
  }
  return <section className="card grammar-library">
    <header className="grammar-library-header"><h2>Grammar library</h2><div className="grammar-header-actions">
      <button type="button" className="secondary-button" disabled={locked||exporting} onClick={exportLibrary}><Download size={16}/> Export Grammar</button>
      <button type="button" className="secondary-button" disabled={locked} onClick={()=>{setError('');setDialog({kind:'import',snapshot,initialFolders})}}><Upload size={16}/> Import Grammar</button>
      <button type="button" className="primary-button" disabled={locked} onClick={()=>{setError('');setDialog({kind:'add'})}}><Plus size={16}/> Add Grammar</button>
    </div></header>
    {controller.blocked && <div className="error-notice" role="alert">Changes are blocked until you reload and inspect the current library. <button className="secondary-button" onClick={()=>location.reload()}>Reload</button></div>}
    {controller.pending && <p role="status">Saving grammar…</p>}
    {notice&&<p role="status" className="folder-notice">{notice.text}</p>}
    {error && dialog?.kind!=='delete' && <p className="error-notice" role="alert">{error}</p>}
    <LibraryLayout folderPane={<div className="folder-selection-panel">
      <FolderExplorer nodes={nodes} itemCounts={counts} itemCountLabel="grammar points" memberships={memberships} readOnly={controller.blocked} folderDragEnabled={!locked} entryDrop={drag.entryDrop} label="Grammar folders"
        expansionStorage={expansionStorage} getSelectionState={folders.getSelectionState}
        onToggleSelection={id=>{folders.toggleFolder(id);resetPage()}} onNavigate={id=>{folders.selectOnlyFolder(id);resetPage()}}
        onSelectSearchResult={id=>{folders.addFolderSelection(id);resetPage()}} onCreate={async(name,parent)=>{await controller.createFolder(snapshot.folderRevision,name,parent);return true}}
        onRename={async(id,name)=>{await controller.renameFolder(snapshot.folderRevision,id,name);return true}}
        onMoveFolders={async(ids,target)=>{await controller.moveFolders(snapshot.folderRevision,ids,target);return true}}
        onDeleteFolders={()=>false}
        renderDeleteDialog={(ids,close,deleted)=><GrammarFolderDeleteDialog names={ids.map(id=>getFolderPath(nodes,id))} blocked={controller.blocked}
          prepare={()=>controller.previewFolderDeletion(snapshot.folderRevision,ids)} commit={async preview=>{await controller.deleteFolders(preview);selection.clearSelection();deleted()}} onClose={close}/>}/>
      <FolderSelectionActions onSelectAll={()=>{folders.selectAll();resetPage()}} onClear={()=>{folders.clearSelection();resetPage()}}/>
      <div className="grammar-filter-panel"><h3>JLPT level</h3>
        <div className="grammar-level-filters">{([...JLPT_LEVELS,'unspecified'] as Level[]).map(level=><label key={level}><input type="checkbox" checked={levels.includes(level)} onChange={()=>{setLevels(old=>old.includes(level)?old.filter(l=>l!==level):[...old,level]);resetPage()}}/>{level==='unspecified'?'Unspecified':level}</label>)}</div>
        <LibrarySortControls sort={sort} options={sortOptions} onChange={field=>{setSort({field,direction:'asc'});resetPage()}} onReverse={()=>{setSort(old=>({...old,direction:old.direction==='asc'?'desc':'asc'}));resetPage()}}/>
      </div>
    </div>}>
      <LibraryToolbar query={query} onQueryChange={value=>{setQuery(value);resetPage()}} searchLabel="Search grammar" placeholder="Search grammar, meaning, formation…"
        selection={{state:selection,summary:s=>s.selectedCount+' selected'+(s.hiddenSelectedCount?' ('+s.hiddenSelectedCount+' off page)':''),actions:()=> <>
          {selected.length===1 && <button type="button" className="secondary-button" disabled={locked} onClick={()=>openEdit(selected[0])}><Pencil size={15}/> Edit</button>}
          <button type="button" className="secondary-button" disabled={locked} onClick={()=>openOrganize([...selection.selectedIds])}><FolderInput size={15}/> Organize</button>
          <button type="button" className="secondary-button" disabled={locked} onClick={openDelete}><Trash2 size={15}/> Delete</button>
          <button type="button" className="secondary-button" onClick={selection.clearSelection}>Clear</button>
        </>}}/>
      <LibraryResults onClearSelection={selection.clearSelection} table={matching.length?<LibraryTable entries={pagination.pageEntries} columns={columns}
        sort={sort as LibrarySort<Column>} onSort={field=>{if(field!=='folders')changeSort(field)}} selection={selection}
        getEntryId={e=>e.id} getRowLabel={(e,s)=>getInlineFuriganaPlainText(e.grammar)+', '+getInlineFuriganaPlainText(e.meaning)+(s?', selected':'')}
        minWidth={760} label="Grammar library. Click a row to select, Control or Shift for multiple selection."
        onEntryMenu={menu.open} getRowDragProps={drag.getRowDragProps} onDeleteSelection={openDelete} renderExpandedRow={e=>expanded.has(e.id)?<GrammarEntryDetails entry={e} onEdit={()=>openEdit(e)}/>:null} getExpandedRowId={expandedId}/>:null}
        emptyState={<><BookOpen size={36}/><h3>{entries.length?'No matching grammar':'Your grammar library is empty'}</h3><p>{entries.length?'Try adjusting the search, folders or JLPT filters.':'Add a grammar point to get started.'}</p>
          <button type="button" className="secondary-button" disabled={locked&&!entries.length} onClick={entries.length?clearFilters:()=>setDialog({kind:'add'})}>{entries.length?'Clear filters':'Add Grammar'}</button></>}
        footer={<><span>Showing {first}–{last} of {entries.length} grammar points{matching.length!==entries.length?' ('+matching.length+' matching)':''}</span>
          <LibraryPagination label="Grammar pagination" pageSizeLabel="Entries per page" page={pagination.page} pageCount={pagination.pageCount} pageSize={pagination.pageSize} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize}/></>}/>
    </LibraryLayout>
    {menu.menu&&!dialog&&<LibraryContextMenu x={menu.menu.x} y={menu.menu.y} heading={menu.menu.ids.length+' selected'} label="Grammar actions" onClose={menu.close} actions={[
      {label:'Edit grammar',icon:Pencil,disabled:locked||menu.menu.ids.length!==1,onSelect:()=>{const entry=entries.find(e=>e.id===menu.menu?.entryId);if(entry)openEdit(entry)}},
      {label:'Organize selected',icon:FolderInput,disabled:locked,onSelect:()=>openOrganize(menu.menu!.ids)},
      {label:'Select all displayed',icon:CheckSquare,onSelect:selection.selectAllVisible,divider:true,shortcut:'Ctrl+A',matchesShortcut:e=>(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'},
      {label:'Clear selection',icon:X,onSelect:selection.clearSelection,shortcut:'Esc'},
      {label:'Delete selected',icon:Trash2,disabled:locked,danger:true,divider:true,shortcut:'Del',onSelect:()=>setDialog({kind:'delete',ids:menu.menu!.ids}),matchesShortcut:e=>e.key==='Delete'&&!e.repeat}
    ]}/>}
    {dialog?.kind==='import'&&<GrammarImportDialog entries={dialog.snapshot.entries} nodes={[...dialog.snapshot.nodes]} initialFolders={dialog.initialFolders} blocked={locked} onClose={()=>setDialog(null)}
      onImport={async rows=>{await controller.createBatch(dialog.snapshot,rows);selection.clearSelection()}}/>}
    {dialog?.kind==='organize'&&<GrammarOrganizeDialog count={dialog.ids.length} nodes={nodes} initial={dialog.initial} initialMode={dialog.mode} blocked={locked}
       onClose={()=>setDialog(null)} onSave={(destinations,mode)=>organize(dialog.ids,destinations,mode)}/>}
    {(dialog?.kind==='add' ||dialog?.kind==='edit') && <GrammarEntryDialog entry={edit} entries={entries} nodes={nodes} initialFolders={initialFolders} pending={controller.pending} blocked={controller.blocked} onClose={()=>setDialog(null)}
      onSave={async (input,folderIds)=>{const row={id:edit?.id??crypto.randomUUID(),input,folderIds};await (edit?controller.edit(snapshot,row):controller.create(snapshot,row));setDialog(null);selection.clearSelection()}}/>}
    {dialog?.kind==='delete' && <ModalDialog title="Delete grammar?" role="alertdialog" onClose={()=>{if(!deleting)setDialog(null)}} dismissOnEscape={!deleting}
      actions={<><button className="secondary-button" disabled={deleting} onClick={()=>setDialog(null)}>Cancel</button><button className="primary-button app-modal-discard" disabled={locked||deleting} onClick={remove}>Delete permanently</button></>}>
      <p>Permanently delete {dialog.ids.length} grammar {dialog.ids.length===1?'entry':'entries'} and {cards.filter(c=>dialog.ids.includes(c.entryId)).length} flashcards, including their review history and assignments? Shared folders and Vocabulary will remain unchanged.</p>
      <ul>{entries.filter(e=>dialog.ids.includes(e.id)).slice(0,10).map(e=><li key={e.id}><InlineFuriganaText text={e.grammar}/></li>)}</ul>
      {dialog.ids.length>10 && <p>And {dialog.ids.length-10} more.</p>}
      {error && <p role="alert" className="error-notice">{error}</p>}
    </ModalDialog>}
  </section>
}
