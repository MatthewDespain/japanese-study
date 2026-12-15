export interface DailyStudyLimits {
  /** null means unlimited; enforced by the Review service in F.5C. */
  readonly newCards: number | null
  readonly reviewCards: number | null
}
export const DEFAULT_DAILY_LIMITS: DailyStudyLimits = Object.freeze({ newCards: null, reviewCards: null })

export interface Sm2Configuration {
  readonly learningSteps: readonly [number, number]
  readonly firstIntervals: Readonly<{ again: number; hard: number; good: number; easy: number }>
  readonly graduatingDays: number
  readonly easyGraduatingDays: number
  readonly relearningMinutes: number
  readonly relearningHardMinutes: number
  readonly initialEase: number
  readonly minimumEase: number
  readonly maximumEase: number
  readonly againEasePenalty: number
  readonly hardEasePenalty: number
  readonly easyEaseBonus: number
  readonly hardMultiplier: number
  readonly lapseMultiplier: number
  readonly easyBonus: number
  readonly intervalModifier: number
  readonly minimumDays: number
  readonly maximumDays: number
  readonly overdueCompensation: boolean
  readonly fuzz: boolean
  readonly leechThreshold: number
}
export const DEFAULT_SM2_CONFIG: Sm2Configuration = Object.freeze({
  learningSteps: Object.freeze([1, 10] as const),
  firstIntervals: Object.freeze({ again: 1, hard: 10, good: 1440, easy: 4320 }),
  graduatingDays: 1, easyGraduatingDays: 3,
  relearningMinutes: 10, relearningHardMinutes: 15,
  initialEase: 2.5, minimumEase: 1.3, maximumEase: 3.5,
  againEasePenalty: 0.2, hardEasePenalty: 0.15, easyEaseBonus: 0.15,
  hardMultiplier: 0.8, lapseMultiplier: 0.5, easyBonus: 1.3, intervalModifier: 1,
  minimumDays: 1, maximumDays: 730, overdueCompensation: true, fuzz: true, leechThreshold: 6,
})
