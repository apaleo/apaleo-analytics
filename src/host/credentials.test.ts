import { describe, expect, it } from 'vitest'
import {
  clearCredential,
  credentialCatalog,
  featureFlagsCredentialKey,
  readCredential,
  syncFeatureFlagsCredentials,
  writeCredential,
} from './credentials.ts'

describe('credential catalog', () => {
  it('gives every key a page where the user can create it', () => {
    expect(credentialCatalog.length).toBeGreaterThan(0)
    for (const entry of credentialCatalog) {
      expect(entry.createUrl, entry.id).toMatch(/^https:\/\//)
    }
  })

  it('keeps the existing Linear storage key and stores PostHog the same way', () => {
    const storage = memoryStorage()

    expect(writeCredential('linear', '  Bearer lin_api_abc  ', storage)).toBe('saved')
    expect(readCredential('linear', storage)).toBe('lin_api_abc')
    expect(storage.getItem('twig.analytics.linear.apiKey')).toBe('lin_api_abc')

    expect(writeCredential('posthog', '  ph_abc  ', storage)).toBe('saved')
    expect(readCredential('posthog', storage)).toBe('ph_abc')
    expect(storage.getItem('twig.analytics.posthog.apiKey')).toBe('ph_abc')

    expect(writeCredential('linear', '   ', storage)).toBe('cleared')
    expect(readCredential('linear', storage)).toBeNull()

    clearCredential('posthog', storage)
    expect(readCredential('posthog', storage)).toBeNull()
  })

  it('returns null when nothing is stored', () => {
    expect(readCredential('linear', memoryStorage())).toBeNull()
    expect(readCredential('posthog', memoryStorage())).toBeNull()
    expect(readCredential('configcat-user', memoryStorage())).toBeNull()
    expect(readCredential('configcat-password', memoryStorage())).toBeNull()
  })

  it('stores ConfigCat username and password the same way as other keys', () => {
    const storage = memoryStorage()

    expect(writeCredential('configcat-user', '  Bearer user@apaleo.com  ', storage)).toBe('saved')
    expect(readCredential('configcat-user', storage)).toBe('user@apaleo.com')
    expect(storage.getItem('twig.analytics.configcat.user')).toBe('user@apaleo.com')

    expect(writeCredential('configcat-password', '  secret  ', storage)).toBe('saved')
    expect(readCredential('configcat-password', storage)).toBe('secret')
    expect(storage.getItem('twig.analytics.configcat.password')).toBe('secret')

    expect(writeCredential('configcat-password', '   ', storage)).toBe('cleared')
    expect(readCredential('configcat-password', storage)).toBeNull()
    clearCredential('configcat-user', storage)
    expect(readCredential('configcat-user', storage)).toBeNull()
  })

  it('writes the page credential only when both ConfigCat values are set', () => {
    const storage = memoryStorage()
    storage.setItem(featureFlagsCredentialKey, JSON.stringify({ user: 'page', pass: 'kept' }))

    writeCredential('configcat-user', 'ada', storage)
    syncFeatureFlagsCredentials(storage)
    expect(storage.getItem(featureFlagsCredentialKey)).toBe(JSON.stringify({ user: 'page', pass: 'kept' }))

    writeCredential('configcat-password', 'secret', storage)
    syncFeatureFlagsCredentials(storage)
    expect(storage.getItem(featureFlagsCredentialKey)).toBe(JSON.stringify({ user: 'ada', pass: 'secret' }))

    writeCredential('configcat-user', ' ', storage)
    syncFeatureFlagsCredentials(storage)
    expect(storage.getItem(featureFlagsCredentialKey)).toBe(JSON.stringify({ user: 'ada', pass: 'secret' }))

    writeCredential('configcat-password', ' ', storage)
    syncFeatureFlagsCredentials(storage)
    expect(storage.getItem(featureFlagsCredentialKey)).toBeNull()
  })
})

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.get(key) ?? null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}
