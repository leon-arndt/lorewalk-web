import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useGeolocation } from '@/hooks/useGeolocation'
import { MAX_WALK_SPEED_MS, STRIDE_M, useStepCounter } from '@/hooks/useStepCounter'
import { useMotionSteps } from '@/hooks/useMotionSteps'
import { useProfile } from '@/contexts/ProfileContext'
import { localDateKey } from '@/lib/profile'
import {
  isHealthAvailable, isHealthStepsEnabled, readRecentSteps, requestStepsPermission, setHealthStepsEnabled,
  type DaySteps, type HealthRead,
} from '@/lib/health'
import {
  askSensorPermission, isSensorAvailable, isSensorStepsEnabled, loadSensorState, readSensorSteps,
  sensorPermissionAsked, setSensorStepsEnabled, type SensorRead,
} from '@/lib/stepSensor'
import type { PlayerPosition } from '@/types'

// How often the app reads Health Connect while it is open.
const HEALTH_READ_MS = 60_000
// How often the app reads the step sensor while it is open. A read is cheap.
const SENSOR_READ_MS = 10_000
// How often the app looks for a new day while it is open.
const DAY_CHECK_MS = 30_000
// How long the speed of a fast GPS fix stops the motion sensor.
const RIDING_HOLD_MS = 30_000

interface PlayerLocationContextValue {
  position: PlayerPosition | null
  gpsError: string | null
  gpsLoading: boolean
  steps: number
  distanceM: number
  addDevSteps: (n: number) => void
  // Android only: the steps that the phone records, also while the app is closed.
  healthSteps: {
    available: boolean
    enabled: boolean
    // Turning it on asks for the permission. False when the player refuses.
    setEnabled: (on: boolean) => Promise<boolean>
    // The last read and when it ran, for the status line in Settings. Null until the first read.
    lastRead: { result: HealthRead; at: number } | null
    // Shows the permission prompt again, then reads. False when the player refuses.
    allowAgain: () => Promise<boolean>
  }
  // Android only: the hardware step counter of the phone, also while the app is closed.
  sensorSteps: {
    available: boolean
    enabled: boolean
    setEnabled: (on: boolean) => Promise<boolean>
    lastRead: { result: SensorRead; at: number } | null
    allowAgain: () => Promise<boolean>
  }
}

const PlayerLocationContext = createContext<PlayerLocationContextValue | null>(null)

