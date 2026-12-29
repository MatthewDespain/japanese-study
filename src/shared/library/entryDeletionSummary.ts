export type DeletionPlan={participants:readonly {feature:string;mutations:readonly {kind:string;store:string}[]}[]}
export function summarizeEntryDeletion(plan:DeletionPlan,feature:string) {
  const mutations=plan.participants.find(p=>p.feature===feature)?.mutations
  if(!mutations)return undefined
  const result={entries:0,flashcards:0,memberships:0,reviewRecords:0}
  for(const m of mutations)if(m.kind==='delete'){
    if(m.store==='entries')result.entries++
    if(m.store==='cards')result.flashcards++
    if(m.store==='folderMemberships')result.memberships++
    if(m.store==='reviewHistory')result.reviewRecords++
  }
  return result
}
