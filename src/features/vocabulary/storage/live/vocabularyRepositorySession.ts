import { LOCAL_COLLECTION_ID } from '../../../../shared/profile/domain/localProfile'
import { diffRepositoryRecords } from '../../../../shared/storage/repository/recordDiff'
import { validateSharedFolderTree } from '../../../../shared/folders/repository/sharedFolderDomain'
import { readRepositoryPages } from '../../../../shared/storage/repository/readPages'
import { createSharedFolderRepository } from '../../../../shared/folders/repository/sharedFolderRepository'
import type { SharedFolderDeletion } from '../../../../shared/folders/repository/sharedFolderRepository'
import { RepositoryError, REPOSITORY_STORES } from '../../../../shared/storage/repository/contracts'
import type { AsyncStudyRepository, MultiScopeStudyRepository, RepositoryMutation, RepositoryScope, RepositoryStore } from '../../../../shared/storage/repository/contracts'
import { canonicalJson } from '../../../../shared/storage/repository/indexeddb/requestDigest'
import { inspectVocabularyIntegrity } from '../../diagnostics/vocabularyDiagnostics'
import { normalizeVocabularyPositions } from '../migration/vocabularyRecordOrder'
import { projectVocabularyRecords, reconstructLegacyVocabulary } from '../migration/vocabularyMigration'
import type { VocabularyMigrationRecords, VocabularyRepositoryRecords } from '../migration/vocabularyMigration'
import type { VocabularyData, CardRating } from '../../types/vocab'
import type { DailyStudyLimits } from '../../../../shared/study/scheduling'
import { assertHistorySummaryCalendar, vocabularyHistoryCount } from '../../study/review/vocabularyReview'
import type { ReviewUndo, VocabularyReviewPreview } from '../../study/review/vocabularyReview'
import type { VocabularyCardAction } from '../../study/review/vocabularyCardMetadata'
import { VocabularyRecordCache } from './vocabularyRecordCache'
import { planLibraryMutations } from './vocabularyLibraryCommands'
import { planScheduledReview, planReviewUndo, planCardMetadata, planDailyLimits } from './vocabularyReviewCommands'
import type { ReviewCommand } from './vocabularyReviewCommands'
import type { FolderData } from '../../folders/types/folder'

export const vocabularyScope = (collectionId=LOCAL_COLLECTION_ID):RepositoryScope => ({collectionId, feature:'vocabulary'})
/** Fixed scope for legacy activation/recovery only. */
export const VOCABULARY_SCOPE: RepositoryScope = Object.freeze(vocabularyScope())
type Repo = AsyncStudyRepository<VocabularyRepositoryRecords>
export type VocabularySnapshot = { vocabulary: VocabularyData; folders: FolderData }

/** Never treat an orphaned record set as a fresh or legacy-only database. */
export async function assertUninitializedVocabulary(repo: Repo) {
  for (const store of REPOSITORY_STORES) {
    const result = await repo.read(VOCABULARY_SCOPE, store, { kind: 'page', filter: { kind: 'all' }, limit: 1 }, null)
    if (result.revision !== null || result.records.length || result.nextCursor !== null) throw new Error('Uninitialized vocabulary scope contains records. Recovery is required.')
  }
}

/** Core records never embed review history. A full reader explicitly opts in. */
export async function readVocabularyCore(repo: Repo, scope = VOCABULARY_SCOPE, includeHistory = false) {
  const first = await repo.read(scope, 'settings', { kind: 'keys', ids: ['study'] })
  if (first.revision === null) throw new Error('The active vocabulary database is uninitialized. No legacy fallback is permitted.')
  const revision = first.revision
  async function read<K extends RepositoryStore>(store: K): Promise<VocabularyRepositoryRecords[K][]> {
    const records: VocabularyRepositoryRecords[K][] = []
    for await (const page of readRepositoryPages(repo, scope, store, { kind: 'all' }, revision)) records.push(...page)
    return records
  }
  const records: VocabularyMigrationRecords = {
    entries: await read('entries'), cards: await read('cards'), reviewHistory: includeHistory ? await read('reviewHistory') : [],
    folders: await read('folders'), folderMemberships: await read('folderMemberships'), dailyUsage: await read('dailyUsage'), settings: await read('settings')
  }
  return { revision, records, snapshot: verifyVocabularyProjection(records) }
}

export async function readVocabularyRecords(repo: Repo, scope = VOCABULARY_SCOPE) {
  return readVocabularyCore(repo, scope, true)
}

