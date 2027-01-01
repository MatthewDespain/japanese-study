// Playback rate is 60% of the previous 450ms/100ms timing.
export const STROKE_DURATION_MS = 750
export const STROKE_GAP_MS = 167
export const NORMAL_PLAYBACK_SPEED = 1
export const FAST_PLAYBACK_SPEED = 2

export function nextPlaybackSpeed(speed: number): number {
  return speed === NORMAL_PLAYBACK_SPEED ? FAST_PLAYBACK_SPEED : NORMAL_PLAYBACK_SPEED
}

export const STROKE_CYCLE_MS=STROKE_DURATION_MS+STROKE_GAP_MS
export function strokeProgress(elapsed:number,count:number){
  const whole=Math.floor(elapsed/STROKE_CYCLE_MS)
  return Math.min(count,whole+Math.min(1,(elapsed%STROKE_CYCLE_MS)/STROKE_DURATION_MS))
}
