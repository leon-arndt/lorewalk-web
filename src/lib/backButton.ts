import { Capacitor } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'

// The back button of the phone. The history holds two entries: a base, and the
// entry that the game runs on. Every navigation replaces the second one, so a
// press on back always lands on the base. The game closes the top layer or goes
// to the parent page, then steps forward again. With nothing to close it stays
// on the base and shows a prompt, so the next press leaves the app.

// The time that the prompt toast stays on the screen.
const EXIT_WINDOW_MS = 4000

type Layer = { current: () => boolean | void }
const layers: Layer[] = []

// A layer that returns false is not on the screen, so the press goes to the one below it.
export function addBackLayer(layer: Layer): () => void {
  layers.push(layer)
  return () => { layers.splice(layers.indexOf(layer), 1) }
}

function closeTopLayer(): boolean {
  return [...layers].reverse().some((layer) => layer.current() !== false)
}

// Called when no layer is open. Returns the navigation to run, or null when it showed the exit prompt.
type PageBack = () => (() => void) | null
let pageBack: PageBack | null = null

export function setPageBack(fn: PageBack): () => void {
  pageBack = fn
  return () => { pageBack = null }
}

let onBase = false
let exitTimer: ReturnType<typeof setTimeout> | undefined
let afterReturn: (() => void) | null = null

function leaveBase() {
  clearTimeout(exitTimer)
  exitTimer = undefined
  // Not pushState: the browser skips an entry that a page adds without a tap.
  window.history.forward()
}

function onPopState(e: PopStateEvent) {
  const idx = (e.state as { idx?: number } | null)?.idx
  if (idx === 0 && pageBack) {
    // The router must not see the base: it would leave the page below an open layer.
    e.stopImmediatePropagation()
    onBase = true
    if (!closeTopLayer()) {
      afterReturn = pageBack()
      if (!afterReturn) {
        exitTimer = setTimeout(leaveBase, EXIT_WINDOW_MS)
        return
      }
    }
    leaveBase()
  } else if (idx === 1 && onBase) {
    e.stopImmediatePropagation()
    onBase = false
    const run = afterReturn
    afterReturn = null
    run?.()
  }
}

// Call before the router starts, so this listener runs before the listener of the router.
export function installBackButton() {
  // The router keeps the position of each entry in `idx`.
  if (!window.history.state?.idx) {
    window.history.replaceState({ ...window.history.state, idx: 0 }, '')
    window.history.pushState({ idx: 1 }, '')
  }
  window.addEventListener('popstate', onPopState)
  // A tap means that the player stays.
  window.addEventListener('pointerdown', () => { if (exitTimer) leaveBase() }, { capture: true })
  // A navigation on the base would change the wrong entry, so a tap waits for the step forward.
  window.addEventListener('click', (e) => {
    if (!onBase) return
    e.preventDefault()
    e.stopImmediatePropagation()
    const { target } = e
    afterReturn = () => target?.dispatchEvent(new MouseEvent('click', e))
    if (exitTimer) leaveBase()
  }, { capture: true })
  if (Capacitor.isNativePlatform()) {
    void NativeApp.addListener('backButton', () => {
      if (exitTimer) void NativeApp.exitApp()
      else if (!onBase) window.history.back()
    })
  }
}
