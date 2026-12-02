import { analyticsApps, defaultAppId } from './registry.ts'

export type RouteMatch = {
  appId: string
  /** True when the path is the site root and should be replaced with the default app. */
  replaceWithDefault: boolean
}

/** Path under the Vite base. Unknown segments fall back to the default app. */
export function matchAppPath(pathname: string, baseUrl: string): RouteMatch {
  const segment = firstSegment(pathname, baseUrl)
  if (segment.length === 0) return { appId: defaultAppId, replaceWithDefault: true }
  if (analyticsApps.some((app) => app.id === segment)) return { appId: segment, replaceWithDefault: false }
  return { appId: defaultAppId, replaceWithDefault: false }
}

export function appPath(appId: string, baseUrl: string): string {
  const prefix = basePrefix(baseUrl)
  return `${prefix}/${appId}`
}

function firstSegment(pathname: string, baseUrl: string): string {
  const prefix = basePrefix(baseUrl)
  let rest = pathname
  if (prefix.length > 0 && (rest === prefix || rest.startsWith(`${prefix}/`))) rest = rest.slice(prefix.length)
  const [segment] = rest.split('/').filter((part) => part.length > 0)
  return segment ?? ''
}

function basePrefix(baseUrl: string): string {
  if (baseUrl === '/' || baseUrl.length === 0) return ''
  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
}
