/** Browser-only API keys. Any script on this page can read localStorage. */

export type CredentialWrite = 'saved' | 'cleared' | 'unavailable'

export type CredentialDefinition = {
  id: string
  label: string
  /** localStorage key. Linear and PostHog use `twig.analytics.<id>.apiKey`. */
  storageKey: string
  /** Where the key is sent, shown next to the field. */
  sentTo: string
  /** Page where the user creates this credential. */
  createUrl: string
  /** Fields with the same group render together. */
  group?: string
}

export const credentialCatalog: readonly CredentialDefinition[] = [
  {
    id: 'linear',
    label: 'Linear API key',
    storageKey: 'twig.analytics.linear.apiKey',
    sentTo: 'https://api.linear.app/graphql',
    createUrl: 'https://linear.app/apaleocom/settings/account/security/api-keys/new',
  },
  {
    id: 'posthog',
    label: 'PostHog API key',
    storageKey: 'twig.analytics.posthog.apiKey',
    sentTo: 'Stored only. This page does not call PostHog.',
    createUrl: 'https://eu.posthog.com/settings/user-api-keys',
  },
  {
    id: 'configcat-user',
    label: 'Basic auth username',
    storageKey: 'twig.analytics.configcat.user',
    sentTo: 'ConfigCat Public API (Basic auth). Not sent until the Feature Flags page refreshes.',
    createUrl: 'https://app.configcat.com/my-account/public-api-credentials',
    group: 'ConfigCat',
  },
  {
    id: 'configcat-password',
    label: 'Basic auth password',
    storageKey: 'twig.analytics.configcat.password',
    sentTo: 'ConfigCat Public API (Basic auth). Not sent until the Feature Flags page refreshes.',
    createUrl: 'https://app.configcat.com/my-account/public-api-credentials',
    group: 'ConfigCat',
  },
]

/** JSON `{user, pass}` read by the standalone Feature Flags page. */
export const featureFlagsCredentialKey = 'ffa.configcat.credentials'

/**
 * Copies ConfigCat username and password into the key the standalone page already reads.
 * Both values present: write `{user, pass}`. Both empty: remove that key. One empty: leave it.
 */
export function syncFeatureFlagsCredentials(storage: Storage | null = browserStorage()): void {
  if (storage === null) return
  const user = readCredential('configcat-user', storage)
  const pass = readCredential('configcat-password', storage)
  try {
    if (user !== null && pass !== null) {
      storage.setItem(featureFlagsCredentialKey, JSON.stringify({ user, pass }))
      return
    }
    if (user === null && pass === null) storage.removeItem(featureFlagsCredentialKey)
  } catch {
    // Private mode can reject the write. The page keeps whatever it already stored.
  }
}

export function credentialById(id: string): CredentialDefinition | undefined {
  return credentialCatalog.find((entry) => entry.id === id)
}

export function readCredential(id: string, storage: Storage | null = browserStorage()): string | null {
  const entry = credentialById(id)
  if (entry === undefined || storage === null) return null
  try {
    const value = storage.getItem(entry.storageKey)
    if (value === null) return null
    const normalized = normalizeKey(value)
    return normalized.length > 0 ? normalized : null
  } catch {
    return null
  }
}

/** Stores the trimmed key. A leading "Bearer " is removed. An empty value clears the key. */
export function writeCredential(id: string, key: string, storage: Storage | null = browserStorage()): CredentialWrite {
  const entry = credentialById(id)
  if (entry === undefined || storage === null) return 'unavailable'
  const normalized = normalizeKey(key)
  try {
    if (normalized.length === 0) {
      storage.removeItem(entry.storageKey)
      return 'cleared'
    }
    storage.setItem(entry.storageKey, normalized)
    return 'saved'
  } catch {
    return 'unavailable'
  }
}

export function clearCredential(id: string, storage: Storage | null = browserStorage()): void {
  const entry = credentialById(id)
  if (entry === undefined || storage === null) return
  try {
    storage.removeItem(entry.storageKey)
  } catch {
    // Private mode can reject the write. The in-memory field can still be cleared.
  }
}

function normalizeKey(key: string): string {
  return key.trim().replace(/^Bearer\s+/i, '').trim()
}

function browserStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}
