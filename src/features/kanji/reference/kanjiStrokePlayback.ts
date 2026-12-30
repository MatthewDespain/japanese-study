export const STROKE_DURATION_MS = 450
export const STROKE_GAP_MS = 100

export const STROKE_CYCLE_MS=STROKE_DURATION_MS+STROKE_GAP_MS
export function strokeProgress(elapsed:number,count:number){
  const whole=Math.floor(elapsed/STROKE_CYCLE_MS)
  return Math.min(count,whole+Math.min(1,(elapsed%STROKE_CYCLE_MS)/STROKE_DURATION_MS))
}
