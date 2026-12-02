import { clearCredential, readCredential, writeCredential, type CredentialWrite } from '../../host/credentials.ts'

/** Personal Linear API key. Same localStorage entry the host Settings dialog writes. */
export const LINEAR_API_KEY = 'twig.analytics.linear.apiKey'

export type LinearKeyWrite = CredentialWrite

export function readLinearApiKey(storage?: Storage | null): string | null {
  return storage === undefined ? readCredential('linear') : readCredential('linear', storage)
}

/** Stores the trimmed key. A leading "Bearer " is removed. An empty value clears the key. */
export function writeLinearApiKey(key: string, storage?: Storage | null): LinearKeyWrite {
  return storage === undefined ? writeCredential('linear', key) : writeCredential('linear', key, storage)
}

export function clearLinearApiKey(storage?: Storage | null): void {
  if (storage === undefined) clearCredential('linear')
  else clearCredential('linear', storage)
}
