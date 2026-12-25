import { useRef, useState } from 'react'
import { Plus, Trash2, Bold, Italic, List } from 'lucide-react'
import ModalDialog from '../../../../shared/components/ModalDialog'
import FolderPicker from '../../../../shared/folders/components/FolderPicker'
import { allowsExplicitMembership } from '../../../../shared/folders/repository/sharedFolderDomain'
import { CUSTOM_CONTENT_FOLDER_ID } from '../../../../shared/folders/types'
import type { FolderNode } from '../../../../shared/folders/types'
import { FORMATION_CATEGORIES } from '../../data/formationCategories'
import { JLPT_LEVELS } from '../../data/jlptLevels'
import { validateGrammarInput } from '../../domain/grammarValidation'
import type { GrammarEntry, GrammarInput, GrammarFormation, GrammarExample, JLPTLevel, FormationCategory } from '../../types/grammar'
import GrammarExplanation from './GrammarExplanation'

const formation = (): GrammarFormation => ({id:crypto.randomUUID(),category:'verb',rule:''})
const example = (): GrammarExample => ({id:crypto.randomUUID(),japanese:'',english:''})
export default function GrammarEntryDialog({ entry, entries, nodes, initialFolders, pending, blocked, onSave, onClose }: {
  entry?: GrammarEntry; entries: readonly GrammarEntry[]; nodes: FolderNode[]; initialFolders: readonly string[];
  pending: boolean; blocked: boolean; onSave: (input: GrammarInput, folders: readonly string[]) => Promise<void>; onClose: () => void
}) {
  const [draft,setDraft] = useState<GrammarInput>(() => entry ? {
    grammar:entry.grammar,meaning:entry.meaning,formations:structuredClone(entry.formations),examples:structuredClone(entry.examples),
    japaneseAnswer:entry.japaneseAnswer,jlpt:entry.jlpt,explanation:entry.explanation
  } : {grammar:'',meaning:'',formations:[formation()],examples:[]})
  const [folders,setFolders] = useState(() => initialFolders.filter(id => id !== CUSTOM_CONTENT_FOLDER_ID))
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  const explanationRef = useRef<HTMLTextAreaElement>(null)
  const locked = pending || blocked || saving
  function update<K extends keyof GrammarInput>(key:K,value:GrammarInput[K]) {setDraft(old => ({...old,[key]:value}))}
  function editRule(id:string, patch:Partial<GrammarFormation>) {
    update('formations',draft.formations.map(f => f.id === id ? {...f,...patch} : f))
  }
  function editExample(id:string, patch:Partial<GrammarExample>) {
    update('examples',draft.examples.map(e => e.id === id ? {...e,...patch} : e))
  }
  function format(marker:string) {
    const el = explanationRef.current
    if (!el) return
    const value = el.value, start = el.selectionStart, end = el.selectionEnd
    const selected = value.slice(start,end)
    const replacement = marker === '- ' ? selected.split('\n').map(v=>'- '+v).join('\n') : marker+selected+marker
    update('explanation',value.slice(0,start)+replacement+value.slice(end))
    requestAnimationFrame(() => {el.focus(); el.setSelectionRange(start+marker.length,start+replacement.length-(marker === '- ' ? 0 : marker.length))})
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
  return <ModalDialog title={entry ? 'Edit Grammar' : 'Add Grammar'} onClose={close} dismissOnEscape={!pending && !saving}
    actions={<><button type="button" className="secondary-button" onClick={close} disabled={pending || saving}>Cancel</button><button type="button" className="primary-button" onClick={save} disabled={locked}>{saving ? 'Saving…' : 'Save grammar'}</button></>}>
    {error && <div className="error-notice grammar-form-error" role="alert">{error}</div>}
    <fieldset className="grammar-form" disabled={locked}>
      <label className="form-field"><span>Grammar *</span><input lang="ja" value={draft.grammar} onChange={e=>update('grammar',e.target.value)} /></label>
      <label className="form-field"><span>Meaning *</span><textarea rows={2} value={draft.meaning} onChange={e=>update('meaning',e.target.value)} /></label>
      <p className="form-hint">Optional furigana: 余韻[よ][いん] or 今日[きょう].</p>
      <label className="form-field"><span>JLPT level</span><select value={draft.jlpt ?? ''} onChange={e=>update('jlpt',e.target.value as JLPTLevel || undefined)}><option value="">Unspecified</option>{JLPT_LEVELS.map(l=><option key={l}>{l}</option>)}</select></label>
      <label className="form-field"><span>Japanese recall answer (optional)</span><input lang="ja" value={draft.japaneseAnswer ?? ''} onChange={e=>update('japaneseAnswer',e.target.value)} placeholder="Defaults to the grammar name" /></label>
      <section className="grammar-form-section"><h3>Formation *</h3>
        {draft.formations.map((f,i)=><div className="grammar-rule-editor" key={f.id}>
          <div className="grammar-rule-heading"><label className="form-field"><span>Category {i+1}</span><select value={f.category} onChange={e=>editRule(f.id,{category:e.target.value as FormationCategory,customCategory:undefined})}>{FORMATION_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          <button type="button" className="icon-button" aria-label={'Remove formation '+(i+1)} disabled={draft.formations.length===1} onClick={()=>update('formations',draft.formations.filter(r=>r.id!==f.id))}><Trash2 size={17}/></button></div>
          {f.category==='custom' && <label className="form-field"><span>Custom category *</span><input value={f.customCategory ?? ''} onChange={e=>editRule(f.id,{customCategory:e.target.value})}/></label>}
          <label className="form-field"><span>Formation rule *</span><textarea value={f.rule} onChange={e=>editRule(f.id,{rule:e.target.value})} rows={2}/></label>
        </div>)}
        <button type="button" className="secondary-button" onClick={()=>update('formations',[...draft.formations,formation()])}><Plus size={16}/> Add rule</button>
      </section>
      <section className="grammar-form-section"><h3>Explanation</h3>
        <div className="grammar-format-toolbar" aria-label="Explanation formatting">
          <button type="button" className="secondary-button" aria-label="Bold" onClick={()=>format('**')}><Bold size={16}/></button>
          <button type="button" className="secondary-button" aria-label="Italic" onClick={()=>format('*')}><Italic size={16}/></button>
          <button type="button" className="secondary-button" aria-label="Bullet list" onClick={()=>format('- ')}><List size={16}/></button>
        </div>
        <label className="form-field"><span>Explanation and usage</span><textarea ref={explanationRef} rows={5} value={draft.explanation ?? ''} onChange={e=>update('explanation',e.target.value)} /></label>
        {draft.explanation && <div className="grammar-preview"><small>Preview</small><GrammarExplanation text={draft.explanation}/></div>}
      </section>
      <section className="grammar-form-section"><h3>Example sentences</h3>
        {draft.examples.map((e,i)=><div className="grammar-rule-editor" key={e.id}>
          <div className="grammar-rule-heading"><strong>Example {i+1}</strong><button type="button" className="icon-button" aria-label={'Remove example '+(i+1)} onClick={()=>update('examples',draft.examples.filter(r=>r.id!==e.id))}><Trash2 size={17}/></button></div>
          <label className="form-field"><span>Japanese *</span><textarea lang="ja" value={e.japanese} onChange={v=>editExample(e.id,{japanese:v.target.value})}/></label>
          <label className="form-field"><span>English</span><textarea value={e.english ?? ''} onChange={v=>editExample(e.id,{english:v.target.value})}/></label>
        </div>)}
        <button type="button" className="secondary-button" onClick={()=>update('examples',[...draft.examples,example()])}><Plus size={16}/> Add example</button>
      </section>
      <section className="grammar-form-section"><h3>Folder assignments</h3>
        <FolderPicker nodes={nodes} label="Grammar folder assignments" assignment={{selectedIds:folders,getSelectionKind:n=>allowsExplicitMembership('grammar',n)?'multiple':null,defaultFolderId:CUSTOM_CONTENT_FOLDER_ID}} onSelect={id=>setFolders(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}/>
        <p className="form-hint">Without an explicit assignment, this entry appears in Custom Content.</p>
      </section>
    </fieldset>
  </ModalDialog>
}
