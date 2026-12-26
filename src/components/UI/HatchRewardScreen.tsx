import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { CreaturePreview } from '@/components/UI/CreaturePreview'
import { EggPreview } from '@/components/UI/EggPreview'
import { Confetti } from '@/components/UI/Confetti'
import { EggCracks, HatchBurst, Rays, Twinkles, type HatchRarity } from '@/components/UI/HatchEffects'
import type { EggTier, HatchedCreature } from '@/types'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { InkButton, Mono, NoteCard, Stamp } from '@/components/UI/Journal'
import { useLocale } from '@/contexts/LocaleContext'
import { STARTER_EGG_ID } from '@/lib/profile'
import { CREATURES, creatureDefBySpecies } from '@/data/creatures'
import { MONO, SCRIM_DEEP, tape } from '@/lib/paper'
import { playSfx } from '@/lib/sfx'
import { getCreaturePreviewURL } from '@/lib/creaturePreview'
import { vibrate } from '@/lib/haptics'
import { categoryCss, indigo, ink, inkSoft, line, paperCard, paperLight, ochre, ochreInk, edge, stamp } from '@/lib/theme'
import { useBackHandler } from '@/hooks/useBackHandler'

// How long the egg wobbles and cracks before it breaks. A rarer creature makes the player wait longer.
const BUILD_S: Record<HatchRarity, number> = { common: 1.5, uncommon: 1.9, rare: 2.3, epic: 3.0 }
const CRACK_AT = [0.36, 0.58, 0.8]
const EGG_SIZE = 150

// Three wobbles, each one bigger, then a squash just before the shell breaks.
const WOBBLE = {
  rotate: [0, 0, -6, 6, 0, 0, -10, 10, -8, 0, 0, -15, 15, -15, 15, -15, 15, 0, 0],
  times: [0, 0.12, 0.17, 0.22, 0.27, 0.35, 0.4, 0.45, 0.5, 0.55, 0.62, 0.66, 0.7, 0.74, 0.78, 0.82, 0.86, 0.9, 1],
}

const RARITY_INK: Record<HatchRarity, string> = { common: line, uncommon: indigo, rare: ochre, epic: stamp }
const FIND_STAMP = {
  uncommon: { color: indigo, key: 'hatch_rarity_uncommon' },
  rare: { color: ochreInk, key: 'hatch_rarity_rare' },
  epic: { color: stamp, key: 'hatch_rarity_epic' },
} as const

