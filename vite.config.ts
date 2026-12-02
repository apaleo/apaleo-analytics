/// <reference types="vitest/config" />
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// GitHub Pages sets TWIG_BASE=/apaleo-analytics/. Local dev and pull-request builds stay at /.
const base = process.env.TWIG_BASE && process.env.TWIG_BASE.length > 0 ? process.env.TWIG_BASE : '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [react(), spaFallback()],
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
