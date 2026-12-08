/**
 * Datadog and HubSpot do not answer cross-origin requests from a web page, so in `npm run dev` and
 * `npm run preview` the calls go through the Vite proxy (`vite.config.ts`), which forwards them unchanged.
 * A static build (GitHub Pages) has no proxy and calls the APIs directly, which the browser blocks.
 */

export const DATADOG_SITES = [
  'datadoghq.eu',
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'ap1.datadoghq.com',
  'ap2.datadoghq.com',
  'ddog-gov.com',
] as const

export type DatadogSite = (typeof DATADOG_SITES)[number]

export const DEFAULT_DATADOG_SITE: DatadogSite = 'datadoghq.com'

export const DATADOG_PROXY_PREFIX = '/proxy/datadog'
export const HUBSPOT_PROXY_PREFIX = '/proxy/hubspot'

export function isDatadogSite(value: unknown): value is DatadogSite {
  return typeof value === 'string' && (DATADOG_SITES as readonly string[]).includes(value)
}

/** True when the Vite dev or preview server (which has the proxy) serves the page. */
export function hasProxy(): boolean {
  if (import.meta.env.DEV) return true
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  } catch {
    return false
  }
}

export function datadogBaseUrl(site: DatadogSite, viaProxy = hasProxy()): string {
  return viaProxy ? `${proxyRoot()}${DATADOG_PROXY_PREFIX}/${site}` : `https://api.${site}`
}

export function hubspotBaseUrl(viaProxy = hasProxy()): string {
  return viaProxy ? `${proxyRoot()}${HUBSPOT_PROXY_PREFIX}` : 'https://api.hubapi.com'
}

function proxyRoot(): string {
  const base = import.meta.env.BASE_URL ?? '/'
  return base.endsWith('/') ? base.slice(0, -1) : base
}

const SITE_KEY = 'twig.analytics.api-ui-usage.datadogSite'

export function readDatadogSite(): DatadogSite {
  try {
    const value = localStorage.getItem(SITE_KEY)
    return isDatadogSite(value) ? value : DEFAULT_DATADOG_SITE
  } catch {
    return DEFAULT_DATADOG_SITE
  }
}

export function writeDatadogSite(site: DatadogSite): void {
  try {
    localStorage.setItem(SITE_KEY, site)
  } catch {
    // Private mode can reject the write. The site still applies for this visit.
  }
}
