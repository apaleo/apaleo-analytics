import type { ReactNode } from 'react'
import { HostApiContext } from './hostApi.ts'

export function HostApiProvider({ openSettings, children }: { openSettings: () => void; children: ReactNode }) {
  return <HostApiContext.Provider value={{ openSettings }}>{children}</HostApiContext.Provider>
}
