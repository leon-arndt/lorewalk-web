import { Capacitor, registerPlugin } from '@capacitor/core'
import { localDateKey } from '@/lib/profile'
import type { DaySteps } from '@/lib/health'

// Android only: the hardware step counter of the phone. It counts every step
// since the phone started, also while Lorewalk is closed and the screen is off.
// The app reads the total when it opens and while it is open. The difference to
// the last read is the new steps.

interface StepSensorPlugin {
  isAvailable(): Promise<{ available: boolean }>
  hasPermission(): Promise<{ granted: boolean }>
  askPermission(): Promise<{ granted: boolean }>
  read(): Promise<{ steps: number; bootAt: number }>
}

// Kept at module level and never returned from an async function: a Capacitor
// plugin answers every property, `then` included, so such a promise never settles.
const StepSensor = registerPlugin<StepSensorPlugin>('StepSensor')

const STATE_KEY = 'lorewalk.sensorSteps'
const ENABLED_KEY = 'lorewalk.sensorStepsOn'
const ASKED_KEY = 'lorewalk.sensorStepsAsked'
// The start time of the phone comes from the wall clock, which can move a little.
const BOOT_SLACK_MS = 60_000

export interface SensorState {
  date: string      // local date of the steps below
  steps: number     // steps of that date
  lastCount: number // the total of the last read
  bootAt: number    // when the phone started, for that total
  at?: number       // when the last read ran. A state from an older build has none.
  pastDays?: DaySteps[] // the days before `date`, oldest first
}

// The sensor gives a total without times, so the steps of a night with the app
// closed must be shared out. Most steps fall in the waking hours: an hour of
// sleep weighs 1/20 of an hour awake.
const WAKE_HOUR = 7
const SLEEP_HOUR = 23
const SLEEP_WEIGHT = 0.05
const KEEP_DAYS = 7

function midnight(t: number, plusDays = 0): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + plusDays)
  return d.getTime()
}

// Shares out the steps of one gap between two reads over the days it spans.
function splitByDay(delta: number, from: number, to: number): DaySteps[] {
  const parts: { date: string; weight: number }[] = []
  for (let day = midnight(from); day <= to; day = midnight(day, 1)) {
    const start = Math.max(from, day)
    const end = Math.min(to, midnight(day, 1))
    const awake = Math.max(0, Math.min(end, day + SLEEP_HOUR * 3_600_000) - Math.max(start, day + WAKE_HOUR * 3_600_000))
    parts.push({ date: localDateKey(new Date(day)), weight: awake + (end - start - awake) * SLEEP_WEIGHT })
  }
  const total = parts.reduce((sum, p) => sum + p.weight, 0)
  let left = delta
  // The last day takes the rest, so no step gets lost in the rounding.
  return parts.map((p, i) => {
    const steps = i === parts.length - 1 ? left : Math.min(left, Math.round((delta * p.weight) / total))
    left -= steps
    return { date: p.date, steps }
  })
}

// The steps before the first read have no day, so they do not count. A restart
// of the phone sets the total back to 0: the steps after the restart count, and
// the steps between the last read and the restart are lost.
export function advanceSensorSteps(prev: SensorState | null, reading: { steps: number; bootAt: number }, now: number): SensorState {
  const today = localDateKey(new Date(now))
  const read = { date: today, lastCount: reading.steps, bootAt: reading.bootAt, at: now }
  if (!prev) return { ...read, steps: 0, pastDays: [] }
  const restarted = Math.abs(reading.bootAt - prev.bootAt) > BOOT_SLACK_MS || reading.steps < prev.lastCount
  const delta = Math.max(0, restarted ? reading.steps : reading.steps - prev.lastCount)
  const pastDays = prev.pastDays ?? []
  if (prev.date === today) return { ...read, steps: prev.steps + delta, pastDays }
  // A clock that went back gives no span to share the steps over.
  if (prev.date > today) return { ...read, steps: delta, pastDays: [] }

  // Without the time of the last read, take noon of its day.
  const lastAt = prev.at ?? new Date(`${prev.date}T12:00:00`).getTime()
  const days = splitByDay(delta, restarted ? Math.max(lastAt, reading.bootAt) : lastAt, now)
  const past = [...pastDays, { date: prev.date, steps: prev.steps }]
  for (const day of days.slice(0, -1)) {
    const known = past.find((d) => d.date === day.date)
    if (known) known.steps += day.steps
    else past.push(day)
  }
  return { ...read, steps: days[days.length - 1].steps, pastDays: past.slice(-KEEP_DAYS) }
}

export function loadSensorState(): SensorState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    return raw ? (JSON.parse(raw) as SensorState) : null
  } catch {
    return null
  }
}

function saveSensorState(state: SensorState) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  } catch {
    // ignore quota / private-mode failures
  }
}

// On by default: the sensor is the only source that counts a walk with the app closed.
export function isSensorStepsEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== '0'
  } catch {
    return true
  }
}

export function setSensorStepsEnabled(on: boolean) {
  try {
    localStorage.setItem(ENABLED_KEY, on ? '1' : '0')
  } catch {
    // ignore quota / private-mode failures
  }
}

export async function isSensorAvailable(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return false
  try {
    return (await StepSensor.isAvailable()).available
  } catch {
    return false
  }
}

export async function askSensorPermission(): Promise<boolean> {
  try {
    localStorage.setItem(ASKED_KEY, '1')
  } catch {
    // ignore quota / private-mode failures
  }
  try {
    return (await StepSensor.askPermission()).granted
  } catch {
    return false
  }
}

// The app asks one time by itself, at the first start with the sensor on.
export function sensorPermissionAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === '1'
  } catch {
    return false
  }
}

export type SensorRead =
  | { status: 'ok'; date: string; steps: number; pastDays: DaySteps[] }
  | { status: 'no-permission' }
  | { status: 'error'; message: string }

export async function readSensorSteps(): Promise<SensorRead> {
  try {
    if (!(await StepSensor.hasPermission()).granted) return { status: 'no-permission' }
    const reading = await StepSensor.read()
    const next = advanceSensorSteps(loadSensorState(), reading, Date.now())
    saveSensorState(next)
    return { status: 'ok', date: next.date, steps: next.steps, pastDays: next.pastDays ?? [] }
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) }
  }
}