export function verifyVocabularyProjection(records: VocabularyMigrationRecords): VocabularySnapshot {
  if (records.settings.length !== 1 || records.settings[0].id !== 'study' || typeof records.settings[0].reviewDaysPresent !== 'boolean') throw new Error('Invalid vocabulary settings.')
  const snapshot = reconstructLegacyVocabulary(records)
  validateSnapshot(snapshot)
  // Ensure reconstruction cannot drop orphan events or records.
  const projected = projectVocabularyRecords(snapshot.vocabulary, snapshot.folders)
  const normalized = normalizeVocabularyPositions(records)
  for (const store of REPOSITORY_STORES) {
    const byId = new Map(normalized[store].map(record => [record.id, record]))
    if (byId.size !== records[store].length || byId.size !== projected[store].length ||
      projected[store].some(record => canonicalJson(record) !== canonicalJson(byId.get(record.id)))) throw new Error('Invalid stored vocabulary projection: ' + store)
  }
  return snapshot
}

function validateSnapshot(snapshot: VocabularySnapshot) {
  const report = inspectVocabularyIntegrity(snapshot.vocabulary, snapshot.folders)
  if (report.failed) throw new Error('Vocabulary integrity check failed: ' + report.checks.filter(check => check.issues.length).map(check => check.name).join(', '))
}

export function diffVocabularyRecords(before: VocabularyMigrationRecords, after: VocabularyMigrationRecords): RepositoryMutation<VocabularyRepositoryRecords>[] {
  return diffRepositoryRecords<VocabularyRepositoryRecords>(before, after)
}

/** Synchronous domain commands operate on a private draft; only a completed
 * asynchronous transaction publishes to subscribers. A failure never publishes
 * partial changes. All legacy multi-step helpers are now purely in-memory. */
export class VocabularyRepositorySession {
  private draft: VocabularySnapshot | null = null
  private pending = false
  private blocked = false
  private listeners = new Set<() => void>()
  private view: { snapshot: VocabularySnapshot; pending: boolean; error: string | null }
  private repo: Repo
  private revision: string
  private cache: VocabularyRecordCache
  private assertAuthority: () => void
  private readonly scoped: boolean
  private readonly sharedFolders: boolean
  private readonly sharedRepository?: MultiScopeStudyRepository<VocabularyRepositoryRecords>
  private readonly scope: RepositoryScope
  private readonly reloadSnapshot: (repo:Repo,scope:RepositoryScope)=>ReturnType<typeof readVocabularyRecords>
  constructor(repo: Repo, revision: string, snapshot: VocabularySnapshot, records: VocabularyMigrationRecords, assertAuthority: () => void = () => {}, sharedFolders = false, reloadSnapshot: (repo:Repo,scope:RepositoryScope)=>ReturnType<typeof readVocabularyRecords> = readVocabularyRecords, sharedRepository?: MultiScopeStudyRepository<VocabularyRepositoryRecords>, collectionId=LOCAL_COLLECTION_ID) {
    this.scope=Object.freeze(vocabularyScope(collectionId))
    this.repo = repo
    this.revision = revision
    this.scoped = snapshot.vocabulary.historySummaryTimeZone !== undefined
    this.sharedFolders = sharedFolders
    this.sharedRepository = sharedRepository
    this.reloadSnapshot = reloadSnapshot
    this.cache = new VocabularyRecordCache(records, this.scoped)
    this.assertAuthority = assertAuthority
    this.view = { snapshot, pending: false, error: null }
  }
  getView = () => this.view
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private publish(view: typeof this.view) {
    this.view = view
    for (const fn of this.listeners) fn()
  }
  current = () => this.draft ?? this.view.snapshot
  setVocabulary = (vocabulary: VocabularyData) => {
    if (!this.draft) return false
    this.draft = { ...this.draft, vocabulary }
    return true
  }
  setFolders = (folders: FolderData) => {
    if (!this.draft) return false
    this.draft = { ...this.draft, folders }
    return true
  }
  private assertWritable() {
    if (this.blocked) throw new Error('Storage is blocked. Reload before saving.')
    if (this.pending) throw new Error('A vocabulary save is already in progress.')
  }

