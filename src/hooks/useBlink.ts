import { useEffect, useState } from 'react'
import { getCreatureBlinkURL } from '@/lib/creaturePreview'

const SHUT_MS = 130
const DOUBLE_BLINK_CHANCE = 0.2

// The closed-eyes picture of a creature, and whether to show it now. Each
// creature blinks on its own random clock, as the companions on the map do.
export function useCreatureBlink(species: string, isShiny = false, active = true) {
  const [closed, setClosed] = useState<{ key: string; url: string | null } | null>(null)
  const [shut, setShut] = useState(false)
  const key = `${species}|${isShiny}`
  const closedSrc = closed?.key === key ? closed.url : null

  useEffect(() => {
    if (!active) return
    let cancelled = false
    getCreatureBlinkURL(species, isShiny)
      .catch(() => null)
      .then((url) => { if (!cancelled) setClosed({ key, url }) })
    return () => { cancelled = true }
  }, [species, isShiny, active]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!active || !closedSrc) return
    let timer = 0
    const wait = (ms: number, next: () => void) => { timer = window.setTimeout(next, ms) }
    const blink = (again: boolean) => {
      if (document.hidden) { wait(2000, () => blink(false)); return }
      setShut(true)
      wait(SHUT_MS, () => {
        setShut(false)
        const double = !again && Math.random() < DOUBLE_BLINK_CHANCE
        wait(double ? 120 : 2000 + Math.random() * 4000, () => blink(double))
      })
    }
    wait(1000 + Math.random() * 4000, () => blink(false))
    return () => { clearTimeout(timer); setShut(false) }
  }, [active, closedSrc])

  return { closedSrc, shut: shut && !!closedSrc && active }
}
