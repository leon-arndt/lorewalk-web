import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLocale } from '@/contexts/LocaleContext'
import { useReward } from '@/contexts/RewardContext'
import { setPageBack } from '@/lib/backButton'

const PARENT: Record<string, string> = { '/settings': '/profile', '/customize': '/profile' }

// The back button of the phone with no layer open: a page goes to its parent,
// a tab goes to the map, and the map asks for a second press.
export function PageBack() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { showToast } = useReward()
  const { t } = useLocale()
  useEffect(() => setPageBack(() => {
    if (pathname !== '/') return () => navigate(PARENT[pathname] ?? '/', { replace: true })
    showToast(t('toast_back_to_exit'))
    return null
  }), [pathname, navigate, showToast, t])
  return null
}
