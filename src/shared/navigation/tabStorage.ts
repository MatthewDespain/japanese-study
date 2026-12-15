/** Store a page's selected tab independently of its temporary session state. */
export function readActiveTab<T extends string>(storage: Pick<Storage, 'getItem'>, key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = storage.getItem(key)
    return allowed.find(tab => tab === value) ?? fallback
  } catch { return fallback }
}

export function writeActiveTab<T extends string>(storage: Pick<Storage, 'setItem'>, key: string, tab: T): boolean {
  try { storage.setItem(key, tab); return true } catch { return false }
}
