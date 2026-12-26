import { useState } from 'react'
import { motion } from 'motion/react'
import { edge, ink, ochre, paperLight, stamp } from '@/lib/theme'

export type HatchRarity = 'common' | 'uncommon' | 'rare' | 'epic'

const STAR = 'M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z'

// A four-point star in solid ink. No glow: the journal look has no soft shadows.
export function Sparkle({ size, color, style }: { size: number; color: string; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ display: 'block', ...style }}>
      <path d={STAR} fill={color} stroke={ink} strokeWidth={0.8} />
    </svg>
  )
}

// Rays of light behind the egg and the card, as solid wedges that turn slowly.
export function Rays({ color, count, size, opacity, reverse = false, spin = true }: {
  color: string; count: number; size: number; opacity: number; reverse?: boolean; spin?: boolean
}) {
  const half = 180 / count / 2
  const wedges = Array.from({ length: count }, (_, i) => {
    const a = (i * 360) / count
    const r = (d: number) => (d * Math.PI) / 180
    const x1 = 50 + 60 * Math.cos(r(a - half)), y1 = 50 + 60 * Math.sin(r(a - half))
    const x2 = 50 + 60 * Math.cos(r(a + half)), y2 = 50 + 60 * Math.sin(r(a + half))
    return `M50 50 L${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)} Z`
  })
  return (
    <motion.svg
      aria-hidden
      viewBox="0 0 100 100"
      width={size}
      height={size}
      initial={{ opacity: 0, scale: 0.4 }}
      animate={{ opacity, scale: 1, rotate: spin ? (reverse ? -360 : 360) : 0 }}
      transition={{
        opacity: { duration: 0.5 },
        scale: { type: 'spring', stiffness: 120, damping: 14 },
        rotate: { duration: reverse ? 34 : 26, ease: 'linear', repeat: Infinity },
      }}
      style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -size / 2, marginTop: -size / 2, pointerEvents: 'none' }}
    >
      {wedges.map((d, i) => <path key={i} d={d} fill={color} />)}
    </motion.svg>
  )
}

// The zigzag cracks that open across the egg, one after another.
const CRACKS = [
  'M50 34 L44 42 L52 48 L46 56',
  'M46 56 L36 60 L30 54',
  'M52 48 L62 52 L58 60 L68 64',
]

export function EggCracks({ size, times }: { size: number; times: number[] }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" width={size} height={size} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {CRACKS.map((d, i) => (
        <motion.path
          key={i}
          d={d}
          fill="none"
          stroke={ink}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.12, delay: times[i] }}
        />
      ))}
    </svg>
  )
}

interface Shard { angle: number; dist: number; spin: number; size: number; clip: string; delay: number }
interface Spark { angle: number; dist: number; size: number; color: string; delay: number }

const SHARD_CLIPS = [
  'polygon(0 20%, 60% 0, 100% 50%, 40% 100%)',
  'polygon(10% 0, 100% 30%, 70% 100%, 0 70%)',
  'polygon(50% 0, 100% 100%, 0 80%)',
]
const COUNTS: Record<HatchRarity, { shards: number; sparks: number; rings: number }> = {
  common: { shards: 8, sparks: 0, rings: 1 },
  uncommon: { shards: 10, sparks: 6, rings: 1 },
  rare: { shards: 12, sparks: 14, rings: 2 },
  epic: { shards: 16, sparks: 24, rings: 3 },
}

function makeBurst(rarity: HatchRarity, shiny: boolean) {
  const c = COUNTS[rarity]
  const shards: Shard[] = Array.from({ length: c.shards }, (_, i) => ({
    angle: (i / c.shards) * Math.PI * 2 + Math.random() * 0.4,
    dist: 110 + Math.random() * 110,
    spin: (Math.random() - 0.5) * 720,
    size: 12 + Math.random() * 12,
    clip: SHARD_CLIPS[i % SHARD_CLIPS.length],
    delay: Math.random() * 0.05,
  }))
  const sparkColors = rarity === 'epic' ? [ochre, stamp, paperLight] : [ochre, paperLight]
  const sparkCount = Math.max(c.sparks, shiny ? 10 : 0)
  const sparks: Spark[] = Array.from({ length: sparkCount }, (_, i) => ({
    angle: Math.random() * Math.PI * 2,
    dist: 90 + Math.random() * 170,
    size: 10 + Math.random() * 14,
    color: sparkColors[i % sparkColors.length],
    delay: 0.05 + Math.random() * 0.25,
  }))
  return { shards, sparks }
}

