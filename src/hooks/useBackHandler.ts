import { useEffect, useRef } from 'react'
import { addBackLayer } from '@/lib/backButton'

// The back button of the phone calls `onBack` while this layer is the top one.
// Return false when the layer is mounted but not on the screen.
export function useBackHandler(onBack: () => boolean | void, open = true) {
  const latest = useRef(onBack)
  useEffect(() => { latest.current = onBack })
  useEffect(() => (open ? addBackLayer(latest) : undefined), [open])
}
