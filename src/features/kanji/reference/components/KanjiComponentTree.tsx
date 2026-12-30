import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink } from 'lucide-react'
import type { KanjiDiagram } from '../kanjiReferenceTypes'
import { normalizeKanjiComponents } from '../normalizeKanjiComponents'
import type { NormalizedKanjiComponent } from '../normalizeKanjiComponents'
import KanjiStrokeDiagram from './KanjiStrokeDiagram'

export interface ComponentNavigation {
  canNavigate:(character:string)=>boolean
  navigate:(character:string)=>void
}
function ComponentNode({component,diagram,navigation}:{component:NormalizedKanjiComponent;diagram:KanjiDiagram;navigation?:ComponentNavigation}){
  const [open,setOpen]=useState(false)
  const label=component.element??'unnamed stroke group'
  const character=component.element
  const linked=!!character&&!!navigation?.canNavigate(character)
  const hasChildren=component.children.length>0
  return <li className="kanji-component-node" data-expanded={open&&hasChildren?true:undefined}>
    <div className="kanji-component-row">
      {hasChildren?<button type="button" className="icon-button kanji-component-expand" aria-label={(open?'Collapse ':'Expand ')+label+' components'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</button>:<span className="kanji-component-indent"/>}
      <KanjiStrokeDiagram diagram={diagram} animate={false} highlighted={component.strokes}/>
      <div className="kanji-component-label">
        {linked?<button type="button" className="kanji-component-link" aria-label={'Open '+label+' in library'} onClick={()=>navigation?.navigate(character!)}><strong lang="ja">{label}</strong><ExternalLink size={13}/></button>:
          character&&hasChildren?<button type="button" className="kanji-component-link" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><strong lang={character?'ja':undefined}>{label}</strong></button>:character?<strong lang="ja">{label}</strong>:null}
        <span>{component.strokes.length} {component.strokes.length===1?'stroke':'strokes'}{component.original&&component.original!==character?' · Form of '+component.original:''}</span>
      </div>
    </div>
    {open&&hasChildren&&<ComponentList components={component.children} diagram={diagram} navigation={navigation}/>}
  </li>
}
function ComponentList({components,diagram,navigation}:{components:readonly NormalizedKanjiComponent[];diagram:KanjiDiagram;navigation?:ComponentNavigation}){
  return <ul className="kanji-component-tree">{components.map((component,i)=><ComponentNode key={i} component={component} diagram={diagram} navigation={navigation}/>)}</ul>
}
export default function KanjiComponentTree({diagram,navigation}:{diagram:KanjiDiagram;navigation?:ComponentNavigation}){
  const components=useMemo(()=>diagram.components===undefined?undefined:normalizeKanjiComponents(diagram.character,diagram.components),[diagram])
  if(!components)return <p className="kanji-reference-status">Rebuild reference assets to display component decomposition.</p>
  if(!components.length)return <p className="kanji-reference-status">No smaller components.</p>
  return <ComponentList components={components} diagram={diagram} navigation={navigation}/>
}
