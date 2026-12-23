import { useEffect, useState, useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import { useNavigate } from 'react-router-dom'
import { isVibrationEnabled, setVibrationEnabled, vibrate } from '@/lib/haptics'
import { useLocale } from '@/contexts/LocaleContext'
import { useMusic } from '@/contexts/MusicContext'
import { useConnectionMode } from '@/contexts/ConnectionModeContext'
import { useProfile } from '@/contexts/ProfileContext'
import { usePlayerLocation } from '@/contexts/PlayerLocationContext'
import { localDateKey } from '@/lib/profile'
import type { NotificationPrefKey } from '@/types'
import type { Translations } from '@/i18n/types'
import { notificationsChosen, notifyPermission, setNotificationsEnabled, subscribeNotifications, type NotifyPermission } from '@/lib/notifications'
import { forest, ink, inkHint, line, paperCard, paperLight, paperShade, stamp, edge } from '@/lib/theme'
import { paperCardStyle, paperPage } from '@/lib/paper'
import { BackButton, InkButton, Mono, SectionTitle } from '@/components/UI/Journal'
import { AccountSection } from '@/components/UI/AccountSection'
import { ConnectionStatus } from '@/components/UI/ConnectionStatus'
import { LanguageDropdown } from '@/components/UI/LanguageDropdown'

// The types of notice. Trips home and the daily nudge come from the device.
// The others need a push service, which the app does not have yet.
const NOTIFICATION_PREFS: { key: NotificationPrefKey; titleKey: keyof Translations; descKey: keyof Translations }[] = [
  { key: 'tripNotifications', titleKey: 'settings_notif_trips', descKey: 'settings_notif_trips_desc' },
  { key: 'dailyMotivationNotifications', titleKey: 'settings_daily_motivation', descKey: 'settings_daily_motivation_desc' },
  { key: 'partyWalkNotifications', titleKey: 'settings_notif_weekly_walk', descKey: 'settings_notif_weekly_walk_desc' },
  { key: 'challengesNotifications', titleKey: 'settings_notif_challenges', descKey: 'settings_notif_challenges_desc' },
  { key: 'friendsAndGiftsNotifications', titleKey: 'settings_notif_friends_gifts', descKey: 'settings_notif_friends_gifts_desc' },
  { key: 'latestNewsNotifications', titleKey: 'settings_notif_latest_news', descKey: 'settings_notif_latest_news_desc' },
]

declare const __APP_VERSION__: string
declare const __GIT_COMMIT__: string
declare const __BUILD_DATE__: string

const HAIRLINE = `1px solid ${line}`
const rowTitle: React.CSSProperties = { fontSize: 15, fontWeight: 500, lineHeight: '20px', color: ink }
const rowNote: React.CSSProperties = { display: 'block', marginTop: 2, fontSize: 12, lineHeight: '16px' }
const slider: React.CSSProperties = { width: '100%', minWidth: 0, height: 44, margin: 0, accentColor: ink, cursor: 'pointer' }

// An ink-outlined switch. The button is 44 px tall for the finger, and the track
// inside it is the part that shows. The knob slides, so it needs no ripple.
function ToggleSwitch({ checked, onChange, disabled = false, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      data-no-ripple
      style={{
        width: 50, height: 44, padding: 0, border: 'none', background: 'none',
        cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1, flexShrink: 0, display: 'flex', alignItems: 'center',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <span style={{
        width: 50, height: 28, boxSizing: 'border-box', borderRadius: 10, padding: 2,
        border: `1.5px solid ${ink}`, background: checked ? forest : paperShade,
        display: 'flex', alignItems: 'center', transition: 'background 0.15s',
      }}>
        <span style={{
          width: 21, height: 21, boxSizing: 'border-box', borderRadius: 6, display: 'block',
          background: paperCard, border: `1px solid ${edge}`,
          transform: checked ? 'translateX(22px)' : 'none', transition: 'transform 0.15s',
        }} />
      </span>
    </button>
  )
}

function Divider() {
  return <div aria-hidden style={{ gridColumn: '1 / -1', borderTop: HAIRLINE }} />
}

export function SettingsPage() {
  const { t, locale } = useLocale()
  const { volume, setVolume, sfxVolume, setSfxVolume, muted, setMuted } = useMusic()
  const { profile, toggleNotificationPref } = useProfile()
  const { mode, setMode } = useConnectionMode()
  const navigate = useNavigate()
  const [vibration, setVibration] = useState(isVibrationEnabled)
  const { healthSteps, sensorSteps } = usePlayerLocation()
  const [healthDenied, setHealthDenied] = useState(false)
  const [sensorDenied, setSensorDenied] = useState(false)

  async function handleToggleSensorSteps() {
    setSensorDenied(!(await sensorSteps.setEnabled(!sensorSteps.enabled)))
  }

  async function handleAllowSensorAgain() {
    setSensorDenied(!(await sensorSteps.allowAgain()))
  }

  function sensorStatus(): string | null {
    const last = sensorSteps.lastRead
    if (!sensorSteps.enabled || !last) return null
    const r = last.result
    if (r.status === 'no-permission') return t('settings_sensor_steps_denied')
    if (r.status === 'error') return t('settings_sensor_steps_error', { message: r.message })
    const time = new Date(last.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    return t('settings_sensor_steps_read', { steps: r.steps.toLocaleString(locale), time })
  }
  const sensorNote = sensorStatus()

  async function handleToggleHealthSteps() {
    const ok = await healthSteps.setEnabled(!healthSteps.enabled)
    setHealthDenied(!ok)
  }

  async function handleAllowHealthAgain() {
    setHealthDenied(!(await healthSteps.allowAgain()))
  }

  // Why the step count shows what it shows: a read without steps looks the
  // same as a day without a walk, so the player needs the reason.
  function healthStatus(): string | null {
    const last = healthSteps.lastRead
    if (!healthSteps.enabled || !last) return null
    const r = last.result
    if (r.status === 'no-permission') return t('settings_health_steps_lost')
    if (r.status === 'error') return t('settings_health_steps_error', { message: r.message })
    const today = r.days.find((d) => d.date === localDateKey(new Date()))
    if (!today || today.steps === 0) return t('settings_health_steps_none')
    const time = new Date(last.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    return t('settings_health_steps_read', { steps: today.steps.toLocaleString(locale), time })
  }
  const healthNote = healthStatus()

  // One switch allows notifications on this device. It asks the system, and
  // the switches of each type of notice below it work only while it is on.
  const notifyChosen = useSyncExternalStore(subscribeNotifications, notificationsChosen)
  const [permission, setPermission] = useState<NotifyPermission | null>(null)
  useEffect(() => { void notifyPermission().then(setPermission) }, [])
  const notifyAllowed = notifyChosen && permission === 'granted'

  async function handleToggleAllowNotifications() {
    setPermission(await setNotificationsEnabled(!notifyAllowed))
  }

  function notifyNote(): string {
    if (permission === 'unsupported') return t('settings_notif_unsupported')
    if (permission === 'denied') return t('settings_notif_blocked')
    if (notifyAllowed) return Capacitor.isNativePlatform() ? t('settings_notif_allowed') : t('settings_notif_allowed_web')
    return t('settings_notif_ask')
  }

  return (
    <div style={{ position: 'absolute', inset: 0, overflowY: 'auto', ...paperPage, paddingBottom: 'calc(88px + env(safe-area-inset-bottom))' }}>
      <div style={{
        position: 'sticky', top: 0, zIndex: 2, background: paperLight,
        padding: 'calc(env(safe-area-inset-top) + 16px) 16px 10px', borderBottom: `1px solid ${edge}`,
        display: 'flex', alignItems: 'center', gap: 12,
      }}>
        <BackButton onClick={() => navigate('/profile', { replace: true })} style={{ marginLeft: -4 }} />
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, lineHeight: '30px', letterSpacing: '-0.01em', color: ink }}>{t('settings_title')}</h1>
          <span aria-hidden style={{ display: 'block', width: 36, height: 3, borderRadius: 2, background: stamp, marginTop: 1 }} />
        </div>
      </div>

      <div style={{ padding: '22px 16px 20px', display: 'flex', flexDirection: 'column', gap: 26 }}>
        <AccountSection />

        <section>
          <SectionTitle>{t('profile_language')}</SectionTitle>
          <LanguageDropdown />
        </section>

        <section>
          <SectionTitle>{t('settings_sound_section')}</SectionTitle>
          <div style={{
            ...paperCardStyle, padding: '4px 14px',
            display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', columnGap: 16,
          }}>
            <span style={rowTitle}>{t('settings_mute_all')}</span>
            <div style={{ justifySelf: 'end', padding: '4px 0' }} data-testid="settings-mute-all">
              <ToggleSwitch checked={muted} onChange={() => setMuted(!muted)} />
            </div>
            <Divider />
            <label htmlFor="settings-music" style={{ ...rowTitle, opacity: muted ? 0.45 : 1 }}>{t('settings_music_volume')}</label>
            <input
              id="settings-music"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              disabled={muted}
              onChange={(e) => setVolume(Number(e.target.value))}
              style={{ ...slider, opacity: muted ? 0.45 : 1 }}
            />
            <Divider />
            <label htmlFor="settings-sfx" style={{ ...rowTitle, opacity: muted ? 0.45 : 1 }}>{t('settings_sound_effects')}</label>
            <input
              id="settings-sfx"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVolume}
              disabled={muted}
              onChange={(e) => setSfxVolume(Number(e.target.value))}
              style={{ ...slider, opacity: muted ? 0.45 : 1 }}
            />
            <Divider />
            <span style={rowTitle}>{t('settings_vibration')}</span>
            <div style={{ justifySelf: 'end', padding: '4px 0' }}>
              <ToggleSwitch
                checked={vibration}
                onChange={() => {
                  setVibrationEnabled(!vibration)
                  setVibration(!vibration)
                  if (!vibration) vibrate(30)
                }}
              />
            </div>
          </div>
        </section>

        {(healthSteps.available || sensorSteps.available) && (
          <section>
            <SectionTitle>{t('settings_steps_section')}</SectionTitle>
            <div style={{ ...paperCardStyle, padding: '0 14px', display: 'flex', flexDirection: 'column' }}>
              {sensorSteps.available && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={rowTitle}>{t('settings_sensor_steps')}</div>
                      <Mono style={rowNote}>{t('settings_sensor_steps_desc')}</Mono>
                    </div>
                    <ToggleSwitch checked={sensorSteps.enabled} onChange={handleToggleSensorSteps} />
                  </div>
                  {(sensorNote || sensorDenied) && (
                    <div data-testid="sensor-steps-status" style={{ padding: '10px 0', borderTop: HAIRLINE, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <Mono style={{ ...rowNote, margin: 0, color: sensorSteps.lastRead?.result.status === 'ok' && !sensorDenied ? undefined : stamp }}>
                        {sensorDenied ? t('settings_sensor_steps_denied') : sensorNote}
                      </Mono>
                      {sensorSteps.lastRead?.result.status === 'no-permission' && (
                        <InkButton variant="paper" onClick={handleAllowSensorAgain} style={{ alignSelf: 'flex-start' }}>
                          {t('settings_health_steps_allow')}
                        </InkButton>
                      )}
                    </div>
                  )}
                </>
              )}
              {healthSteps.available && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: sensorSteps.available ? HAIRLINE : undefined }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={rowTitle}>{t('settings_health_steps')}</div>
                    <Mono style={rowNote}>{t('settings_health_steps_desc')}</Mono>
                  </div>
                  <ToggleSwitch checked={healthSteps.enabled} onChange={handleToggleHealthSteps} />
                </div>
              )}
              {healthNote && (
                <div data-testid="health-steps-status" style={{ padding: '10px 0', borderTop: HAIRLINE, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Mono style={{ ...rowNote, margin: 0, color: healthSteps.lastRead?.result.status === 'ok' ? undefined : stamp }}>
                    {healthNote}
                  </Mono>
                  {healthSteps.lastRead?.result.status === 'no-permission' && (
                    <InkButton variant="paper" onClick={handleAllowHealthAgain} style={{ alignSelf: 'flex-start' }}>
                      {t('settings_health_steps_allow')}
                    </InkButton>
                  )}
                </div>
              )}
              {healthDenied && (
                <Mono style={{ ...rowNote, margin: 0, padding: '10px 0', borderTop: HAIRLINE, color: stamp }}>
                  {t('settings_health_steps_denied')}
                </Mono>
              )}
            </div>
          </section>
        )}

        <section>
          <SectionTitle>{t('settings_connection')}</SectionTitle>
          <div style={{ ...paperCardStyle, padding: '0 14px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0' }}>
              <div style={{ minWidth: 0 }}>
                <div style={rowTitle}>{t('settings_online_mode')}</div>
                <Mono style={rowNote}>{t('settings_online_mode_desc')}</Mono>
              </div>
              <ToggleSwitch checked={mode === 'online'} onChange={() => setMode(mode === 'online' ? 'offline' : 'online')} />
            </div>
            {mode === 'online' && (
              <div style={{ borderTop: HAIRLINE, padding: '10px 0' }}>
                <ConnectionStatus />
              </div>
            )}
          </div>
        </section>

        <section>
          <SectionTitle>{t('settings_notifications')}</SectionTitle>
          <div style={{ ...paperCardStyle, padding: '0 14px', display: 'flex', flexDirection: 'column' }}>
            <div data-testid="notify-allow" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0' }}>
              <div style={{ minWidth: 0 }}>
                <div style={rowTitle}>{t('settings_notif_allow')}</div>
                <Mono style={{ ...rowNote, color: permission === 'denied' ? stamp : undefined }}>{notifyNote()}</Mono>
              </div>
              <ToggleSwitch
                checked={notifyAllowed}
                onChange={() => void handleToggleAllowNotifications()}
                disabled={permission === null || permission === 'unsupported'}
                label={t('settings_notif_allow')}
              />
            </div>
            {NOTIFICATION_PREFS.map(({ key, titleKey, descKey }) => (
              <div
                key={key}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                  padding: '10px 0', borderTop: HAIRLINE, opacity: notifyAllowed ? 1 : 0.55,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={rowTitle}>{t(titleKey)}</div>
                  <Mono style={rowNote}>{t(descKey)}</Mono>
                </div>
                <ToggleSwitch checked={profile[key]} onChange={() => toggleNotificationPref(key)} disabled={!notifyAllowed} label={t(titleKey)} />
              </div>
            ))}
          </div>
        </section>

        <p style={{ margin: 0, textAlign: 'center' }}>
          <Mono style={{ color: inkHint, fontVariantNumeric: 'tabular-nums' }}>
            v{__APP_VERSION__} · {__GIT_COMMIT__} · {__BUILD_DATE__}
          </Mono>
        </p>
      </div>
    </div>
  )
}
