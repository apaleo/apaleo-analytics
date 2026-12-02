import standaloneHtml from './dist/feature-flag-accounts-standalone.html?raw'
import { syncFeatureFlagsCredentials } from '../host/credentials.ts'

/** Renders the standalone Feature Flags page. Scripts stay inside the iframe document. */
export default function FeatureFlagsMount() {
  syncFeatureFlagsCredentials()

  return <iframe title="Feature Flags" srcDoc={standaloneHtml} style={{ display: 'block' }} />
}
