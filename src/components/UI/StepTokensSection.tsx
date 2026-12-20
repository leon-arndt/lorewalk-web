import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useProfile } from '@/contexts/ProfileContext'
import { useReward } from '@/contexts/RewardContext'
import { useLocale } from '@/contexts/LocaleContext'
import {
  MONTHLY_STEP_GOAL, addMonths, claimableTokens, currentMonthKey, lastPickupMonth, monthName, stepsInMonth, tokenState,
} from '@/lib/stepTokens'
import { StepTokenSvg } from '@/components/UI/StepTokenSvg'
import { BadgeDetailSheet } from '@/components/UI/BadgeDetailSheet'
import { InkButton, Mono, NoteCard, SectionTitle } from '@/components/UI/Journal'
import { forest, ink, inkHint, line, ochreInk, paperCard } from '@/lib/theme'

// The tokens that the row shows: this month, then the goal months before it, newest first.
const ROW_SIZE = 6

// The pickup code of a claimed token. Staff scan it at the Community Walk.
function PickupCode({ code }: { code: string }) {
  const { t } = useLocale()
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    QRCode.toDataURL(code, { width: 200, margin: 2, color: { dark: ink, light: paperCard } })
      .then((u) => { if (live) setUrl(u) })
      .catch(() => {})
    return () => { live = false }
  }, [code])

  return (
    <div data-testid="step-token-pickup" style={{ marginTop: 18 }}>
      {url && <img src={url} alt="" width={160} height={160} style={{ display: 'block', margin: '0 auto', border: `1px solid ${line}`, borderRadius: 6 }} />}
      <Mono style={{ display: 'block', marginTop: 8 }}>{t('step_token_pickup')}</Mono>
    </div>
  )
}

