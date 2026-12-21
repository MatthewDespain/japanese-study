import { canonicalJson, requestDigest } from '../repository/indexeddb/requestDigest'

export interface LegacyRawValue { readonly key: string; readonly raw: string | null }
interface BackupPayload {
  readonly format: 'japanese-study-legacy-backup'
  readonly version: 1
  readonly feature: string
  readonly createdAt: number
  readonly values: readonly LegacyRawValue[]
}
export interface LegacyBackup extends BackupPayload {
  readonly sha256: string
}
type ReadStorage = Pick<Storage, 'getItem'>

function fail(message: string): never { throw new Error(message) }
function readValues(storage: ReadStorage, keys: readonly string[]): LegacyRawValue[] {
  return keys.map(key => ({ key, raw: storage.getItem(key) }))
}

export function assertLegacySnapshotCurrent(storage: ReadStorage, values: readonly LegacyRawValue[]): void {
  if (values.some(({ key, raw }) => storage.getItem(key) !== raw)) fail('Legacy storage changed; close other study tabs and export again.')
}

/** Read-only capture. A double check detects intervening changes, not all
 * possible cross-tab races; final cutover requires a separate writer fence. */
export async function captureLegacyBackup(storage: ReadStorage, feature: string, keys: readonly string[], createdAt = Date.now()): Promise<LegacyBackup> {
  if (!feature.trim() || !keys.length || new Set(keys).size !== keys.length || keys.some(key => !key.trim()) ||
      !Number.isSafeInteger(createdAt) || createdAt < 0) fail('Invalid backup parameters.')
  const values = readValues(storage, keys)
  assertLegacySnapshotCurrent(storage, values)
  const payload: BackupPayload = { format: 'japanese-study-legacy-backup', version: 1, feature, createdAt, values }
  const sha256 = await requestDigest(canonicalJson(payload))
  assertLegacySnapshotCurrent(storage, values)
  return { ...payload, sha256 }
}

/** Check version, exact expected keys and digest before parsing raw values.
 * Digest detects accidental modification; it is not an authentication signature. */
export async function verifyLegacyBackup(input: unknown, feature: string, keys: readonly string[]): Promise<LegacyBackup> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Invalid backup envelope.')
  const b = input as LegacyBackup
  if (Object.keys(b).length !== 6 || b.format !== 'japanese-study-legacy-backup' || b.version !== 1 || b.feature !== feature ||
      !Number.isSafeInteger(b.createdAt) || b.createdAt < 0 || typeof b.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(b.sha256) ||
      !Array.isArray(b.values) || b.values.length !== keys.length ||
      b.values.some((v, i) => !v || typeof v !== 'object' || Object.keys(v).length !== 2 || v.key !== keys[i] || (v.raw !== null && typeof v.raw !== 'string'))) fail('Unsupported or invalid backup envelope.')
  // Detach input before hashing so caller mutation cannot change verified content.
  const payload: BackupPayload = { format: b.format, version: b.version, feature: b.feature, createdAt: b.createdAt,
    values: b.values.map(({ key, raw }) => ({ key, raw })) }
  const sha256 = b.sha256
  if (await requestDigest(canonicalJson(payload)) !== sha256) fail('Backup checksum mismatch.')
  return { ...payload, sha256 }
}
