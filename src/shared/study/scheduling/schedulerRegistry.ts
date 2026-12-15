import { sm2Scheduler } from './algorithms/sm2/sm2Scheduler'

/** Typed registry; add future algorithms with their own state/config adapters. */
export const schedulerRegistry = { sm2: sm2Scheduler } as const
export type SchedulerId = keyof typeof schedulerRegistry
export function getScheduler<T extends SchedulerId>(id: T): typeof schedulerRegistry[T] {
  return schedulerRegistry[id]
}
