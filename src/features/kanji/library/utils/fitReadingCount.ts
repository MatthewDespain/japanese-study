/** Fit complete readings, not partial glyphs. Reserve room for the +N control. */
export function fitReadingCount(width:number,readings:readonly number[],toggleWidth:number,gap:number) {
  const total=readings.reduce((sum,n)=>sum+n,0)+Math.max(0,readings.length-1)*gap
  if(total<=width)return readings.length
  let used=toggleWidth,count=0
  for(const reading of readings){
    if(used+gap+reading>width)break
    used+=gap+reading;count++
  }
  return count
}
