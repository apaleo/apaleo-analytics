import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../linear-analytics/index.css'
import './host.css'
import { HostShell } from './HostShell.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HostShell />
  </StrictMode>,
)
