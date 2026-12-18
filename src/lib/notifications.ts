import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { PlayerProfile } from '@/types'
import type { Translations } from '@/i18n/types'
import { getFoodDef } from '@/data/foods'
import { localDateKey } from '@/lib/profile'

// Notifications on this device. The player allows them with one switch in
// Settings, and each type of notice has its own switch on the profile.
// The app knows the time of a trip that comes home and of the daily nudge, so
// it plans those notices itself: Android shows them also while the app is
// closed. A browser shows them only while the page is open in the background.
// A notice from the server, such as a friend's invite, needs a push service.

const CHOICE_KEY = 'lorewalk.notifications'

export type NotifyPermission = 'granted' | 'denied' | 'prompt' | 'unsupported'

const native = Capacitor.isNativePlatform()

// ─── The player's choice ─────────────────────────────────────────────────────

const listeners = new Set<() => void>()
export function subscribeNotifications(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export function notificationsChosen(): boolean {
  return localStorage.getItem(CHOICE_KEY) === 'on'
}
function saveChoice(on: boolean) {
  localStorage.setItem(CHOICE_KEY, on ? 'on' : 'off')
  listeners.forEach((fn) => fn())
}

export async function notifyPermission(): Promise<NotifyPermission> {
  if (native) {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt'
  }
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported'
  return Notification.permission === 'default' ? 'prompt' : Notification.permission
}

// Turns notifications on or off. On asks the system first, and stays off
// when the player or the system says no. Returns the permission after the ask.
export async function setNotificationsEnabled(on: boolean): Promise<NotifyPermission> {
  if (!on) {
    saveChoice(false)
    await clearPlanned()
    return notifyPermission()
  }
  let permission = await notifyPermission()
  if (permission === 'prompt') {
    if (native) {
      const { display } = await LocalNotifications.requestPermissions()
      permission = display === 'granted' ? 'granted' : 'denied'
    } else {
      const answer = await Notification.requestPermission()
      permission = answer === 'default' ? 'prompt' : answer
    }
  }
  saveChoice(permission === 'granted')
  return permission
}

// ─── The plan ────────────────────────────────────────────────────────────────

export interface PlannedNotice {
  key: string    // the same notice has the same key on each plan
  at: number     // epoch ms
  title: string
  body: string
}

type T = (key: keyof Translations, vars?: Record<string, string | number>) => string

// The daily nudge comes at 18:00, after work and school, while it is still light.
export const DAILY_NUDGE_HOUR = 18
const DAILY_NUDGE_DAYS = 3

export function planNotices(profile: PlayerProfile, t: T, now: number): PlannedNotice[] {
  const plan: PlannedNotice[] = []
  const later = (iso: string) => { const at = new Date(iso).getTime(); return at > now ? at : null }

  if (profile.tripNotifications) {
    const title = t('notif_trip_title')
    for (const s of profile.squads) {
      const at = s.expedition && later(s.expedition.returnsAt)
      if (at) plan.push({ key: `squad:${s.id}:${at}`, at, title, body: t('notif_trip_squad', { name: s.name, place: s.expedition!.poiName }) })
    }
    for (const n of profile.foodNodes) {
      const at = n.expedition && later(n.expedition.returnsAt)
      if (at) plan.push({ key: `food:${n.id}:${at}`, at, title, body: t('notif_trip_food', { food: getFoodDef(n.foodId)?.name ?? n.foodId, place: n.poiName }) })
    }
    for (const n of profile.shrineNodes) {
      const at = n.expedition && later(n.expedition.returnsAt)
      if (at) plan.push({ key: `lore:${n.id}:${at}`, at, title, body: t('notif_trip_lore', { place: n.poiName }) })
    }
  }

  if (profile.dailyMotivationNotifications) {
    // No nudge on a day with a check-in.
    const visitedToday = profile.visitHistory.some((v) => localDateKey(new Date(v.visitedAt)) === localDateKey(new Date(now)))
    for (let day = 0; day <= DAILY_NUDGE_DAYS; day++) {
      const d = new Date(now)
      d.setDate(d.getDate() + day)
      d.setHours(DAILY_NUDGE_HOUR, 0, 0, 0)
      if (d.getTime() <= now || (day === 0 && visitedToday)) continue
      plan.push({ key: `daily:${localDateKey(d)}`, at: d.getTime(), title: t('notif_daily_title'), body: t('notif_daily_body') })
      if (plan.filter((p) => p.key.startsWith('daily:')).length === DAILY_NUDGE_DAYS) break
    }
  }
  return plan
}

// ─── Delivery ────────────────────────────────────────────────────────────────

// Android keeps a notice by a 32-bit id.
function noticeId(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0
  return Math.abs(h) || 1
}

let lastPlan = ''
const webTimers = new Map<string, ReturnType<typeof setTimeout>>()
// A browser holds a timer for at most about 24 days, and a tab rarely lives that long.
const WEB_HORIZON_MS = 12 * 3_600_000

// Puts the plan on the device in place of the last one. Every pending notice
// on Android comes from this function, so it cancels them all first.
export async function applyPlan(plan: PlannedNotice[]): Promise<void> {
  const json = JSON.stringify(plan)
  if (json === lastPlan) return
  lastPlan = json
  if (native) {
    const { notifications } = await LocalNotifications.getPending()
    if (notifications.length > 0) await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) })
    if (plan.length === 0) return
    await LocalNotifications.schedule({
      notifications: plan.map((p) => ({
        id: noticeId(p.key), title: p.title, body: p.body,
        schedule: { at: new Date(p.at), allowWhileIdle: true },
      })),
    })
    return
  }
  webTimers.forEach((timer) => clearTimeout(timer))
  webTimers.clear()
  const now = Date.now()
  for (const p of plan) {
    if (p.at - now > WEB_HORIZON_MS) continue
    webTimers.set(p.key, setTimeout(() => void showWebNotice(p), p.at - now))
  }
}

async function showWebNotice(p: PlannedNotice) {
  // The player sees the reward on the screen when the page is open.
  if (document.visibilityState === 'visible' || Notification.permission !== 'granted') return
  const options = { body: p.body, tag: p.key, icon: '/favicon.svg' }
  // Chrome on Android shows a notice only through the service worker. A dev
  // build has no service worker, and a desktop browser takes either way.
  const reg = await navigator.serviceWorker.getRegistration()
  if (reg) await reg.showNotification(p.title, options)
  else new Notification(p.title, options)
}

async function clearPlanned() {
  lastPlan = ''
  await applyPlan([]).catch(() => { /* nothing to cancel */ })
}
