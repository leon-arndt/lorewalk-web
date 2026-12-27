import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useReward } from '@/contexts/RewardContext'
import { useLocale } from '@/contexts/LocaleContext'
import { useProfile } from '@/contexts/ProfileContext'
import { EmojiSprite } from '@/components/UI/EmojiSprite'
import { StepTokenSvg } from '@/components/UI/StepTokenSvg'
import { CreaturePreview } from '@/components/UI/CreaturePreview'
import { creatureDefBySpecies } from '@/data/creatures'
import { playSfx } from '@/lib/sfx'
import { vibrate } from '@/lib/haptics'
import type { RewardItem, RewardItemType } from '@/types'
import type { Translations } from '@/i18n/types'
import { InkButton, NoteCard, Stamp } from '@/components/UI/Journal'
import { MONO, SCRIM_DEEP, monoLabel } from '@/lib/paper'
import { categoryCss, forest, indigo, ink, inkSoft, line, ochre, ochreInk, paper, paperCard, paperLight, paperShade, stamp } from '@/lib/theme'
import { useBackHandler } from '@/hooks/useBackHandler'

// Header emojis that have a 3D icon, for callers that pass no spriteId.
const HEADER_SPRITES: Record<string, string> = {
  '🎁': 'item_chest', '🧭': 'item_compass', '📍': 'item_pin', '🎉': 'item_trophy',
  '🏅': 'item_badge', '📜': 'item_lore', '🪙': 'item_coins', '⭐': 'item_xp', '🥚': 'item_egg',
}

const ITEM_ICON: Record<RewardItemType, string> = {
  xp: '⭐', coins: '🪙', egg: '🥚', level_up: '✨', badge: '🏅', food: '🍽️',
}

function itemLabel(item: RewardItem, t: (key: keyof Translations, vars?: Record<string, string | number>) => string): string {
  switch (item.type) {
    case 'xp': return t('reward_item_xp', { n: item.amount ?? 0 })
    case 'coins': return t('reward_item_coins', { n: item.amount ?? 0 })
    case 'egg': return item.label ?? t('reward_item_egg')
    case 'level_up': return t('reward_item_level_up', { name: item.label ?? '', level: item.amount ?? 0 })
    case 'badge': return item.label ?? t('reward_item_badge')
    case 'food': return t('reward_item_food', { name: item.label ?? '' })
  }
}

// Ink bursts in the journal palette. The light inks lead, because the scrim is dark.
const FW_COLORS = [paperLight, ochre, stamp, paperLight, ochre, forest, indigo]