  // Both targeted Library and study commands share the same authority,
  // revision, single-flight guard, commit receipt and failure policy.
  private async write<T>(action: () => Promise<T>): Promise<T> {
    this.assertWritable()
    this.pending = true
    this.publish({ ...this.view, pending: true })
    try {
      this.assertAuthority()
      return await action()
    } catch (error) {
      this.blocked = true
      this.publish({ ...this.view, error: 'Vocabulary save not confirmed. Reload and inspect saved data before retrying. ' + String(error) })
      throw error
    } finally {
      this.pending = false
      this.publish({ ...this.view, pending: false })
    }
  }
  private async commit(next: VocabularySnapshot, mutations: RepositoryMutation<VocabularyRepositoryRecords>[]) {
    if (!mutations.length) return
    // New cards enter the same scoped representation after durable creation.
    if (this.scoped && next.vocabulary.cards.some(card => !card.historySummary)) {
      next = { ...next, vocabulary: { ...next.vocabulary, cards: next.vocabulary.cards.map(card => {
        if (card.historySummary) return card
        if (card.history.length || !card.scheduling) throw new Error('Invalid new scoped flashcard.')
        return { ...card, historySummary: { count: 0, fallbackUsage: {} } }
      }) } }
    }
    const receipt = await this.repo.commit({ scope: this.scope, expectedRevision: this.revision, operationId: crypto.randomUUID(), mutations })
    this.assertAuthority()
    this.revision = receipt.revision
    this.cache.apply(mutations)
    this.publish({ snapshot: next, pending: true, error: null })
  }
  /** Shared hierarchy mutations can occur while Vocabulary is unmounted.
   * Refresh only on a changed revision; never clear a recovery lock. */
  async refreshOnReturn() {
    if (!this.sharedFolders || this.blocked) return
    await this.write(async () => {
      const head = await this.repo.read(this.scope,'settings',{kind:'keys',ids:[]})
      if(head.revision===this.revision)return
      const loaded=await this.reloadSnapshot(this.repo,this.scope)
      this.assertAuthority()
      this.revision=loaded.revision
      this.cache=new VocabularyRecordCache(loaded.records,this.scoped)
      this.publish({snapshot:loaded.snapshot,pending:true,error:null})
    })
  }
  /** A shared-folder deletion is the same cross-module transaction used by
   * Grammar. Keep the legacy Vocabulary-only mutation guard in place. */
  hasSharedFolderDeletion = () => this.sharedFolders
  private assertFolderDeletionRevision(preview: SharedFolderDeletion<VocabularyRepositoryRecords>) {
    const expected=preview.request.participants
    const vocabulary=expected.find(p=>p.feature==='vocabulary')?.expectedRevision
    const folders=expected.find(p=>p.feature==='folders')?.expectedRevision
    if(preview.request.collectionId!==this.scope.collectionId||!vocabulary||!folders||JSON.stringify([vocabulary,folders])!==this.revision)
      throw new RepositoryError('conflict','The vocabulary or folders changed. Reload and review the deletion.')
  }
  async previewSharedFolderDeletion(ids: readonly string[]) {
    this.assertWritable()
    this.assertAuthority()
    const raw=this.sharedRepository
    if(!this.sharedFolders||!raw)throw new Error('Shared folder deletion requires an active shared repository.')
    // Only explicit custom assignments are counted. Academic locations are
    // unaffected, just as in the Grammar shared deletion service.
    const preview=await createSharedFolderRepository(raw,this.scope.collectionId,()=>[]).prepareDelete('vocabulary-folders:'+crypto.randomUUID(),ids)
    this.assertFolderDeletionRevision(preview)
    return preview
  }
  async commitSharedFolderDeletion(preview: SharedFolderDeletion<VocabularyRepositoryRecords>) {
    const raw=this.sharedRepository
    if(!this.sharedFolders||!raw)throw new Error('Shared folder deletion requires an active shared repository.')
    this.assertFolderDeletionRevision(preview)
    await this.write(async()=>{
      let receipt
      try {receipt=await raw.commitAcrossScopes(preview.request)}
      catch(error) {
        if(!(error instanceof RepositoryError)||error.code!=='unknown-outcome')throw error
        receipt=await raw.commitAcrossScopes(preview.request)
      }
      const loaded=await this.reloadSnapshot(this.repo,this.scope)
      this.assertAuthority()
      const vocabulary=receipt.revisions.find(r=>r.feature==='vocabulary')?.revision
      const folders=receipt.revisions.find(r=>r.feature==='folders')?.revision
      if(!vocabulary||!folders||loaded.revision!==JSON.stringify([vocabulary,folders]))
        throw new Error('Shared deletion receipt no longer matches the library. Reload before saving.')
      this.revision=loaded.revision
      this.cache=new VocabularyRecordCache(loaded.records,this.scoped)
      this.publish({snapshot:loaded.snapshot,pending:true,error:null})
    })
  }
  /** Library-only compound draft. Study changes use dedicated methods below. */
  async run<T>(action: () => T, succeeded: (result: T) => boolean): Promise<T> {
    return this.write(async () => {
      const before = this.view.snapshot
      this.draft = before
      let result: T
      let next: VocabularySnapshot
      try {
        result = action()
        if (result instanceof Promise) throw new Error('A domain draft command must be synchronous.')
        next = this.draft
      }
      finally { this.draft = null }
      if (!succeeded(result)) return result
      if (next !== before) {
        const histories = new Map<string, string[]>()
        if (this.scoped && before.vocabulary.cards !== next.vocabulary.cards) {
          const remaining = new Set(next.vocabulary.cards.map(card => card.id))
          for (const card of before.vocabulary.cards) {
            if (remaining.has(card.id)) continue
            const events: string[] = []
            if (vocabularyHistoryCount(card)) {
              for await (const page of readRepositoryPages(this.repo, this.scope, 'reviewHistory', { kind: 'byCard', cardId: card.id }, this.revision)) {
                for (const event of page) {
                  if (event.cardId !== card.id || event.sequence !== events.length) throw new Error('Invalid committed review event.')
                  events.push(event.id)
                }
              }
            }
            histories.set(card.id, events)
          }
        }
        this.assertAuthority()
        // Canonical shared-folder validation also applies to new folder drafts.
        if (this.sharedFolders && next.folders.folders !== before.folders.folders) validateSharedFolderTree(next.folders.folders.map((folder,position)=>({...folder,position})))
        await this.commit(next, planLibraryMutations(this.cache, before, next, histories))
      }
      return result
    })
  }

