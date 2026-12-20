import type { StepToken } from '@/types'

// The Monthly Step Goal and the Step Tokens. A month in which a Premium player
// walks the goal is a goal month, and each goal month earns a physical token
// with the design of that month. See GameDesign.md "Step Tokens".
export const MONTHLY_STEP_GOAL = 200_000

// 'YYYY-MM' of the device clock.
export function currentMonthKey(now = Date.now()): string {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function stepsInMonth(dailySteps: Record<string, number>, monthKey = currentMonthKey()): number {
  return Object.entries(dailySteps).reduce(
    (sum, [date, steps]) => (date.startsWith(monthKey) ? sum + steps : sum),
    0,
  )
}

// The months that can still become a goal month: this month, and the month
// before it in its first 7 days. The phone gives the steps of the last 7 days,
// so a goal that the player reached on the last day still counts. The
// record_step_goal RPC uses the same rule.
const GRACE_DAYS = 7

export function openGoalMonths(now = Date.now()): string[] {
  const d = new Date(now)
  const current = currentMonthKey(now)
  if (d.getDate() > GRACE_DAYS) return [current]
  return [currentMonthKey(new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime()), current]
}

interface GoalState {
  isPremium: boolean
  dailySteps: Record<string, number>
  stepGoalMonths: string[]
}

// Adds each open month that reached the goal. Only a month with Premium counts,
// so a free player gets the profile back as it is.
export function withStepGoalMonths<T extends GoalState>(profile: T, now = Date.now()): T {
  if (!profile.isPremium) return profile
  const reached = openGoalMonths(now).filter(
    (m) => !profile.stepGoalMonths.includes(m) && stepsInMonth(profile.dailySteps, m) >= MONTHLY_STEP_GOAL,
  )
  return reached.length > 0 ? { ...profile, stepGoalMonths: [...profile.stepGoalMonths, ...reached] } : profile
}

// Each goal month earns the token of that month, with its own design. The
// hand-over is the Community Walk: a player collects the token at a walk in one
// of the next 3 months. claim_monthly_token on the server uses the same window.
export const TOKEN_HOLD_MONTHS = 3

// The month `n` months after `monthKey`, as 'YYYY-MM'.
export function addMonths(monthKey: string, n: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export type TokenState = 'earning' | 'ready' | 'claimed' | 'missed'

// Where the token of a goal month stands. It is 'earning' while its month runs,
// 'ready' or 'claimed' in the 3 months after it, and 'missed' after that if the
// player never took the pickup code. A claimed code stays with the player.
export function tokenState(goalMonth: string, tokens: StepToken[], now = Date.now()): TokenState {
  if (tokens.some((t) => t.monthKey === goalMonth)) return 'claimed'
  const current = currentMonthKey(now)
  if (goalMonth >= current) return 'earning'
  return current <= addMonths(goalMonth, TOKEN_HOLD_MONTHS) ? 'ready' : 'missed'
}

// The goal months whose token the player can claim now, oldest first.
export function claimableTokens(goalMonths: string[], tokens: StepToken[], now = Date.now()): string[] {
  return goalMonths.filter((m) => tokenState(m, tokens, now) === 'ready').sort()
}

// The last month in which a player can pick up the token of `goalMonth`.
export function lastPickupMonth(goalMonth: string): string {
  return addMonths(goalMonth, TOKEN_HOLD_MONTHS)
}

// "January 2027" in the language of the player.
export function monthName(monthKey: string, locale: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}
