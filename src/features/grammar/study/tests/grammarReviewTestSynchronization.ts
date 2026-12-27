/** The UI controller publishes a verified snapshot only after the command and
 * refresh succeed. Wait on that projection before opening an independent
 * multi-transaction snapshot read, which can conflict with an in-flight write. */
export interface MetadataTransitionObservation {
  idle: boolean
  globalDueCount: string | null
  sessionStatus: string
  controls: readonly {label:string;disabled:boolean}[]
}
export function grammarMetadataTransitionSettled(observation:MetadataTransitionObservation, suspended:boolean):boolean{
  const due=suspended?'1':'2'
  const expectedLabels=suspended?['Resume','Suspend']:['Suspend','Suspend']
  const controls=observation.controls
  return observation.idle&&observation.globalDueCount===due&&
    observation.sessionStatus.includes('0 reviewed')&&
    observation.sessionStatus.includes(due+' eligible cards')&&
    controls.length===2&&controls.every(control=>!control.disabled)&&
    expectedLabels.every((label,index)=>controls.map(control=>control.label).sort()[index]===label)
}
