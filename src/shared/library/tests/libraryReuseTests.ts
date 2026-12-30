import { getLibraryDragIds } from '../useLibraryEntryDrag'
import { summarizeImportRows, getValidImportInputs } from '../../import/validationSummary'
import type { ValidatedImportRow } from '../../import/types'
import { diffRepositoryRecords } from '../../storage/repository/recordDiff'
import type { RepositoryRecordTables } from '../../storage/repository/recordDiff'
import type { RepositoryRecords, EntryRecord, RepositoryMutation } from '../../storage/repository/contracts'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'

export function runLibraryReuseTests() {
  let passed=0,failed=0
  const check=(label:string,condition:boolean)=>{if(condition)passed++;else{failed++;console.error(label)}}
  const eq=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)

  const selected=new Set(['hidden','one','two'])
  const drag=getLibraryDragIds(selected,'one')
  check('Selected row drags all selected IDs, including off-page IDs',eq(drag,['hidden','one','two']))
  check('Unselected row cannot initiate a folder drag',eq(getLibraryDragIds(selected,'other'),[]))
  check('Unselected row does not mutate existing selection',eq([...selected],['hidden','one','two']))
  selected.clear()
  check('Drag snapshots selection rather than retaining mutable set',eq(drag,['hidden','one','two']))
  check('Empty selection cannot initiate a folder drag',eq(getLibraryDragIds(selected,'one'),[]))

  const rows:ValidatedImportRow<{name:string},'test'>[]=[
    {rowNumber:1,input:{name:'a'},status:'valid',issues:[]},
    {rowNumber:3,input:{name:'b'},status:'duplicate',issues:[{code:'test',severity:'warning',message:'duplicate'}]},
    {rowNumber:5,input:{name:'c'},status:'invalid',issues:[{code:'test',severity:'error',message:'invalid'},{code:'test',severity:'warning',message:'warning'}]},
    {rowNumber:8,input:{name:'d'},status:'valid',issues:[{code:'test',severity:'warning',message:'first'},{code:'test',severity:'warning',message:'second'}]}
  ]
  const frozen=structuredClone(rows)
  const result={rows,summary:summarizeImportRows(rows)}
  check('Summary accounts for all statuses',eq(result.summary,{total:4,valid:2,duplicate:1,invalid:1,warningRows:3}))
  check('Warnings counted by row not by issue',result.summary.warningRows===3)
  check('Empty data yields zero summary',eq(summarizeImportRows([]),{total:0,valid:0,duplicate:0,invalid:0,warningRows:0}))
  check('Import inputs keep source ordering and skip invalid or duplicate rows',eq(getValidImportInputs(result),[{name:'a'},{name:'d'}]))
  check('Summary and extraction do not modify validated source rows',eq(rows,frozen))
  check('Extracted inputs preserve original domain object references',getValidImportInputs(result)[0]===rows[0].input)
  check('No valid rows produces empty input array',getValidImportInputs({rows:rows.slice(1,3),summary:summarizeImportRows(rows.slice(1,3))}).length===0)

  type TestRecords=RepositoryRecords<EntryRecord & {label:string; metadata?:{a:number;b:number}}>
  const empty:RepositoryRecordTables<TestRecords>={entries:[],cards:[],folders:[],folderMemberships:[],reviewHistory:[],dailyUsage:[],settings:[]}
  const before:RepositoryRecordTables<TestRecords>={...empty,
    entries:[{id:'stable',position:17,label:'unchanged',metadata:{a:1,b:2}},{id:'replace',position:4,label:'old'},{id:'delete',position:7,label:'delete'}],
    dailyUsage:[{id:'2026-12-20',newCards:1,reviewCards:2}],
    settings:[{id:'study'}]
  }
  const after:RepositoryRecordTables<TestRecords>={...empty,
    entries:[{id:'insert',position:31,label:'new'},{id:'replace',position:5,label:'old'},{id:'stable',position:17,label:'unchanged',metadata:{b:2,a:1}}],
    dailyUsage:[{id:'2026-12-20',newCards:1,reviewCards:3}],
    settings:[{id:'study'}]
  }
  const original=structuredClone(before)
  const changes=diffRepositoryRecords<TestRecords>(before,after)
  const expected:RepositoryMutation<TestRecords>[]=[
    {store:'entries',kind:'insert',record:after.entries[0]},
    {store:'entries',kind:'replace',record:after.entries[1]},
    {store:'entries',kind:'delete',id:'delete'},
    {store:'dailyUsage',kind:'replace',record:after.dailyUsage[0]}
  ]
  check('Exact diff plans only affected records in stable execution order',eq(changes,expected))
  check('No-op diff produces no mutations',diffRepositoryRecords<TestRecords>(before,before).length===0)
  check('Canonical object key order is not a change',!changes.some(m=>m.kind!=='delete'&&m.record.id==='stable'))
  check('Changed positions remain exact, not normalized',changes[1].kind==='replace'&&changes[1].store==='entries'&&changes[1].record.position===5)
  check('Diff does not mutate source tables',eq(before,original))
  check('Empty to full inserts every record',diffRepositoryRecords<TestRecords>(empty,before).length===5)
  check('Full to empty deletes every record',diffRepositoryRecords<TestRecords>(before,empty).every(m=>m.kind==='delete')&&diffRepositoryRecords<TestRecords>(before,empty).length===5)
  const withUndefined={...before,entries:before.entries.map(e=>({...e,metadata:e.metadata}))}
  check('Absent optional fields and undefined are canonical equivalents',diffRepositoryRecords<TestRecords>(before,withUndefined).length===0)
  check('Sparse logical positions retained in insert record',changes[0].store==='entries'&&changes[0].kind==='insert'&&changes[0].record.position===31)
  return {passed,failed}
}