// One GPS watch and one step counter for the whole app. Steps hatch eggs and
// count toward the monthly medal, so they must keep counting on every tab, not
// only while the map is mounted.
export function PlayerLocationProvider({ children }: { children: ReactNode }) {
  const { position, error, loading } = useGeolocation()
  // Midnight changes no other state. Without this check, an app that stays in
  // memory shows the steps of yesterday until the next GPS fix.
  const [today, setToday] = useState(() => localDateKey(new Date()))
  useEffect(() => {
    const check = () => setToday(localDateKey(new Date()))
    const timer = setInterval(check, DAY_CHECK_MS)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [])
  const { steps: gpsSteps, distanceM: gpsDistanceM, addSteps } = useStepCounter(position)
  // The bumps of a bus or a train look like steps to the motion sensor. Indoors
  // the GPS can stop, so the speed of the last fix holds only for a short time:
  // a player who arrives by car and walks inside still counts steps.
  const ridingUntil = position && (position.speed ?? 0) > MAX_WALK_SPEED_MS ? position.timestamp + RIDING_HOLD_MS : 0
  const motionSteps = useMotionSteps(ridingUntil)
  const { applyTodaySteps } = useProfile()
  const [healthAvailable, setHealthAvailable] = useState(false)
  const [healthEnabled, setHealthEnabledState] = useState(isHealthStepsEnabled)
  // The days of the last good read. A failed read keeps them, so the count does not drop to 0.
  const [healthDays, setHealthDays] = useState<DaySteps[]>([])
  const [lastRead, setLastRead] = useState<{ result: HealthRead; at: number } | null>(null)
  const readNowRef = useRef<() => void>(() => {})

  useEffect(() => {
    let cancelled = false
    isHealthAvailable().then((ok) => { if (!cancelled) setHealthAvailable(ok) })
    return () => { cancelled = true }
  }, [])

  // Read when the app opens, when it comes back to the foreground, and now and
  // then while it is open. The phone counts in between, so nothing runs in the background.
  const healthOn = healthAvailable && healthEnabled

  const [sensorAvailable, setSensorAvailable] = useState(false)
  const [sensorEnabled, setSensorEnabledState] = useState(isSensorStepsEnabled)
  const [sensorRead, setSensorRead] = useState<{ result: SensorRead; at: number } | null>(null)
  // The count of the last good read. It starts from the stored count, so the
  // steps of today show before the first read.
  const [sensorDay, setSensorDay] = useState<{ date: string; steps: number; pastDays?: DaySteps[] } | null>(loadSensorState)
  const sensorReadNowRef = useRef<() => void>(() => {})

  useEffect(() => {
    let cancelled = false
    isSensorAvailable().then((ok) => { if (!cancelled) setSensorAvailable(ok) })
    return () => { cancelled = true }
  }, [])

  // The sensor counts all the time. The app reads its total now and then, and
  // asks for the permission by itself one time, at the first start.
  const sensorOn = sensorAvailable && sensorEnabled
  useEffect(() => {
    if (!sensorOn) return
    let cancelled = false
    const read = () => {
      if (document.visibilityState !== 'visible') return
      readSensorSteps().then((result) => {
        if (cancelled) return
        setSensorRead({ result, at: Date.now() })
        if (result.status === 'ok') setSensorDay({ date: result.date, steps: result.steps, pastDays: result.pastDays })
      })
    }
    sensorReadNowRef.current = read
    const start = sensorPermissionAsked() ? Promise.resolve() : askSensorPermission().then(() => {})
    void start.then(() => { if (!cancelled) read() })
    const timer = setInterval(read, SENSOR_READ_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [sensorOn])

  const setSensorEnabled = useCallback(async (on: boolean) => {
    if (on && !(await askSensorPermission())) return false
    setSensorStepsEnabled(on)
    setSensorEnabledState(on)
    if (!on) setSensorRead(null)
    return true
  }, [])

  const allowSensorAgain = useCallback(async () => {
    const ok = await askSensorPermission()
    sensorReadNowRef.current()
    return ok
  }, [])
  useEffect(() => {
    if (!healthOn) return
    let cancelled = false
    const read = () => {
      if (document.visibilityState !== 'visible') return
      readRecentSteps().then((result) => {
        if (cancelled) return
        setLastRead({ result, at: Date.now() })
        if (result.status === 'ok') setHealthDays(result.days)
      })
    }
    readNowRef.current = read
    read()
    const timer = setInterval(read, HEALTH_READ_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [healthOn])

  const setEnabled = useCallback(async (on: boolean) => {
    if (on && !(await requestStepsPermission())) return false
    setHealthStepsEnabled(on)
    setHealthEnabledState(on)
    if (!on) setLastRead(null)
    return true
  }, [])

  const allowAgain = useCallback(async () => {
    const ok = await requestStepsPermission()
    readNowRef.current()
    return ok
  }, [])

  // The phone's count holds every step of the day. The GPS and motion sensor
  // estimates hold only the walks with the app open, and they measure the same
  // walks. The highest one wins, so no step counts twice.
  const healthToday = healthOn ? (healthDays.find((d) => d.date === today)?.steps ?? 0) : 0
  const sensorToday = sensorOn && sensorDay?.date === today ? sensorDay.steps : 0
  const steps = Math.max(gpsSteps, motionSteps, healthToday, sensorToday)
  const distanceM = Math.max(gpsDistanceM, steps * STRIDE_M)

  useEffect(() => {
    const pastDays = [
      ...(healthOn ? healthDays.filter((d) => d.date !== today) : []),
      ...(sensorOn && sensorDay?.date === today ? sensorDay.pastDays ?? [] : []),
    ]
    if (steps > 0 || pastDays.length > 0) applyTodaySteps(today, steps, pastDays)
  }, [steps, today, healthDays, healthOn, sensorOn, sensorDay?.date]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <PlayerLocationContext.Provider value={{
      position, gpsError: error, gpsLoading: loading, steps, distanceM, addDevSteps: addSteps,
      healthSteps: { available: healthAvailable, enabled: healthEnabled, setEnabled, lastRead, allowAgain },
      sensorSteps: {
        available: sensorAvailable, enabled: sensorEnabled, setEnabled: setSensorEnabled,
        lastRead: sensorRead, allowAgain: allowSensorAgain,
      },
    }}>
      {children}
    </PlayerLocationContext.Provider>
  )
}

export function usePlayerLocation(): PlayerLocationContextValue {
  const ctx = useContext(PlayerLocationContext)
  if (!ctx) throw new Error('usePlayerLocation must be used within PlayerLocationProvider')
  return ctx
}
