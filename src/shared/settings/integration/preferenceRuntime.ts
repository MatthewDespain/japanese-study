import { RepositoryError } from '../../storage/repository/contracts'
import { canonicalJson } from '../../storage/repository/indexeddb/requestDigest'
import type { UserSettings } from '../domain/settingsTypes'
import type { SettingsRepository, SettingsWrite, SettingsDocuments } from '../repository/settingsRepository'
import { normalizeDeviceSettings, normalizeSessionSettings } from '../validation/settingsValidation'
import { record, isIdentifier } from '../validation/valueValidation'
import { applyPreference, preferenceKeyAllowed, readPreference } from './preferenceMapping'
import type { ViewLayers, ViewLayer } from './preferenceMapping'

type Patch={key:string;raw:string}
type Pending<L extends ViewLayer>={patches:Patch[];request?:SettingsWrite<L>}
type Queue={device:Pending<'device'>;session:Pending<'session'>}
const LAYERS=['device','session'] as const
const emptyQueue=():Queue=>({device:{patches:[]},session:{patches:[]}})
const journalKey=(userId:string)=>'japanese-study-pending-preferences-v1:'+userId
type Journal=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const equal=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b)

/** In-flight request is saved before sending it. On reload an identical
 * request is replayed; on an actual conflict it is rebuilt from the latest
 * document with a new operation ID. The journal contains view preferences
 * only and is cleared following successful commits. */