export function HatchRewardScreen({ creature, eggTier, onBreak, onRename, onDismiss }: {
  creature: HatchedCreature
  eggTier?: EggTier
  // The shell breaks: the moment to save the creature.
  onBreak: () => void
  onRename: (nickname: string) => void
  onDismiss: () => void
}) {
  const { t } = useLocale()
  const no = CREATURES.findIndex((c) => c.species === creature.species) + 1
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(creature.nickname ?? creature.species)
  const defRarity = creatureDefBySpecies(creature.species)?.rarity ?? 'common'
  const rarity: HatchRarity = defRarity === 'legendary' ? 'epic' : defRarity
  const shiny = !!creature.isShiny
  // An uncommon creature gets its stamp and a few stars. The rays and the confetti stay for the rarer ones.
  const grand = rarity === 'rare' || rarity === 'epic'
  const bling = grand || shiny
  const reduced = useReducedMotion()
  const [phase, setPhase] = useState<'egg' | 'reveal'>(reduced ? 'reveal' : 'egg')
  const [confetti, setConfetti] = useState(0)
  const build = BUILD_S[rarity]
  const broke = useRef(false)
  // The timers fire seconds later. Call the newest onBreak, which saves on the newest profile.
  const onBreakRef = useRef(onBreak)
  useEffect(() => { onBreakRef.current = onBreak })

  function breakShell() {
    if (broke.current) return
    broke.current = true
    onBreakRef.current()
    setPhase('reveal')
    if (rarity === 'epic') {
      playSfx('reward/level-up')
      vibrate([60, 40, 60, 40, 140])
    } else if (rarity === 'rare') {
      playSfx('reward/level-up')
      vibrate([40, 50, 90])
    } else {
      playSfx('reward/creature-level-up')
      vibrate(40)
    }
    if (bling && !reduced) setConfetti(1)
  }

  // Draw the creature's picture while the egg wobbles, so the card shows it at once.
  useEffect(() => {
    getCreaturePreviewURL(creature.species, creature.isShiny).catch(() => {})
  }, [creature.species, creature.isShiny])

  useEffect(() => {
    if (phase !== 'egg') {
      // With reduced motion the screen opens on the card. The save still happens.
      if (!broke.current) { broke.current = true; onBreakRef.current() }
      return
    }
    const timers = CRACK_AT.map((f, i) => setTimeout(() => {
      playSfx('ui/click', { pitch: 0.7 + i * 0.15 })
      vibrate(12 + i * 8)
    }, f * build * 1000))
    timers.push(setTimeout(breakShell, build * 1000))
    return () => timers.forEach(clearTimeout)
    // breakShell reads only refs and values fixed for this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, build])

  // An epic hatch sends a second wave of confetti.
  useEffect(() => {
    if (confetti !== 1 || rarity !== 'epic') return
    const wave = setTimeout(() => setConfetti(2), 650)
    return () => clearTimeout(wave)
  }, [confetti, rarity])

  function handleSave() {
    const trimmed = name.trim()
    setName(trimmed || creature.species)
    onRename(trimmed)
    setEditing(false)
  }

  useBackHandler(() => {
    if (phase === 'egg') breakShell()
    else if (editing) setEditing(false)
    else onDismiss()
  })

  const cardInk = RARITY_INK[rarity]

  // A fresh AnimatePresence: the page transitions in App.tsx set initial={false}, and without this
  // the screen does not animate on the page that the app opened on.
  return createPortal(
    <AnimatePresence>
    <motion.div
      key="hatch"
      data-testid="hatch-screen"
      data-phase={phase}
      data-rarity={rarity}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}
      onClick={phase === 'egg' ? breakShell : undefined}
      style={{
        position: 'fixed', inset: 0, zIndex: 200, overflow: 'hidden',
        background: SCRIM_DEEP,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: 24,
      }}
    >
      {phase === 'egg' ? (
        <>
          <div style={{ position: 'relative', width: EGG_SIZE, height: EGG_SIZE }}>
            {grand && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: build * 0.6, delay: build * 0.3 }}
                style={{ position: 'absolute', inset: 0 }}
              >
                <Rays color={rarity === 'epic' ? stamp : ochre} count={12} size={360} opacity={0.3} />
              </motion.div>
            )}
            {bling && <Twinkles colors={rarity === 'epic' ? [ochre, stamp, paperLight] : [ochre, paperLight]} />}
            <motion.div
              initial={{ scale: 0, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 16 }}
              style={{ position: 'relative', width: EGG_SIZE, height: EGG_SIZE }}
            >
              <motion.div
                animate={{ rotate: WOBBLE.rotate, scaleX: [1, 1, 1.12, 0.92], scaleY: [1, 1, 0.86, 1.12] }}
                transition={{
                  rotate: { duration: build, times: WOBBLE.times, ease: 'easeInOut' },
                  scaleX: { duration: build, times: [0, 0.9, 0.96, 1] },
                  scaleY: { duration: build, times: [0, 0.9, 0.96, 1] },
                }}
                style={{ position: 'relative', width: EGG_SIZE, height: EGG_SIZE, transformOrigin: '50% 85%' }}
              >
                <EggPreview tier={eggTier ?? rarity} size={EGG_SIZE} />
                <EggCracks size={EGG_SIZE} times={CRACK_AT.map((f) => f * build)} />
              </motion.div>
            </motion.div>
          </div>
          <Mono style={{ marginTop: 28, color: paperLight, opacity: 0.75 }}>{t('hatch_tap_skip')}</Mono>
        </>
      ) : (
        <motion.div
          animate={rarity === 'epic' && !reduced ? { x: [0, -12, 11, -9, 7, -4, 2, 0], y: [0, 6, -5, 4, -3, 2, 0, 0] } : undefined}
          transition={{ duration: 0.5 }}
          style={{ position: 'relative', width: '100%', maxWidth: 320, display: 'flex', justifyContent: 'center' }}
        >
          {!reduced && rarity === 'epic' && <Rays color={stamp} count={12} size={720} opacity={0.28} reverse />}
          {!reduced && grand && <Rays color={ochre} count={18} size={640} opacity={0.32} />}

          {/* The notebook page. The new specimen card lands on it, then the stamp. */}
          <NoteCard style={{
            position: 'relative',
            width: '100%', maxWidth: 320, padding: '30px 20px 20px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
            boxShadow: '3px 4px 0 rgba(51,40,30,0.35)',
            ...(rarity !== 'common' && { outline: `3px solid ${cardInk}`, outlineOffset: 3 }),
          }}>
            {rarity !== 'common' && (
              <motion.div
                initial={{ scale: 3, opacity: 0, rotate: -30 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ duration: 0.25, ease: [0.5, 0, 1, 0.6], delay: 0.45 }}
                style={{ position: 'absolute', top: -16, left: -14, zIndex: 2 }}
              >
                <Stamp
                  color={FIND_STAMP[rarity].color}
                  tilt={-10}
                  style={{ fontSize: 15, lineHeight: '18px', padding: '5px 10px', background: paperLight, borderWidth: 3 }}
                >
                  {t(FIND_STAMP[rarity].key)}
                </Stamp>
              </motion.div>
            )}
            <motion.div
              initial={{ scale: 0, rotate: -20, y: 40 }}
              animate={{ scale: 1, rotate: -1.5, y: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 12, delay: 0.05 }}
              style={{
                position: 'relative', padding: '8px 8px 6px',
                background: paperCard, border: `${bling ? 2 : 1}px solid ${shiny ? ochreInk : cardInk}`, borderRadius: 6,
                boxShadow: '1px 2px 0 rgba(51,40,30,0.22)',
              }}
            >
              <span aria-hidden style={{ ...tape, top: -10, left: '50%', marginLeft: -29, transform: 'rotate(-3deg)' }} />
              <CreaturePreview
                species={creature.species} emoji={creature.emoji} creatureType={creature.creatureType} isShiny={creature.isShiny}
                size={140} wash={categoryCss(creature.poiCategory)}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 5 }}>
                <Mono>{no > 0 ? t('creatures_specimen_no', { n: String(no).padStart(2, '0') }) : ''}</Mono>
                {shiny && (
                  <Mono style={{ fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.08em', color: ochreInk }}>
                    {t('hatch_shiny')}
                  </Mono>
                )}
              </div>
              <motion.div
                initial={{ scale: 2.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.22, ease: [0.5, 0, 1, 0.6], delay: 0.6 }}
                style={{ position: 'absolute', top: 14, right: -22 }}
              >
                <Stamp tilt={8} style={{ fontSize: 13, lineHeight: '16px', padding: '4px 9px', background: paperLight }}>
                  {t('hatch_stamp')}
                </Stamp>
              </motion.div>
            </motion.div>

            {editing ? (
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, width: '100%' }}>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                  autoFocus
                  maxLength={24}
                  style={{
                    flex: 1, minWidth: 0, height: 44,
                    fontFamily: MONO, fontSize: 15, fontWeight: 500, color: ink,
                    background: 'transparent', border: 'none', borderBottom: `1px solid ${edge}`, borderRadius: 0,
                    padding: '0 4px', outline: 'none', textAlign: 'center',
                  }}
                />
                <InkButton onClick={handleSave}>
                  {t('profile_save')}
                </InkButton>
              </div>
            ) : (
              <div style={{
                display: 'flex', alignItems: 'center', width: '100%', minHeight: 44,
                borderBottom: `1px solid ${line}`,
              }}>
                <span aria-hidden style={{ width: 44, flexShrink: 0 }} />
                <span style={{
                  flex: 1, minWidth: 0, fontSize: 24, fontWeight: 600, lineHeight: '30px', color: ink,
                  textAlign: 'center', overflowWrap: 'anywhere',
                }}>
                  {name}
                </span>
                <button
                  onClick={() => setEditing(true)}
                  title={t('profile_rename')}
                  style={{
                    width: 44, height: 44, flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer',
                    fontSize: 15, color: inkSoft, padding: 0,
                  }}
                >
                  ✏️
                </button>
              </div>
            )}

            <Mono style={{ textAlign: 'center' }}>
              {creature.poiOriginId === STARTER_EGG_ID ? t('creature_from_starter_egg') : t('creature_hatched_from', { place: creature.poiOriginName })}
            </Mono>

            <InkButton onClick={onDismiss} style={{ width: '100%', marginTop: 4 }}>
              {t('hatch_continue')}
            </InkButton>
          </NoteCard>
          {!reduced && <HatchBurst rarity={rarity} shiny={shiny} />}
          {!reduced && bling && <Twinkles colors={rarity === 'epic' ? [ochre, stamp, paperLight] : [ochre, paperLight]} />}
        </motion.div>
      )}

      {phase === 'reveal' && !reduced && (
        <motion.div
          aria-hidden
          initial={{ opacity: rarity === 'epic' ? 1 : 0.85 }}
          animate={{ opacity: rarity === 'epic' ? [1, 0.2, 0.8, 0] : 0 }}
          transition={{ duration: rarity === 'epic' ? 0.8 : 0.45, ease: 'easeOut' }}
          style={{ position: 'fixed', inset: 0, background: paperLight, pointerEvents: 'none' }}
        />
      )}
      {confetti >= 1 && <Confetti key="c1" count={rarity === 'epic' ? 70 : 40} onDone={noop} />}
      {confetti >= 2 && <Confetti key="c2" count={60} onDone={noop} />}
    </motion.div>
    </AnimatePresence>,
    document.body,
  )
}

function noop() {}
