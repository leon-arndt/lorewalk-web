import '@/lib/maplibreWorker'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installBackButton } from '@/lib/backButton'
import { AppErrorBoundary } from '@/components/UI/AppErrorBoundary'

// The app started, so a later failed start may try the reload in index.html again.
try { sessionStorage.removeItem('lorewalk.bootRetry') } catch { /* private mode */ }

installBackButton()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
