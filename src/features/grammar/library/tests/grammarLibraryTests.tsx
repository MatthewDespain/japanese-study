import { renderToStaticMarkup } from 'react-dom/server'
import { useState } from 'react'
import LibraryTable from '../../../../shared/library/components/LibraryTable'
import { useRowSelection } from '../../../../shared/library/useRowSelection'
import type { GrammarEntry } from '../../types/grammar'
import { getGrammarLibraryEntries, formationLabel } from '../utils/grammarLibraryView'
import GrammarEntryDetails from '../components/GrammarEntryDetails'
import GrammarExplanation from '../components/GrammarExplanation'

export function runGrammarLibraryTests() {
  let passed=0,failed=0
  const check=(name:string,ok:boolean)=>{if(ok)passed++;else{failed++;console.error(name)}}
  const make=(id:string,grammar:string,meaning:string,jlpt?:GrammarEntry['jlpt']):GrammarEntry=>({
    id,grammar,meaning,jlpt,createdAt:1,updatedAt:1,formations:[{id:'r',category:'verb',rule:'Plain form'}],
    examples:[{id:'ex',japanese:'今日[きょう]',english:'ExampleOnly'}],explanation:'**ExplanationOnly**'
  })
  const rows=[make('a','間[あいだ]に','During','N4'),make('b','〜ながら','While','N3'),make('c','〜です','Be','N5'),make('d','〜か','Question')]
  const folders=new Map([['a',['f1','f2']],['b',['f2']],['c',['f1']],['d',['root:custom']]])
  const view=(q='',selected=['f1','f2','root:custom'],levels:Parameters<typeof getGrammarLibraryEntries>[4]=[],sort:Parameters<typeof getGrammarLibraryEntries>[5]={field:'position',direction:'asc'})=>getGrammarLibraryEntries(rows,folders,selected,q,levels,sort).map(e=>e.id).join(',')
  check('All selected folders deduplicate membership',view()==='a,b,c,d')
  check('Folder filter includes selected entries only',view('', ['f1'])==='a,c')
  check('Empty folder selection returns nothing',view('',[])==='')
  check('Custom Content fallback participates',view('', ['root:custom'])==='d')
  check('Plain Japanese search strips ruby annotations',view('間に')==='a')
  check('Kana reading matches annotated grammar',view('あいだに')==='a')
  check('Romaji reading matches annotated grammar',view('aidani')==='a')
  check('English meaning matches case insensitive',view('DURING')==='a')
  check('Formation text is searchable',view('plain form')==='a,b,c,d')
  check('Explanation not searchable',view('ExplanationOnly')==='')
  check('Examples not searchable',view('ExampleOnly')==='')
  check('JLPT metadata not searchable',view('N4')==='')
  check('JLPT multiple selection',view('',undefined,['N4','N5'])==='a,c')
  check('Unspecified level independently filterable',view('',undefined,['unspecified'])==='d')
  check('Search and folder and level intersect',view('During',['f2'],['N4'])==='a')
  check('Ascending JLPT order, unspecified last',view('',undefined,[],{field:'jlpt',direction:'asc'})==='c,a,b,d')
  check('Descending JLPT order, unspecified last',view('',undefined,[],{field:'jlpt',direction:'desc'})==='b,a,c,d')
  check('Position descending reverses original order',view('',undefined,[],{field:'position',direction:'desc'})==='d,c,b,a')
  check('Sorting preserves input order',rows.map(e=>e.id).join(',')==='a,b,c,d')
  check('Custom formation category displayed',formationLabel({id:'r',category:'custom',customCategory:'Special',rule:'Rule'})==='Special')
  check('Exception formation category displayed',formationLabel({id:'r',category:'exceptions',rule:'Rule'})==='Exceptions')
  const detail=renderToStaticMarkup(<GrammarEntryDetails entry={rows[0]} onEdit={()=>{}}/>)
  check('Expanded detail includes formation/explanation/example/JLPT', ['Plain form','ExplanationOnly','ExampleOnly','N4'].every(v=>detail.includes(v)))
  check('Example contains ruby markup',detail.includes('<ruby')&&detail.includes('<rt>きょう</rt>'))
  const explanation=renderToStaticMarkup(<GrammarExplanation text={'**Bold**\n*Italic*\n- 今日[きょう]\n- Second\n\n1. Number\n2. Two\n<script>alert(1)</script>'}/>)
  check('Bold and italic markup',explanation.includes('<strong>')&&explanation.includes('<em>'))
  check('Bullet and ordered list markup',explanation.includes('<ul>')&&explanation.includes('<ol>'))
  check('Inline ruby in explanation',explanation.includes('<rt>きょう</rt>'))
  check('HTML is escaped',!explanation.includes('<script>')&&explanation.includes('&lt;script&gt;'))
  function Table() {
    const selection=useRowSelection({allIds:rows.map(r=>r.id),visibleIds:rows.map(r=>r.id)})
    const [expanded]=useState('a')
    return <LibraryTable entries={rows} columns={[{id:'grammar',label:'Grammar',render:e=>e.grammar}]} sort={{field:'grammar',direction:'asc'}} onSort={()=>{}} label="Grammar" selection={selection} getEntryId={e=>e.id} getRowLabel={e=>e.grammar}
      renderExpandedRow={e=>e.id===expanded?<div>Detail</div>:null} getExpandedRowId={e=>'details-'+e.id}/>
  }
  const table=renderToStaticMarkup(<Table/>)
  check('Expansion is a separate full-width row',table.includes('class="library-expanded-row" id="details-a"')&&table.includes('colSpan="1"'))
  check('Expanded row does not enter keyboard selection target set',(table.match(/data-entry-id=/g)||[]).length===4)
  check('Only requested row expanded',(table.match(/library-expanded-row/g)||[]).length===1)
  return {passed,failed}
}
