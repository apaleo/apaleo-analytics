import { Suspense, useEffect, useState } from 'react'
import { HostApiProvider } from './hostApi.tsx'
import { appPath, matchAppPath } from './routing.ts'
import { analyticsApps, appById } from './registry.ts'
import { SettingsDialog } from './SettingsDialog.tsx'
import { credentialCatalog } from './credentials.ts'
import { useHostTheme } from './useHostTheme.ts'
import { themeVariables } from '../linear-analytics/ui/theme.tsx'

export function HostShell() {
  const base = import.meta.env.BASE_URL
  const [appId, setAppId] = useState(() => matchAppPath(window.location.pathname, base).appId)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const theme = useHostTheme()

  useEffect(() => {
    const match = matchAppPath(window.location.pathname, base)
    if (match.replaceWithDefault) {
      window.history.replaceState(null, '', appPath(match.appId, base))
    }
    const onPop = () => setAppId(matchAppPath(window.location.pathname, base).appId)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [base])

  const selectApp = (nextId: string) => {
    if (!analyticsApps.some((app) => app.id === nextId)) return
    window.history.pushState(null, '', appPath(nextId, base))
    setAppId(nextId)
  }

  const app = appById(appId) ?? appById(analyticsApps[0]?.id ?? '') ?? analyticsApps[0]
  if (app === undefined) return null
  const Mount = app.mount
  const credentialIds = credentialCatalog.map((entry) => entry.id)

  return (
    <div
      className="host"
      data-theme={theme}
      style={{ ...themeVariables[theme], colorScheme: theme }}
    >
      <header className="host__bar">
        <label className="host__switcher">
          <span className="host__switcher-label">App</span>
          <select aria-label="App" value={app.id} onChange={(event) => selectApp(event.target.value)}>
            {analyticsApps.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="host__settings" onClick={() => setSettingsOpen(true)}>
          Settings
        </button>
      </header>
      <div className="host__app">
        <HostApiProvider openSettings={() => setSettingsOpen(true)}>
          <Suspense fallback={<p className="host__loading">Loading…</p>}>
            <Mount />
          </Suspense>
        </HostApiProvider>
      </div>
      {settingsOpen ? <SettingsDialog credentialIds={credentialIds} onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  )
}