export function createPreferenceRuntime(repo:SettingsRepository,userId:string,user:UserSettings,initial:ViewLayers,journal?:Journal,recoveryEpoch:string|null=null){
  let layers=structuredClone(initial)
  let queue=emptyQueue()
  let problem:string|null=null
  let journalProblem=false
  let invalidJournal:string|null=null
  let timer:ReturnType<typeof setTimeout>|undefined
  let running:Promise<void>|null=null
  const covered:Record<ViewLayer,number>={device:0,session:0}
  const listeners=new Set<()=>void>()
  const notify=()=>listeners.forEach(fn=>fn())
  const fail=(error:unknown)=>{problem=error instanceof Error?error.message:'Could not save preferences';notify()}
  const persistJournal=()=>{
    try{
      if(!journal)return
      if(LAYERS.every(layer=>!queue[layer].patches.length&&!queue[layer].request))journal.removeItem(journalKey(userId))
      else journal.setItem(journalKey(userId),JSON.stringify({version:1,userId,queue,covered,recoveryEpoch}))
      journalProblem=false
    }catch{journalProblem=true;notify()}
  }
  function restore<L extends ViewLayer>(layer:L,raw:unknown){
    const value=record(raw)
    const pending=queue[layer] as Pending<L>
    if(!Array.isArray(value.patches))throw new Error('Invalid pending preference journal')
    pending.patches=value.patches.map(item=>{
      const patch=record(item)
      if(typeof patch.key!=='string'||!preferenceKeyAllowed(patch.key)||typeof patch.raw!=='string')
        throw new Error('Invalid pending preference patch')
      return {key:patch.key,raw:patch.raw}
    })
    if(value.request!==undefined){
      const r=record(value.request),d=record(r.document)
      if(r.userId!==userId||r.layer!==layer||!isIdentifier(r.operationId)||(r.expectedRevision!==null&&!isIdentifier(r.expectedRevision))||
        d.version!==1||d.userId!==userId)throw new Error('Invalid pending preference request')
      const normalized=layer==='device'?normalizeDeviceSettings(d.value):normalizeSessionSettings(d.value)
      if(!equal(normalized,d.value))throw new Error('Invalid pending preference document')
      pending.request={userId,layer,operationId:r.operationId,expectedRevision:r.expectedRevision,document:{version:1,userId,value:normalized} as SettingsDocuments[L]}
    }
  }
  try{
    const raw=journal?.getItem(journalKey(userId))
    if(raw){
      const saved=record(JSON.parse(raw))
      if(saved.version!==1||saved.userId!==userId)throw new Error('Invalid pending preference journal owner')
      if((saved.recoveryEpoch??null)!==recoveryEpoch){journal?.removeItem(journalKey(userId))}
      else{const q=record(saved.queue);restore('device',q.device);restore('session',q.session)}
    }
  }catch(error){queue=emptyQueue();invalidJournal=String(error);fail(error)}
  function updateLayer<L extends ViewLayer>(layer:L,value:ViewLayers[L]){
    layers={...layers,[layer]:value}
  }
  function applyPatches<L extends ViewLayer>(layer:L,base:ViewLayers[L],patches:Patch[]){
    let next={...layers,[layer]:base}
    for(const patch of patches)next={...next,[layer]:applyPreference(next,patch.key,patch.raw)[layer]}
    return next[layer]
  }
  // The queued changes stay visible during recovery. The authoritative
  // document is refreshed after the exact pending operation is settled.
  for(const layer of LAYERS)updateLayer(layer,applyPatches(layer,queue[layer].request?.document.value??layers[layer],queue[layer].patches))
  async function drainLayer<L extends ViewLayer>(layer:L){
    const pending=queue[layer] as Pending<L>
    let conflicts=0
    while(pending.request||pending.patches.length){
      if(!pending.request){
        const current=await repo.read(userId,layer)
        if(!current.document)throw new RepositoryError('corrupt','Missing migrated preference document')
        // Capture all patches currently queued without losing events that
        // arrive while the repository read or commit is in flight.
        const patches=pending.patches.slice()
        const next=applyPatches(layer,current.document.value,patches)
        if(equal(next,current.document.value)){
          pending.patches.splice(0,patches.length)
          updateLayer(layer,applyPatches(layer,current.document.value,pending.patches))
          persistJournal();continue
        }
        // Keep captured patches until commit succeeds. Persist exact request
        // and its covered patch count before sending.
        pending.request={userId,layer,expectedRevision:current.revision,operationId:crypto.randomUUID(),document:{version:1,userId,value:next} as SettingsDocuments[L]}
        // Operations are never coalesced across an in-flight boundary.
        covered[layer]=patches.length
        persistJournal()
      }
      let replayed:boolean
      try{
        replayed=(await repo.commit(pending.request)).replayed
      }catch(error){
        if(error instanceof RepositoryError&&error.code==='conflict'&&++conflicts<=5){
          pending.request=undefined;covered[layer]=0;persistJournal();continue
        }
        throw error
      }
      const committed=replayed?(await repo.read(userId,layer)).document?.value:pending.request.document.value
      if(!committed)throw new RepositoryError('corrupt','Missing preference document after replay')
      pending.patches.splice(0,covered[layer])
      pending.request=undefined;covered[layer]=0
      updateLayer(layer,applyPatches(layer,committed,pending.patches))
      persistJournal()
      conflicts=0
    }
  }
  // Validate saved request coverage before replay.
  try{
    const raw=journal?.getItem(journalKey(userId))
    const counts=record(record(raw?JSON.parse(raw):null).covered)
    for(const layer of LAYERS){
      if(!queue[layer].request)continue
      const count=counts[layer]
      if(typeof count!=='number'||!Number.isSafeInteger(count)||count<1||count>queue[layer].patches.length)
        throw new Error('Invalid pending preference coverage')
      covered[layer]=count
    }
  }catch(error){queue=emptyQueue();layers=structuredClone(initial);invalidJournal=String(error);fail(error)}
  // Use a single drain for both layers, so a compound folder-pane change
  // cannot be acknowledged before both affected documents settle.
  function flush():Promise<void>{
    if(timer!==undefined){clearTimeout(timer);timer=undefined}
    if(running)return running
    running=(async()=>{
      try{
        do{for(const layer of LAYERS)await drainLayer(layer)}while(LAYERS.some(layer=>queue[layer].patches.length||queue[layer].request))
        problem=null;notify()
      }catch(error){fail(error)}
    })().finally(()=>{running=null;if(!problem&&LAYERS.some(layer=>queue[layer].patches.length))schedule()})
    return running
  }
  function schedule(){if(timer!==undefined)clearTimeout(timer);timer=setTimeout(()=>{timer=undefined;void flush()},100)}
  function setItem(key:string,raw:string){
    if(!preferenceKeyAllowed(key))throw new Error('Unsupported preference key')
    const next=applyPreference(layers,key,raw)
    let changed=false
    for(const layer of LAYERS){
      if(equal(next[layer],layers[layer]))continue
      const pending=queue[layer]
      const start=covered[layer]
      // Last value for an individual control wins in the unsent batch.
      pending.patches=pending.patches.filter((patch,index)=>index<start||patch.key!==key)
      pending.patches.push({key,raw})
      changed=true
    }
    if(!changed)return
    layers=next;persistJournal();schedule()
  }
  return {
    setUserSettings:(value:UserSettings)=>{user=structuredClone(value)},
    getItem:(key:string)=>readPreference(layers,user,key),
    setItem,flush,
    getError:()=>problem??invalidJournal??(journalProblem?'Could not record pending preferences for reload recovery':null),
    subscribe:(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}},
    snapshot:()=>structuredClone(layers),
  }
}
export type PreferenceRuntime=ReturnType<typeof createPreferenceRuntime>
