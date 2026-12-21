import { RepositoryError } from '../contracts'

/** Canonical JSON for the trusted serializable mutation contract. Reject unsupported
 * values rather than silently coercing them (NaN -> null, Date -> string, etc.).
 * Object key order is irrelevant; array order is significant. Undefined optional
 * object fields are represented as absent, as in existing JSON persistence. */
export function canonicalJson(value: unknown): string {
  const active = new Set<object>()
  function encode(value: unknown): string {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value)
    if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value)
    if (typeof value !== 'object' || !value || active.has(value)) throw new RepositoryError('invalid-request', 'Commit must contain finite JSON values')
    const proto = Object.getPrototypeOf(value)
    if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) throw new RepositoryError('invalid-request', 'Commit must contain plain objects')
    if (Object.getOwnPropertySymbols(value).length) throw new RepositoryError('invalid-request', 'Symbol keys are not supported')
    active.add(value)
    try {
      if (Array.isArray(value)) {
        const items: string[] = []
        for (let i = 0; i < value.length; i++) {
          if (!Object.hasOwn(value, i)) throw new RepositoryError('invalid-request', 'Sparse arrays are not supported')
          items.push(encode(value[i]))
        }
        if (Object.keys(value).length !== value.length) throw new RepositoryError('invalid-request', 'Array properties are not supported')
        return '[' + items.join(',') + ']'
      }
      const record = value as Record<string, unknown>
      return '{' + Object.keys(record).sort().filter(key => record[key] !== undefined)
        .map(key => JSON.stringify(key) + ':' + encode(record[key])).join(',') + '}'
    } finally { active.delete(value) }
  }
  return encode(value)
}

export async function requestDigest(serialized: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new RepositoryError('unavailable', 'Secure context required for repository digests')
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('')
}