// The moment the egg breaks: a flash, shock rings, shell pieces, and stars.
export function HatchBurst({ rarity, shiny }: { rarity: HatchRarity; shiny: boolean }) {
  // Lazy initializer: the random layout is made once, on mount.
  const [{ shards, sparks }] = useState(() => makeBurst(rarity, shiny))
  const ringColors = [ink, ochre, stamp]
  return (
    <div aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, pointerEvents: 'none' }}>
      {Array.from({ length: COUNTS[rarity].rings }, (_, i) => (
        <motion.span
          key={`ring-${i}`}
          initial={{ scale: 0.2, opacity: 0.9 }}
          animate={{ scale: 3.2 + i, opacity: 0 }}
          transition={{ duration: 0.7 + i * 0.15, delay: i * 0.12, ease: 'easeOut' }}
          style={{
            position: 'absolute', width: 120, height: 120, left: -60, top: -60, borderRadius: '50%',
            border: `${4 - i}px solid ${ringColors[i]}`,
          }}
        />
      ))}
      {shards.map((s, i) => (
        <motion.span
          key={`shard-${i}`}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{
            x: [0, Math.cos(s.angle) * s.dist * 0.7, Math.cos(s.angle) * s.dist],
            y: [0, Math.sin(s.angle) * s.dist - 40, Math.sin(s.angle) * s.dist + 160],
            rotate: [0, s.spin * 0.6, s.spin],
            opacity: [1, 1, 0],
          }}
          transition={{ duration: 1.1, delay: s.delay, ease: 'easeOut', times: [0, 0.45, 1] }}
          style={{
            position: 'absolute', width: s.size, height: s.size, left: -s.size / 2, top: -s.size / 2,
            background: paperLight, clipPath: s.clip, boxShadow: `inset 0 0 0 1.5px ${edge}`,
          }}
        />
      ))}
      {sparks.map((s, i) => (
        <motion.span
          key={`spark-${i}`}
          initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
          animate={{
            x: Math.cos(s.angle) * s.dist,
            y: Math.sin(s.angle) * s.dist,
            scale: [0, 1.3, 1, 0],
            rotate: 180,
            opacity: [1, 1, 1, 0],
          }}
          transition={{ duration: 1.2, delay: s.delay, ease: 'easeOut' }}
          style={{ position: 'absolute', left: -s.size / 2, top: -s.size / 2 }}
        >
          <Sparkle size={s.size} color={s.color} />
        </motion.span>
      ))}
    </div>
  )
}

// Stars that keep twinkling around a rare card, or around a shiny one.
const TWINKLES = [
  { x: -150, y: -130, s: 18, d: 0 },
  { x: 140, y: -150, s: 14, d: 0.4 },
  { x: 160, y: 20, s: 20, d: 0.9 },
  { x: -165, y: 40, s: 15, d: 1.3 },
  { x: -110, y: 170, s: 13, d: 0.6 },
  { x: 120, y: 160, s: 17, d: 1.1 },
]

export function Twinkles({ colors }: { colors: string[] }) {
  return (
    <div aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, pointerEvents: 'none' }}>
      {TWINKLES.map((p, i) => (
        <motion.span
          key={i}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1, 0.6, 1, 0], opacity: [0, 1, 1, 1, 0], rotate: [0, 90] }}
          transition={{ duration: 2.2, delay: 0.6 + p.d, repeat: Infinity, repeatDelay: 0.4 }}
          style={{ position: 'absolute', left: p.x - p.s / 2, top: p.y - p.s / 2 }}
        >
          <Sparkle size={p.s} color={colors[i % colors.length]} />
        </motion.span>
      ))}
    </div>
  )
}
