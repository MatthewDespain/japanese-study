/** JSON-shaped records only; avoid inherited properties and unvalidated spreads. */
export function isPlainRecord(value:unknown):value is Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
export function record(value: unknown): Record<string, unknown> {
  return isPlainRecord(value) ? Object.fromEntries(Object.entries(value)) : {}
}
export function enumValue<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find(item => item === value) ?? fallback
}
export function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}
export function integer(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback
}
export function nullablePositive(value: unknown, maximum = Number.MAX_SAFE_INTEGER): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= maximum ? value : null
}
export function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() && !Array.from(value).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
}