// The Monthly Step Goal and the Step Tokens on the profile page: the steps of
// this month, the tokens that wait for a pickup code, and the tokens of the
// last months. Each goal month earns its own token.
export function StepTokensSection({ onGoPremium }: { onGoPremium: () => void }) {
  const { profile, claimStepToken } = useProfile()
  const { showReward, showToast } = useReward()
  const { t, locale } = useLocale()
  const [detail, setDetail] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const thisMonth = currentMonthKey()
  const monthSteps = stepsInMonth(profile.dailySteps)
  const reached = monthSteps >= MONTHLY_STEP_GOAL
  const ready = claimableTokens(profile.stepGoalMonths, profile.stepTokens)
  const goal = MONTHLY_STEP_GOAL.toLocaleString(locale)
  const name = (m: string) => monthName(m, locale)
  const row = [thisMonth, ...profile.stepGoalMonths.filter((m) => m < thisMonth).sort().reverse()].slice(0, ROW_SIZE)

  async function handleClaim(goalMonth: string) {
    if (busy) return
    setBusy(goalMonth)
    const token = await claimStepToken(goalMonth)
    setBusy(null)
    if (!token) {
      showToast(t('token_claim_failed'))
      return
    }
    showReward({
      emoji: '🏅',
      spriteId: 'item_badge',
      title: t('step_token_collected_title'),
      subtitle: t('step_token_collected_subtitle', { last: name(lastPickupMonth(goalMonth)) }),
      items: [{ type: 'badge', label: t('step_token_name', { month: name(goalMonth) }) }],
      stepToken: goalMonth,
    })
  }

  function detailStatus(m: string): { text: string; color: string } {
    const last = name(lastPickupMonth(m))
    const earned = profile.stepGoalMonths.includes(m)
    const state = earned ? tokenState(m, profile.stepTokens) : 'earning'
    const token = profile.stepTokens.find((x) => x.monthKey === m)
    if (state === 'claimed' && token) {
      const date = new Date(token.claimedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
      return { text: t('step_token_status_collected', { date, last }), color: forest }
    }
    if (state === 'ready') return { text: t('step_token_status_ready', { last }), color: ochreInk }
    if (state === 'missed') return { text: t('step_token_status_missed', { last }), color: inkHint }
    if (earned) return { text: t('step_goal_reached', { next: name(addMonths(m, 1)) }), color: forest }
    return { text: t('step_token_status_locked', { goal, month: name(m) }), color: inkHint }
  }

  const earnedOrLive = (m: string) => {
    if (!profile.stepGoalMonths.includes(m)) return false
    return tokenState(m, profile.stepTokens) !== 'missed'
  }
  const detailToken = detail ? profile.stepTokens.find((x) => x.monthKey === detail) : undefined
  const showCode = detailToken?.claimCode && thisMonth <= lastPickupMonth(detailToken.monthKey)

  return (
    <section data-testid="step-tokens">
      <SectionTitle note={t('step_tokens_count', { count: profile.stepTokens.length })}>{t('step_tokens_title')}</SectionTitle>

      <NoteCard>
        <div style={{ fontSize: 15, fontWeight: 500, lineHeight: '20px', color: ink, marginBottom: 4 }}>{t('step_goal_title')}</div>
        <Mono style={{ display: 'block', marginBottom: 12 }}>{t('step_goal_intro', { goal })}</Mono>

        <div style={{ height: 8, background: 'rgba(51,40,30,0.12)', borderRadius: 4, overflow: 'hidden', marginBottom: 5 }}>
          <div style={{
            height: '100%', background: forest,
            width: `${Math.min(100, (monthSteps / MONTHLY_STEP_GOAL) * 100)}%`,
            transition: 'width 0.4s ease',
          }} />
        </div>
        <Mono style={{ display: 'block', color: reached ? forest : undefined }}>
          {reached && profile.isPremium
            ? t('step_goal_reached', { next: name(addMonths(thisMonth, 1)) })
            : t('step_goal_progress', { steps: monthSteps.toLocaleString(locale), goal })}
        </Mono>
        {!profile.isPremium && (
          <Mono style={{ display: 'block', marginTop: 2, color: ochreInk }}>{t('step_goal_premium_only')}</Mono>
        )}

        {ready.map((m) => (
          <div key={m} data-testid={`step-token-ready-${m}`} style={{
            display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${line}`,
          }}>
            <StepTokenSvg monthKey={m} size={48} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 500, lineHeight: '20px', color: ink }}>{t('step_token_name', { month: name(m) })}</div>
              <Mono style={{ display: 'block', color: ochreInk }}>{t('step_token_pickup_by', { last: name(lastPickupMonth(m)) })}</Mono>
            </div>
            <InkButton onClick={() => handleClaim(m)} disabled={busy !== null} aria-label={`${t('step_token_collect')}: ${name(m)}`}>
              {t('step_token_collect')}
            </InkButton>
          </div>
        ))}

        <div style={{ display: 'flex', gap: 4, marginTop: 12 }}>
          {row.map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`step-token-${m}`}
              aria-label={t('step_token_name', { month: name(m) })}
              onClick={() => setDetail(m)}
              style={{
                flex: `0 0 calc(${100 / ROW_SIZE}% - 4px)`, minWidth: 0, minHeight: 44, padding: 0, cursor: 'pointer',
                display: 'flex', justifyContent: 'center', background: 'none', border: 'none',
                filter: earnedOrLive(m) ? undefined : 'grayscale(1)', opacity: earnedOrLive(m) ? 1 : 0.4,
              }}
            >
              <StepTokenSvg monthKey={m} size={52} />
            </button>
          ))}
        </div>

        {!profile.isPremium && (
          <div style={{ marginTop: 12 }}>
            <InkButton variant="paper" onClick={onGoPremium} style={{ width: '100%' }}>
              {ready.length > 0 ? t('step_token_premium') : t('premium_go_premium')}
            </InkButton>
          </div>
        )}
      </NoteCard>

      {detail !== null && (
        <BadgeDetailSheet
          icon={
            <div style={{ filter: earnedOrLive(detail) ? undefined : 'grayscale(1)', opacity: earnedOrLive(detail) ? 1 : 0.45 }}>
              <StepTokenSvg monthKey={detail} size={120} />
            </div>
          }
          name={t('step_token_name', { month: name(detail) })}
          description={t('step_token_desc', { goal, month: name(detail) })}
          status={detailStatus(detail).text}
          statusColor={detailStatus(detail).color}
          onClose={() => setDetail(null)}
        >
          {showCode && <PickupCode code={detailToken!.claimCode!} />}
        </BadgeDetailSheet>
      )}
    </section>
  )
}
