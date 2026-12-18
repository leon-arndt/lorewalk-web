import { useEffect, useState, useSyncExternalStore } from 'react'
import { useProfile } from '@/contexts/ProfileContext'
import { useLocale } from '@/contexts/LocaleContext'
import { applyPlan, notificationsChosen, notifyPermission, planNotices, subscribeNotifications } from '@/lib/notifications'

// Keeps the planned notices on the device in step with the profile: a trip
// that starts, comes home early, or gets recalled changes the plan. It draws nothing.
export function NotificationScheduler() {
  const { profile } = useProfile()
  const { t } = useLocale()
  const chosen = useSyncExternalStore(subscribeNotifications, notificationsChosen)
  // The player can block notifications in the phone settings while the app
  // is in the background, so the permission is read again on return.
  const [returns, setReturns] = useState(0)

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setReturns((n) => n + 1) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  useEffect(() => {
    let cancelled = false
    // The profile changes with each step, so the plan waits for a quiet second.
    const timer = setTimeout(async () => {
      try {
        const allowed = chosen && (await notifyPermission()) === 'granted'
        if (cancelled) return
        await applyPlan(allowed ? planNotices(profile, t, Date.now()) : [])
      } catch (err) {
        console.warn('notification plan failed', err)
      }
    }, 1_000)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [chosen, profile, t, returns])

  return null
}
