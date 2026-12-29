// Ported from test/e2e/filesystem-cache/filesystem-cache-config-changes-disabled.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { isTurbopack } from '../../../support/next-app.ts'
import { setupFilesystemCacheTest } from './filesystem-cache.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('filesystem-caching with cache disabled', { skip: forceGate('!deploy') }, () => {
  const { testChangesWhileStopped } = setupFilesystemCacheTest({
    source: 'test/e2e/filesystem-cache/filesystem-cache-config-changes-disabled.test.ts',
    cacheEnabled: false,
  })

  if (!isTurbopack) {
    // TODO enable again
    testChangesWhileStopped(['loader change'])
  }
  testChangesWhileStopped(['next config change'])
})
