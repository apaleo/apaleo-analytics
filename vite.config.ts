/// <reference types="vitest/config" />
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ProxyOptions } from 'vite'

// GitHub Pages sets TWIG_BASE=/apaleo-analytics/. Local dev and pull-request builds stay at /.
const base = process.env.TWIG_BASE && process.env.TWIG_BASE.length > 0 ? process.env.TWIG_BASE : '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [react(), spaFallback()],
  server: { proxy: apiProxy() },
  preview: { proxy: apiProxy() },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})

/** GitHub Pages serves 404.html for unknown paths, which keeps client routes on refresh. */
function spaFallback(): Plugin {
  return {
    name: 'spa-fallback',
    apply: 'build',
    writeBundle() {
      const dist = resolve('dist')
      copyFileSync(resolve(dist, 'index.html'), resolve(dist, '404.html'))
    },
  }
}

/**
 * Datadog and HubSpot refuse cross-origin requests from a web page, so `npm run dev` and `npm run preview`
 * forward API & UI Usage calls to them. The browser sends the keys with each request; nothing is stored here.
 * Keep the sites in step with DATADOG_SITES in src/api-ui-usage/data/endpoints.ts.
 */
function apiProxy(): Record<string, ProxyOptions> {
  const prefix = base.endsWith('/') ? base.slice(0, -1) : base
  const sites = [
    'datadoghq.eu',
    'datadoghq.com',
    'us3.datadoghq.com',
    'us5.datadoghq.com',
    'ap1.datadoghq.com',
    'ap2.datadoghq.com',
    'ddog-gov.com',
  ]
  const entries: [string, ProxyOptions][] = sites.map((site) => {
    const path = `${prefix}/proxy/datadog/${site}`
    return [path, forward(`https://api.${site}`, path, '/api/v2/ddsql/')]
  })
  const hubspot = `${prefix}/proxy/hubspot`
  entries.push([hubspot, forward('https://api.hubapi.com', hubspot, '/crm/v3/objects/')])
  return Object.fromEntries(entries)
}

/** Forwards only paths under `allowed` and drops browser headers the APIs don't need. */
function forward(target: string, path: string, allowed: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    secure: true,
    rewrite: (url) => {
      const rest = url.slice(path.length)
      return rest.startsWith(allowed) ? rest : '/__blocked__'
    },
    configure: (proxy) => {
      proxy.on('proxyReq', (request) => {
        request.removeHeader('origin')
        request.removeHeader('referer')
        request.removeHeader('cookie')
      })
    },
  }
}
