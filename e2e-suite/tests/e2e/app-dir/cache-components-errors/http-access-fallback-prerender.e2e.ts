// Ported from test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runHttpAccessFallbackPrerenderTests } from './http-access-fallback-prerender.util.ts'

const source = 'test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.test.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe(
  'Cache Components HTTP Access Fallback Prerender',
  { skip: forceGate('!deploy') },
  () => {
    runHttpAccessFallbackPrerenderTests(source, 'standard')
  }
)
