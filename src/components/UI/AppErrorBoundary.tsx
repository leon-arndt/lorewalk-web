import { Component, type ReactNode } from 'react'
import { savedTranslations } from '@/i18n/saved'
import { ink, inkSoft, paperLight, stamp } from '@/lib/theme'

// The last net under the whole app. A crash in a provider, such as the profile,
// showed a blank screen with no clue. This screen names the error, so a
// screenshot is enough to find it, and offers a reload. It sits outside every
// provider, so it reads the language straight from storage.
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('App crashed', error)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const t = savedTranslations()
    const where = (error.stack ?? '').split('\n').slice(1, 3).map((l) => l.trim()).join('\n')
    return (
      <div role="alert" style={{
        position: 'fixed', inset: 0, background: paperLight, color: ink, overflow: 'auto',
        padding: 'calc(env(safe-area-inset-top) + 32px) 24px 32px', fontFamily: 'Fredoka, system-ui, sans-serif',
        display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{t.crash_title}</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45, color: inkSoft }}>{t.crash_body}</p>
        <pre data-testid="crash-error" style={{
          margin: 0, padding: 12, borderRadius: 8, border: `1px solid ${stamp}`, color: stamp,
          fontSize: 12, lineHeight: 1.4, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
          fontFamily: '"DM Mono", ui-monospace, monospace',
        }}>
          {`${error.name}: ${error.message}\n${where}`}
        </pre>
        <button
          onClick={() => window.location.reload()}
          style={{
            alignSelf: 'flex-start', padding: '10px 20px', borderRadius: 10, border: `1.5px solid ${ink}`,
            background: ink, color: paperLight, fontSize: 15, fontWeight: 600, cursor: 'pointer',
          }}
        >
          {t.crash_reload}
        </button>
      </div>
    )
  }
}