// A screen full of celebratory bursts that fire on mount. Each burst is a ring of
// particles flung outward via a shared CSS keyframe (per-particle target set with
// --dx/--dy custom properties), staggered so they pop off one after another.
function Fireworks() {
  const [bursts] = useState(() => {
    const N = 7
    return Array.from({ length: N }, (_, b) => {
      const count = 14
      const particles = Array.from({ length: count }, (_, i) => {
        const angle = (360 / count) * i + (Math.random() - 0.5) * 22
        const dist = 55 + Math.random() * 75
        return {
          dx: Math.cos((angle * Math.PI) / 180) * dist,
          dy: Math.sin((angle * Math.PI) / 180) * dist,
          size: 5 + Math.random() * 6,
          color: FW_COLORS[(b + i) % FW_COLORS.length],
          dur: 700 + Math.random() * 500,
        }
      })
      return {
        cx: 12 + Math.random() * 76,   // vw %
        cy: 10 + Math.random() * 55,   // vh %
        delay: b * 240 + Math.random() * 140,
        particles,
      }
    })
  })

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 1, overflow: 'hidden' }}>
      {bursts.map((burst, bi) => (
        <div key={bi} style={{ position: 'absolute', left: `${burst.cx}%`, top: `${burst.cy}%` }}>
          {burst.particles.map((p, pi) => (
            <div
              key={pi}
              style={{
                position: 'absolute',
                width: p.size, height: p.size, borderRadius: '50%',
                marginLeft: -p.size / 2, marginTop: -p.size / 2,
                background: p.color,
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy}px`,
                animation: `fwFly ${p.dur}ms ease-out ${burst.delay}ms both`,
              } as CSSProperties}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

const DUST_COLORS = [paperLight, paperCard, paper]

// Paper dust and gold flecks that drift up the screen for as long as it is open.
// Negative delays start each mote part-way through its rise, so the screen opens
// already full.
function RisingMotes() {
  const [motes] = useState(() => Array.from({ length: 36 }, () => {
    const dur = 6 + Math.random() * 7
    const fleck = Math.random() < 0.35
    return {
      fleck,
      left: Math.random() * 100,
      size: 3 + Math.random() * 5,
      color: fleck ? ochre : DUST_COLORS[Math.floor(Math.random() * DUST_COLORS.length)],
      dur,
      delay: -Math.random() * dur,
      sway: 14 + Math.random() * 26,
      swayDur: 2.4 + Math.random() * 2.6,
      peak: 0.35 + Math.random() * 0.6,
    }
  }))

  return (
    <div className="reward-motes" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 1, overflow: 'hidden' }}>
      {motes.map((m, i) => (
        <span
          key={i}
          style={{
            position: 'absolute', left: `${m.left}%`, bottom: -12,
            '--peak': m.peak,
            animation: `moteRise ${m.dur}s linear ${m.delay}s infinite`,
          } as CSSProperties}
        >
          <span style={{
            display: 'block', width: m.size, height: m.size, borderRadius: m.fleck ? 1 : '50%',
            background: m.color,
            rotate: m.fleck ? '45deg' : undefined,
            '--sway': `${m.sway}px`,
            animation: `moteSway ${m.swayDur}s ease-in-out ${m.delay}s infinite alternate`,
          } as CSSProperties} />
        </span>
      ))}
    </div>
  )
}

// Ignore taps for a moment after the screen opens, so the tap that triggered the
// reward (or a quick double tap) does not skip it before the player sees it.
const TAP_GUARD_MS = 600
// The reveal, in seconds. A tap during the reveal skips to its end: the card
// then shows every reward in its final state. A replay at a higher speed made
// the big icon bounce in again, and the reward looked like it opened twice.
const LOOT_START_S = 0.45
const LOOT_STEP_S = 0.14
const COUNT_S = 0.8
const LEVEL_STEP_S = 0.2
// A walk with the phone in a pocket can check in at many places before the player looks.
const CHECK_IN_LINES = 4
const FLIP_AFTER_S = 0.35

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Counts from 0 to the target after a delay, easing out, like a coin counter.
function useCountUp(target: number, delayS: number, durS: number): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0))
  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    const start = performance.now() + delayS * 1000
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / (durS * 1000)))
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, delayS, durS])
  return value
}

// A small ring of ink flecks, fired once where a reward lands.
function MiniBurst({ delayS, colors = [forest, ochre, stamp] }: { delayS: number; colors?: string[] }) {
  const [particles] = useState(() => Array.from({ length: 12 }, (_, i) => {
    const angle = (360 / 12) * i + (Math.random() - 0.5) * 20
    const dist = 34 + Math.random() * 22
    return {
      dx: Math.cos((angle * Math.PI) / 180) * dist,
      dy: Math.sin((angle * Math.PI) / 180) * dist,
      size: 4 + Math.random() * 3,
      color: colors[i % colors.length],
    }
  }))
  return (
    <div className="reward-burst" style={{ position: 'absolute', left: '50%', top: '50%', pointerEvents: 'none' }}>
      {particles.map((p, i) => (
        <span key={i} style={{
          position: 'absolute', width: p.size, height: p.size, borderRadius: '50%',
          marginLeft: -p.size / 2, marginTop: -p.size / 2, background: p.color,
          '--dx': `${p.dx}px`, '--dy': `${p.dy}px`,
          animation: `fwFly 650ms ease-out ${delayS}s both`,
        } as CSSProperties} />
      ))}
    </div>
  )
}

// Light rays that turn slowly behind the big icon.
function Sunburst({ size, skipped }: { size: number; skipped: boolean }) {
  return (
    <div aria-hidden className={skipped ? 'reward-rays reward-rays-skipped' : 'reward-rays'} style={{
      position: 'absolute', left: '50%', top: '50%', width: size, height: size,
      marginLeft: -size / 2, marginTop: -size / 2, borderRadius: '50%', pointerEvents: 'none',
      background: `repeating-conic-gradient(from 0deg, ${ochre}66 0deg 9deg, transparent 9deg 24deg)`,
      WebkitMaskImage: 'radial-gradient(circle, #000 22%, transparent 68%)',
      maskImage: 'radial-gradient(circle, #000 22%, transparent 68%)',
    }} />
  )
}

type T = (key: keyof Translations, vars?: Record<string, string | number>) => string

// One payout that is not a level-up: XP, coins, an egg, a food, a badge.
function LootTile({ item, landS, t, skipped }: { item: RewardItem; landS: number; t: T; skipped: boolean }) {
  const counts = item.type === 'xp' || item.type === 'coins'
  const counted = useCountUp(item.amount ?? 0, landS + 0.15, COUNT_S)
  const shown = skipped ? (item.amount ?? 0) : counted
  const label = counts ? itemLabel({ ...item, amount: shown }, t) : itemLabel(item, t)
  return (
    <motion.div
      data-reveal={landS}
      initial={skipped ? false : { opacity: 0, scale: 0.3, y: 24 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 16, delay: landS }}
      style={{
        position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        padding: '10px 6px 8px', background: paperCard, border: `1px solid ${line}`, borderRadius: 8,
        boxShadow: '1px 2px 0 rgba(51,40,30,0.18)',
      }}
    >
      {!skipped && <MiniBurst delayS={landS + 0.05} colors={[ochre, paperShade, stamp]} />}
      <motion.div
        initial={skipped ? false : { rotate: -14, scale: 0.6 }}
        animate={skipped ? { rotate: 0, scale: 1 } : { rotate: [-14, 10, -4, 0], scale: [0.6, 1.2, 0.95, 1] }}
        transition={{ duration: 0.55, delay: landS + 0.05 }}
      >
        <EmojiSprite id={item.spriteId ?? `item_${item.type}`} emoji={item.emoji ?? ITEM_ICON[item.type]} size={40} />
      </motion.div>
      <motion.div
        animate={counts && !skipped ? { scale: [1, 1, 1.18, 1] } : undefined}
        transition={{ duration: 0.35, delay: landS + 0.15 + COUNT_S, times: [0, 0.01, 0.5, 1] }}
        style={{
          fontSize: counts ? 19 : 12, lineHeight: counts ? '24px' : '16px', fontWeight: counts ? 600 : 500,
          fontFamily: counts ? undefined : MONO, color: counts ? (item.type === 'coins' ? ochreInk : ink) : ink,
          fontVariantNumeric: 'tabular-nums', textAlign: 'center',
        }}
      >
        {label}
      </motion.div>
    </motion.div>
  )
}

const UP_ARROW = <path d="M12 19V6M6 11.5 12 5.5l6 6" />

// A creature that levelled up: its 3D render, an arrow up, and the level that
// flips from the old number to the new one.
function LevelUpTile({ item, landS, previewSize, t, onFlip, skipped }: { item: RewardItem; landS: number; previewSize: number; t: T; onFlip: () => void; skipped: boolean }) {
  const { profile } = useProfile()
  const creature = profile.hatchedCreatures.find((c) => c.id === item.creatureId)
  const def = creatureDefBySpecies(item.label ?? '')
  const species = creature?.species ?? item.label ?? ''
  const name = creature?.nickname || species
  const newLevel = item.amount ?? 0
  const fromLevel = item.fromLevel ?? newLevel - 1
  const flipS = skipped ? 0 : landS + FLIP_AFTER_S
  const [flipped, setFlipped] = useState(() => skipped || prefersReducedMotion())
  useEffect(() => {
    const id = setTimeout(() => { setFlipped(true); onFlip() }, flipS * 1000)
    return () => clearTimeout(id)
  }, [flipS]) // eslint-disable-line react-hooks/exhaustive-deps
  const [tilt] = useState(() => (Math.random() - 0.5) * 5)

  return (
    <motion.div
      data-reveal={landS}
      initial={skipped ? false : { opacity: 0, scale: 0.2, y: 40, rotate: tilt * 4 }}
      animate={{ opacity: 1, scale: 1, y: 0, rotate: tilt }}
      transition={{ type: 'spring', stiffness: 300, damping: 13, delay: landS }}
      style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, minWidth: 0 }}
    >
      <div style={{ position: 'relative' }}>
        {!skipped && <MiniBurst delayS={flipS} />}
        <motion.div
          animate={skipped ? undefined : { y: [0, -7, 0] }}
          transition={{ duration: 0.45, delay: flipS, ease: 'easeOut' }}
        >
          <CreaturePreview
            species={species} emoji={creature?.emoji ?? def?.emoji ?? '🐾'}
            creatureType={creature?.creatureType ?? def?.type} isShiny={creature?.isShiny}
            size={previewSize} wash={categoryCss(creature?.poiCategory ?? def?.poiCategory ?? '')}
          />
        </motion.div>
        {/* The arrow up: lands with the level flip, then keeps bobbing. */}
        <motion.div
          initial={skipped ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 14, delay: flipS }}
          style={{ position: 'absolute', top: -7, right: -7 }}
        >
          <motion.div
            className="reward-arrow"
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut', delay: flipS + 0.3 }}
            style={{
              width: 26, height: 26, borderRadius: '50%', background: forest, border: `2px solid ${paperLight}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '1px 2px 0 rgba(51,40,30,0.3)',
            }}
          >
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={paperLight} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {UP_ARROW}
            </svg>
          </motion.div>
        </motion.div>
      </div>
      <div style={{
        fontFamily: MONO, fontSize: 11, lineHeight: '14px', color: ink, maxWidth: '100%',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }}>
        {name}
      </div>
      {/* The level pill: the old level, then the new one stamps over it. */}
      <div style={{ position: 'relative', height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={flipped ? 'new' : 'old'}
            initial={{ scale: 2.2, opacity: 0, rotate: -8 }}
            animate={{ scale: 1, opacity: 1, rotate: flipped ? -3 : 0 }}
            exit={{ scale: 0.4, opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 600, damping: 18 }}
            style={{
              display: 'inline-block', padding: '3px 9px', borderRadius: 11,
              fontFamily: MONO, fontSize: 12, lineHeight: '16px', fontWeight: 500, whiteSpace: 'nowrap',
              background: flipped ? forest : paperShade, color: flipped ? paperLight : inkSoft,
            }}
          >
            {t('level_badge', { level: flipped ? newLevel : fromLevel })}
          </motion.span>
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

const PREVIEW_SIZE: Record<number, number> = { 1: 104, 2: 92, 3: 78 }

function RewardBody({ skipped, onRevealEnd, onFlip }: { skipped: boolean; onRevealEnd: (s: number) => void; onFlip: (i: number) => void }) {
  const { pendingReward } = useReward()
  const { t } = useLocale()
  const listRef = useRef<HTMLDivElement>(null)
  const { emoji, spriteId, title, story, items, stepToken, checkIns = [] } = pendingReward!
  const hidden = checkIns.length - CHECK_IN_LINES
  const subtitle = pendingReward!.subtitle ?? [...checkIns.slice(0, CHECK_IN_LINES), ...(hidden > 0 ? [`+${hidden}`] : [])].join('\n')
  const loot = items.filter((i) => i.type !== 'level_up')
  const levelUps = items.filter((i) => i.type === 'level_up')

  const lootAt = (i: number) => LOOT_START_S + i * LOOT_STEP_S
  const levelHeadS = LOOT_START_S + loot.length * LOOT_STEP_S + 0.15
  const levelAt = (i: number) => levelHeadS + 0.25 + i * LEVEL_STEP_S
  const revealEndS = skipped ? 0 : Math.max(
    loot.length ? lootAt(loot.length - 1) + 0.15 + COUNT_S : 0,
    levelUps.length ? levelAt(levelUps.length - 1) + FLIP_AFTER_S + 0.3 : 0,
    0.6,
  )
  const cols = Math.min(levelUps.length, 4)
  const previewSize = PREVIEW_SIZE[cols] ?? 62

  useEffect(() => { onRevealEnd(revealEndS) }, [revealEndS, onRevealEnd])

  // The list follows each reward as it lands, so the newest one is in view.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const timers = [...list.querySelectorAll<HTMLElement>('[data-reveal]')].map((el) =>
      setTimeout(() => {
        const bottom = el.offsetTop - list.offsetTop + el.offsetHeight + 8
        if (bottom > list.scrollTop + list.clientHeight) list.scrollTo({ top: bottom - list.clientHeight, behavior: 'smooth' })
      }, Number(el.dataset.reveal) * 1000))
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <>
      {/* Big icon over turning rays: the Step Token if there is one, otherwise the sprite */}
      <div style={{ position: 'relative', display: 'inline-block', marginBottom: 14 }}>
        <Sunburst size={stepToken ? 240 : 200} skipped={skipped} />
        <div style={{ position: 'relative', lineHeight: 1, animation: skipped ? undefined : 'rewardBounce 0.6s cubic-bezier(0.16,1,0.3,1) 0.1s both' }}>
          <div className="reward-float">
            {stepToken
              ? <StepTokenSvg monthKey={stepToken} size={120} />
              : <EmojiSprite id={spriteId ?? HEADER_SPRITES[emoji] ?? emoji} emoji={emoji} size={80} />
            }
          </div>
        </div>
      </div>

      <h2 className={skipped ? 'reward-title reward-title-skipped' : 'reward-title'} style={{ position: 'relative', margin: '0 0 6px', fontSize: 28, fontWeight: 600, lineHeight: 1.15, letterSpacing: '-0.01em' }}>
        {title}
      </h2>
      {subtitle && (
        <p style={{ position: 'relative', margin: '0 0 16px', fontSize: 13, lineHeight: '20px', color: ink, whiteSpace: 'pre-line' }}>
          {subtitle}
        </p>
      )}
      {!subtitle && <div style={{ height: 12 }} />}
      {story && (
        <p data-testid="reward-story" style={{
          position: 'relative', margin: '0 0 16px', padding: '8px 12px', textAlign: 'left',
          fontSize: 13, lineHeight: '19px', color: inkSoft, background: paperLight, borderLeft: `3px solid ${ochre}`, borderRadius: 4,
        }}>
          {story}
        </p>
      )}

      {items.length > 0 && (
        <div ref={listRef} style={{
          // A long list scrolls inside the card. The screen itself never scrolls.
          position: 'relative', maxHeight: 'min(46dvh, 340px)', overflowY: 'auto', overscrollBehavior: 'contain',
          margin: '0 -10px 18px', padding: '8px 10px 6px',
        }}>
          {loot.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(loot.length, 3)}, minmax(0, 1fr))`, gap: 8 }}>
              {loot.map((item, i) => <LootTile key={i} item={item} landS={lootAt(i)} t={t} skipped={skipped} />)}
            </div>
          )}

          {levelUps.length > 0 && (
            <div style={{ marginTop: loot.length ? 18 : 0 }}>
              <motion.div
                initial={skipped ? false : { scale: 2.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.22, ease: [0.5, 0, 1, 0.6], delay: levelHeadS }}
                style={{ marginBottom: 14 }}
              >
                <Stamp color={forest} tilt={-3} style={{ fontSize: 15, lineHeight: '20px', padding: '3px 12px' }}>
                  {t('levelup_title')}
                </Stamp>
              </motion.div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '14px 8px', paddingTop: 6 }}>
                {levelUps.map((item, i) => (
                  <LevelUpTile key={i} item={item} landS={levelAt(i)} previewSize={previewSize} t={t} onFlip={() => onFlip(i)} skipped={skipped} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}

export function RewardScreen() {
  const { pendingReward, dismissReward } = useReward()
  const { t } = useLocale()
  const openedAt = useRef(0)
  const revealEnd = useRef(0)
  const [skipped, setSkipped] = useState(false)
  const [ready, setReady] = useState(false)
  // A new reward starts its reveal from the beginning. A check-in that joins the open screen does not.
  const [shownFor, setShownFor] = useState(pendingReward)
  if (shownFor !== pendingReward) {
    setShownFor(pendingReward)
    if (!shownFor?.checkIns || !pendingReward?.checkIns) {
      setSkipped(false)
      setReady(false)
    }
  }
  // Each creature chimes once, a whole tone above the one before, with a short buzz.
  // A skip remounts the tiles, so the set keeps a creature from chiming twice.
  const chimed = useRef(new Set<number>())
  useEffect(() => {
    if (!pendingReward) return
    openedAt.current = performance.now()
    chimed.current = new Set()
  }, [pendingReward])
  const handleRevealEnd = useCallback((s: number) => { revealEnd.current = s }, [])
  const handleFlip = useCallback((i: number) => {
    if (chimed.current.has(i)) return
    const step = chimed.current.size
    chimed.current.add(i)
    playSfx('reward/creature-level-up', { pitch: Math.pow(2, (2 * step) / 12) })
    vibrate(step === 0 ? [30, 40, 30] : 25)
  }, [])
  // The Collect button starts to pulse once every reward is in.
  useEffect(() => {
    if (!pendingReward) return
    const id = setTimeout(() => setReady(true), revealEnd.current * 1000 + 50)
    return () => clearTimeout(id)
  }, [pendingReward, skipped])

  function handleTap() {
    const elapsed = performance.now() - openedAt.current
    if (elapsed < TAP_GUARD_MS) return
    // A tap before the Collect button pulses plays the rest of the reveal at once, as in most games.
    if (!skipped && !ready) {
      setSkipped(true)
      return
    }
    dismissReward()
  }
  useBackHandler(handleTap, pendingReward !== null)

  if (!pendingReward) return null

  return (
    <div
      onClick={handleTap}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: SCRIM_DEEP,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '24px 20px',
        animation: 'fadeIn 0.2s ease',
      }}
    >
      <RisingMotes />
      <Fireworks />

      {/* A note taped over the page. rewardPop ends on the same tilt as the note.
          The card is solid paper, so the page behind does not show through. */}
      <NoteCard
        taped
        tilt={-0.6}
        style={{
          zIndex: 10,
          width: '100%', maxWidth: 360,
          padding: '30px 22px 22px',
          background: paperLight,
          border: `1px solid ${ink}`,
          boxShadow: '4px 5px 0 rgba(20,14,8,0.5)',
          animation: 'rewardPop 0.42s cubic-bezier(0.34,1.56,0.64,1)',
          textAlign: 'center',
        }}
      >
        <RewardBody key={skipped ? 'skipped' : 'full'} skipped={skipped} onRevealEnd={handleRevealEnd} onFlip={handleFlip} />

        <InkButton className={ready ? 'reward-collect reward-collect-ready' : 'reward-collect'} style={{ width: '100%', minHeight: 48, fontSize: 15 }}>
          {t('reward_collect')}
        </InkButton>
      </NoteCard>

      <div className="reward-tap-hint" style={{
        ...monoLabel,
        position: 'relative', zIndex: 10, marginTop: 18, padding: '5px 10px',
        background: ink, borderRadius: 10,
        color: paperLight, fontSize: 12, fontWeight: 500, letterSpacing: '0.04em',
        pointerEvents: 'none',
      }}>
        {t('levelup_tap_continue')}
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
        @keyframes rewardPop {
          from { opacity: 0; transform: scale(0.7) translateY(40px) rotate(-4deg) }
          to   { opacity: 1; transform: scale(1) translateY(0) rotate(-0.6deg) }
        }
        @keyframes rewardBounce {
          0%   { transform: scale(0.3) rotate(-12deg) }
          55%  { transform: scale(1.25) rotate(6deg) }
          75%  { transform: scale(0.92) rotate(-3deg) }
          100% { transform: scale(1) rotate(0deg) }
        }
        .reward-rays { animation: rewardRaysIn 0.6s ease-out 0.15s both, rewardRaysSpin 14s linear infinite }
        .reward-rays-skipped { animation: rewardRaysSpin 14s linear infinite }
        @keyframes rewardRaysIn { from { opacity: 0; scale: 0.3 } to { opacity: 1; scale: 1 } }
        @keyframes rewardRaysSpin { to { rotate: 360deg } }
        .reward-float { animation: rewardFloat 2.6s ease-in-out 0.8s infinite }
        @keyframes rewardFloat {
          0%, 100% { transform: translateY(0) rotate(0deg) }
          50%      { transform: translateY(-5px) rotate(2deg) }
        }
        .reward-collect { position: relative; overflow: hidden }
        .reward-collect-ready { animation: rewardCollectPulse 1.6s ease-in-out infinite }
        .reward-collect-ready::after {
          content: ''; position: absolute; top: -20%; bottom: -20%; width: 28%; left: -40%;
          background: rgba(251,246,233,0.28); transform: skewX(-20deg);
          animation: rewardCollectShine 2.4s ease-in-out 0.2s infinite;
        }
        @keyframes rewardCollectPulse {
          0%, 100% { transform: scale(1) }
          50%      { transform: scale(1.035) }
        }
        @keyframes rewardCollectShine {
          0%   { left: -40% }
          45%, 100% { left: 120% }
        }
        .reward-title {
          background: linear-gradient(100deg, ${stamp} 0%, ${stamp} 38%, ${ochre} 50%, ${stamp} 62%, ${stamp} 100%);
          background-size: 250% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation:
            rewardTitleIn 0.65s cubic-bezier(0.34,1.56,0.64,1) 0.18s both,
            rewardTitleShimmer 3.2s ease-in-out 0.7s infinite,
            rewardTitleGlow 2.4s ease-in-out 0.7s infinite;
        }
        .reward-title-skipped {
          animation: rewardTitleShimmer 3.2s ease-in-out infinite, rewardTitleGlow 2.4s ease-in-out infinite;
        }
        @keyframes rewardTitleIn {
          0%   { transform: scale(0.4); opacity: 0; letter-spacing: 0.2em }
          100% { transform: scale(1); opacity: 1; letter-spacing: -0.01em }
        }
        @keyframes rewardTitleShimmer {
          0%, 15%  { background-position: 100% 0 }
          65%, 100% { background-position: 0% 0 }
        }
        @keyframes rewardTitleGlow {
          0%, 100% { filter: drop-shadow(0 0 4px rgba(201,138,30,0.3)) }
          50%      { filter: drop-shadow(0 0 12px rgba(201,138,30,0.7)) }
        }
        .reward-tap-hint {
          animation: rewardHintIn 0.5s ease 1.1s both, rewardHintPulse 2.4s ease-in-out 1.6s infinite;
        }
        @keyframes rewardHintIn {
          from { opacity: 0; transform: translateY(6px) }
          to   { opacity: 1; transform: translateY(0) }
        }
        @keyframes rewardHintPulse {
          0%, 100% { opacity: 1 }
          50%      { opacity: 0.45 }
        }
        @keyframes moteRise {
          0%   { transform: translateY(0); opacity: 0 }
          12%  { opacity: var(--peak) }
          80%  { opacity: var(--peak) }
          100% { transform: translateY(-110vh); opacity: 0 }
        }
        @keyframes moteSway {
          from { transform: translateX(calc(var(--sway) * -1)) }
          to   { transform: translateX(var(--sway)) }
        }
        @media (prefers-reduced-motion: reduce) {
          .reward-motes, .reward-burst { display: none }
          .reward-title, .reward-tap-hint, .reward-rays, .reward-float, .reward-collect-ready, .reward-collect-ready::after { animation: none }
        }
        @keyframes fwFly {
          0%   { transform: translate(0,0) scale(1); opacity: 1 }
          100% { transform: translate(var(--dx), var(--dy)) scale(0.3); opacity: 0 }
        }
      `}</style>
    </div>
  )
}
