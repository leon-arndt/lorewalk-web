import { Capacitor, registerPlugin } from '@capacitor/core'

// Android only: the hardware step counter of the phone. It counts every step
// since the phone started, also while Lorewalk is closed and the screen is off.
// The app reads the total when it opens and while it is open, and adds the
// difference to the last read to the steps of today.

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
}

// The steps before the first read have no day, so they do not count. A restart
// of the phone sets the total back to 0: the steps after the restart count, and
// the steps between the last read and the restart are lost. The steps between
// two reads go to the day of the later read.
export function advanceSensorSteps(prev: SensorState | null, reading: { steps: number; bootAt: number }, today: string): SensorState {
  if (!prev) return { date: today, steps: 0, lastCount: reading.steps, bootAt: reading.bootAt }
  const restarted = Math.abs(reading.bootAt - prev.bootAt) > BOOT_SLACK_MS || reading.steps < prev.lastCount
  const delta = restarted ? reading.steps : reading.steps - prev.lastCount
  const base = prev.date === today ? prev.steps : 0
  return { date: today, steps: base + Math.max(0, delta), lastCount: reading.steps, bootAt: reading.bootAt }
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
  | { status: 'ok'; date: string; steps: number }
  | { status: 'no-permission' }
  | { status: 'error'; message: string }

export async function readSensorSteps(today: string): Promise<SensorRead> {
  try {
    if (!(await StepSensor.hasPermission()).granted) return { status: 'no-permission' }
    const reading = await StepSensor.read()
    const next = advanceSensorSteps(loadSensorState(), reading, today)
    saveSensorState(next)
    return { status: 'ok', date: next.date, steps: next.steps }
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) }
  }
}
