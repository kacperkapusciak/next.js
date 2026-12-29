// Ported from test/e2e/filesystem-cache/filesystem-cache-env-changes.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { setupFilesystemCacheTest } from './filesystem-cache.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('filesystem-caching with cache enabled', { skip: forceGate('!deploy') }, () => {
  const { testChangesWhileStopped } = setupFilesystemCacheTest({
    source: 'test/e2e/filesystem-cache/filesystem-cache-env-changes.test.ts',
    cacheEnabled: true,
    reuseWarmupServer: true,
    buildOnlyWarmup: true,
  })

  testChangesWhileStopped(['env var change'])
})
