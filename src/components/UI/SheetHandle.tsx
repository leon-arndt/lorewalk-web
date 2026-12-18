import type { CSSProperties } from 'react'
import { ink } from '@/lib/theme'
import type { useSheetDrag } from '@/hooks/useSheetDrag'

interface SheetHandleProps {
  handle: ReturnType<typeof useSheetDrag>['handle']
  color?: string
  style?: CSSProperties
}

// The grab bar. The touch area spans the full width of the sheet.
export function SheetHandle({ handle, color = ink, style }: SheetHandleProps) {
  return (
    <div
      {...handle}
      data-testid="sheet-handle"
      style={{
        display: 'flex', justifyContent: 'center', flexShrink: 0,
        padding: '10px 0', touchAction: 'none', cursor: 'grab',
        ...style,
      }}
    >
      <div style={{ width: 36, height: 4, borderRadius: 2, background: color }} />
    </div>
  )
}
