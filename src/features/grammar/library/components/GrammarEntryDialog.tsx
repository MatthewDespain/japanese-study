import { useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Plus, Trash2, Bold, Italic, List, ListOrdered } from 'lucide-react'
import ModalDialog from '../../../../shared/components/ModalDialog'
import GrammarFolderAssignment from './GrammarFolderAssignment'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import { FORMATION_CATEGORIES } from '../../data/formationCategories'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import { validateGrammarInput } from '../../domain/grammarValidation'
import { formatGrammarDescription } from '../utils/grammarDescriptionFormatting'
import type { DescriptionFormat } from '../utils/grammarDescriptionFormatting'
import type { GrammarEntry, GrammarInput, GrammarFormation, GrammarExample, FormationCategory } from '../../types/grammar'

const formation = (): GrammarFormation => ({id:crypto.randomUUID(),category:'verb',rule:''})
const example = (): GrammarExample => ({id:crypto.randomUUID(),japanese:'',english:''})
function useAutoSizeTextarea(ref: RefObject<HTMLTextAreaElement | null>, value: string, extraLines: number) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let width = el.clientWidth
    const resize = () => {
      el.style.height = 'auto'
      const style = getComputedStyle(el)
      el.style.height = (el.scrollHeight + extraLines * parseFloat(style.lineHeight) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)) + 'px'
    }
    resize()
    const observer = new ResizeObserver(() => {
      if (width !== el.clientWidth) { width = el.clientWidth; resize() }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [value, ref, extraLines])
}

function DetailTextarea({value, onChange, lang, placeholder}: {value:string; onChange:(value:string)=>void; lang?:string; placeholder?:string}) {
  const ref=useRef<HTMLTextAreaElement>(null)
  useAutoSizeTextarea(ref,value,0)
  return <textarea className="grammar-detail-input" ref={ref} rows={1} lang={lang} placeholder={placeholder} value={value} onChange={event=>onChange(event.target.value)}/>
}

