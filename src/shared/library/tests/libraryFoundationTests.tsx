import { renderToStaticMarkup } from 'react-dom/server'
import BulkDeleteDialog from '../components/BulkDeleteDialog'
import StudyPageHeader from '../../navigation/StudyPageHeader'
import StudyPageTabs from '../../navigation/StudyPageTabs'
import LibraryLayout from '../components/LibraryLayout'
import LibraryRowHeight from '../components/LibraryRowHeight'
import { DEFAULT_LIBRARY_ROW_HEIGHT, libraryRowMetrics } from '../rowDensity'
import LibraryPagination from '../components/LibraryPagination'
import LibraryResults from '../components/LibraryResults'
import LibraryTable from '../components/LibraryTable'
import type { LibraryColumn } from '../components/LibraryTable'
import LibraryToolbar from '../components/LibraryToolbar'
import { getLibraryPage, parsePageNumber } from '../pagination'
import { addSweptRows, emptyRowSelection, getValidSelection, selectAllVisibleRows, selectLibraryRow } from '../rowSelection'
import { filterLibraryEntries, getLibraryAriaSort, nextLibrarySort, sortLibraryEntries } from '../view'
import type { LibraryRowSelection } from '../useRowSelection'

export function runLibraryFoundationTests() {
  let passed = 0
  let failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++
    else {
      failed++
      console.error(label)
    }
  }

  const entries = [
    { key: 'a', expression: 'Question', level: 4 },
    { key: 'b', expression: 'Comparison', level: 5 },
    { key: 'c', expression: 'Permission', level: 4 },
    { key: 'd', expression: 'Concession', level: 1 }
  ]
  type Entry = typeof entries[number]
  type Field = 'level' | 'expression'
  const matchExpression = (entry: Entry, query: string) => entry.expression.toLowerCase().includes(query)
  const compareLevel = (first: Entry, second: Entry) => second.level - first.level
  const ids = (items: readonly Entry[]) => items.map(item => item.key).join()
  const ascending = sortLibraryEntries(entries, 'asc', compareLevel)
  const descending = sortLibraryEntries(entries, 'desc', compareLevel)
  check('A supplied JLPT comparator orders N5 to N1 and preserves ties', ids(ascending) === 'b,a,c,d')
  check('Descending sorting reverses the comparison and preserves ties', ids(descending) === 'd,a,c,b')
  check('Sorting leaves the original order intact', ids(entries) === 'a,b,c,d')
  check('Search uses the library matcher and additional filters',
    ids(filterLibraryEntries(entries, 'ion', matchExpression, entry => entry.level === 4)) === 'a,c')
  check('Empty search still applies the additional filter',
    ids(filterLibraryEntries(entries, '', matchExpression, entry => entry.level === 5)) === 'b')

  const sort = { field: 'level', direction: 'asc' } as const
  check('Clicking the current sort field reverses the direction', nextLibrarySort<Field>(sort, 'level').direction === 'desc')
  check('Switching fields starts in ascending order', nextLibrarySort<Field>({ ...sort, direction: 'desc' }, 'expression').direction === 'asc')
  check('Inactive column uses the accessible none state', getLibraryAriaSort<Field>(sort, 'expression') === 'none')

  const second = getLibraryPage(ascending, 2, 3)
  check('Pagination reports the last partial page', second.pageCount === 2 && second.firstIndex === 3 && ids(second.pageEntries) === 'd')
  check('Pagination clamps the page when filters shrink the result', getLibraryPage(ascending.slice(0, 1), 3, 3).page === 1)
  check('Empty libraries retain a single empty page', getLibraryPage([], 8, 50).pageCount === 1 && getLibraryPage([], 8, 50).pageEntries.length === 0)
  check('Page input accepts complete numeric drafts', parsePageNumber(' 012 ', 50) === 12)
  check('Page input clamps both ends', parsePageNumber('0', 50) === 1 && parsePageNumber('999', 50) === 50)
  check('Page input discards non-integers and non-finite drafts',
    parsePageNumber('2.1', 50) === null && parsePageNumber('', 50) === null && parsePageNumber('9'.repeat(350), 50) === null)

  const valid = new Set(['a', 'b', 'c', 'd', 'e'])
  const page = ['a', 'b', 'c']
  const selected = selectLibraryRow(emptyRowSelection(), valid, page, 'a')
  const range = selectLibraryRow(selected, valid, page, 'c', false, true)
  check('Shift selection includes both endpoints and preserves its anchor', [...range.ids].join() === 'a,b,c' && range.anchor === 'a')
  check('An additive click toggles an already selected entry', [...selectLibraryRow(range, valid, page, 'b', true).ids].join() === 'a,c')
  check('A new visible order prevents ranges using an old anchor',
    [...selectLibraryRow(selected, valid, ['a', 'c', 'b'], 'b', false, true).ids].join() === 'b')
  const bothPages = selectAllVisibleRows(range, valid, ['d', 'e'])
  check('Select all visible preserves selected entries on other pages', [...bothPages.ids].join() === 'a,b,c,d,e')
  check('Entries removed from storage disappear from the effective selection', [...getValidSelection(bothPages.ids, new Set(['c', 'e']))].join() === 'c,e')
  check('Clicking an entry outside the current page does not change selection', selectLibraryRow(range, valid, page, 'd') === range)

  const swept=addSweptRows(bothPages,valid,page,'c','a')
  check('Sweep adds crossed rows and preserves off-page selections',swept.ids.size===5&&swept.ids.has('d')&&swept.anchor==='a')
  const freshSweep=addSweptRows(emptyRowSelection(),valid,page,'c','a')
  check('Fast reverse sweep includes every intermediate row',freshSweep.ids.size===3&&freshSweep.ids.has('b'))
  check('Repeated sweep never toggles selected rows',addSweptRows(freshSweep,valid,page,'a','c').ids.size===3)
  check('Invalid off-page sweep does not change selection',addSweptRows(freshSweep,valid,page,'a','d')===freshSweep)
  const noop = () => {}
  const selection: LibraryRowSelection = {
    selectedIds: new Set(range.ids),
    selectedCount: range.ids.size,
    hiddenSelectedCount: 0,
    isSelected: id => range.ids.has(id),
    selectRow: noop, sweepRows: noop, clearSelection: noop, selectAllVisible: noop
  }
  const columns: LibraryColumn<Entry, Field>[] = [
    { id: 'expression', label: 'Grammar point', render: entry => entry.expression },
    { id: 'level', label: 'JLPT level', render: entry => `N${entry.level}`, compare: compareLevel }
  ]
  const heightControl = renderToStaticMarkup(<LibraryRowHeight value={DEFAULT_LIBRARY_ROW_HEIGHT} onChange={noop}/>)
  check('Shared slider spans 20–100px with 70px default', ['min="20"','max="100"','step="2"','value="70"'].every(v=>heightControl.includes(v)))
  check('Normal density preserves fonts and previous padding calculation', [40,70,100].every(h=>libraryRowMetrics(h).fontScale===1 && libraryRowMetrics(h).padding===Math.round(4+(h-40)/3)))
  check('Compact rows reduce fonts smoothly and use nonnegative padding', libraryRowMetrics(20).padding===3 && libraryRowMetrics(20).fontScale<libraryRowMetrics(30).fontScale && libraryRowMetrics(30).fontScale<1)
  check('Detail spacing only changes between 40 and 100', libraryRowMetrics(20).detailScale===libraryRowMetrics(40).detailScale && libraryRowMetrics(40).detailScale<libraryRowMetrics(70).detailScale && libraryRowMetrics(70).detailScale===1 && libraryRowMetrics(100).detailScale>1)
  check('Detail font size only changes between 20 and 40', libraryRowMetrics(20).detailFontScale===0.8 && libraryRowMetrics(20).detailFontScale<libraryRowMetrics(30).detailFontScale && [40,70,100].every(h=>libraryRowMetrics(h).detailFontScale===1))
  check('Summary font scale reaches 1 continuously at 40', Array.from({length:10},(_,i)=>20+2*i).every(h=>Math.abs(libraryRowMetrics(h+2).fontScale-libraryRowMetrics(h).fontScale-0.04)<1e-9))
  check('Detail spacing and font size are clamped to slider bounds', libraryRowMetrics(-1).detailScale===libraryRowMetrics(20).detailScale && libraryRowMetrics(200).detailFontScale===1)
  check('Row target clamps or defaults invalid inputs', libraryRowMetrics(-1).target===20 && libraryRowMetrics(200).target===100 && libraryRowMetrics(NaN).target===70)
  const compact = renderToStaticMarkup(<LibraryLayout rowHeight={20} folderPane={null}><div>Rows</div></LibraryLayout>)
  check('Compact layout passes all derived values to CSS', ['data-compact-rows=""','--library-row-height:30px','--library-row-padding:3px','--library-row-font-scale:0.6','--library-detail-density:0.85'].every(v=>compact.includes(v)))
  const normal = renderToStaticMarkup(<LibraryLayout rowHeight={70} folderPane={null}><div>Rows</div></LibraryLayout>)
  check('Default layout has no compact styling', !normal.includes('data-compact-rows')&&normal.includes('--library-row-font-scale:1'))
  const markup = renderToStaticMarkup(
    <LibraryLayout folderPane={<aside>Grammar folders</aside>}>
      <LibraryToolbar searchLabel="Search grammar" query="" onQueryChange={noop} selection={{
        state: selection, summary: state => `${state.selectedCount} selected`,
        actions: () => <button type="button">Practice selected</button>
      }} />
      <LibraryTable
        entries={ascending}
        columns={columns}
        sort={sort}
        onSort={noop}
        label="Grammar entries"
        selection={selection}
        getEntryId={entry => entry.key}
        getRowLabel={(entry, checked) => entry.expression + (checked ? ', selected' : '')}
      />
      <LibraryPagination page={1} pageCount={2} pageSize={3} label="Grammar pagination"
        pageSizeLabel="Grammar points per page" onPageChange={noop} onPageSizeChange={noop} />
    </LibraryLayout>
  )
  check('The table renders supplied labels, cell values, and stable entry IDs',
    markup.includes('aria-label="Grammar entries"') && markup.includes('data-entry-id="b"') && markup.includes('>N5</td>'))
  check('Only sortable headers expose accessible sort state',
    markup.includes('<th scope="col">Grammar point</th>') && markup.includes('aria-sort="ascending"'))
  check('The layout and controls use supplied content and labels',
    markup.includes('Grammar folders') && markup.includes('aria-label="Resize folders pane"') &&
    markup.includes('aria-label="Search grammar"') && markup.includes('aria-label="Grammar points per page"'))
  check('The toolbar shows selection-dependent actions when entries are selected',
    markup.includes('3 selected') && markup.includes('Practice selected'))
  const filteredTable=(active:boolean)=>renderToStaticMarkup(<LibraryTable entries={ascending} columns={columns}
    sort={sort} onSort={noop} label="Grammar entries" selection={selection} getEntryId={e=>e.key}
    getRowLabel={e=>e.expression} clearFilters={{column:'level',active,onClear:noop}}/>)
  const filtered=filteredTable(true),unfiltered=filteredTable(false)
  check('Clear Filters is in the column header beside the sortable label', /<th[^>]*aria-sort="ascending"[^>]*>.*?library-column-heading-with-action.*?JLPT level.*?Clear Filters<\/button><\/div><\/th>/.test(filtered))
  check('Inactive header retains its layout wrapper without the clear control',unfiltered.includes('library-column-heading-with-action')&&!unfiltered.includes('Clear Filters'))
  const trailing=renderToStaticMarkup(<LibraryTable entries={ascending} columns={[...columns,{id:'expand',label:'',render:()=>null}]}
    sort={sort} onSort={noop} label="Grammar entries" selection={selection} getEntryId={e=>e.key}
    getRowLabel={e=>e.expression} clearFilters={{column:'expand',active:true,onClear:noop}}/>)
  check('A trailing empty heading can host the right-aligned control without altering other columns', /<th scope="col"><div class="library-column-heading-with-action library-column-action-only"><button[^>]*>Clear Filters<\/button><\/div><\/th>/.test(trailing))
  const results=renderToStaticMarkup(<LibraryResults table={<div>Entries</div>} emptyState={<p>No entries</p>} onClearSelection={noop}
    footer={<><span>Showing 1–3 of 4 words</span><LibraryPagination page={1} pageCount={2} pageSize={3} label="Vocabulary pagination" pageSizeLabel="Words per page" onPageChange={noop} onPageSizeChange={noop}/></>}/>)
  check('Shared results footer includes accessible return-to-top before count and pagination',
    results.includes('aria-label="Back to top of library"')&&results.indexOf('library-back-to-top')<results.indexOf('Showing 1–3 of 4 words')&&results.indexOf('Showing 1–3 of 4 words')<results.indexOf('aria-label="Vocabulary pagination"'))
  const deletion=(busy:boolean,canDelete:boolean)=>renderToStaticMarkup(<BulkDeleteDialog contentName="grammar" countLabel="Grammar entries" singular="entry" plural="entries"
    summary={{entries:21,flashcards:42,memberships:22,reviewRecords:5}} items={Array.from({length:21},(_,i)=>({id:String(i),primary:'Point '+i,secondary:'Meaning '+i}))}
    hidden={1} busy={busy} canDelete={canDelete} onConfirm={noop} onClose={noop}/>)
  const preview=deletion(false,true)
  check('Shared delete dialog provides all four actual summary labels', ['Grammar entries','Flashcards','Folder memberships','Review records'].every(label=>preview.includes(label)))
  check('Shared deletion preview paginates and discloses hidden selections',preview.includes('outside the current view')&&preview.includes('Point 19')&&!preview.includes('Point 20')&&preview.includes('bulk-delete-pagination'))
  check('Shared deletion confirmation is locked during a commit or invalid preview', [deletion(true,true),deletion(false,false)].every(value=>value.includes('class="bulk-delete-confirm" disabled=""')))
  const studyHeader=renderToStaticMarkup(<StudyPageHeader title="Vocabulary" japanese="単語"
    statistics={<div className="compact-stats-grid">Statistics fixture</div>}
    tabs={<StudyPageTabs activeTab="review" onChange={noop} label="Vocabulary sections" disabled/>}/>)
  check('Study header contains title, statistics and tabs in their original order',studyHeader.includes('class="study-page-header"')&&studyHeader.indexOf('>Vocabulary</h1>')<studyHeader.indexOf('Statistics fixture')&&studyHeader.indexOf('Statistics fixture')<studyHeader.indexOf('class="study-page-tabs"'))
  check('Header preserves active selection, pending lock and accessible navigation',studyHeader.includes('aria-keyshortcuts="Control+ArrowLeft Control+ArrowRight"')&&studyHeader.includes('class="study-page-tab active" aria-pressed="true" disabled=""')&&studyHeader.includes('aria-label="Vocabulary sections"'))
  const kanjiHeader=renderToStaticMarkup(<StudyPageHeader title="Kanji" japanese="漢字"/>)
  check('Header supports unimplemented study modules without fake tabs or stats',kanjiHeader.includes('>Kanji</h1>')&&kanjiHeader.includes('漢字')&&!kanjiHeader.includes('study-page-tabs')&&!kanjiHeader.includes('compact-stats-grid'))
  const grammarHeader=renderToStaticMarkup(<StudyPageHeader title="Grammar" japanese="文法"/>)
  check('All module titles are icon-free', [studyHeader,grammarHeader,kanjiHeader].every(markup=>!markup.includes('study-page-module-icon')&&!markup.split('</header>')[0].includes('<svg')))
  check('The same tab navigation has exactly one selected contour target in every format',(['library','practice','review'] as const).every(activeTab=>{
    const rendered=renderToStaticMarkup(<StudyPageTabs activeTab={activeTab} onChange={noop} label="Study sections"/>)
    return (rendered.match(/study-page-tab active/g)||[]).length===1&&(rendered.match(/aria-pressed="true"/g)||[]).length===1
  }))
  return { passed, failed }
}
