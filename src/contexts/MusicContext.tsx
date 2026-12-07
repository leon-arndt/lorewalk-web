import { createContext, useContext } from 'react'
import { useBackgroundMusic } from '@/hooks/useBackgroundMusic'

interface MusicContextValue {
  volume: number
  setVolume: (v: number) => void
  sfxVolume: number
  setSfxVolume: (v: number) => void
  muted: boolean
  setMuted: (m: boolean) => void
}

const MusicContext = createContext<MusicContextValue>({
  volume: 0.18, setVolume: () => {}, sfxVolume: 1, setSfxVolume: () => {}, muted: false, setMuted: () => {},
})

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const music = useBackgroundMusic('music/town-theme')
  return <MusicContext.Provider value={music}>{children}</MusicContext.Provider>
}

export const useMusic = () => useContext(MusicContext)