export default function GrammarEntryDialog({ entry, entries, nodes, initialFolders, pending, blocked, onSave, onClose }: {
  entry?: GrammarEntry; entries: readonly GrammarEntry[]; nodes: FolderNode[]; initialFolders: readonly string[];
  pending: boolean; blocked: boolean; onSave: (input: GrammarInput, folders: readonly string[]) => Promise<void>; onClose: () => void
}) {
  const [draft,setDraft] = useState<GrammarInput>(() => entry ? {
    grammar:entry.grammar,meaning:entry.meaning,formations:structuredClone(entry.formations),examples:structuredClone(entry.examples),
    jlpt:entry.jlpt,explanation:entry.explanation
  } : {grammar:'',meaning:'',formations:[],examples:[]})
  const [folders,setFolders] = useState(() => initialFolders.filter(id => id !== CUSTOM_CONTENT_FOLDER_ID))
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  const explanationRef = useRef<HTMLTextAreaElement>(null)
  useAutoSizeTextarea(explanationRef, draft.explanation ?? '', 1)
  const locked = pending || blocked || saving
  function update<K extends keyof GrammarInput>(key:K,value:GrammarInput[K]) {setDraft(old => ({...old,[key]:value}))}
  function editRule(id:string, patch:Partial<GrammarFormation>) {
    update('formations',draft.formations.map(f => f.id === id ? {...f,...patch} : f))
  }
  function editExample(id:string, patch:Partial<GrammarExample>) {
    update('examples',draft.examples.map(e => e.id === id ? {...e,...patch} : e))
  }
  function format(style: DescriptionFormat) {
    const el = explanationRef.current
    if (!el) return
    const result = formatGrammarDescription(el.value,el.selectionStart,el.selectionEnd,style)
    update('explanation',result.value)
    requestAnimationFrame(() => {el.focus(); el.setSelectionRange(result.start,result.end)})
  }
  async function save() {
    if (locked) return
    const result = validateGrammarInput(draft,entries,entry?.id)
    if (!result.ok) {setError(result.issues.map(i => i.path+': '+i.message).join('\n')); return}
    setError(''); setSaving(true)
    try {await onSave(result.value,folders)}
    catch (e) {setError(e instanceof Error ? e.message : String(e));setSaving(false)}
  }
  function close() {if(!pending && !saving) onClose()}
  return <ModalDialog title={entry ? 'Edit grammar' : 'Add grammar'} onClose={close} dismissOnEscape={!pending && !saving}
    entryForm={{onSubmit:()=>void save(),footerNote:entry ? 'Existing flashcard progress and review history will be preserved.' : 'Two flashcards will be generated automatically.'}}
    actions={<><button type="button" className="secondary-button" onClick={close} disabled={pending || saving}>Cancel</button><button type="submit" className="primary-button" disabled={locked}>{saving ? 'Saving…' : entry ? 'Save changes' : 'Add grammar'}</button></>}>
    {error && <div className="error-notice vocab-form-error grammar-form-error" role="alert">{error}</div>}
    <div className="vocab-form-grid grammar-form">
      <fieldset className="vocab-entry-details grammar-form-fields" disabled={locked}>
        <div className="vocab-entry-heading">
          <div className="vocabulary-assignment-header"><span className="vocabulary-assignment-title" role="heading" aria-level={3}>Grammar details</span></div>
          <small className="folder-dialog-hint">Enter the grammar point and English meaning.</small>
        </div>
        <div className="vocab-entry-fields">
      <label className="form-field"><span>Grammar *</span><input type="text" className="grammar-one-line" lang="ja" placeholder="〜ながら" value={draft.grammar} onChange={e=>update('grammar',e.target.value)} /></label>
      <label className="form-field"><span>English meaning *</span><textarea className="grammar-one-line" rows={1} placeholder="While doing" value={draft.meaning} onChange={e=>update('meaning',e.target.value)} /></label>
      <section className="grammar-form-section"><h3>Formation</h3>
        {draft.formations.map((f,i)=><div className="grammar-rule-editor" key={f.id}>
          <div className="grammar-rule-heading"><strong className="grammar-editor-title">Rule {i+1}</strong>
          <button type="button" className="icon-button" aria-label={'Remove formation '+(i+1)} onClick={()=>update('formations',draft.formations.filter(r=>r.id!==f.id))}><Trash2 size={17}/></button></div>
          <label className="form-field"><span>Category</span><select className="grammar-detail-input" value={f.category} onChange={e=>editRule(f.id,{category:e.target.value as FormationCategory,customCategory:undefined})}>{FORMATION_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          {f.category==='custom' && <label className="form-field"><span>Custom category *</span><input className="grammar-detail-input" value={f.customCategory ?? ''} onChange={e=>editRule(f.id,{customCategory:e.target.value})}/></label>}
          <label className="form-field"><span>Formation rule *</span><DetailTextarea placeholder="Verb stem + ながら" value={f.rule} onChange={value=>editRule(f.id,{rule:value})}/></label>
        </div>)}
        <button type="button" className="secondary-button" onClick={()=>update('formations',[...draft.formations,formation()])}><Plus size={16}/> Add rule</button>
      </section>
      <section className="grammar-form-section">
        <div className="grammar-description-heading"><h3 id="grammar-description-label">Description</h3>
        <div className="grammar-format-toolbar" aria-label="Description formatting" role="group">
          <button type="button" className="secondary-button" aria-label="Bold" onClick={()=>format('bold')}><Bold size={13}/></button>
          <button type="button" className="secondary-button" aria-label="Italic" onClick={()=>format('italic')}><Italic size={13}/></button>
          <button type="button" className="secondary-button" aria-label="Bullet list" onClick={()=>format('bullet')}><List size={13}/></button>
          <button type="button" className="secondary-button" aria-label="Numbered list" onClick={()=>format('numbered')}><ListOrdered size={13}/></button>
        </div>
        </div>
        <div className="form-field"><textarea id="grammar-description" aria-labelledby="grammar-description-label" className="grammar-auto-explanation" ref={explanationRef} rows={1} value={draft.explanation ?? ''} onChange={e=>update('explanation',e.target.value)} /></div>
      </section>
      <section className="grammar-form-section"><h3>Example sentences</h3>
        {draft.examples.map((e,i)=><div className="grammar-rule-editor" key={e.id}>
          <div className="grammar-rule-heading"><strong className="grammar-editor-title">Example {i+1}</strong><button type="button" className="icon-button" aria-label={'Remove example '+(i+1)} onClick={()=>update('examples',draft.examples.filter(r=>r.id!==e.id))}><Trash2 size={17}/></button></div>
          <label className="form-field"><span>Japanese *</span><DetailTextarea lang="ja" value={e.japanese} onChange={value=>editExample(e.id,{japanese:value})}/></label>
          <label className="form-field"><span>English</span><DetailTextarea value={e.english ?? ''} onChange={value=>editExample(e.id,{english:value})}/></label>
        </div>)}
        <button type="button" className="secondary-button" onClick={()=>update('examples',[...draft.examples,example()])}><Plus size={16}/> Add example</button>
      </section>
      <div className="form-field grammar-form-section">
        <span id="grammar-jlpt-label">JLPT level</span>
        <div className="pos-picker-inline grammar-jlpt-options" role="group" aria-labelledby="grammar-jlpt-label">
          {JLPT_LEVELS.map(level=><label key={level} className="pos-picker-option">
            <input type="checkbox" name="grammar-jlpt" value={level} checked={draft.jlpt===level}
              onChange={event=>update('jlpt',event.target.checked?level:undefined)}/>
            <span className={'grammar-jlpt '+level.toLowerCase()}>{level}</span>
          </label>)}
        </div>
      </div>
        </div>
      </fieldset>
      <fieldset className="vocab-folder-assignment-field grammar-form-folders" disabled={locked}>
        <GrammarFolderAssignment nodes={nodes} selectedIds={folders} onChange={setFolders}/>
      </fieldset>
    </div>
  </ModalDialog>
}
