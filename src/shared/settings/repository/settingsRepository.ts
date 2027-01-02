import type { RepositoryRevision, RepositoryReceipt } from '../../storage/repository/contracts'
import type { DeviceSettings, SessionSettings, SettingsDocument, UserSettings } from '../domain/settingsTypes'

export interface SettingsLayers {
  user: UserSettings
  device: DeviceSettings
  session: SessionSettings
}
export type SettingsLayer = keyof SettingsLayers
export type SettingsDocuments = { [L in SettingsLayer]: SettingsDocument<SettingsLayers[L]> }

export interface SettingsReadResult<L extends SettingsLayer> {
  readonly revision: RepositoryRevision
  readonly document: SettingsDocuments[L] | null
}
export interface SettingsWrite<L extends SettingsLayer> {
  readonly userId: string
  readonly layer: L
  readonly expectedRevision: RepositoryRevision
  readonly operationId: string
  readonly document: SettingsDocuments[L]
}
/** User defaults, browser overrides and remembered views have distinct revisions.
 * A hosted adapter must authorize the user and keep device/view state local. */
export interface SettingsRepository {
  read<L extends SettingsLayer>(userId: string, layer: L): Promise<SettingsReadResult<L>>
  commit<L extends SettingsLayer>(request: SettingsWrite<L>): Promise<RepositoryReceipt>
}
