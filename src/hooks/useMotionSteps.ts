import { useEffect, useRef, useState } from 'react'
import { localDateKey } from '@/lib/profile'

// Counts steps from the motion sensor while the page is open, like a pedometer.
// A browser has no access to the phone's own step count, and GPS misses short
// walks and walks indoors. The page gets no motion events in the background,
// so this counts only the walks with Lorewalk on the screen.

export const MOTION_STORAGE_KEY = 'lorewalk.motionSteps'

// Each footfall is a peak in the size of the acceleration. A peak must rise this
// far above the slow average (m/s²). The signal must then fall below REARM_M_S2
// before the next peak counts, so the noise around one peak gives one step.
// A phone in the hand during a slow walk indoors moves about 1 to 2 m/s².
const PEAK_M_S2 = 0.6
const REARM_M_S2 = -0.3
// Peaks closer than this are a shake; steps further apart end the walk.
// 330 ms to 1.2 s is a cadence of 50 to 180 steps a minute.
const MIN_STEP_MS = 330
const MAX_STEP_MS = 1200
// A walk counts only after this many steps in a steady rhythm. A shake, a tap on
// the phone, or a phone that someone picks up gives a few peaks, not a rhythm.
const STEADY_STEPS = 6
// The gap to the next step may be 1/1.4 to 1.4 times the last gap.
const RHYTHM_RATIO = 1.4

// The filters run on time, not on readings: a busy page gets fewer readings
// each second, and the filters must not change with the rate.
// The slow average follows gravity and the hand; the fast one smooths the noise.
const GRAVITY_TAU_MS = 1000
const SMOOTH_TAU_MS = 40
// A gap in the readings, such as a page in the background, does not jump the filters.
const MAX_DT_MS = 500

export class StepDetector {
  private gravity: number | null = null
  private smooth = 0
  private lastT = 0
  private armed = true
  private lastStep = -Infinity
  private lastGap = 0
  // Steps of a walk that has not shown its rhythm yet.
  private pending = 0
  private walking = false

  // Takes one reading and its time in ms. Returns the steps that now count.
  push(x: number, y: number, z: number, t: number): number {
    const size = Math.sqrt(x * x + y * y + z * z)
    if (this.gravity === null) { this.gravity = size; this.lastT = t }
    const dt = Math.min(Math.max(t - this.lastT, 0), MAX_DT_MS)
    this.lastT = t
    this.gravity += (1 - Math.exp(-dt / GRAVITY_TAU_MS)) * (size - this.gravity)
    this.smooth += (1 - Math.exp(-dt / SMOOTH_TAU_MS)) * (size - this.gravity - this.smooth)

    if (this.smooth < REARM_M_S2) { this.armed = true; return 0 }
    if (!this.armed || this.smooth < PEAK_M_S2) return 0
    this.armed = false

    const gap = t - this.lastStep
    this.lastStep = t
    if (gap < MIN_STEP_MS) {
      // Faster than any walk: a shake. It ends the walk, so its peaks never
      // add up to a rhythm at a slower beat.
      this.walking = false
      this.pending = 0
      this.lastGap = 0
      return 0
    }
    const inRhythm = gap <= MAX_STEP_MS
      && (this.lastGap === 0 || (gap <= this.lastGap * RHYTHM_RATIO && gap >= this.lastGap / RHYTHM_RATIO))
    this.lastGap = gap <= MAX_STEP_MS ? gap : 0

    if (!inRhythm) {
      // A new walk, or a broken rhythm: this step starts the count again.
      this.walking = false
      this.pending = 1
      return 0
    }
    if (this.walking) return 1
    this.pending++
    if (this.pending < STEADY_STEPS) return 0
    this.walking = true
    const counted = this.pending
    this.pending = 0
    return counted
  }
}

function load(day: string): number {
  try {
    const stored = JSON.parse(localStorage.getItem(MOTION_STORAGE_KEY) ?? 'null') as { date: string; steps: number } | null
    if (stored?.date === day) return stored.steps
  } catch {
    // ignore malformed storage
  }
  return 0
}

function save(steps: number, day: string) {
  try {
    localStorage.setItem(MOTION_STORAGE_KEY, JSON.stringify({ date: day, steps }))
  } catch {
    // ignore quota / private-mode failures
  }
}

// Today's motion steps of this device. Until the time `ridingUntil` (epoch ms)
// the player is in a vehicle, and its bumps count nothing.
export function useMotionSteps(ridingUntil: number): number {
  // The count keeps its date: after midnight, yesterday's count must not show as today's.
  const [state, setState] = useState(() => { const date = localDateKey(new Date()); return { date, steps: load(date) } })
  const ridingUntilRef = useRef(ridingUntil)
  useEffect(() => { ridingUntilRef.current = ridingUntil }, [ridingUntil])

  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return
    const detector = new StepDetector()
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity
      if (a?.x == null || a.y == null || a.z == null) return
      const counted = detector.push(a.x, a.y, a.z, performance.now())
      if (counted === 0 || Date.now() < ridingUntilRef.current) return
      const day = localDateKey(new Date())
      // Read the stored count, so a new day starts from 0 and a second tab adds on.
      const next = load(day) + counted
      save(next, day)
      setState({ date: day, steps: next })
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [])

  const today = localDateKey(new Date())
  return state.date === today ? state.steps : 0
}