  /** Domain rejections (stale preview, limit, invalid undo) do not poison the
   * session. Only an attempted repository/authority failure blocks writes.
   * Planning is synchronous and private, with no await between the guard and
   * acquisition of the shared write boundary. */
  private async targeted<T>(prepare: (data: VocabularyData) => ReviewCommand<T>): Promise<T> {
    this.assertWritable()
    const before = this.view.snapshot
    const plan = prepare(before.vocabulary)
    return this.write(async () => {
      await this.commit({ ...before, vocabulary: plan.data }, plan.mutations)
      return plan.result
    })
  }
  /** Read preconditions and commit share the single-flight guard. Domain
   * rejection is returned outside the write boundary; read/commit failure
   * still blocks the session until reload. */
  private async scopedTargeted<T>(prepare: () => Promise<(data: VocabularyData) => ReviewCommand<T>>): Promise<T> {
    const result = await this.write(async () => {
      const before = this.view.snapshot
      const planner = await prepare()
      this.assertAuthority()
      let plan: ReviewCommand<T>
      try { plan = planner(before.vocabulary) }
      catch (error) { return { ok: false as const, error } }
      await this.commit({ ...before, vocabulary: plan.data }, plan.mutations)
      return { ok: true as const, value: plan.result }
    })
    if (!result.ok) throw result.error
    return result.value
  }
  private async readEvent(id: string) {
    const page = await this.repo.read(this.scope, 'reviewHistory', { kind: 'keys', ids: [id] }, this.revision)
    if (page.revision !== this.revision || page.nextCursor !== null || page.records.length > 1 || page.records.some(event => event.id !== id)) throw new Error('Invalid history key response.')
    return page.records[0]
  }
  review(preview: VocabularyReviewPreview, rating: CardRating, now: number, eventId: string): Promise<ReviewUndo> {
    if (!eventId.trim()) return Promise.reject(new Error('Invalid review submission'))
    if (!this.scoped) return this.targeted(data => planScheduledReview(this.cache, data, preview, rating, now, eventId))
    return this.scopedTargeted(async () => {
      const existing = await this.readEvent(eventId)
      return data => planScheduledReview(this.cache, data, preview, rating, now, eventId, () => !!existing)
    })
  }
  undoReview(undo: ReviewUndo): Promise<boolean> {
    if (!this.scoped) return this.targeted(data => planReviewUndo(this.cache, data, undo))
    return this.scopedTargeted(async () => {
      const persisted = undo.event ? await this.readEvent(undo.event.id) : undefined
      return data => {
        assertHistorySummaryCalendar(data)
        if (!persisted || !undo.event || canonicalJson(persisted) !== canonicalJson({ ...undo.event, cardId: undo.after.id, sequence: vocabularyHistoryCount(undo.before) })) throw new Error('Review can no longer be undone')
        return planReviewUndo(this.cache, data, undo, persisted)
      }
    })
  }
  updateCardMetadata(id: string, action: VocabularyCardAction): Promise<boolean> {
    return this.targeted(data => planCardMetadata(this.cache, data, id, action))
  }
  setDailyLimits(limits: DailyStudyLimits): Promise<boolean> {
    return this.targeted(data => planDailyLimits(this.cache, data, limits))
  }

  /** Bounded, revision-pinned event query for per-card history views. It does
   * not hydrate unrelated cards, and cursors cannot cross revisions. */
  async readCardHistoryPage(cardId: string, limit = 100, cursor?: string) {
    this.assertWritable()
    this.assertAuthority()
    if (!this.cache.has('cards', cardId)) throw new Error('Missing flashcard.')
    const revision = this.revision
    const page = await this.repo.read(this.scope, 'reviewHistory',
      { kind: 'page', filter: { kind: 'byCard', cardId }, limit, ...(cursor === undefined ? {} : { cursor }) }, revision)
    this.assertAuthority()
    if (revision !== this.revision || page.revision !== revision || page.records.some(event => event.cardId !== cardId)) throw new Error('History changed. Request a fresh page.')
    return page
  }
}
