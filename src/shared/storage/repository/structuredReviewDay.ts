import { RepositoryError } from './contracts'
import type { MultiScopeStudyRepository, RepositoryRecords, RepositoryRevision, RepositoryScope } from './contracts'
import { readSharedFolderAuthority } from '../../folders/repository/sharedFolderAuthority'
import { localReviewDay } from '../../study/scheduling/eligibility/dailyLimits'
import type { DailyUsageRecord } from './contracts'
import type { Sm2ReviewDay } from '../../study/review/structuredSm2Review'

/** Read exactly the pinned module settings and one local-day counter. No
 * history hydration, writes, initialization, or unguarded revision reads. */
export async function readStructuredReviewDay<R extends RepositoryRecords>(
  repo: MultiScopeStudyRepository<R>, scope: RepositoryScope, label: string,
  expected: { revision: RepositoryRevision; folderRevision: string }, now: number,
  validateSettings: (settings: R['settings']) => void,
  createDay: (now: number, usage: DailyUsageRecord | null, settings?: R['settings']) => Sm2ReviewDay,
): Promise<Sm2ReviewDay> {
  const revision = { ...expected }
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isFinite(new Date(now).getTime())) throw new RepositoryError('invalid-request', 'Invalid review timestamp.')
  const day = localReviewDay(now)
  const authority = await readSharedFolderAuthority(repo, scope.collectionId)
  if (!authority || authority.revision !== revision.folderRevision) throw new RepositoryError('conflict', `Shared hierarchy changed. Reload ${label}.`)
  const [settings, usage] = await Promise.all([
    repo.read(scope, 'settings', { kind: 'keys', ids: ['study'] }, revision.revision),
    repo.read(scope, 'dailyUsage', { kind: 'keys', ids: [day] }, revision.revision),
  ])
  if (revision.revision === null ? (settings.records.length !== 0 || usage.records.length !== 0) : settings.records.length !== 1)
    throw new RepositoryError('corrupt', `Invalid ${label} review settings or usage.`)
  if (usage.records.length > 1) throw new RepositoryError('corrupt', `Duplicate ${label} daily usage.`)
  if (settings.records[0]) validateSettings(settings.records[0])
  await repo.read({ collectionId: scope.collectionId, feature: 'folders' }, 'settings', { kind: 'keys', ids: [] }, revision.folderRevision)
  await repo.read(scope, 'settings', { kind: 'keys', ids: [] }, revision.revision)
  return createDay(now, usage.records[0] ?? null, settings.records[0])
}
