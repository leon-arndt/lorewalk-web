import type { CSSProperties } from 'react'
import { useCreatureBlink } from '@/hooks/useBlink'

// A creature picture that blinks now and then. The closed-eyes picture stays
// in the DOM, so a blink swaps two decoded images and never flickers.
export function BlinkingCreature({ species, isShiny, src, size, alt, style, still }: {
  species: string
  isShiny?: boolean
  src: string
  size: number
  alt: string
  style?: CSSProperties
  // Stops the blink, for example while the picture spins.
  still?: boolean
}) {
  const { closedSrc, shut } = useCreatureBlink(species, isShiny, !still)
  return (
    <span style={{ position: 'relative', display: 'block', width: size, height: size, ...style }}>
      <img src={src} width={size} height={size} alt={alt} style={{ display: 'block', visibility: shut ? 'hidden' : undefined }} />
      {closedSrc && !still && (
        <img src={closedSrc} width={size} height={size} alt="" aria-hidden
          style={{ display: 'block', position: 'absolute', inset: 0, visibility: shut ? undefined : 'hidden' }} />
      )}
    </span>
  )
}
