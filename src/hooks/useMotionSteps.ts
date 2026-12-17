import { useEffect, useRef, useState } from 'react'
import { localDateKey } from '@/lib/profile'

// Counts steps from the motion sensor while the page is open, like a pedometer.
// A browser has no access to the phone's own step count, and GPS misses short
// walks and walks indoors. The page gets no motion events in the background,
// so this counts only the walks with Lorewalk on the screen.

export const MOTION_STORAGE_KEY = 'lorewalk.motionSteps'

// Each footfall is a peak in the size of the acceleration. A peak must rise this
// far above the slow average (m/s²), and the signal must fall back below the
// average before the next peak counts.
const PEAK_M_S2 = 1.2
// Peaks closer than this are a shake; steps further apart end the walk.
// 250 ms to 2 s is a cadence of 30 to 240 steps a minute.
const MIN_STEP_MS = 250
const MAX_STEP_MS = 2000
// A walk counts only after this many steps in a steady rhythm. A shake, a tap on
// the phone, or a phone that someone picks up gives a few peaks, not a rhythm.
const STEADY_STEPS = 6
// The gap to the next step may be half to twice the last gap.
const RHYTHM_RATIO = 2

// The slow average follows gravity and the hand; the fast one smooths the noise.
const GRAVITY_ALPHA = 0.02
const SMOOTH_ALPHA = 0.3

export class StepDetector {
  private gravity: number | null = null
  private smooth = 0
  private armed = true
  private lastStep = -Infinity
  private lastGap = 0
  // Steps of a walk that has not shown its rhythm yet.
  private pending = 0
  private walking = false

  // Takes one reading and its time in ms. Returns the steps that now count.
  push(x: number, y: number, z: number, t: number): number {
    const size = Math.sqrt(x * x + y * y + z * z)
    if (this.gravity === null) this.gravity = size
    this.gravity += GRAVITY_ALPHA * (size - this.gravity)
    this.smooth += SMOOTH_ALPHA * (size - this.gravity - this.smooth)

    if (this.smooth < 0) { this.armed = true; return 0 }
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

// Today's motion steps of this device. While `riding` is true the player is in
// a vehicle, and its bumps count nothing.
export function useMotionSteps(riding: boolean): number {
  // The count keeps its date: after midnight, yesterday's count must not show as today's.
  const [state, setState] = useState(() => { const date = localDateKey(new Date()); return { date, steps: load(date) } })
  const ridingRef = useRef(riding)
  useEffect(() => { ridingRef.current = riding }, [riding])

  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return
    const detector = new StepDetector()
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity
      if (a?.x == null || a.y == null || a.z == null) return
      const counted = detector.push(a.x, a.y, a.z, performance.now())
      if (counted === 0 || ridingRef.current) return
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
