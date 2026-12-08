import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export type AnalyticsApp = {
  id: string
  label: string
  mount: LazyExoticComponent<ComponentType>
  credentialIds: readonly string[]
}

/**
 * Explicit app list. Adding an app is a folder `src/<id>` plus one row here.
 * There is no filesystem scan.
 */
export const analyticsApps: readonly AnalyticsApp[] = [
  {
    id: 'linear-analytics',
    label: 'Linear Analytics',
    mount: lazy(() => import('../linear-analytics/App.tsx')),
    credentialIds: ['linear'],
  },
  {
    id: 'feature-flags',
    label: 'Feature Flags',
    mount: lazy(() => import('../feature-flags/mount.tsx')),
    credentialIds: ['configcat-user', 'configcat-password'],
  },
  {
    id: 'api-ui-usage',
    label: 'API & UI Usage',
    mount: lazy(() => import('../api-ui-usage/App.tsx')),
    credentialIds: ['datadog-pat', 'datadog-api-key', 'datadog-app-key', 'hubspot'],
  },
]

export const defaultAppId = analyticsApps[0]?.id ?? 'linear-analytics'

export function appById(id: string): AnalyticsApp | undefined {
  return analyticsApps.find((app) => app.id === id)
}
