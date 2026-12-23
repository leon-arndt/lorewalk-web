import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { backdropIn, popSpring } from '@/lib/motion'
import { InkButton } from '@/components/UI/Journal'
import { SCRIM } from '@/lib/paper'
import { edge, ink, inkSoft, paperCard, paperLight } from '@/lib/theme'
import { useLocale } from '@/contexts/LocaleContext'
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportReason } from '@/lib/safety'
import type { Translations } from '@/i18n/types'
import { useBackHandler } from '@/hooks/useBackHandler'

const REASON_KEY: Record<ReportReason, keyof Translations> = {
  name: 'safety_reason_name',
  harassment: 'safety_reason_harassment',
  cheating: 'safety_reason_cheating',
  other: 'safety_reason_other',
}

// The report form: a reason, a note, and the choice to block as well.
export function ReportDialog({ name, busy, onSend, onCancel }: {
  name: string
  busy: boolean
  onSend: (reason: ReportReason, note: string, alsoBlock: boolean) => void
  onCancel: () => void
}) {
  const { t } = useLocale()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(true)
  useBackHandler(onCancel)

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={t('safety_report_title', { name })}
      {...backdropIn(SCRIM)}
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, zIndex: 4000,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
      }}
    >
      <motion.div
        initial={{ scale: 0.85, y: 12, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={popSpring}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 360, maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box', padding: '22px 20px 20px',
          background: paperLight, border: `1px solid ${edge}`, borderRadius: 10,
          boxShadow: '2px 3px 0 rgba(51,40,30,0.35)',
          display: 'flex', flexDirection: 'column', gap: 10,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600, color: ink, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
          {t('safety_report_title', { name })}
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: inkSoft, lineHeight: 1.45 }}>{t('safety_report_body', { name })}</p>

        <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
          {REPORT_REASONS.map((r) => (
            <button
              key={r}
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              style={{
                minHeight: 44, padding: '8px 12px', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                fontSize: 15, fontWeight: 500, borderRadius: 8,
                color: reason === r ? paperLight : ink,
                background: reason === r ? ink : paperCard,
                border: `1px solid ${reason === r ? ink : edge}`,
              }}
            >
              {t(REASON_KEY[r])}
            </button>
          ))}
        </div>

        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={REPORT_NOTE_MAX}
          rows={3}
          placeholder={t('safety_report_note')}
          aria-label={t('safety_report_note')}
          style={{
            width: '100%', boxSizing: 'border-box', resize: 'none', padding: '8px 10px',
            fontFamily: 'inherit', fontSize: 15, color: ink, background: paperCard,
            border: `1px solid ${edge}`, borderRadius: 8, outline: 'none',
          }}
        />

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, color: ink, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={alsoBlock}
            onChange={(e) => setAlsoBlock(e.target.checked)}
            style={{ width: 20, height: 20, accentColor: ink, flexShrink: 0 }}
          />
          <span style={{ overflowWrap: 'anywhere' }}>{t('safety_report_also_block', { name })}</span>
        </label>

        <InkButton
          variant="danger"
          disabled={!reason || busy}
          onClick={() => reason && onSend(reason, note, alsoBlock)}
          style={{ width: '100%', marginTop: 4 }}
        >
          {t('safety_report_send')}
        </InkButton>
        <InkButton variant="paper" data-sfx="close" onClick={onCancel} style={{ width: '100%' }}>
          {t('safety_cancel')}
        </InkButton>
      </motion.div>
    </motion.div>,
    document.body,
  )
}
