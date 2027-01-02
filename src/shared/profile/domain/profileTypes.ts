import type { JLPTLevel } from '../../data/jlptLevels'

export type UserId = string
export type CollectionId = string
export const PROFILE_SCHEMA_VERSION = 1 as const
export type JapaneseProficiency = 'beginner' | 'intermediate' | 'advanced'

/** A logical identity, not evidence of authentication or authorization. */
export interface ActiveProfile {
  readonly userId: UserId
  readonly collectionId: CollectionId
  readonly mode: 'local' | 'authenticated'
}
export interface UserProfile {
  readonly id: UserId
  displayName: string | null
  avatarReference: string | null
  language: 'en'
  timeZone: string
  proficiency: JapaneseProficiency | null
  targetJlpt: JLPTLevel | null
  readonly createdAt: number
  updatedAt: number
}
export interface ProfileDocument {
  readonly version: typeof PROFILE_SCHEMA_VERSION
  readonly profile: UserProfile
}
