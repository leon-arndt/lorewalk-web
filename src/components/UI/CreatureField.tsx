import { useEffect, useRef } from 'react'
import type { FieldCreature, FieldHandle } from '@/lib/creatureField'
import { edge } from '@/lib/theme'

// The canvas of the meadow. three.js loads with the first open of the field.
export function CreatureField({ creatures, onTap }: { creatures: FieldCreature[]; onTap: (id: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handleRef = useRef<FieldHandle | null>(null)
  const creaturesRef = useRef(creatures)
  const onTapRef = useRef(onTap)

  useEffect(() => {
    creaturesRef.current = creatures
    onTapRef.current = onTap
    handleRef.current?.setCreatures(creatures)
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let gone = false
    import('@/lib/creatureField')
      .then(({ createCreatureField }) => createCreatureField(canvas, (id) => onTapRef.current(id)))
      .then((handle) => {
        if (gone) { handle.dispose(); return }
        handleRef.current = handle
        handle.setCreatures(creaturesRef.current)
        if (import.meta.env.DEV) Object.assign(window, { _field: handle.debug })
      })
      .catch((e) => console.warn('creature field', e))
    return () => {
      gone = true
      if (import.meta.env.DEV && handleRef.current) delete (window as { _field?: unknown })._field
      handleRef.current?.dispose()
      handleRef.current = null
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      data-testid="creature-field"
      data-no-ripple
      style={{
        display: 'block', width: '100%', aspectRatio: '4 / 3', touchAction: 'pan-y',
        border: `1px solid ${edge}`, borderRadius: 12, background: 'rgba(255,255,255,0.35)',
      }}
    />
  )
}
