/** Persisted ordering positions are unique nonnegative safe integers within
 * one ordered store and scope. Gaps are valid; the position is not an index. */
export interface PositionedRecord { id: string; position: number }

export function orderByPosition<T extends PositionedRecord>(records: readonly T[]): T[] {
  const ids = new Set<string>(), positions = new Set<number>()
  for (const row of records) {
    if (ids.has(row.id) || positions.has(row.position) || !Number.isSafeInteger(row.position) || row.position < 0) {
      throw new Error('Invalid or duplicate stable record position.')
    }
    ids.add(row.id); positions.add(row.position)
  }
  return [...records].sort((a,b)=>a.position-b.position)
}

/** Preserve a maximum number of old positions among the desired sequence.
 * An anchor at index i with position p has slack p-i. Nondecreasing slack
 * guarantees enough integer slots for every intervening row, including new
 * rows. The longest nondecreasing subsequence of eligible anchors is found
 * in O(n log n). Remaining slots are filled with consecutive integers.
 * Bounds also reserve space for the suffix, even at MAX_SAFE_INTEGER.
 * Deletions and ordinary appends therefore keep every feasible survivor. */
export function allocateStablePositions(previous: readonly PositionedRecord[], desiredIds: readonly string[]): number[] {
  orderByPosition(previous)
  if (new Set(desiredIds).size !== desiredIds.length) throw new Error('Duplicate desired record ID.')
  const byId=new Map(previous.map(row=>[row.id,row.position]))
  const maxSlack=Number.MAX_SAFE_INTEGER-Math.max(0,desiredIds.length-1)
  const tails:number[]=[], tailIndices:number[]=[], parents:number[]=Array(desiredIds.length).fill(-1)
  desiredIds.forEach((id,i)=>{
    const position=byId.get(id)
    if(position===undefined)return
    const slack=position-i
    if(slack<0||slack>maxSlack)return
    let lo=0,hi=tails.length
    while(lo<hi){const mid=Math.floor((lo+hi)/2);if(tails[mid]<=slack)lo=mid+1;else hi=mid}
    parents[i]=lo===0?-1:tailIndices[lo-1]
    tails[lo]=slack;tailIndices[lo]=i
  })
  const anchors=new Set<number>()
  for(let i=tailIndices.at(-1)??-1;i>=0;i=parents[i])anchors.add(i)
  let last=-1
  return desiredIds.map((id,i)=>{
    last=anchors.has(i)?byId.get(id)!:last+1
    return last
  })
}
