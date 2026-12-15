import type { Sm2Configuration } from '../../configuration'

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
export function roundDays(value: number, config: Sm2Configuration): number {
  return clamp(Math.round(value), config.minimumDays, config.maximumDays)
}

/** Stable uniform variate, independent of rendering and rating order. */
export function seededFraction(seed: string): number {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619)
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x7feb352d)
  hash ^= hash >>> 15
  hash = Math.imul(hash, 0x846ca68b)
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296
}

/** Anki-inspired cumulative fuzz bands; custom bounds preserve Hard reduction. */
export function fuzzDays(base: number, min: number, max: number, seed: string, enabled: boolean): number {
  const center = clamp(base, min, max)
  if (!enabled || center < 2.5 || min === max) return clamp(Math.round(center), min, max)
  const delta = 1 + 0.15 * Math.max(0, Math.min(center, 7) - 2.5)
    + 0.10 * Math.max(0, Math.min(center, 20) - 7)
    + 0.05 * Math.max(0, center - 20)
  const low = clamp(Math.round(center - delta), min, max)
  const high = clamp(Math.round(center + delta), low, max)
  return low + Math.floor(seededFraction(seed) * (high - low + 1))
}

export function reviewIntervals(interval: number, ease: number, overdue: number, seed: string, c: Sm2Configuration) {
  const previous = roundDays(interval, c)
  const delay = c.overdueCompensation ? Math.max(0, overdue) : 0
  const hardMax = Math.max(c.minimumDays, Math.min(c.maximumDays, previous - 1))
  const hard = fuzzDays(interval * c.hardMultiplier * c.intervalModifier, c.minimumDays, hardMax, seed + ':hard', c.fuzz)
  const goodMin = Math.min(c.maximumDays, Math.max(previous + 1, hard + 1))
  const good = fuzzDays((interval + delay / 2) * ease * c.intervalModifier, goodMin, c.maximumDays, seed + ':good', c.fuzz)
  const easyMin = Math.min(c.maximumDays, good + 1)
  const easy = fuzzDays((interval + delay) * ease * c.easyBonus * c.intervalModifier, easyMin, c.maximumDays, seed + ':easy', c.fuzz)
  return { hard, good, easy }
}
