import { useState, type CSSProperties } from 'react'
import { useAnimate, useDragControls, type PanInfo } from 'motion/react'
import { useBackHandler } from '@/hooks/useBackHandler'

const CLOSE_OFFSET_PX = 80
const CLOSE_SPEED = 600
const OPEN_OFFSET_PX = 40
const OPEN_SPEED = 500
// A drag this far down from the open size closes the sheet. A shorter one only shrinks it.
const COLLAPSE_LIMIT_PX = 240

export const SHEET_FULL_HEIGHT = 'calc(100dvh - env(safe-area-inset-top) - 8px)'

// Makes the grab bar of a bottom sheet work. A drag down closes the sheet.
// A drag up opens it to the full screen height, for a sheet that can grow:
// the caller sets its maxHeight from `expanded` with `sheetMaxHeight()`.
// Only the bar starts a drag, so a scroll or a drag inside the sheet still works.
export function useSheetDrag(onClose: () => void, { expandable = true } = {}) {
  const controls = useDragControls()
  const [scope, animate] = useAnimate<HTMLDivElement>()
  const [expanded, setExpanded] = useState(false)

  useBackHandler(() => {
    // The map stays mounted below the other tabs, with its open panel.
    if (scope.current?.checkVisibility?.() === false) return false
    onClose()
  })

  function dismiss() {
    if (!scope.current) { onClose(); return }
    animate(scope.current, { y: '110%' }, { duration: 0.2, ease: [0.36, 0, 0.66, 0] }).then(onClose, onClose)
  }

  function onDragEnd(_: unknown, { offset, velocity }: PanInfo) {
    if (offset.y < -OPEN_OFFSET_PX || velocity.y < -OPEN_SPEED) {
      if (expandable) setExpanded(true)
      return
    }
    if (offset.y < CLOSE_OFFSET_PX && velocity.y < CLOSE_SPEED) return
    if (expanded && offset.y < COLLAPSE_LIMIT_PX) { setExpanded(false); return }
    dismiss()
  }

  const sheet = {
    ref: scope,
    drag: 'y' as const,
    dragControls: controls,
    dragListener: false,
    dragConstraints: { top: 0, bottom: 0 },
    dragElastic: { top: expandable ? 0.3 : 0.08, bottom: 1 },
    dragMomentum: false,
    onDragEnd,
  }

  const handle = {
    onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
      // The release then lands on the bar, not on the backdrop that closes the sheet.
      e.currentTarget.setPointerCapture?.(e.pointerId)
      controls.start(e)
    },
  }

  return { sheet, handle, expanded }
}

export function sheetMaxHeight(expanded: boolean, base: string): CSSProperties {
  return { maxHeight: expanded ? SHEET_FULL_HEIGHT : base, transition: 'max-height 0.28s ease' }
}
