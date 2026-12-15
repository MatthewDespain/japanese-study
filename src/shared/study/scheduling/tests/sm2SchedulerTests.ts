import { DEFAULT_SM2_CONFIG as config, DEFAULT_DAILY_LIMITS, getScheduler, DAY_MINUTES, MINUTE_MS, REVIEW_RATINGS, isSchedulingDue } from '../index'
import type { Sm2State, ReviewRating } from '../index'
import { fuzzDays, seededFraction } from '../algorithms/sm2/intervals'

export function runSm2SchedulerTests() {
  let passed = 0, failed = 0
  function check(label: string, condition: boolean) {
    if (condition) passed++; else { failed++; console.error(label) }
  }
  const scheduler = getScheduler('sm2')
  const start = 1_800_000_000_000
  const c = { ...config, fuzz: false }
  const newCard = scheduler.initialize(start, c)
  const rate = (s: Sm2State, r: ReviewRating, late = 0) => scheduler.rate(s, r, { now: s.dueAt + late * DAY_MINUTES * MINUTE_MS, seed: 'test-card' }, c).state
  const days = (s: Sm2State) => s.intervalMinutes / DAY_MINUTES
  check('Registry identifies scheduler', scheduler.id === 'sm2' && scheduler.version === 1)
  check('New card immediately due', newCard.stage === 'new' && isSchedulingDue(newCard, start))
  check('New metadata', newCard.reviewCount === 0 && newCard.lapses === 0 && !newCard.isLeech && newCard.easeFactor === 2.5)
  check('Default daily limits unlimited', DEFAULT_DAILY_LIMITS.newCards === null && DEFAULT_DAILY_LIMITS.reviewCards === null)
  const first = scheduler.preview(newCard, { now: start, seed: 'test-card' }, c)
  for (const r of REVIEW_RATINGS) {
    const s = first[r].state
    check(`First ${r} interval`, s.intervalMinutes === config.firstIntervals[r])
    check(`First ${r} cannot graduate`, s.stage === 'learning' && s.reviewCount === 1)
    check(`First ${r} due timestamp`, s.dueAt === start + s.intervalMinutes * MINUTE_MS)
    check(`First ${r} ease unchanged`, s.easeFactor === 2.5 && s.lapses === 0)
    check(`First ${r} outcome`, first[r].correct === (r !== 'again'))
  }
  const a = first.again.state, h = first.hard.state, g = first.good.state, e = first.easy.state
  check('Again resets learning', rate(h, 'again').learningStep === 0 && rate(h, 'again').intervalMinutes === 1)
  const hardFirst = rate(a, 'hard')
  check('Hard first step repeats at six minutes', hardFirst.intervalMinutes === 6 && hardFirst.learningStep === 0)
  check('Repeated Hard stays on first step', rate(hardFirst, 'hard').intervalMinutes === 6 && rate(hardFirst, 'hard').learningStep === 0)
  check('Good advances first learning step', rate(a, 'good').learningStep === 1 && rate(a, 'good').intervalMinutes === 10)
  check('Hard repeats second learning step', rate(h, 'hard').intervalMinutes === 10 && rate(h, 'hard').stage === 'learning')
  check('Good graduates second step', rate(h, 'good').stage === 'review' && days(rate(h, 'good')) === 1)
  check('Easy graduates first step after first encounter', rate(a, 'easy').stage === 'review' && days(rate(a, 'easy')) === 3)
  check('Good graduates initial day step', rate(g, 'good').stage === 'review' && days(rate(g, 'good')) === 1)
  check('Easy graduates initial three-day step', rate(e, 'easy').stage === 'review' && days(rate(e, 'easy')) === 3)
  check('Hard on initial long step returns to ten minutes', rate(e, 'hard').intervalMinutes === 10)
  check('Learning ease unchanged', rate(rate(a, 'hard'), 'again').easeFactor === 2.5)
  const mature: Sm2State = { ...rate(g, 'good'), intervalMinutes: 60 * DAY_MINUTES }
  check('Hard reduces by 20 percent', days(rate(mature, 'hard')) === 48)
  check('Hard ease penalty', rate(mature, 'hard').easeFactor === 2.35)
  check('Good uses original ease', days(rate(mature, 'good')) === 150 && rate(mature, 'good').easeFactor === 2.5)
  check('Easy uses original ease and bonus', days(rate(mature, 'easy')) === 195 && rate(mature, 'easy').easeFactor === 2.65)
  check('Good overdue compensation', days(rate(mature, 'good', 10)) === 163)
  check('Easy overdue compensation', days(rate(mature, 'easy', 10)) === 228)
  check('Hard ignores overdue', days(rate(mature, 'hard', 10)) === 48)
  check('Hard minimum interval', days(rate({ ...mature, intervalMinutes: DAY_MINUTES }, 'hard')) === 1)
  check('Ease minimum', rate({ ...mature, easeFactor: 1.3 }, 'hard').easeFactor === 1.3)
  check('Ease maximum', rate({ ...mature, easeFactor: 3.5 }, 'easy').easeFactor === 3.5)
  const ceiling = { ...mature, intervalMinutes: 730 * DAY_MINUTES }
  check('Good and Easy cap', days(rate(ceiling, 'good')) === 730 && days(rate(ceiling, 'easy')) === 730)
  const lapse = rate(mature, 'again')
  check('Lapse enters relearning for ten minutes', lapse.stage === 'relearning' && lapse.intervalMinutes === 10)
  check('Lapse preserves 50 percent recovery', lapse.recoveryDays === 30)
  check('Lapse applies penalty once', lapse.easeFactor === 2.3 && lapse.lapses === 1)
  const repeated = rate(lapse, 'again')
  check('Repeated Again does not compound lapse', repeated.recoveryDays === 30 && repeated.easeFactor === 2.3 && repeated.lapses === 1)
  check('Relearning Hard delays 15 minutes', rate(lapse, 'hard').intervalMinutes === 15 && rate(lapse, 'hard').stage === 'relearning')
  check('Relearning Good restores 30 days', days(rate(repeated, 'good')) === 30 && rate(repeated, 'good').stage === 'review')
  check('Relearning Easy restores 31 days', days(rate(lapse, 'easy')) === 31)
  check('Recovery state cleared on graduation', rate(lapse, 'good').recoveryDays === null)
  check('New lapse after graduation counts', rate(rate(lapse, 'good'), 'again').lapses === 2)
  check('Recovery minimum', rate({ ...mature, intervalMinutes: DAY_MINUTES }, 'again').recoveryDays === 1)
  check('Leech after six lapses', rate({ ...mature, lapses: 5 }, 'again').isLeech)
  check('No premature leech', !rate({ ...mature, lapses: 4 }, 'again').isLeech)
  check('Leech remains reviewable', rate(rate({ ...mature, lapses: 5 }, 'again'), 'good').isLeech)
  check('Input state immutable', newCard.stage === 'new' && mature.lapses === 0 && mature.easeFactor === 2.5)
  let earlyRejected = false
  try { scheduler.rate(lapse, 'good', { now: lapse.dueAt - 1, seed: 'x' }, c) } catch { earlyRejected = true }
  check('Early rating rejected', earlyRejected)
  check('Due at exact timestamp', isSchedulingDue(lapse, lapse.dueAt) && !isSchedulingDue(lapse, lapse.dueAt - 1))
  check('Seed stable', seededFraction('abc') === seededFraction('abc'))
  check('Fuzz disabled rounds', fuzzDays(10.5, 1, 730, 'x', false) === 11)
  let bounds = true, ordering = true, previews = true
  const variety = new Set<number>()
  for (const i of [1, 2, 3, 5, 10, 30, 60, 365, 729, 730]) {
    for (const easeFactor of [1.3, 2.5, 3.5]) {
      for (let seed = 0; seed < 100; seed++) {
        const card = { ...mature, intervalMinutes: i * DAY_MINUTES, easeFactor }
        const context = { now: card.dueAt + (seed % 11) * DAY_MINUTES * MINUTE_MS, seed: `card-${seed}` }
        const p = scheduler.preview(card, context, config)
        const hd = days(p.hard.state), gd = days(p.good.state), ed = days(p.easy.state)
        bounds &&= hd >= 1 && hd <= i && gd <= 730 && ed <= 730 && (i === 1 || hd < i)
        ordering &&= hd <= gd && gd <= ed && (gd === 730 || gd < ed) && (i === 730 || gd > i)
        for (const r of REVIEW_RATINGS) previews &&= JSON.stringify(p[r]) === JSON.stringify(scheduler.rate(card, r, context, config))
        if (i === 60 && easeFactor === 2.5) variety.add(hd)
      }
    }
  }
  check('Fuzz respects Hard reduction and caps across 3000 scenarios', bounds)
  check('Fuzz respects rating order across 3000 scenarios', ordering)
  check('Preview and rating identical across 12000 transitions', previews)
  check('Fuzz varies across card seeds', variety.size > 1)
  return { passed, failed }
}
