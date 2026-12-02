import { createContext, useContext } from 'react'

export type HostApi = {
  openSettings: () => void
}

export const HostApiContext = createContext<HostApi | null>(null)

/** Null when the app is rendered outside the host, as in unit tests. */
export function useHostApi(): HostApi | null {
  return useContext(HostApiContext)
}
