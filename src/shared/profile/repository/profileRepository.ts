import type { ProfileDocument, UserId } from '../domain/profileTypes'
import type { RepositoryRevision } from '../../storage/repository/contracts'

export interface ProfileReadResult {
  readonly revision: RepositoryRevision
  readonly document: ProfileDocument | null
}
export interface ProfileWrite {
  readonly userId: UserId
  readonly expectedRevision: RepositoryRevision
  readonly operationId: string
  readonly document: ProfileDocument
}
/** Asynchronous, owner-scoped contract implemented by the local settings adapter.
 * Backend must verify ownership; userId alone is not a credential. */
export interface ProfileRepository {
  read(userId: UserId): Promise<ProfileReadResult>
  commit(request: ProfileWrite): Promise<{readonly revision: string; readonly operationId:string; readonly replayed:boolean}>
}
