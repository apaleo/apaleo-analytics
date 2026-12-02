import { useEffect, useState } from 'react'
import { PREFERENCES_KEY } from '../linear-analytics/persistence/preferences.ts'
import type { ThemeName } from '../linear-analytics/ui/theme.tsx'

/** Theme chosen in Linear Analytics, shared with the host bar and Settings. */
export function useHostTheme(): ThemeName {
  const [theme, setTheme] = useState<ThemeName>(readHostTheme)

  useEffect(() => {
    const apply = () => setTheme(readHostTheme())
    const observer = new MutationObserver(apply)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    window.addEventListener('storage', apply)
    return () => {
      observer.disconnect()
      window.removeEventListener('storage', apply)
    }
  }, [])

  return theme
}

export function readHostTheme(): ThemeName {
  const fromDocument = document.documentElement.dataset.theme
  if (fromDocument === 'light' || fromDocument === 'dark') return fromDocument
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY)
    if (raw === null) return 'light'
    const theme = (JSON.parse(raw) as { theme?: unknown }).theme
    if (theme === 'light' || theme === 'dark') return theme
  } catch {
    // Preferences are optional. The host stays on the light theme.
  }
  return 'light'
}
